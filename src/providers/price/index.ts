/**
 * 5.6: `PricePointProvider` を抽象化し、
 * 開発中はサンプル GeoJSON、キー取得後は不動産情報ライブラリ API に差し替える。
 *
 * 実行時の判定にしてあるので、環境変数を設定するだけで切り替わる。
 */

import { CACHE_TTL_MS } from '../../config';
import type { BBox, PricePoint, PricePointProvider } from '../../types';
import { TtlCache } from '../../utils/cache';
import { bboxKey, roundBBox } from '../../utils/bbox';
import { ProxyError, UNCONFIGURED } from '../proxyClient';
import { fixturePriceProvider } from './fixture';
import { reinfolibProvider } from './reinfolib';

export interface PriceFetchResult {
  points: PricePoint[];
  providerId: PricePointProvider['id'];
  /** サンプルデータで動作中であることを UI に明示するためのフラグ */
  isSample: boolean;
}

const cache = new TtlCache<PriceFetchResult>(CACHE_TTL_MS.price);

const useFixtures = import.meta.env['VITE_USE_FIXTURES'] === '1';

export async function fetchPricePoints(
  bbox: BBox,
  signal?: AbortSignal
): Promise<PriceFetchResult> {
  const rounded = roundBBox(bbox, 0.05);
  return cache.getOrCreate(bboxKey(rounded), () => resolve(rounded, signal));
}

export function clearPriceCache(): void {
  cache.clear();
}

async function resolve(bbox: BBox, signal?: AbortSignal): Promise<PriceFetchResult> {
  if (useFixtures) {
    return {
      points: await fixturePriceProvider.fetchPricePoints(bbox, signal),
      providerId: 'fixture',
      isSample: true,
    };
  }

  try {
    const points = await reinfolibProvider.fetchPricePoints(bbox, signal);
    return { points, providerId: 'reinfolib', isSample: false };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    // キー未申請の間もレイヤーの見た目を確認できるようサンプルへ落とす
    if (err instanceof ProxyError && err.code === UNCONFIGURED) {
      return {
        points: await fixturePriceProvider.fetchPricePoints(bbox, signal),
        providerId: 'fixture',
        isSample: true,
      };
    }
    throw err;
  }
}
