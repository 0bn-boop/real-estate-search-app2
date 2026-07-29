import { POI_BBOX_ROUNDING } from '../config';
import type { BBox } from '../types';

/**
 * FR-3.6: bbox を格子に丸めてキャッシュヒット率を上げる。
 * 少しパンしただけで再取得が走らないよう、外側に切り上げる（＝丸めた bbox は
 * 常に元の bbox を包含する）。
 */
export function roundBBox(bbox: BBox, step = POI_BBOX_ROUNDING): BBox {
  return {
    south: Math.floor(bbox.south / step) * step,
    west: Math.floor(bbox.west / step) * step,
    north: Math.ceil(bbox.north / step) * step,
    east: Math.ceil(bbox.east / step) * step,
  };
}

/** 浮動小数の桁ブレを避けるため固定小数でキー化する */
export function bboxKey(bbox: BBox): string {
  const f = (v: number) => v.toFixed(4);
  return `${f(bbox.south)},${f(bbox.west)},${f(bbox.north)},${f(bbox.east)}`;
}

export function bboxContains(outer: BBox, inner: BBox): boolean {
  return (
    outer.south <= inner.south &&
    outer.west <= inner.west &&
    outer.north >= inner.north &&
    outer.east >= inner.east
  );
}

/** おおよその bbox 面積（度²）。広すぎる範囲のガードに使う */
export function bboxSpan(bbox: BBox): number {
  return Math.abs(bbox.north - bbox.south) * Math.abs(bbox.east - bbox.west);
}
