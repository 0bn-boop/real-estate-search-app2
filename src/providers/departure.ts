import { DEPARTURE } from '../config';

/**
 * FR-2.3: 「平日朝8:30出発」を具体的な日時に落とす。
 *
 * TravelTime は過去の日時を受け付けないため、直近の未来の該当曜日を選ぶ。
 * JST は夏時間が無いのでオフセットは常に +09:00 として扱える。
 */
export function nextDepartureIso(now: Date = new Date()): string {
  const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
  const jst = new Date(now.getTime() + JST_OFFSET_MS);

  const targetDow = DEPARTURE.isoWeekday % 7; // ISO 7(日) → getUTCDay の 0
  let delta = (targetDow - jst.getUTCDay() + 7) % 7;

  if (delta === 0) {
    const minutesNow = jst.getUTCHours() * 60 + jst.getUTCMinutes();
    const minutesTarget = DEPARTURE.hour * 60 + DEPARTURE.minute;
    if (minutesNow >= minutesTarget) delta = 7;
  }

  const target = new Date(
    Date.UTC(
      jst.getUTCFullYear(),
      jst.getUTCMonth(),
      jst.getUTCDate() + delta,
      DEPARTURE.hour,
      DEPARTURE.minute,
      0
    )
  );

  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}` +
    `T${pad(target.getUTCHours())}:${pad(target.getUTCMinutes())}:00+09:00`
  );
}

/** UI 表示用のラベル */
export function departureLabel(): string {
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  const dow = days[DEPARTURE.isoWeekday % 7] ?? '月';
  return `${dow}曜 ${DEPARTURE.hour}:${String(DEPARTURE.minute).padStart(2, '0')} 出発`;
}
