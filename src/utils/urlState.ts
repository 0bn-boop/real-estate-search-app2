/**
 * FR-6.3: 現在の条件を URL クエリパラメータにエンコード／デコードする。
 *
 * 共有リンクは人が Slack に貼るものなので、可能な範囲で短く保つ。
 * 不正な値は「無視してデフォルトに戻す」方針（壊れたリンクでもアプリは起動する）。
 */

import {
  BUFFER_RADII,
  DEFAULT_BUFFER_RADIUS,
  DEFAULT_TIME_BANDS,
  INITIAL_VIEW,
  MAX_ORIGINS,
  POI_CATEGORIES,
  PRICE_SLIDER,
  TIME_BANDS,
} from '../config';
import type { Origin, PoiCategoryId, TravelMode } from '../types';

export interface Conditions {
  origins: Origin[];
  travelMode: TravelMode;
  bands: number[];
  activeCategories: PoiCategoryId[];
  bufferRadius: number;
  overlayMode: boolean;
  priceLayerVisible: boolean;
  priceThreshold: number;
  view: { lat: number; lng: number; zoom: number };
}

export const DEFAULT_CONDITIONS: Conditions = {
  origins: [],
  travelMode: 'transit',
  bands: [...DEFAULT_TIME_BANDS],
  activeCategories: [],
  bufferRadius: DEFAULT_BUFFER_RADIUS,
  overlayMode: false,
  priceLayerVisible: false,
  priceThreshold: PRICE_SLIDER.default,
  view: { lat: INITIAL_VIEW.center.lat, lng: INITIAL_VIEW.center.lng, zoom: INITIAL_VIEW.zoom },
};

const VALID_CATEGORY_IDS = new Set<string>(POI_CATEGORIES.map((c) => c.id));

export function encodeConditions(c: Conditions): string {
  const params = new URLSearchParams();

  if (c.origins.length > 0) {
    params.set(
      'o',
      c.origins
        .slice(0, MAX_ORIGINS)
        .map((o) => `${round(o.lat, 5)},${round(o.lng, 5)},${encodeURIComponent(o.label)}`)
        .join('|')
    );
  }
  params.set('m', c.travelMode);
  // 空でも必ず出力する。省略すると復元側でデフォルト（10/20/30）に戻ってしまい、
  // 「バンドを1つも選んでいない」状態が共有できなくなる。
  params.set('b', [...c.bands].sort((a, b) => a - b).join('-'));
  params.set('c', c.activeCategories.join('-'));
  params.set('r', String(c.bufferRadius));
  if (c.overlayMode) params.set('x', '1');
  if (c.priceLayerVisible) params.set('p', '1');
  params.set('pt', String(c.priceThreshold));
  params.set('v', `${round(c.view.lat, 5)},${round(c.view.lng, 5)},${round(c.view.zoom, 2)}`);

  return params.toString();
}

export function decodeConditions(query: string): Conditions {
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  const result: Conditions = { ...DEFAULT_CONDITIONS, view: { ...DEFAULT_CONDITIONS.view } };

  const origins = params.get('o');
  if (origins) {
    result.origins = origins
      .split('|')
      .slice(0, MAX_ORIGINS)
      .map((chunk, index) => parseOrigin(chunk, index))
      .filter((o): o is Origin => o !== null);
  }

  const mode = params.get('m');
  if (mode === 'transit' || mode === 'walking') result.travelMode = mode;

  const bands = params.get('b');
  if (bands !== null) {
    const parsed = bands
      .split('-')
      .map(Number)
      .filter((n) => (TIME_BANDS as readonly number[]).includes(n));
    // 空指定（b=）は「バンド未選択」として尊重するが、不正値だけの場合も同じ扱い
    result.bands = [...new Set(parsed)].sort((a, b) => a - b);
  }

  const categories = params.get('c');
  if (categories !== null) {
    result.activeCategories = [
      ...new Set(categories.split('-').filter((id) => VALID_CATEGORY_IDS.has(id))),
    ] as PoiCategoryId[];
  }

  const radius = Number(params.get('r'));
  if ((BUFFER_RADII as readonly number[]).includes(radius)) result.bufferRadius = radius;

  result.overlayMode = params.get('x') === '1';
  result.priceLayerVisible = params.get('p') === '1';

  const threshold = Number(params.get('pt'));
  if (
    Number.isFinite(threshold) &&
    threshold >= PRICE_SLIDER.min &&
    threshold <= PRICE_SLIDER.max
  ) {
    result.priceThreshold = threshold;
  }

  const view = parseView(params.get('v'));
  if (view) result.view = view;

  return result;
}

function parseOrigin(chunk: string, index: number): Origin | null {
  const parts = chunk.split(',');
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!isValidLat(lat) || !isValidLng(lng)) return null;

  const rawLabel = parts.slice(2).join(',');
  return {
    id: `o${index}`,
    lat,
    lng,
    label: safeDecode(rawLabel) || `起点${index + 1}`,
  };
}

function parseView(raw: string | null): Conditions['view'] | null {
  if (!raw) return null;
  const [lat, lng, zoom] = raw.split(',').map(Number);
  if (lat === undefined || lng === undefined || zoom === undefined) return null;
  if (!isValidLat(lat) || !isValidLng(lng) || !Number.isFinite(zoom)) return null;
  return { lat, lng, zoom: Math.min(Math.max(zoom, 0), 22) };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isValidLat(v: number): boolean {
  return Number.isFinite(v) && v >= -90 && v <= 90;
}

function isValidLng(v: number): boolean {
  return Number.isFinite(v) && v >= -180 && v <= 180;
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** FR-6.2: LocalStorage 用。URL と同じ正規化を通すため JSON ではなくクエリ文字列で保存する */
export function serializeForStorage(c: Conditions): string {
  return encodeConditions(c);
}

export function deserializeFromStorage(raw: string): Conditions {
  return decodeConditions(raw);
}
