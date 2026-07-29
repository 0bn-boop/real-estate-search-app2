import { describe, expect, it, vi } from 'vitest';
import { TtlCache, isochroneCacheKey, roundCoord } from './cache';

describe('TtlCache (FR-2.6 / NFR-3)', () => {
  it('同一キーでは factory を1回しか呼ばない', async () => {
    const cache = new TtlCache<number>(60_000);
    const factory = vi.fn(async () => 42);

    expect(await cache.getOrCreate('k', factory)).toBe(42);
    expect(await cache.getOrCreate('k', factory)).toBe(42);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('並行呼び出しでもリクエストは1本にまとまる', async () => {
    const cache = new TtlCache<number>(60_000);
    const factory = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return 7;
    });

    const [a, b] = await Promise.all([
      cache.getOrCreate('k', factory),
      cache.getOrCreate('k', factory),
    ]);

    expect([a, b]).toEqual([7, 7]);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('キーが違えば別々に取得する', async () => {
    const cache = new TtlCache<string>(60_000);
    expect(await cache.getOrCreate('a', async () => 'A')).toBe('A');
    expect(await cache.getOrCreate('b', async () => 'B')).toBe('B');
    expect(cache.size).toBe(2);
  });

  it('失敗した結果は残さず、次回リトライできる', async () => {
    const cache = new TtlCache<string>(60_000);
    const factory = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('ok');

    await expect(cache.getOrCreate('k', factory)).rejects.toThrow('boom');
    expect(cache.has('k')).toBe(false);
    expect(await cache.getOrCreate('k', factory)).toBe('ok');
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('TTL を過ぎたら取り直す', async () => {
    vi.useFakeTimers();
    try {
      const cache = new TtlCache<number>(1000);
      const factory = vi.fn(async () => 1);

      await cache.getOrCreate('k', factory);
      vi.advanceTimersByTime(1500);
      await cache.getOrCreate('k', factory);

      expect(factory).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clear で空になる', async () => {
    const cache = new TtlCache<number>(60_000);
    await cache.getOrCreate('k', async () => 1);
    cache.clear();
    expect(cache.has('k')).toBe(false);
  });
});

describe('isochroneCacheKey (FR-2.6)', () => {
  const origin = { lat: 34.7025, lng: 135.4959 };

  it('起点座標・モード・時間の組でキーが決まる', () => {
    const a = isochroneCacheKey(origin, 'transit', [10, 20, 30], 'auto');
    const b = isochroneCacheKey(origin, 'transit', [10, 20, 30], 'auto');
    expect(a).toBe(b);
  });

  it('時間の並び順が違ってもキーは同じ', () => {
    expect(isochroneCacheKey(origin, 'transit', [30, 10, 20], 'auto')).toBe(
      isochroneCacheKey(origin, 'transit', [10, 20, 30], 'auto')
    );
  });

  it('モードや時間が変わればキーも変わる', () => {
    const base = isochroneCacheKey(origin, 'transit', [10], 'auto');
    expect(isochroneCacheKey(origin, 'walking', [10], 'auto')).not.toBe(base);
    expect(isochroneCacheKey(origin, 'transit', [20], 'auto')).not.toBe(base);
  });

  it('ごく僅かな座標差は同じキーに丸める（クリック誤差の吸収）', () => {
    const nudged = { lat: origin.lat + 0.000001, lng: origin.lng };
    expect(isochroneCacheKey(nudged, 'transit', [10], 'auto')).toBe(
      isochroneCacheKey(origin, 'transit', [10], 'auto')
    );
  });

  it('意味のある座標差は別キーになる', () => {
    const moved = { lat: origin.lat + 0.01, lng: origin.lng };
    expect(isochroneCacheKey(moved, 'transit', [10], 'auto')).not.toBe(
      isochroneCacheKey(origin, 'transit', [10], 'auto')
    );
  });
});

describe('roundCoord', () => {
  it('小数第4位に丸める', () => {
    expect(roundCoord(34.70251234)).toBe(34.7025);
    expect(roundCoord(-135.49594)).toBe(-135.4959);
  });
});
