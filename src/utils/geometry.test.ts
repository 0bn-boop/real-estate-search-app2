import { describe, expect, it } from 'vitest';
import { polygon as turfPolygon } from '@turf/helpers';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import {
  areaKm2,
  bufferPoint,
  buildMask,
  countVertices,
  intersectAll,
  isNonEmptyPolygon,
  simplifyPolygon,
  unionAll,
  type PolygonFeature,
} from './geometry';

/** 経度 lng0..lng1 / 緯度 lat0..lat1 の矩形 */
function box(lng0: number, lat0: number, lng1: number, lat1: number): PolygonFeature {
  return turfPolygon([
    [
      [lng0, lat0],
      [lng1, lat0],
      [lng1, lat1],
      [lng0, lat1],
      [lng0, lat0],
    ],
  ]) as PolygonFeature;
}

describe('bufferPoint (FR-3.4)', () => {
  it('指定半径の円ポリゴンを作る', () => {
    const buffer = bufferPoint(135.4959, 34.7025, 800);
    expect(buffer).not.toBeNull();
    expect(isNonEmptyPolygon(buffer)).toBe(true);

    // 半径800mの円 ≒ 2.01 km²。生成時の多角形近似ぶんだけ小さくなる
    const km2 = areaKm2(buffer as PolygonFeature);
    expect(km2).toBeGreaterThan(1.9);
    expect(km2).toBeLessThan(2.1);
  });

  it('中心点はバッファの内側にある', () => {
    const buffer = bufferPoint(135.4959, 34.7025, 400);
    expect(booleanPointInPolygon([135.4959, 34.7025], buffer as PolygonFeature)).toBe(true);
  });
});

describe('unionAll (FR-3.4: 同一カテゴリのバッファ結合)', () => {
  it('重なる2つのポリゴンを1つに結合する', () => {
    const merged = unionAll([box(0, 0, 2, 2), box(1, 0, 3, 2)]);
    expect(merged).not.toBeNull();
    expect(merged?.geometry.type).toBe('Polygon');
    // 2x2 が 1 重なるので 3x2 相当になる
    expect(areaKm2(merged as PolygonFeature)).toBeGreaterThan(areaKm2(box(0, 0, 2, 2)) * 1.4);
  });

  it('離れたポリゴンは MultiPolygon として保持する', () => {
    const merged = unionAll([box(0, 0, 1, 1), box(10, 10, 11, 11)]);
    expect(merged?.geometry.type).toBe('MultiPolygon');
  });

  it('空配列では null を返す', () => {
    expect(unionAll([])).toBeNull();
  });

  it('1件だけならそのまま返す', () => {
    const only = box(0, 0, 1, 1);
    expect(unionAll([only])).toBe(only);
  });
});

describe('intersectAll (FR-4.1)', () => {
  it('全レイヤーが重なる領域だけを返す', () => {
    const result = intersectAll([box(0, 0, 3, 3), box(1, 1, 4, 4), box(2, 0, 5, 5)]);
    expect(result).not.toBeNull();
    // 共通部分は 2..3 × 1..3
    expect(booleanPointInPolygon([2.5, 2], result as PolygonFeature)).toBe(true);
    expect(booleanPointInPolygon([1.5, 2], result as PolygonFeature)).toBe(false);
  });

  // 付録B-4: 積集合が null（非交差）を返すケースを必ずテストする
  it('1つでも交差しないレイヤーがあれば null を返す', () => {
    expect(intersectAll([box(0, 0, 1, 1), box(5, 5, 6, 6)])).toBeNull();
    expect(intersectAll([box(0, 0, 3, 3), box(1, 1, 2, 2), box(50, 50, 51, 51)])).toBeNull();
  });

  it('空配列では null を返す', () => {
    expect(intersectAll([])).toBeNull();
  });

  it('辺だけが接するポリゴンは空集合として扱う', () => {
    // 面積ゼロの接触は「住めるエリア」ではないので null 扱いでよい
    const result = intersectAll([box(0, 0, 1, 1), box(1, 0, 2, 1)]);
    expect(result === null || areaKm2(result) < 1e-6).toBe(true);
  });
});

describe('buildMask (FR-4.2)', () => {
  it('積集合が無いときは全面を覆う', () => {
    const mask = buildMask(null);
    expect(booleanPointInPolygon([135.5, 34.7], mask)).toBe(true);
  });

  it('積集合の内側はマスクから抜ける', () => {
    const highlight = box(135, 34, 136, 35);
    const mask = buildMask(highlight);
    // 強調領域の内側は減光しない
    expect(booleanPointInPolygon([135.5, 34.5], mask)).toBe(false);
    // 外側は減光する
    expect(booleanPointInPolygon([140, 40], mask)).toBe(true);
  });
});

describe('simplifyPolygon / countVertices (FR-4.4)', () => {
  it('頂点数を減らしても空にはならない', () => {
    const circle = bufferPoint(135.4959, 34.7025, 1200, 64) as PolygonFeature;
    const before = countVertices(circle);
    const after = countVertices(simplifyPolygon(circle, 0.0005));
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(before);
    expect(isNonEmptyPolygon(simplifyPolygon(circle, 0.0005))).toBe(true);
  });
});

describe('isNonEmptyPolygon', () => {
  it('不正な入力を弾く', () => {
    expect(isNonEmptyPolygon(null)).toBe(false);
    expect(isNonEmptyPolygon(undefined)).toBe(false);
    expect(isNonEmptyPolygon({})).toBe(false);
    expect(isNonEmptyPolygon({ type: 'Feature', geometry: null })).toBe(false);
    expect(
      isNonEmptyPolygon({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [0, 0] },
      })
    ).toBe(false);
  });
});
