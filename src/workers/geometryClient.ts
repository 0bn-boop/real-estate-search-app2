/**
 * FR-4.4: Worker 版の積集合計算。
 * Worker を生成できない環境（テスト・古いブラウザ）では
 * 「simplify した上でメインスレッド実行」へフォールバックする。
 */

import type { PolygonFeature } from '../utils/geometry';
import type { IntersectResponse } from './geometry.worker';

export interface IntersectionOutput {
  polygon: PolygonFeature | null;
  mask: PolygonFeature | null;
  areaKm2: number;
}

let worker: Worker | null = null;
let workerUnavailable = false;
let seq = 0;

const pending = new Map<number, (value: IntersectResponse) => void>();

function getWorker(): Worker | null {
  if (workerUnavailable) return null;
  if (worker) return worker;

  try {
    worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<IntersectResponse>) => {
      const resolve = pending.get(event.data.id);
      if (resolve) {
        pending.delete(event.data.id);
        resolve(event.data);
      }
    });
    worker.addEventListener('error', () => {
      // 以降はメインスレッドで計算する
      workerUnavailable = true;
      for (const [id, resolve] of pending) {
        resolve({ id, polygon: null, mask: null, areaKm2: 0, error: 'worker_failed' });
      }
      pending.clear();
      worker?.terminate();
      worker = null;
    });
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

/** Worker が使えない場合のみメインスレッド版を読み込む（NFR-1: 初期バンドルに含めない） */
async function computeOnMainThread(polygons: PolygonFeature[]): Promise<IntersectionOutput> {
  const { computeIntersection } = await import('./geometry.worker');
  return computeIntersection(polygons);
}

export async function runIntersection(polygons: PolygonFeature[]): Promise<IntersectionOutput> {
  const active = getWorker();
  if (!active) return computeOnMainThread(polygons);

  const id = ++seq;
  const response = await new Promise<IntersectResponse>((resolve) => {
    pending.set(id, resolve);
    active.postMessage({ id, polygons });
  });

  // Worker 側が落ちた場合はメインスレッドで計算し直す
  if (response.error === 'worker_failed') return computeOnMainThread(polygons);

  return { polygon: response.polygon, mask: response.mask, areaKm2: response.areaKm2 };
}
