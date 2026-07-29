import { describe, expect, it } from 'vitest';
import { nextDepartureIso } from './departure';

/** FR-2.3: 平日朝8:30出発（JST）を直近の未来日で返す */
describe('nextDepartureIso', () => {
  it('常に月曜 08:30 (+09:00) を返す', () => {
    // 2026-07-29 は水曜日
    const iso = nextDepartureIso(new Date('2026-07-29T03:00:00Z'));
    expect(iso).toBe('2026-08-03T08:30:00+09:00'); // 次の月曜
  });

  it('当日が月曜で 8:30 前なら当日を選ぶ', () => {
    // 2026-08-03 08:00 JST = 2026-08-02 23:00 UTC
    expect(nextDepartureIso(new Date('2026-08-02T23:00:00Z'))).toBe('2026-08-03T08:30:00+09:00');
  });

  it('当日が月曜で 8:30 を過ぎていれば翌週にずらす（過去日時を送らない）', () => {
    // 2026-08-03 09:00 JST = 2026-08-03 00:00 UTC
    expect(nextDepartureIso(new Date('2026-08-03T00:00:00Z'))).toBe('2026-08-10T08:30:00+09:00');
  });

  it('月をまたいでも正しい日付になる', () => {
    // 2026-08-30 は日曜 → 翌日 8/31 が月曜
    expect(nextDepartureIso(new Date('2026-08-30T03:00:00Z'))).toBe('2026-08-31T08:30:00+09:00');
  });

  it('常に未来の日時になる', () => {
    const now = new Date('2026-07-29T03:00:00Z');
    expect(new Date(nextDepartureIso(now)).getTime()).toBeGreaterThan(now.getTime());
  });
});
