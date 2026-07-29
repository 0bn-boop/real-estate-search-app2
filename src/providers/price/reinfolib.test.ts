import { describe, expect, it } from 'vitest';
import { tilesForBBox } from './reinfolib';
import type { BBox } from '../../types';

describe('tilesForBBox (FR-5.1)', () => {
  it('大阪駅周辺の bbox をタイル集合に変換する', () => {
    const bbox: BBox = { south: 34.65, west: 135.45, north: 34.75, east: 135.55 };
    const tiles = tilesForBBox(bbox, 13);

    expect(tiles.length).toBeGreaterThan(0);
    // z=13 の日本付近のタイル番号はこの範囲に入る
    for (const tile of tiles) {
      expect(tile.x).toBeGreaterThan(7000);
      expect(tile.x).toBeLessThan(7200);
      expect(tile.y).toBeGreaterThan(3200);
      expect(tile.y).toBeLessThan(3400);
    }
  });

  it('狭い bbox は 1 タイルに収まることがある', () => {
    const tiny: BBox = { south: 34.7025, west: 135.4959, north: 34.7026, east: 135.496 };
    expect(tilesForBBox(tiny, 13)).toHaveLength(1);
  });

  it('bbox が広いほどタイル数が増える', () => {
    const small: BBox = { south: 34.7, west: 135.5, north: 34.72, east: 135.52 };
    const large: BBox = { south: 34.5, west: 135.3, north: 35.0, east: 135.8 };
    expect(tilesForBBox(large, 13).length).toBeGreaterThan(tilesForBBox(small, 13).length);
  });

  it('緯度は北が小さい Y になる（Web メルカトル）', () => {
    const bbox: BBox = { south: 34.6, west: 135.5, north: 34.8, east: 135.6 };
    const tiles = tilesForBBox(bbox, 13);
    const ys = tiles.map((t) => t.y);
    // north 側から south 側まで連続した Y が並ぶ
    expect(Math.min(...ys)).toBeLessThan(Math.max(...ys));
  });

  it('ズームごとにタイル座標が変わる', () => {
    const bbox: BBox = { south: 34.7, west: 135.49, north: 34.71, east: 135.5 };
    const z13 = tilesForBBox(bbox, 13)[0];
    const z15 = tilesForBBox(bbox, 15)[0];
    expect(z15?.x).toBeCloseTo((z13?.x ?? 0) * 4, -1);
  });
});
