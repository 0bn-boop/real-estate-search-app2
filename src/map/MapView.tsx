import { useEffect, useRef } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  type MapMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ATTRIBUTIONS, MAX_ORIGINS, ORIGIN_COLORS } from '../config';
import { canAddOrigin, moveOrigin, useAppStore } from '../store/useAppStore';
import { baseStyle } from './basemap';
import { registerMapLibreWorker } from './workerUrl';
import {
  LAYERS,
  initLayers,
  updateBuffers,
  updateIntersection,
  updateIsochrones,
  updatePois,
  updatePriceThreshold,
  updatePricePoints,
  setLayerVisible,
} from './layers';

/**
 * FR-1.1: MapLibre GL JS によるインタラクティブ地図。
 *
 * React 側は「ストア → 地図」の一方向同期に徹する。地図由来のイベント
 * （移動・クリック）だけがストアを更新する。
 */
export function MapView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const readyRef = useRef(false);
  const markersRef = useRef(new Map<string, Marker>());

  // --- 初期化 ------------------------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    registerMapLibreWorker();

    const { view } = useAppStore.getState();
    const map = new MapLibreMap({
      container: containerRef.current,
      style: baseStyle,
      center: [view.lng, view.lat],
      zoom: view.zoom,
      attributionControl: false,
      // 傾き・回転は使わないので無効化して操作を単純にする
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;

    // 開発時にコンソールからレイヤー状態を覗けるようにする（本番ビルドには残らない）
    if (import.meta.env.DEV) {
      (window as unknown as { __map?: MapLibreMap }).__map = map;
    }

    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    // NFR-9: 出典表記を常時表示
    map.addControl(
      new AttributionControl({
        compact: false,
        customAttribution: [ATTRIBUTIONS.basemap, ATTRIBUTIONS.poi],
      }),
      'bottom-right'
    );

    /**
     * NFR-8: レイヤーの生成を `load` に紐づけない。
     * `load` は「スタイル＋全ソースの読み込み完了」を待つため、ベースマップの
     * タイル配信が遅い・落ちていると発火せず、条件レイヤーまで一切描画されなくなる。
     * `style.load` はスタイル定義の解決だけを待つので、タイルが来なくても
     * 等時線・バッファ・積集合は描ける。
     */
    const setup = () => {
      if (readyRef.current) return;
      initLayers(map);
      readyRef.current = true;
      // 復元した表示位置を先に反映する。順序を逆にすると publishBounds が
      // 地図の初期位置でストアを上書きし、共有URLのズーム/中心が失われる。
      applyView(map, useAppStore.getState().view, false);
      syncAll(map);
      publishBounds(map);
    };

    map.once('style.load', setup);

    // 表示位置をストアへ返すのはユーザー操作の結果だけにする
    map.on('moveend', () => {
      publishBounds(map);
      publishView(map);
    });

    // FR-2.1: 地図クリックで起点を指定する
    map.on('click', (event: MapMouseEvent) => {
      const store = useAppStore.getState();
      if (!canAddOrigin(store)) {
        store.pushToast(
          'info',
          `起点は最大${MAX_ORIGINS}つです。追加するには既存の起点を削除してください`
        );
        return;
      }
      const { lng, lat } = event.lngLat;
      store.addOrigin({
        label: `地図上の地点 (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        lat,
        lng,
      });
    });

    bindPopups(map);

    const markers = markersRef.current;
    return () => {
      readyRef.current = false;
      markers.forEach((m) => m.remove());
      markers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // --- ストア → 地図 の同期 ----------------------------------------------
  useEffect(() => {
    return useAppStore.subscribe((state, prev) => {
      const map = mapRef.current;
      if (!map || !readyRef.current) return;

      if (
        state.isochrones !== prev.isochrones ||
        state.origins !== prev.origins ||
        state.bands !== prev.bands
      ) {
        updateIsochrones(
          map,
          state.isochrones,
          state.origins.map((o) => o.id),
          state.bands
        );
      }

      if (state.poiBuffers !== prev.poiBuffers) updateBuffers(map, state.poiBuffers);
      if (state.pois !== prev.pois) updatePois(map, state.pois);
      if (state.pricePoints !== prev.pricePoints) updatePricePoints(map, state.pricePoints);
      if (state.priceThreshold !== prev.priceThreshold) {
        updatePriceThreshold(map, state.priceThreshold);
      }
      if (state.priceLayerVisible !== prev.priceLayerVisible) {
        setLayerVisible(map, LAYERS.priceCircles, state.priceLayerVisible);
      }
      if (state.intersection !== prev.intersection) {
        updateIntersection(
          map,
          state.intersection?.polygon ?? null,
          state.intersection?.mask ?? null
        );
      }
      if (state.origins !== prev.origins) syncMarkers(map, markersRef.current);
      if (state.view !== prev.view) applyView(map, state.view);
    });
  }, []);

  // 復元完了時に一度だけ全体を流し込む（subscribe を張る前の状態を取りこぼさない）
  const hydrated = useAppStore((s) => s.hydrated);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hydrated) return;
    // style.load 前なら setup 側が復元済みの view ごと反映するので何もしなくてよい
    if (!readyRef.current) return;
    applyView(map, useAppStore.getState().view, false);
    syncAll(map);
  }, [hydrated]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      role="application"
      aria-label="条件レイヤーを重ねた地図"
    />
  );

  function syncAll(map: MapLibreMap) {
    const state = useAppStore.getState();
    updateIsochrones(
      map,
      state.isochrones,
      state.origins.map((o) => o.id),
      state.bands
    );
    updateBuffers(map, state.poiBuffers);
    updatePois(map, state.pois);
    updatePricePoints(map, state.pricePoints);
    updatePriceThreshold(map, state.priceThreshold);
    setLayerVisible(map, LAYERS.priceCircles, state.priceLayerVisible);
    updateIntersection(map, state.intersection?.polygon ?? null, state.intersection?.mask ?? null);
    syncMarkers(map, markersRef.current);
  }
}

/** 地図の表示範囲をストアへ流す（POI / 地価の取得範囲になる） */
function publishBounds(map: MapLibreMap): void {
  const bounds = map.getBounds();
  useAppStore.getState().setMapBounds({
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast(),
  });
}

/** 中心・ズームをストアへ流す（共有 URL・LocalStorage に載る条件） */
function publishView(map: MapLibreMap): void {
  const center = map.getCenter();
  useAppStore.getState().setView({ lat: center.lat, lng: center.lng, zoom: map.getZoom() });
}

/** ストアの view を地図へ反映する（共有 URL からの復元・検索結果への移動） */
function applyView(
  map: MapLibreMap,
  view: { lat: number; lng: number; zoom: number },
  animate = true
): void {
  const center = map.getCenter();
  const sameCenter =
    Math.abs(center.lat - view.lat) < 1e-6 && Math.abs(center.lng - view.lng) < 1e-6;
  const sameZoom = Math.abs(map.getZoom() - view.zoom) < 1e-3;
  if (sameCenter && sameZoom) return;

  const target = { center: [view.lng, view.lat] as [number, number], zoom: view.zoom };
  if (animate) map.easeTo({ ...target, duration: 500 });
  else map.jumpTo(target);
}

/** FR-2.1: 起点マーカー。ドラッグで付け替えできる */
function syncMarkers(map: MapLibreMap, markers: Map<string, Marker>): void {
  const origins = useAppStore.getState().origins;
  const seen = new Set<string>();

  origins.forEach((origin, index) => {
    seen.add(origin.id);
    const existing = markers.get(origin.id);
    if (existing) {
      existing.setLngLat([origin.lng, origin.lat]);
      return;
    }

    const element = document.createElement('div');
    element.className = 'origin-marker';
    element.style.setProperty('--marker-color', ORIGIN_COLORS[index] ?? ORIGIN_COLORS[0]);
    // 雫型の傾きを打ち消して数字だけ水平に見せる
    const label = document.createElement('span');
    label.className = 'origin-marker__label';
    label.textContent = String(index + 1);
    element.appendChild(label);
    element.title = `${origin.label}（ドラッグで移動）`;
    element.setAttribute('aria-label', `起点${index + 1}: ${origin.label}`);

    const marker = new Marker({ element, draggable: true })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map);

    marker.on('dragend', () => {
      const { lng, lat } = marker.getLngLat();
      moveOrigin(origin.id, lat, lng);
    });

    markers.set(origin.id, marker);
  });

  for (const [id, marker] of markers) {
    if (seen.has(id)) continue;
    marker.remove();
    markers.delete(id);
  }
}

/** FR-3.3: POI クリックで名称ポップアップ。地価ポイントも同様に開く */
function bindPopups(map: MapLibreMap): void {
  const popup = new Popup({ closeButton: true, closeOnClick: true, offset: 12 });

  map.on('click', LAYERS.poiMarkers, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    event.originalEvent.stopPropagation();
    const name = String(feature.properties?.['name'] ?? '(名称なし)');
    popup
      .setLngLat(event.lngLat)
      .setHTML(`<strong>${escapeHtml(name)}</strong>`)
      .addTo(map);
  });

  map.on('click', LAYERS.priceCircles, (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    event.originalEvent.stopPropagation();
    const props = feature.properties ?? {};
    const manYen = Number(props['manYenPerSqm'] ?? 0);
    const address = String(props['address'] ?? '');
    const year = props['year'];
    popup
      .setLngLat(event.lngLat)
      .setHTML(
        `<strong>${manYen.toFixed(1)} 万円/㎡</strong>` +
          `<br/>${escapeHtml(address)}` +
          (year ? `<br/>${escapeHtml(String(year))}年` : '')
      )
      .addTo(map);
  });

  for (const layer of [LAYERS.poiMarkers, LAYERS.priceCircles]) {
    map.on('mouseenter', layer, () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', layer, () => {
      map.getCanvas().style.cursor = '';
    });
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
