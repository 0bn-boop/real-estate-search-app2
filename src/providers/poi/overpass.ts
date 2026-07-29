/**
 * 5.5: Overpass API (OpenStreetMap) から POI を取得する。
 *
 * 付録B-2 に従い:
 *  - リトライは指数バックオフ
 *  - 同時リクエストは 1 本に制限（公共インフラなので行儀よく使う）
 *  - 混雑時は kumi.systems ミラーへフェイルオーバー
 */

import { CACHE_TTL_MS, ENDPOINTS } from '../../config';
import type { BBox, Poi, PoiCategoryId, PoiProvider } from '../../types';
import { TtlCache } from '../../utils/cache';
import { bboxKey, roundBBox } from '../../utils/bbox';
import { retryWithBackoff } from '../../utils/debounce';
import { buildOverpassQuery, categoryForTags } from '../../utils/overpassQl';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const cache = new TtlCache<Poi[]>(CACHE_TTL_MS.poi);

/** 付録B-2: 同時リクエストは1本 */
let inFlight: Promise<unknown> = Promise.resolve();

export const overpassProvider: PoiProvider = {
  async fetchPois(bbox, categories, signal) {
    const sorted = [...categories].sort();
    if (sorted.length === 0) return [];

    // FR-3.6: bbox を丸めてキャッシュヒット率を上げる
    const rounded = roundBBox(bbox);
    const key = `${bboxKey(rounded)}|${sorted.join(',')}`;

    return cache.getOrCreate(key, () => enqueue(() => request(rounded, sorted, signal)));
  },
};

export function isPoiCached(bbox: BBox, categories: readonly PoiCategoryId[]): boolean {
  const sorted = [...categories].sort();
  return cache.has(`${bboxKey(roundBBox(bbox))}|${sorted.join(',')}`);
}

export function clearPoiCache(): void {
  cache.clear();
}

/** 直列化。前のリクエストの成否に関わらず次を流す */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = inFlight.then(task, task);
  inFlight = run.catch(() => undefined);
  return run;
}

async function request(
  bbox: BBox,
  categories: readonly PoiCategoryId[],
  signal?: AbortSignal
): Promise<Poi[]> {
  const query = buildOverpassQuery(bbox, categories);

  const json = await retryWithBackoff<OverpassResponse>(
    async (attempt) => {
      // 1回目は第1候補、2回目以降はミラーへフェイルオーバー
      const endpoints = ENDPOINTS.overpass;
      const url = endpoints[Math.min(attempt, endpoints.length - 1)] ?? endpoints[0];
      const response = await fetch(url as string, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        ...(signal ? { signal } : {}),
      });
      if (!response.ok) {
        throw new Error(`Overpass API エラー (HTTP ${response.status})`);
      }
      return (await response.json()) as OverpassResponse;
    },
    { attempts: 3, baseDelayMs: 800, ...(signal ? { signal } : {}) }
  );

  return toPois(json, categories);
}

function toPois(json: OverpassResponse, categories: readonly PoiCategoryId[]): Poi[] {
  const seen = new Set<string>();
  const pois: Poi[] = [];

  for (const element of json.elements ?? []) {
    // way / relation は `out center` で得た代表点を使う
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    const category = categoryForTags(element.tags, categories);
    if (!category) continue;

    const id = `${element.type}/${element.id}`;
    if (seen.has(id)) continue;
    seen.add(id);

    pois.push({
      id,
      category,
      name: element.tags?.['name'] ?? element.tags?.['brand'] ?? '(名称なし)',
      lat,
      lng: lon,
    });
  }

  return pois;
}
