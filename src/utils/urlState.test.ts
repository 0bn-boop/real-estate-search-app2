import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONDITIONS,
  decodeConditions,
  encodeConditions,
  type Conditions,
} from './urlState';

const sample: Conditions = {
  origins: [
    { id: 'o0', label: '大阪駅', lat: 34.7025, lng: 135.4959 },
    { id: 'o1', label: '本町, 大阪市中央区', lat: 34.6821, lng: 135.4998 },
  ],
  travelMode: 'transit',
  bands: [10, 30],
  activeCategories: ['supermarket', 'school'],
  bufferRadius: 1200,
  overlayMode: true,
  priceLayerVisible: true,
  priceThreshold: 45,
  view: { lat: 34.69, lng: 135.5, zoom: 13.5 },
};

describe('encodeConditions / decodeConditions (FR-6.3)', () => {
  it('往復して同じ条件に戻る', () => {
    const decoded = decodeConditions(encodeConditions(sample));

    expect(decoded.travelMode).toBe('transit');
    expect(decoded.bands).toEqual([10, 30]);
    expect(decoded.activeCategories).toEqual(['supermarket', 'school']);
    expect(decoded.bufferRadius).toBe(1200);
    expect(decoded.overlayMode).toBe(true);
    expect(decoded.priceLayerVisible).toBe(true);
    expect(decoded.priceThreshold).toBe(45);
    expect(decoded.view).toEqual({ lat: 34.69, lng: 135.5, zoom: 13.5 });
  });

  it('起点の座標とラベルを保持する（ラベルのカンマも壊れない）', () => {
    const decoded = decodeConditions(encodeConditions(sample));

    expect(decoded.origins).toHaveLength(2);
    expect(decoded.origins[0]?.label).toBe('大阪駅');
    expect(decoded.origins[0]?.lat).toBeCloseTo(34.7025, 4);
    expect(decoded.origins[0]?.lng).toBeCloseTo(135.4959, 4);
    // カンマ区切りのラベルを入れてもフィールドが割れない
    expect(decoded.origins[1]?.label).toBe('本町, 大阪市中央区');
  });

  it('先頭の ? があっても読める', () => {
    const query = encodeConditions(sample);
    expect(decodeConditions(`?${query}`).bufferRadius).toBe(1200);
  });

  it('空のクエリではデフォルトに戻る', () => {
    const decoded = decodeConditions('');
    expect(decoded.origins).toEqual([]);
    expect(decoded.travelMode).toBe(DEFAULT_CONDITIONS.travelMode);
    expect(decoded.bands).toEqual(DEFAULT_CONDITIONS.bands);
    expect(decoded.view).toEqual(DEFAULT_CONDITIONS.view);
  });

  it('不正な値は無視してデフォルトを使う（壊れたリンクでも起動する）', () => {
    const decoded = decodeConditions(
      'o=abc,def,x|999,999,y&m=teleport&b=7-10-999&c=supermarket-dragon&r=77&pt=99999&v=nope'
    );

    expect(decoded.origins).toEqual([]);
    expect(decoded.travelMode).toBe(DEFAULT_CONDITIONS.travelMode);
    // 有効なバンドだけ残る
    expect(decoded.bands).toEqual([10]);
    expect(decoded.activeCategories).toEqual(['supermarket']);
    expect(decoded.bufferRadius).toBe(DEFAULT_CONDITIONS.bufferRadius);
    expect(decoded.priceThreshold).toBe(DEFAULT_CONDITIONS.priceThreshold);
    expect(decoded.view).toEqual(DEFAULT_CONDITIONS.view);
  });

  it('起点は最大2つに切り詰める（FR-2.1）', () => {
    const decoded = decodeConditions('o=34.1,135.1,A|34.2,135.2,B|34.3,135.3,C');
    expect(decoded.origins).toHaveLength(2);
    expect(decoded.origins.map((o) => o.label)).toEqual(['A', 'B']);
  });

  it('重複したカテゴリ・バンドは1つにまとめる', () => {
    const decoded = decodeConditions('b=10-10-20&c=school-school');
    expect(decoded.bands).toEqual([10, 20]);
    expect(decoded.activeCategories).toEqual(['school']);
  });

  it('バンド未選択の状態も表現できる', () => {
    const decoded = decodeConditions(encodeConditions({ ...sample, bands: [] }));
    expect(decoded.bands).toEqual([]);
  });

  it('ズームは 0〜22 に丸める', () => {
    expect(decodeConditions('v=34.7,135.5,99').view.zoom).toBe(22);
    expect(decodeConditions('v=34.7,135.5,-5').view.zoom).toBe(0);
  });
});
