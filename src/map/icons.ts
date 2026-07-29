/**
 * FR-3.3 / NFR-7: POI マーカーをカテゴリ別の「色＋形」で描き分ける。
 *
 * ラスタのベースマップには glyphs が無く MapLibre の text-field が使えないため、
 * Canvas で描いた画像を `map.addImage()` に登録して icon-image として使う。
 * 形が違えば色覚特性に依らず区別できる（色相のみに頼らない）。
 */

import type { Map as MapLibreMap } from 'maplibre-gl';
import { POI_CATEGORIES } from '../config';
import type { PoiCategoryId } from '../types';

export type IconShape = 'square' | 'cross' | 'plus' | 'triangle' | 'circle' | 'diamond';

const SHAPES: Record<PoiCategoryId, IconShape> = {
  supermarket: 'square',
  hospital: 'cross',
  clinic: 'plus',
  school: 'triangle',
  kindergarten: 'circle',
  pharmacy: 'diamond',
};

const SIZE = 22;
const RATIO = 2; // Retina 相当で描いておく

export function poiIconId(category: PoiCategoryId): string {
  return `poi-${category}`;
}

/** スタイル読み込み後に一度だけ呼ぶ */
export function registerPoiIcons(map: MapLibreMap): void {
  for (const category of POI_CATEGORIES) {
    const id = poiIconId(category.id);
    if (map.hasImage(id)) continue;
    const image = drawIcon(SHAPES[category.id], category.color);
    if (image) map.addImage(id, image, { pixelRatio: RATIO });
  }
}

function drawIcon(shape: IconShape, color: string): ImageData | null {
  const size = SIZE * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const c = size / 2;
  const r = size * 0.34;

  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.lineJoin = 'round';

  ctx.beginPath();
  switch (shape) {
    case 'square':
      ctx.rect(c - r, c - r, r * 2, r * 2);
      break;
    case 'circle':
      ctx.arc(c, c, r, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(c, c - r * 1.15);
      ctx.lineTo(c + r, c + r * 0.8);
      ctx.lineTo(c - r, c + r * 0.8);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(c, c - r * 1.15);
      ctx.lineTo(c + r * 1.15, c);
      ctx.lineTo(c, c + r * 1.15);
      ctx.lineTo(c - r * 1.15, c);
      ctx.closePath();
      break;
    case 'plus':
      tracePlus(ctx, c, r, 0);
      break;
    case 'cross':
      tracePlus(ctx, c, r, Math.PI / 4);
      break;
  }
  ctx.fill();
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

/** 十字（回転させると×になる） */
function tracePlus(ctx: CanvasRenderingContext2D, c: number, r: number, rotation: number): void {
  const arm = r * 1.15;
  const half = r * 0.38;
  const points: Array<[number, number]> = [
    [-half, -arm],
    [half, -arm],
    [half, -half],
    [arm, -half],
    [arm, half],
    [half, half],
    [half, arm],
    [-half, arm],
    [-half, half],
    [-arm, half],
    [-arm, -half],
    [-half, -half],
  ];

  points.forEach(([x, y], index) => {
    const rx = x * Math.cos(rotation) - y * Math.sin(rotation) + c;
    const ry = x * Math.sin(rotation) + y * Math.cos(rotation) + c;
    if (index === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  });
  ctx.closePath();
}

export function shapeFor(category: PoiCategoryId): IconShape {
  return SHAPES[category];
}
