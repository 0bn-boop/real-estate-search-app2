/**
 * AreaScope 設定ファイル
 *
 * 初期座標・APIエンドポイント・色定義など、実装に散らばりがちな定数を集約する。
 * FR-1.2 / FR-2.3 で「設定ファイルで変更可能にすること」と指定されている値はここにある。
 */

import type { LatLng, PoiCategory, TravelMode } from './types';

/** FR-1.2: 初期表示は大阪駅周辺 */
export const INITIAL_VIEW = {
  center: { lat: 34.7025, lng: 135.4959 } satisfies LatLng,
  zoom: 12,
} as const;

/** FR-2.1: MVP の起点は最大2つ */
export const MAX_ORIGINS = 2;

/** FR-3.2: これより広い（＝ズームが浅い）表示では Overpass を叩かない */
export const MIN_POI_ZOOM = 12;

/** NFR-3: 条件変更から API 呼び出しまでのデバウンス */
export const DEBOUNCE_MS = 500;

/** FR-2.3: 平日朝の出発時刻（固定値） */
export const DEPARTURE = {
  /** ISO 8601 weekday. 1 = 月曜 */
  isoWeekday: 1,
  hour: 8,
  minute: 30,
  /** TravelTime へ渡すタイムゾーン */
  timezone: 'Asia/Tokyo',
} as const;

/** FR-2.4: 選択可能な到達時間バンド（分） */
export const TIME_BANDS = [10, 20, 30, 45, 60] as const;

/** FR-2.4: デフォルトで選択されるバンド */
export const DEFAULT_TIME_BANDS = [10, 20, 30] as const;

/** FR-3.4: 選択可能なバッファ半径（m） */
export const BUFFER_RADII = [400, 800, 1200] as const;

export const DEFAULT_BUFFER_RADIUS = 800;

/** FR-2.2: 移動モード */
export const TRAVEL_MODES: ReadonlyArray<{ id: TravelMode; label: string; hint: string }> = [
  { id: 'transit', label: '公共交通＋徒歩', hint: '電車・バス＋徒歩での到達圏' },
  { id: 'walking', label: '徒歩のみ', hint: '徒歩のみの到達圏' },
];

/**
 * FR-2.5: 等時線のグラデーション。
 * 近い＝濃い緑 → 遠い＝薄い黄緑。opacity は 0.45（近い）〜0.25（遠い）。
 * NFR-7 のため色相だけに頼らず、透明度とアウトラインの線種も併せて変える。
 */
export const BAND_STYLES: Record<
  number,
  { fill: string; opacity: number; line: string; dash: readonly number[] }
> = {
  10: { fill: '#1b7f3b', opacity: 0.45, line: '#0f5325', dash: [1] },
  20: { fill: '#4ca64c', opacity: 0.38, line: '#2f7a34', dash: [4, 1] },
  30: { fill: '#86c65a', opacity: 0.33, line: '#5d9a3a', dash: [3, 2] },
  45: { fill: '#b8db66', opacity: 0.29, line: '#8aa93f', dash: [2, 2] },
  60: { fill: '#dcea7a', opacity: 0.25, line: '#a9b855', dash: [1, 3] },
};

export const BAND_FALLBACK_STYLE = { fill: '#9ccc65', opacity: 0.3, line: '#6f9c3a', dash: [2, 2] };

/** 起点ごとの識別色（2拠点通勤時に等時線を見分けるため） */
export const ORIGIN_COLORS = ['#1b7f3b', '#1f6feb'] as const;

/** FR-4.2: 積集合の強調色。アプリ内で唯一無二のオレンジ */
export const INTERSECTION_STYLE = {
  fill: '#ff6b35',
  opacity: 0.5,
  outline: '#ffffff',
  outlineWidth: 2,
  outlineDash: [3, 2],
} as const;

/** FR-4.2: 積集合以外を減光するマスク */
export const MASK_STYLE = {
  color: '#0b1220',
  opacity: 0.55,
} as const;

/** FR-3.1: MVP 対象の POI カテゴリと Overpass タグ */
export const POI_CATEGORIES: readonly PoiCategory[] = [
  {
    id: 'supermarket',
    label: 'スーパー',
    color: '#e8590c',
    symbol: '■',
    tags: [{ key: 'shop', value: 'supermarket' }],
  },
  {
    id: 'hospital',
    label: '病院',
    color: '#c2255c',
    symbol: '＋',
    tags: [{ key: 'amenity', value: 'hospital' }],
  },
  {
    id: 'clinic',
    label: 'クリニック',
    color: '#d6336c',
    symbol: '✚',
    tags: [{ key: 'amenity', value: 'clinic' }],
  },
  {
    id: 'school',
    label: '小学校',
    color: '#1971c2',
    symbol: '▲',
    tags: [{ key: 'amenity', value: 'school' }],
  },
  {
    id: 'kindergarten',
    label: '保育園・幼稚園',
    color: '#0c8599',
    symbol: '●',
    tags: [{ key: 'amenity', value: 'kindergarten' }],
  },
  {
    id: 'pharmacy',
    label: 'ドラッグストア',
    color: '#5f3dc4',
    symbol: '◆',
    tags: [
      { key: 'shop', value: 'chemist' },
      { key: 'amenity', value: 'pharmacy' },
    ],
  },
];

/** FR-5.2: 地価の5段階（万円/㎡ の上限値）。最後の段は上限なし */
export const PRICE_BREAKS = [10, 20, 40, 80] as const;

export const PRICE_COLORS = ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'] as const;

export const PRICE_GREY = '#9aa4b2';

/** FR-5.3: 閾値スライダーの範囲（万円/㎡） */
export const PRICE_SLIDER = { min: 5, max: 150, step: 5, default: 150 } as const;

/** 外部エンドポイント */
export const ENDPOINTS = {
  /** 5.3: 国土地理院 淡色地図タイル */
  gsiPaleTiles: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
  /** 5.7: 国土地理院 住所検索 API */
  gsiAddressSearch: 'https://msearch.gsi.go.jp/address-search/AddressSearch',
  /** 5.5: Overpass API（第1候補 → 混雑時フェイルオーバー） */
  overpass: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],
  /** NFR-4: キーを要する API は Serverless Function 経由 */
  travelTimeProxy: '/api/isochrone',
  reinfolibProxy: '/api/price-points',
} as const;

/** NFR-9: 出典表記 */
export const ATTRIBUTIONS = {
  basemap:
    '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">国土地理院</a>',
  poi: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors (ODbL)</a>',
} as const;

/** キャッシュの有効期限 */
export const CACHE_TTL_MS = {
  isochrone: 30 * 60 * 1000,
  poi: 15 * 60 * 1000,
  price: 60 * 60 * 1000,
} as const;

/** FR-3.6: bbox をこの度数に丸めてキャッシュヒット率を上げる（約1.1km） */
export const POI_BBOX_ROUNDING = 0.01;

/** FR-4.4: 積集合前の simplify tolerance */
export const SIMPLIFY_TOLERANCE = 0.0005;

/** NFR-2: これを超えたらローディングインジケータを出す閾値（ms） */
export const SLOW_OP_MS = 2000;

/** LocalStorage キー（FR-6.2） */
export const STORAGE_KEY = 'areascope.conditions.v1';

/** オンボーディング表示済みフラグ */
export const ONBOARDING_KEY = 'areascope.onboarding.v1';
