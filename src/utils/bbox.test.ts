import { describe, expect, it } from 'vitest';
import { bboxContains, bboxKey, bboxSpan, roundBBox } from './bbox';
import type { BBox } from '../types';

const bbox: BBox = { south: 34.6123, west: 135.4187, north: 34.7456, east: 135.5921 };

describe('roundBBox (FR-3.6)', () => {
  it('丸めた bbox は元の bbox を必ず包含する', () => {
    const rounded = roundBBox(bbox, 0.01);
    expect(bboxContains(rounded, bbox)).toBe(true);
  });

  it('少しパンした程度なら同じキーに落ちる（キャッシュヒット率を上げる）', () => {
    const panned: BBox = {
      south: bbox.south + 0.001,
      west: bbox.west + 0.001,
      north: bbox.north + 0.001,
      east: bbox.east + 0.001,
    };
    expect(bboxKey(roundBBox(panned, 0.01))).toBe(bboxKey(roundBBox(bbox, 0.01)));
  });

  it('大きく動かせば別のキーになる', () => {
    const moved: BBox = {
      south: bbox.south + 0.5,
      west: bbox.west + 0.5,
      north: bbox.north + 0.5,
      east: bbox.east + 0.5,
    };
    expect(bboxKey(roundBBox(moved, 0.01))).not.toBe(bboxKey(roundBBox(bbox, 0.01)));
  });
});

describe('bboxKey', () => {
  it('浮動小数の桁ブレでキーが割れない', () => {
    const a: BBox = { south: 0.1 + 0.2, west: 1, north: 2, east: 3 };
    const b: BBox = { south: 0.3, west: 1, north: 2, east: 3 };
    expect(bboxKey(a)).toBe(bboxKey(b));
  });
});

describe('bboxContains / bboxSpan', () => {
  it('包含関係を判定する', () => {
    const outer: BBox = { south: 0, west: 0, north: 10, east: 10 };
    const inner: BBox = { south: 1, west: 1, north: 9, east: 9 };
    expect(bboxContains(outer, inner)).toBe(true);
    expect(bboxContains(inner, outer)).toBe(false);
  });

  it('面積を度²で返す', () => {
    expect(bboxSpan({ south: 0, west: 0, north: 2, east: 3 })).toBeCloseTo(6, 6);
  });
});
