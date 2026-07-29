/// <reference lib="webworker" />
/**
 * FR-4.4: 積集合の計算を UI スレッドから切り離す。
 * 頂点数の多いポリゴン（等時線は数千頂点になることがある）でも
 * 地図の操作が固まらないようにするのが目的。
 */

import { SIMPLIFY_TOLERANCE } from '../config';
import {
  areaKm2,
  buildMask,
  countVertices,
  intersectAll,
  simplifyPolygon,
  type PolygonFeature,
} from '../utils/geometry';

export interface IntersectRequest {
  id: number;
  polygons: PolygonFeature[];
}

export interface IntersectResponse {
  id: number;
  polygon: PolygonFeature | null;
  mask: PolygonFeature | null;
  areaKm2: number;
  error?: string;
}

/** これを超える頂点数のときだけ simplify を挟む */
const SIMPLIFY_THRESHOLD = 1500;

export function computeIntersection(polygons: PolygonFeature[]): Omit<IntersectResponse, 'id'> {
  const prepared = polygons.map((p) =>
    countVertices(p) > SIMPLIFY_THRESHOLD ? simplifyPolygon(p, SIMPLIFY_TOLERANCE) : p
  );

  const polygon = intersectAll(prepared);
  return {
    polygon,
    mask: buildMask(polygon),
    areaKm2: polygon ? areaKm2(polygon) : 0,
  };
}

self.addEventListener('message', (event: MessageEvent<IntersectRequest>) => {
  const { id, polygons } = event.data;
  try {
    const result = computeIntersection(polygons);
    (self as unknown as Worker).postMessage({ id, ...result } satisfies IntersectResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id,
      polygon: null,
      mask: null,
      areaKm2: 0,
      error: err instanceof Error ? err.message : String(err),
    } satisfies IntersectResponse);
  }
});
