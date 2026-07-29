import { create } from 'zustand';
import { MAX_ORIGINS } from '../config';
import type {
  BBox,
  IntersectionResult,
  IsochroneResult,
  Origin,
  Poi,
  PoiCategoryId,
  PricePoint,
  Toast,
  ToastLevel,
  TravelMode,
} from '../types';
import type { PolygonFeature } from '../utils/geometry';
import { DEFAULT_CONDITIONS, type Conditions } from '../utils/urlState';

export interface LoadingFlags {
  isochrone: boolean;
  poi: boolean;
  price: boolean;
  intersect: boolean;
}

export interface AppState extends Conditions {
  /** 起点ごとの等時線（キーは Origin.id） */
  isochrones: Record<string, IsochroneResult>;
  pois: Poi[];
  /** FR-3.4: カテゴリ単位に union 済みのバッファ */
  poiBuffers: Partial<Record<PoiCategoryId, PolygonFeature | null>>;
  pricePoints: PricePoint[];
  priceIsSample: boolean;
  intersection: IntersectionResult | null;

  /** 現在の地図表示範囲。POI / 地価の取得範囲になる（条件としては保存しない） */
  mapBounds: BBox | null;

  loading: LoadingFlags;
  /** FR-3.2: ズームが浅すぎて POI を取りに行けない状態 */
  poiZoomTooLow: boolean;
  /** 公共交通 → 徒歩へ縮退したときの説明 */
  degradedNotice: string | null;
  toasts: Toast[];
  /** LocalStorage / URL からの復元が済んだか */
  hydrated: boolean;

  // --- 条件の更新 ---
  addOrigin: (origin: Omit<Origin, 'id'>) => void;
  replaceOrigin: (id: string, origin: Omit<Origin, 'id'>) => void;
  removeOrigin: (id: string) => void;
  clearOrigins: () => void;
  setTravelMode: (mode: TravelMode) => void;
  toggleBand: (minutes: number) => void;
  toggleCategory: (id: PoiCategoryId) => void;
  setBufferRadius: (radius: number) => void;
  setOverlayMode: (on: boolean) => void;
  setPriceLayerVisible: (on: boolean) => void;
  setPriceThreshold: (value: number) => void;
  setView: (view: Conditions['view']) => void;
  setMapBounds: (bounds: BBox) => void;
  hydrate: (conditions: Conditions) => void;

  // --- 派生データの更新（effects から呼ばれる） ---
  setIsochrone: (originId: string, result: IsochroneResult | null) => void;
  setPois: (pois: Poi[]) => void;
  setPoiBuffer: (id: PoiCategoryId, buffer: PolygonFeature | null) => void;
  setPricePoints: (points: PricePoint[], isSample: boolean) => void;
  setIntersection: (result: IntersectionResult | null) => void;
  setLoading: (key: keyof LoadingFlags, value: boolean) => void;
  setPoiZoomTooLow: (value: boolean) => void;
  setDegradedNotice: (message: string | null) => void;

  // --- UI ---
  pushToast: (level: ToastLevel, message: string) => void;
  dismissToast: (id: string) => void;
}

let originSeq = 0;
let toastSeq = 0;

export const useAppStore = create<AppState>((set, get) => ({
  ...DEFAULT_CONDITIONS,
  view: { ...DEFAULT_CONDITIONS.view },

  isochrones: {},
  pois: [],
  poiBuffers: {},
  pricePoints: [],
  priceIsSample: false,
  intersection: null,
  mapBounds: null,

  loading: { isochrone: false, poi: false, price: false, intersect: false },
  poiZoomTooLow: false,
  degradedNotice: null,
  toasts: [],
  hydrated: false,

  /**
   * FR-2.1: 起点は最大2つ。上限に達している場合は何もしない
   * （黙って古い起点が消えると、地図クリックの誤操作で条件が壊れるため）。
   * 呼び出し側は `canAddOrigin` で事前に判定してユーザーへ案内する。
   */
  addOrigin: (origin) =>
    set((state) => {
      if (state.origins.length >= MAX_ORIGINS) return state;
      return { origins: [...state.origins, { ...origin, id: `origin-${++originSeq}` }] };
    }),

  replaceOrigin: (id, origin) =>
    set((state) => {
      const isochrones = { ...state.isochrones };
      delete isochrones[id];
      return {
        origins: state.origins.map((o) => (o.id === id ? { ...origin, id } : o)),
        isochrones,
      };
    }),

  removeOrigin: (id) =>
    set((state) => {
      const isochrones = { ...state.isochrones };
      delete isochrones[id];
      return { origins: state.origins.filter((o) => o.id !== id), isochrones };
    }),

  clearOrigins: () => set({ origins: [], isochrones: {} }),

  setTravelMode: (travelMode) => set({ travelMode, isochrones: {}, degradedNotice: null }),

  toggleBand: (minutes) =>
    set((state) => ({
      bands: state.bands.includes(minutes)
        ? state.bands.filter((b) => b !== minutes)
        : [...state.bands, minutes].sort((a, b) => a - b),
    })),

  toggleCategory: (id) =>
    set((state) => {
      if (!state.activeCategories.includes(id)) {
        return { activeCategories: [...state.activeCategories, id] };
      }
      const poiBuffers = { ...state.poiBuffers };
      delete poiBuffers[id];
      return {
        activeCategories: state.activeCategories.filter((c) => c !== id),
        poiBuffers,
      };
    }),

  setBufferRadius: (bufferRadius) => set({ bufferRadius, poiBuffers: {} }),
  setOverlayMode: (overlayMode) => set({ overlayMode }),
  setPriceLayerVisible: (priceLayerVisible) => set({ priceLayerVisible }),
  setPriceThreshold: (priceThreshold) => set({ priceThreshold }),
  setView: (view) => set({ view }),
  setMapBounds: (mapBounds) => set({ mapBounds }),

  hydrate: (conditions) => set({ ...conditions, hydrated: true }),

  setIsochrone: (originId, result) =>
    set((state) => {
      const isochrones = { ...state.isochrones };
      if (result) isochrones[originId] = result;
      else delete isochrones[originId];
      return { isochrones };
    }),

  setPois: (pois) => set({ pois }),

  setPoiBuffer: (id, buffer) =>
    set((state) => ({ poiBuffers: { ...state.poiBuffers, [id]: buffer } })),

  setPricePoints: (pricePoints, priceIsSample) => set({ pricePoints, priceIsSample }),

  setIntersection: (intersection) => set({ intersection }),

  setLoading: (key, value) => set((state) => ({ loading: { ...state.loading, [key]: value } })),

  setPoiZoomTooLow: (poiZoomTooLow) => set({ poiZoomTooLow }),

  setDegradedNotice: (degradedNotice) => set({ degradedNotice }),

  pushToast: (level, message) => {
    // 同じメッセージが連続して積み上がらないようにする
    if (get().toasts.some((t) => t.message === message)) return;
    const id = `toast-${++toastSeq}`;
    set((state) => ({ toasts: [...state.toasts, { id, level, message }] }));
    setTimeout(() => get().dismissToast(id), level === 'error' ? 8000 : 4000);
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function canAddOrigin(state: AppState): boolean {
  return state.origins.length < MAX_ORIGINS;
}

/**
 * 起点を移動したときに、その起点の等時線だけ破棄する。
 * （マーカーのドラッグ＝「付け替え」で使う）
 */
export function moveOrigin(id: string, lat: number, lng: number): void {
  const state = useAppStore.getState();
  const origin = state.origins.find((o) => o.id === id);
  if (!origin) return;
  state.replaceOrigin(id, { label: origin.label, lat, lng });
}

/** FR-6.2 / 6.3: 保存・共有の対象になる条件だけを抜き出す */
export function selectConditions(state: AppState): Conditions {
  return {
    origins: state.origins,
    travelMode: state.travelMode,
    bands: state.bands,
    activeCategories: state.activeCategories,
    bufferRadius: state.bufferRadius,
    overlayMode: state.overlayMode,
    priceLayerVisible: state.priceLayerVisible,
    priceThreshold: state.priceThreshold,
    view: state.view,
  };
}
