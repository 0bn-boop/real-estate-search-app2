import { describe, expect, it } from 'vitest';
import { bboxClause, buildOverpassQuery, categoryForTags } from './overpassQl';
import type { BBox } from '../types';

const bbox: BBox = { south: 34.6, west: 135.4, north: 34.8, east: 135.6 };

describe('buildOverpassQuery (5.5)', () => {
  it('bbox は south,west,north,east の順で埋め込む', () => {
    expect(bboxClause(bbox)).toBe('34.60000,135.40000,34.80000,135.60000');
  });

  it('選択したカテゴリのタグだけをクエリに含める', () => {
    const query = buildOverpassQuery(bbox, ['supermarket']);

    expect(query).toContain('[out:json][timeout:25];');
    expect(query).toContain('nwr["shop"="supermarket"](34.60000,135.40000,34.80000,135.60000);');
    expect(query).toContain('out center tags;');
    expect(query).not.toContain('amenity');
  });

  it('1カテゴリが複数タグを持つ場合はすべて展開する', () => {
    const query = buildOverpassQuery(bbox, ['pharmacy']);
    expect(query).toContain('nwr["shop"="chemist"]');
    expect(query).toContain('nwr["amenity"="pharmacy"]');
  });

  it('複数カテゴリをまとめて1クエリにする（リクエスト数を増やさない）', () => {
    const query = buildOverpassQuery(bbox, ['supermarket', 'hospital', 'school']);
    expect(query.match(/nwr\[/g)).toHaveLength(3);
  });

  it('カテゴリ未選択でも構文として壊れない', () => {
    const query = buildOverpassQuery(bbox, []);
    expect(query).toContain('(\n);');
  });
});

describe('categoryForTags', () => {
  it('タグからカテゴリを判定する', () => {
    expect(categoryForTags({ shop: 'supermarket' }, ['supermarket'])).toBe('supermarket');
    expect(categoryForTags({ amenity: 'kindergarten' }, ['kindergarten'])).toBe('kindergarten');
  });

  it('選択されていないカテゴリには割り当てない', () => {
    expect(categoryForTags({ shop: 'supermarket' }, ['hospital'])).toBeNull();
  });

  it('該当タグが無ければ null', () => {
    expect(categoryForTags({ shop: 'bakery' }, ['supermarket'])).toBeNull();
    expect(categoryForTags(undefined, ['supermarket'])).toBeNull();
  });

  it('複数カテゴリに該当する要素は定義順で最初のものになる', () => {
    // amenity=pharmacy と shop=chemist の両方を持つ薬局
    const tags = { amenity: 'pharmacy', shop: 'chemist' };
    expect(categoryForTags(tags, ['pharmacy'])).toBe('pharmacy');
  });
});
