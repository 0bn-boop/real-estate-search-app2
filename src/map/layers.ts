/**
 * MapLibre のソース／レイヤー定義とデータ更新。
 *
 * レイヤーは起動時に一度だけ作り、以後は `setData` / `setPaintProperty` で
 * 更新する。動的な追加削除を避けることで、条件変更時の再描画が
 * NFR-2（500ms 以内）に収まりやすくなる。
 */

import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Point, Polygon } from 'geojson';
import {
  BAND_FALLBACK_STYLE,
  BAND_STYLES,
  INTERSECTION_STYLE,
  MASK_STYLE,
  ORIGIN_COLORS,
  POI_CATEGORIES,
  PRICE_BREAKS,
  PRICE_COLORS,
  PRICE_GREY,
  TIME_BANDS,
} from '../config';
import type { IsochroneResult, Poi, PoiCategoryId, PricePoint } from '../types';
import type { PolygonFeature } from '../utils/geometry';
import { registerPoiIcons } from './icons';

export const SOURCES = {
  isochrones: 'src-isochrones',
  buffers: 'src-poi-buffers',
  pois: 'src-pois',
  price: 'src-price',
  mask: 'src-mask',
  intersection: 'src-intersection',
} as const;

export const LAYERS = {
  poiMarkers: 'poi-markers',
  priceCircles: 'price-circles',
  mask: 'mask-fill',
  intersectionFill: 'intersection-fill',
  intersectionLine: 'intersection-line',
} as const;

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

export function initLayers(map: MapLibreMap): void {
  registerPoiIcons(map);

  for (const id of Object.values(SOURCES)) {
    if (!map.getSource(id)) {
      map.addSource(id, { type: 'geojson', data: EMPTY });
    }
  }

  addIsochroneLayers(map);
  addBufferLayers(map);
  addPriceLayer(map);
  addMaskLayer(map);
  addIntersectionLayers(map);
  addPoiLayer(map);
}

/* -------------------------------------------------------------- 等時線 (FR-2.5) */

function addIsochroneLayers(map: MapLibreMap): void {
  // 遠いバンドから先に敷き、近い（濃い）バンドを上に重ねる
  const descending = [...TIME_BANDS].sort((a, b) => b - a);

  for (const minutes of descending) {
    const style = BAND_STYLES[minutes] ?? BAND_FALLBACK_STYLE;
    const filter: ExpressionSpecification = ['==', ['get', 'minutes'], minutes];

    if (!map.getLayer(isoFillId(minutes))) {
      map.addLayer({
        id: isoFillId(minutes),
        type: 'fill',
        source: SOURCES.isochrones,
        filter,
        paint: {
          'fill-color': style.fill,
          'fill-opacity': style.opacity,
        },
      });
    }

    if (!map.getLayer(isoLineId(minutes))) {
      map.addLayer({
        id: isoLineId(minutes),
        type: 'line',
        source: SOURCES.isochrones,
        filter,
        paint: {
          // 2拠点のときにどちらの等時線か分かるよう、輪郭色を起点ごとに変える
          'line-color': [
            'match',
            ['get', 'originIndex'],
            1,
            ORIGIN_COLORS[1],
            ORIGIN_COLORS[0],
          ] as ExpressionSpecification,
          'line-width': 1.4,
          // NFR-7: バンドごとに破線パターンも変える
          'line-dasharray': [...style.dash],
          'line-opacity': 0.9,
        },
      });
    }
  }
}

export function isoFillId(minutes: number): string {
  return `iso-fill-${minutes}`;
}

export function isoLineId(minutes: number): string {
  return `iso-line-${minutes}`;
}

/** 起点ごとの等時線を1つの FeatureCollection にまとめて流し込む */
export function updateIsochrones(
  map: MapLibreMap,
  isochrones: Record<string, IsochroneResult>,
  originIds: readonly string[],
  visibleBands: readonly number[]
): void {
  const features: Feature<Polygon | MultiPolygon>[] = [];

  originIds.forEach((originId, originIndex) => {
    const result = isochrones[originId];
    if (!result) return;
    for (const band of result.bands) {
      if (!visibleBands.includes(band.minutes)) continue;
      features.push({
        ...band.polygon,
        properties: { minutes: band.minutes, originIndex, originId },
      });
    }
  });

  setData(map, SOURCES.isochrones, { type: 'FeatureCollection', features });
}

/* ------------------------------------------------------- POI バッファ (FR-3.4) */

function addBufferLayers(map: MapLibreMap): void {
  for (const category of POI_CATEGORIES) {
    const filter: ExpressionSpecification = ['==', ['get', 'category'], category.id];

    if (!map.getLayer(bufferFillId(category.id))) {
      map.addLayer({
        id: bufferFillId(category.id),
        type: 'fill',
        source: SOURCES.buffers,
        filter,
        paint: { 'fill-color': category.color, 'fill-opacity': 0.16 },
      });
    }

    if (!map.getLayer(bufferLineId(category.id))) {
      map.addLayer({
        id: bufferLineId(category.id),
        type: 'line',
        source: SOURCES.buffers,
        filter,
        paint: {
          'line-color': category.color,
          'line-width': 1.2,
          'line-opacity': 0.8,
          'line-dasharray': [2, 2],
        },
      });
    }
  }
}

export function bufferFillId(category: PoiCategoryId): string {
  return `buf-fill-${category}`;
}

export function bufferLineId(category: PoiCategoryId): string {
  return `buf-line-${category}`;
}

export function updateBuffers(
  map: MapLibreMap,
  buffers: Partial<Record<PoiCategoryId, PolygonFeature | null>>
): void {
  const features: Feature<Geometry>[] = [];
  for (const category of POI_CATEGORIES) {
    const buffer = buffers[category.id];
    if (!buffer) continue;
    features.push({ ...buffer, properties: { category: category.id } });
  }
  setData(map, SOURCES.buffers, { type: 'FeatureCollection', features });
}

/* ----------------------------------------------------------- POI マーカー (FR-3.3) */

function addPoiLayer(map: MapLibreMap): void {
  if (map.getLayer(LAYERS.poiMarkers)) return;

  map.addLayer({
    id: LAYERS.poiMarkers,
    type: 'symbol',
    source: SOURCES.pois,
    layout: {
      'icon-image': ['concat', 'poi-', ['get', 'category']] as ExpressionSpecification,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 1] as ExpressionSpecification,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });
}

export function updatePois(map: MapLibreMap, pois: readonly Poi[]): void {
  const features: Feature<Point>[] = pois.map((poi) => ({
    type: 'Feature',
    properties: { category: poi.category, name: poi.name },
    geometry: { type: 'Point', coordinates: [poi.lng, poi.lat] },
  }));
  setData(map, SOURCES.pois, { type: 'FeatureCollection', features });
}

/* ------------------------------------------------------------- 地価 (FR-5.2/5.3) */

function addPriceLayer(map: MapLibreMap): void {
  if (map.getLayer(LAYERS.priceCircles)) return;

  map.addLayer({
    id: LAYERS.priceCircles,
    type: 'circle',
    source: SOURCES.price,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.5, 16, 8],
      'circle-color': priceColorExpression(Number.POSITIVE_INFINITY),
      'circle-stroke-width': 1,
      'circle-stroke-color': '#ffffff',
      'circle-opacity': 0.9,
    },
  });
}

/**
 * FR-5.3: 閾値を超えたポイントはグレー表示にする。
 * データを作り直さず paint プロパティの差し替えだけで済ませる（NFR-2）。
 */
export function priceColorExpression(thresholdManYen: number): ExpressionSpecification {
  const steps: (string | number)[] = [];
  PRICE_BREAKS.forEach((brk, index) => {
    steps.push(PRICE_COLORS[index] ?? PRICE_GREY, brk);
  });

  const stepExpr = [
    'step',
    ['get', 'manYenPerSqm'],
    ...steps,
    PRICE_COLORS[PRICE_COLORS.length - 1] ?? PRICE_GREY,
  ] as unknown as ExpressionSpecification;

  if (!Number.isFinite(thresholdManYen)) return stepExpr;

  return [
    'case',
    ['>', ['get', 'manYenPerSqm'], thresholdManYen],
    PRICE_GREY,
    stepExpr,
  ] as unknown as ExpressionSpecification;
}

export function updatePricePoints(map: MapLibreMap, points: readonly PricePoint[]): void {
  const features: Feature<Point>[] = points.map((p) => ({
    type: 'Feature',
    properties: {
      manYenPerSqm: p.pricePerSqm / 10_000,
      pricePerSqm: p.pricePerSqm,
      address: p.address,
      year: p.year ?? null,
    },
    geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
  }));
  setData(map, SOURCES.price, { type: 'FeatureCollection', features });
}

export function updatePriceThreshold(map: MapLibreMap, thresholdManYen: number): void {
  if (!map.getLayer(LAYERS.priceCircles)) return;
  map.setPaintProperty(LAYERS.priceCircles, 'circle-color', priceColorExpression(thresholdManYen));
}

/* --------------------------------------------------- 積集合とマスク (FR-4.2) */

function addMaskLayer(map: MapLibreMap): void {
  if (map.getLayer(LAYERS.mask)) return;
  map.addLayer({
    id: LAYERS.mask,
    type: 'fill',
    source: SOURCES.mask,
    paint: { 'fill-color': MASK_STYLE.color, 'fill-opacity': MASK_STYLE.opacity },
  });
}

function addIntersectionLayers(map: MapLibreMap): void {
  if (!map.getLayer(LAYERS.intersectionFill)) {
    map.addLayer({
      id: LAYERS.intersectionFill,
      type: 'fill',
      source: SOURCES.intersection,
      paint: {
        'fill-color': INTERSECTION_STYLE.fill,
        'fill-opacity': INTERSECTION_STYLE.opacity,
      },
    });
  }

  if (!map.getLayer(LAYERS.intersectionLine)) {
    map.addLayer({
      id: LAYERS.intersectionLine,
      type: 'line',
      source: SOURCES.intersection,
      paint: {
        'line-color': INTERSECTION_STYLE.outline,
        'line-width': INTERSECTION_STYLE.outlineWidth,
        'line-dasharray': [...INTERSECTION_STYLE.outlineDash],
      },
    });
  }
}

export function updateIntersection(
  map: MapLibreMap,
  polygon: PolygonFeature | null,
  mask: PolygonFeature | null
): void {
  setData(
    map,
    SOURCES.intersection,
    polygon ? { type: 'FeatureCollection', features: [polygon] } : EMPTY
  );
  setData(map, SOURCES.mask, mask ? { type: 'FeatureCollection', features: [mask] } : EMPTY);
}

/* ------------------------------------------------------------------ 表示制御 */

export function setLayerVisible(map: MapLibreMap, layerId: string, visible: boolean): void {
  if (!map.getLayer(layerId)) return;
  map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
}

function setData(map: MapLibreMap, sourceId: string, data: FeatureCollection): void {
  const source = map.getSource(sourceId);
  if (source && 'setData' in source) {
    (source as { setData: (d: FeatureCollection) => void }).setData(data);
  }
}
