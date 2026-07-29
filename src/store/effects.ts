/**
 * 付録A のデータフローを React 側で駆動する層。
 *
 * ストアは同期的な状態だけを持ち、外部 I/O と重い計算はここに集約する。
 * 各エフェクトは NFR-3 のデバウンスと、古い応答が新しい状態を上書きしないための
 * 世代チェックを持つ。
 */

import { useEffect, useMemo, useRef } from 'react';
import {
  DEBOUNCE_MS,
  MIN_POI_ZOOM,
  POI_CATEGORIES,
  SLOW_OP_MS,
  STORAGE_KEY,
  TIME_BANDS,
} from '../config';
import { fetchIsochrone } from '../providers/isochrone';
import { overpassProvider } from '../providers/poi/overpass';
import { fetchPricePoints } from '../providers/price';
import type { BBox, Poi, PoiCategoryId } from '../types';
import { bboxKey } from '../utils/bbox';
import type { PolygonFeature } from '../utils/geometry';
import { selectConditions, useAppStore } from './useAppStore';
import { encodeConditions } from '../utils/urlState';
import { runIntersection } from '../workers/geometryClient';

/** すべてのエフェクトをまとめて有効にする（App から1回だけ呼ぶ） */
export function useDataEffects(): void {
  useIsochroneEffect();
  usePoiEffect();
  useBufferEffect();
  usePriceEffect();
  useIntersectionEffect();
  usePersistence();
}

/* ------------------------------------------------------------------ 等時線 */

function useIsochroneEffect(): void {
  const origins = useAppStore((s) => s.origins);
  const travelMode = useAppStore((s) => s.travelMode);
  const bands = useAppStore((s) => s.bands);
  const hydrated = useAppStore((s) => s.hydrated);

  const bandKey = bands.join('-');
  const originKey = origins.map((o) => `${o.id}:${o.lat},${o.lng}`).join('|');

  useEffect(() => {
    if (!hydrated) return;
    const store = useAppStore.getState();

    if (origins.length === 0 || bands.length === 0) {
      store.setLoading('isochrone', false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        store.setLoading('isochrone', true);
        try {
          const results = await Promise.allSettled(
            origins.map(async (origin) => {
              const result = await fetchIsochrone(
                { origin: { lat: origin.lat, lng: origin.lng }, mode: travelMode, minutes: bands },
                controller.signal
              );
              return { origin, result };
            })
          );

          if (controller.signal.aborted) return;

          let degraded: string | null = null;
          let failures = 0;

          for (const [index, settled] of results.entries()) {
            const origin = origins[index];
            if (!origin) continue;

            if (settled.status === 'rejected') {
              if (isAbort(settled.reason)) return;
              failures += 1;
              useAppStore.getState().setIsochrone(origin.id, null);
              continue;
            }

            const { result } = settled.value;
            useAppStore.getState().setIsochrone(origin.id, {
              originId: origin.id,
              mode: travelMode,
              bands: result.bands,
              providerId: result.providerId,
            });
            if (result.degradedReason) degraded = result.degradedReason;
          }

          useAppStore.getState().setDegradedNotice(degraded);
          if (degraded) {
            // NFR-8: 該当レイヤーだけ縮退し、アプリは動き続ける
            useAppStore.getState().pushToast('info', `${degraded}。徒歩の等時線を表示しています`);
          }
          // FR-2.7: 失敗時はトースト通知。地図は操作可能なまま
          if (failures > 0) {
            useAppStore
              .getState()
              .pushToast('error', '等時線を取得できませんでした。時間をおいて再試行してください');
          }
        } finally {
          if (!controller.signal.aborted) useAppStore.getState().setLoading('isochrone', false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // origins/bands は内容が変わったときだけ再実行したいので、キー文字列で依存させる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originKey, travelMode, bandKey, hydrated]);
}

/* ---------------------------------------------------------------- POI 取得 */

function usePoiEffect(): void {
  const activeCategories = useAppStore((s) => s.activeCategories);
  const mapBounds = useAppStore((s) => s.mapBounds);
  const zoom = useAppStore((s) => s.view.zoom);
  const hydrated = useAppStore((s) => s.hydrated);

  const categoryKey = [...activeCategories].sort().join(',');
  const boundsKey = mapBounds ? bboxKey(mapBounds) : '';

  useEffect(() => {
    if (!hydrated) return;
    const store = useAppStore.getState();

    if (activeCategories.length === 0) {
      store.setPois([]);
      store.setPoiZoomTooLow(false);
      return;
    }

    // FR-3.2: bbox が広すぎる場合は取得せず案内する
    if (zoom < MIN_POI_ZOOM) {
      store.setPoiZoomTooLow(true);
      store.setPois([]);
      return;
    }
    store.setPoiZoomTooLow(false);

    if (!mapBounds) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        useAppStore.getState().setLoading('poi', true);
        try {
          const pois = await overpassProvider.fetchPois(
            mapBounds,
            activeCategories,
            controller.signal
          );
          if (controller.signal.aborted) return;
          useAppStore.getState().setPois(pois);
        } catch (err) {
          if (isAbort(err)) return;
          useAppStore
            .getState()
            .pushToast('error', 'POI の取得に失敗しました（Overpass API 混雑の可能性があります）');
        } finally {
          if (!controller.signal.aborted) useAppStore.getState().setLoading('poi', false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryKey, boundsKey, zoom < MIN_POI_ZOOM, hydrated]);
}

/* ------------------------------------------------- POI バッファ（buffer→union） */

function useBufferEffect(): void {
  const pois = useAppStore((s) => s.pois);
  const bufferRadius = useAppStore((s) => s.bufferRadius);
  const activeCategories = useAppStore((s) => s.activeCategories);

  const categoryKey = [...activeCategories].sort().join(',');
  const poiKey = `${pois.length}:${pois[0]?.id ?? ''}:${pois[pois.length - 1]?.id ?? ''}`;

  useEffect(() => {
    if (pois.length === 0) {
      const store = useAppStore.getState();
      for (const id of activeCategories) store.setPoiBuffer(id, null);
      return;
    }

    let cancelled = false;

    // NFR-1: Turf は初期表示に不要なので、バッファを実際に描くときに読み込む。
    // 同期計算だが件数が多いと重いので、描画を1フレーム譲ってから走らせる。
    const handle = setTimeout(() => {
      void (async () => {
        const { bufferPoint, unionAll } = await import('../utils/geometry');
        if (cancelled) return;

        const byCategory = groupByCategory(pois);
        const store = useAppStore.getState();
        for (const category of POI_CATEGORIES) {
          if (!activeCategories.includes(category.id)) continue;
          const items = byCategory.get(category.id) ?? [];
          const buffers = items
            .map((poi) => bufferPoint(poi.lng, poi.lat, bufferRadius))
            .filter((p): p is PolygonFeature => p !== null);
          store.setPoiBuffer(category.id, unionAll(buffers));
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poiKey, bufferRadius, categoryKey]);
}

function groupByCategory(pois: readonly Poi[]): Map<PoiCategoryId, Poi[]> {
  const map = new Map<PoiCategoryId, Poi[]>();
  for (const poi of pois) {
    const list = map.get(poi.category);
    if (list) list.push(poi);
    else map.set(poi.category, [poi]);
  }
  return map;
}

/* -------------------------------------------------------------- 地価ポイント */

function usePriceEffect(): void {
  const visible = useAppStore((s) => s.priceLayerVisible);
  const mapBounds = useAppStore((s) => s.mapBounds);
  const hydrated = useAppStore((s) => s.hydrated);
  const boundsKey = mapBounds ? bboxKey(mapBounds) : '';

  useEffect(() => {
    if (!hydrated) return;
    if (!visible || !mapBounds) {
      if (!visible) useAppStore.getState().setPricePoints([], false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        useAppStore.getState().setLoading('price', true);
        try {
          const result = await fetchPricePoints(mapBounds, controller.signal);
          if (controller.signal.aborted) return;
          useAppStore.getState().setPricePoints(result.points, result.isSample);
        } catch (err) {
          if (isAbort(err)) return;
          useAppStore.getState().pushToast('error', '地価データの取得に失敗しました');
          useAppStore.getState().setPricePoints([], false);
        } finally {
          if (!controller.signal.aborted) useAppStore.getState().setLoading('price', false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, boundsKey, hydrated]);
}

/* -------------------------------------------------------------- 積集合 (FR-4) */

function useIntersectionEffect(): void {
  const overlayMode = useAppStore((s) => s.overlayMode);
  const isochrones = useAppStore((s) => s.isochrones);
  const poiBuffers = useAppStore((s) => s.poiBuffers);
  const bands = useAppStore((s) => s.bands);
  const generation = useRef(0);

  /** FR-4.1: 等時線の最外バンド × 各 POI カテゴリバッファ × 起点ごとの等時線 */
  const layers = useMemo(() => {
    const polygons: PolygonFeature[] = [];
    const contributors: string[] = [];
    const outermost = Math.max(...bands, 0);

    for (const result of Object.values(isochrones)) {
      const band = pickOutermostBand(result.bands, outermost);
      if (!band) continue;
      polygons.push(band.polygon);
      contributors.push(`等時線 ${band.minutes}分`);
    }

    for (const category of POI_CATEGORIES) {
      const buffer = poiBuffers[category.id];
      if (!buffer) continue;
      polygons.push(buffer);
      contributors.push(`${category.label} 圏`);
    }

    return { polygons, contributors };
  }, [isochrones, poiBuffers, bands]);

  useEffect(() => {
    const store = useAppStore.getState();

    if (!overlayMode || layers.polygons.length === 0) {
      store.setIntersection(null);
      store.setLoading('intersect', false);
      return;
    }

    const id = ++generation.current;
    let cancelled = false;

    // NFR-2: 2秒を超えそうなときだけインジケータを出す（一瞬の点滅を避ける）
    const slowTimer = setTimeout(() => {
      if (!cancelled) useAppStore.getState().setLoading('intersect', true);
    }, SLOW_OP_MS);

    void (async () => {
      try {
        const output = await runIntersection(layers.polygons);
        if (cancelled || id !== generation.current) return;
        useAppStore.getState().setIntersection({
          polygon: output.polygon,
          mask: output.mask,
          areaKm2: output.areaKm2,
          contributors: layers.contributors,
        });
      } catch {
        if (!cancelled) {
          useAppStore.getState().pushToast('error', '重なりの計算に失敗しました');
          useAppStore.getState().setIntersection(null);
        }
      } finally {
        clearTimeout(slowTimer);
        if (!cancelled) useAppStore.getState().setLoading('intersect', false);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
    };
  }, [overlayMode, layers]);
}

/**
 * FR-4.1: 積集合には「最外バンド」を使う。
 * 選択中の最大分数のバンドが無い場合は、取得できている中で最大のものを使う。
 */
function pickOutermostBand<T extends { minutes: number }>(
  bands: readonly T[],
  preferred: number
): T | null {
  if (bands.length === 0) return null;
  const exact = bands.find((b) => b.minutes === preferred);
  if (exact) return exact;
  return bands.reduce<T | null>((max, b) => (!max || b.minutes > max.minutes ? b : max), null);
}

/* --------------------------------------------------- 保存 (FR-6.2) と URL 同期 */

function usePersistence(): void {
  const hydrated = useAppStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;

    // 条件が変わるたびに保存する（描画のたびに書かないよう subscribe で拾う）
    return useAppStore.subscribe((state, prev) => {
      if (!state.hydrated) return;
      if (!conditionsChanged(state, prev)) return;
      const encoded = encodeConditions(selectConditions(state));
      try {
        localStorage.setItem(STORAGE_KEY, encoded);
      } catch {
        // プライベートブラウジング等で書けなくても機能は落とさない
      }
    });
  }, [hydrated]);
}

function conditionsChanged(
  a: ReturnType<typeof useAppStore.getState>,
  b: ReturnType<typeof useAppStore.getState>
): boolean {
  return (
    a.origins !== b.origins ||
    a.travelMode !== b.travelMode ||
    a.bands !== b.bands ||
    a.activeCategories !== b.activeCategories ||
    a.bufferRadius !== b.bufferRadius ||
    a.overlayMode !== b.overlayMode ||
    a.priceLayerVisible !== b.priceLayerVisible ||
    a.priceThreshold !== b.priceThreshold ||
    a.view !== b.view
  );
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

/** 選択可能なバンドのうち有効なものだけを返す（URL 復元時の保険） */
export function sanitizeBands(bands: readonly number[]): number[] {
  return bands.filter((b) => (TIME_BANDS as readonly number[]).includes(b));
}

export type { BBox };
