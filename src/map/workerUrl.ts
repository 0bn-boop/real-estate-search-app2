/**
 * MapLibre GL JS のワーカー URL を明示的に登録する。
 *
 * MapLibre v6 はワーカーの場所を実行時に
 * `new URL('./maplibre-gl-worker.mjs', import.meta.url)` で組み立てる。
 * URL が静的に書かれていないためバンドラが検出できず、ビルド成果物に
 * ワーカーが含まれない → GeoJSON ソースのパースが永久に完了せず、
 * 等時線・バッファ・積集合が一切描画されない（ベースマップだけが出る）。
 *
 * Vite の `?worker&url` でワーカーを実体のあるアセットとして出力させ、
 * その URL を `setWorkerUrl()` で教える。
 */

import { setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

let registered = false;

export function registerMapLibreWorker(): void {
  if (registered) return;
  registered = true;
  setWorkerUrl(maplibreWorkerUrl);
}
