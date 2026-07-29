import type { Feature, MultiPolygon, Polygon } from 'geojson';

export interface LatLng {
  lat: number;
  lng: number;
}

/** FR-2.2 */
export type TravelMode = 'transit' | 'walking';

/** 起点（FR-2.1、最大2つ） */
export interface Origin {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export type PoiCategoryId =
  | 'supermarket'
  | 'hospital'
  | 'clinic'
  | 'school'
  | 'kindergarten'
  | 'pharmacy';

export interface OverpassTag {
  key: string;
  value: string;
}

export interface PoiCategory {
  id: PoiCategoryId;
  label: string;
  /** マーカー色 */
  color: string;
  /** NFR-7: 色に頼らず形でも区別できるようにする記号 */
  symbol: string;
  tags: readonly OverpassTag[];
}

export interface Poi {
  id: string;
  category: PoiCategoryId;
  name: string;
  lat: number;
  lng: number;
}

/** 等時線1バンド分のポリゴン */
export interface IsochroneBand {
  minutes: number;
  polygon: Feature<Polygon | MultiPolygon>;
}

export interface IsochroneResult {
  originId: string;
  mode: TravelMode;
  bands: IsochroneBand[];
  /** どのプロバイダが返したか（UI で「徒歩に縮退中」を示すのに使う） */
  providerId: IsochroneProviderId;
}

export type IsochroneProviderId = 'traveltime' | 'openrouteservice' | 'fixture';

export interface IsochroneRequest {
  origin: LatLng;
  mode: TravelMode;
  /** 分。昇順である必要はない */
  minutes: readonly number[];
}

/**
 * 5.4: 等時線取得はこのインターフェースで抽象化し、
 * TravelTime / openrouteservice をアダプタとして差し替え可能にする。
 */
export interface IsochroneProvider {
  id: IsochroneProviderId;
  /** そのプロバイダが扱える移動モード */
  supports(mode: TravelMode): boolean;
  fetchIsochrone(req: IsochroneRequest, signal?: AbortSignal): Promise<IsochroneBand[]>;
}

export interface BBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface PoiProvider {
  fetchPois(
    bbox: BBox,
    categories: readonly PoiCategoryId[],
    signal?: AbortSignal
  ): Promise<Poi[]>;
}

/** FR-5.1: 地価公示ポイント */
export interface PricePoint {
  id: string;
  lat: number;
  lng: number;
  /** 円/㎡ */
  pricePerSqm: number;
  address: string;
  /** 調査年 */
  year?: number;
}

export interface PricePointProvider {
  id: 'reinfolib' | 'fixture';
  fetchPricePoints(bbox: BBox, signal?: AbortSignal): Promise<PricePoint[]>;
}

/** ジオコーディング候補（FR-1.4） */
export interface GeocodeResult {
  title: string;
  lat: number;
  lng: number;
}

export type ToastLevel = 'info' | 'error' | 'success';

export interface Toast {
  id: string;
  level: ToastLevel;
  message: string;
}

/** 積集合の計算結果（FR-4） */
export interface IntersectionResult {
  polygon: Feature<Polygon | MultiPolygon> | null;
  /** FR-4.2: 積集合以外を減光するためのマスクポリゴン */
  mask: Feature<Polygon | MultiPolygon> | null;
  /** km² */
  areaKm2: number;
  /** 積集合に寄与したレイヤーの説明（UI 表示用） */
  contributors: string[];
}
