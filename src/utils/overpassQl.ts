/**
 * 5.5: bbox 指定＋タグ指定の Overpass QL をユーティリティ関数で生成する。
 */

import { POI_CATEGORIES } from '../config';
import type { BBox, PoiCategoryId } from '../types';

/** Overpass の bbox は (south,west,north,east) の順 */
export function bboxClause(bbox: BBox): string {
  const f = (v: number) => v.toFixed(5);
  return `${f(bbox.south)},${f(bbox.west)},${f(bbox.north)},${f(bbox.east)}`;
}

/**
 * 指定カテゴリの POI を bbox 内から取得する Overpass QL を組み立てる。
 *
 * - `nwr` で node/way/relation をまとめて拾う（スーパーや病院は建物ポリゴンのことが多い）
 * - `out center` で way/relation にも代表点座標を付けさせる
 */
export function buildOverpassQuery(
  bbox: BBox,
  categories: readonly PoiCategoryId[],
  timeoutSec = 25
): string {
  const box = bboxClause(bbox);
  const selected = POI_CATEGORIES.filter((c) => categories.includes(c.id));

  const statements = selected.flatMap((category) =>
    category.tags.map((tag) => `  nwr[${quote(tag.key)}=${quote(tag.value)}](${box});`)
  );

  return [`[out:json][timeout:${timeoutSec}];`, '(', ...statements, ');', 'out center tags;'].join(
    '\n'
  );
}

/**
 * Overpass の要素からどのカテゴリかを判定する。
 * 1要素が複数タグに該当しうる（例: `amenity=pharmacy` かつ `shop=chemist`）ため、
 * POI_CATEGORIES の定義順で最初に一致したものを採用する。
 */
export function categoryForTags(
  tags: Record<string, string> | undefined,
  categories: readonly PoiCategoryId[]
): PoiCategoryId | null {
  if (!tags) return null;
  for (const category of POI_CATEGORIES) {
    if (!categories.includes(category.id)) continue;
    for (const tag of category.tags) {
      if (tags[tag.key] === tag.value) return category.id;
    }
  }
  return null;
}

/** Overpass QL の文字列リテラルとしてエスケープする */
function quote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}
