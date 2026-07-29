/**
 * NFR-3 / FR-2.6 / FR-3.6: パラメータキーによるインメモリキャッシュ。
 *
 * 同一パラメータの再リクエストを抑止するのが目的なので、進行中の Promise も
 * 保持する（同じキーが並行して呼ばれても API コールは1回だけになる）。
 */

interface Entry<T> {
  value: Promise<T>;
  storedAt: number;
}

export class TtlCache<T> {
  private readonly map = new Map<string, Entry<T>>();
  private readonly ttlMs: number;

  constructor(ttlMs: number) {
    this.ttlMs = ttlMs;
  }

  /**
   * キャッシュがあればそれを返し、無ければ `factory` を実行して結果を保持する。
   * `factory` が reject した場合はキャッシュに残さない（次回リトライできるように）。
   */
  getOrCreate(key: string, factory: () => Promise<T>): Promise<T> {
    const hit = this.map.get(key);
    if (hit && Date.now() - hit.storedAt < this.ttlMs) {
      return hit.value;
    }

    const value = factory();
    this.map.set(key, { value, storedAt: Date.now() });
    value.catch(() => {
      // 失敗した Promise を残すと以後ずっと同じエラーを返してしまう
      if (this.map.get(key)?.value === value) this.map.delete(key);
    });
    return value;
  }

  has(key: string): boolean {
    const hit = this.map.get(key);
    return !!hit && Date.now() - hit.storedAt < this.ttlMs;
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

/** 座標を等時線キャッシュ用に丸める（約11m。クリック誤差を吸収する程度） */
export function roundCoord(v: number): number {
  return Math.round(v * 1e4) / 1e4;
}

/** FR-2.6: 起点座標＋モード＋時間の組をキーにする */
export function isochroneCacheKey(
  origin: { lat: number; lng: number },
  mode: string,
  minutes: readonly number[],
  providerId: string
): string {
  const mins = [...minutes].sort((a, b) => a - b).join('-');
  return `${providerId}|${mode}|${roundCoord(origin.lat)},${roundCoord(origin.lng)}|${mins}`;
}
