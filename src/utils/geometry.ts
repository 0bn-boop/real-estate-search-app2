/**
 * 空間演算のカーネル（FR-3.4 / FR-4）。
 *
 * ここは Turf.js への薄いラッパだが、次の2点を吸収する責務がある:
 *  - Turf は非交差時に `null`/`undefined` を返す（付録B-4）。呼び出し側が
 *    毎回それを気にしなくて済むよう、この層で `null` に正規化する。
 *  - polygon-clipping は自己交差や極端な頂点数で例外を投げることがある。
 *    NFR-8 のため、例外はここで握り潰して `null` にする。
 */

import area from '@turf/area';
import bufferOp from '@turf/buffer';
import differenceOp from '@turf/difference';
import intersectOp from '@turf/intersect';
import simplifyOp from '@turf/simplify';
import unionOp from '@turf/union';
import { featureCollection, point, polygon as turfPolygon } from '@turf/helpers';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';

export type PolygonFeature = Feature<Polygon | MultiPolygon>;

/** FR-3.4: POI 1点から半径 `radiusMeters` の円バッファを作る */
export function bufferPoint(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = 24
): PolygonFeature | null {
  try {
    const result = bufferOp(point([lng, lat]), radiusMeters / 1000, {
      units: 'kilometers',
      steps,
    });
    return (result as PolygonFeature | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * FR-3.4: 同一カテゴリのバッファを `union()` で1つの MultiPolygon に結合する。
 *
 * Turf 7 の `union` は FeatureCollection を受け取って一括で解決する。
 * 数百件のバッファでも一度に渡したほうが逐次 union より速い。
 */
export function unionAll(polygons: readonly PolygonFeature[]): PolygonFeature | null {
  const valid = polygons.filter(isNonEmptyPolygon);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0] ?? null;

  try {
    const result = unionOp(featureCollection(valid));
    return (result as PolygonFeature | null) ?? null;
  } catch {
    // 一括 union が壊れた場合のみ、1件ずつ足して壊れた入力を切り捨てる
    return unionSequentially(valid);
  }
}

function unionSequentially(polygons: readonly PolygonFeature[]): PolygonFeature | null {
  let acc: PolygonFeature | null = polygons[0] ?? null;
  for (let i = 1; i < polygons.length; i++) {
    const next = polygons[i];
    if (!acc || !next) continue;
    try {
      acc = (unionOp(featureCollection([acc, next])) as PolygonFeature | null) ?? acc;
    } catch {
      // この1件は捨てて続行する
    }
  }
  return acc;
}

/**
 * FR-4.1: 全アクティブレイヤーの積集合。
 * どれか1つでも交差しなくなった時点で `null`（＝空集合）を返す。
 */
export function intersectAll(polygons: readonly PolygonFeature[]): PolygonFeature | null {
  const valid = polygons.filter(isNonEmptyPolygon);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0] ?? null;

  let acc: PolygonFeature | null = valid[0] ?? null;
  for (let i = 1; i < valid.length; i++) {
    const next = valid[i];
    if (!acc || !next) return null;
    try {
      acc = (intersectOp(featureCollection([acc, next])) as PolygonFeature | null) ?? null;
    } catch {
      return null;
    }
    if (!acc) return null; // 付録B-4: 非交差
  }
  return acc;
}

/** FR-4.4: 頂点数が多いポリゴンを事前簡略化する */
export function simplifyPolygon(feature: PolygonFeature, tolerance: number): PolygonFeature {
  try {
    const simplified = simplifyOp(structuredClone(feature), {
      tolerance,
      highQuality: false,
      mutate: true,
    }) as PolygonFeature;
    // 簡略化しすぎて空になった場合は元を返す
    return isNonEmptyPolygon(simplified) ? simplified : feature;
  } catch {
    return feature;
  }
}

/** FR-4.5: 面積（km²） */
export function areaKm2(feature: PolygonFeature): number {
  try {
    return area(feature) / 1_000_000;
  } catch {
    return 0;
  }
}

/** ポリゴンの総頂点数。Worker に回すか判断するのに使う */
export function countVertices(feature: PolygonFeature): number {
  const coords = feature.geometry.coordinates as Position[][] | Position[][][];
  let total = 0;
  const walk = (node: unknown): void => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === 'number') {
      total += 1;
      return;
    }
    for (const child of node) walk(child);
  };
  walk(coords);
  return total;
}

/**
 * FR-4.2: 積集合以外を減光するマスク。
 * 「世界」を覆う矩形から積集合を差し引いたポリゴンを返す。
 */
export function buildMask(highlight: PolygonFeature | null): PolygonFeature {
  const world = turfPolygon([
    [
      [-179.9, -85],
      [179.9, -85],
      [179.9, 85],
      [-179.9, 85],
      [-179.9, -85],
    ],
  ]) as PolygonFeature;

  if (!highlight || !isNonEmptyPolygon(highlight)) return world;

  try {
    const masked = differenceOp(featureCollection([world, highlight]));
    if (masked) return masked as PolygonFeature;
  } catch {
    // polygon-clipping が失敗したらリング穴あけにフォールバックする
  }
  return worldWithHoles(highlight);
}

/**
 * `difference` が使えない場合のフォールバック。
 * 積集合の外周リングを世界矩形の穴として差し込む。
 * （積集合自身が持つ穴は塗り残されるが、視覚的な影響は小さい）
 */
function worldWithHoles(highlight: PolygonFeature): PolygonFeature {
  const outerRings: Position[][] =
    highlight.geometry.type === 'Polygon'
      ? highlight.geometry.coordinates.slice(0, 1)
      : highlight.geometry.coordinates.map((poly) => poly[0]).filter((r): r is Position[] => !!r);

  return turfPolygon([
    [
      [-179.9, -85],
      [179.9, -85],
      [179.9, 85],
      [-179.9, 85],
      [-179.9, -85],
    ],
    ...outerRings,
  ]) as PolygonFeature;
}

export function isNonEmptyPolygon(feature: unknown): feature is PolygonFeature {
  if (!feature || typeof feature !== 'object') return false;
  const geometry = (feature as Feature).geometry;
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.length > 0 && (geometry.coordinates[0]?.length ?? 0) >= 4;
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => (poly[0]?.length ?? 0) >= 4);
  }
  return false;
}
