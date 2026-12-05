/**
 * 日本の祝日(振替休日・国民の休日を含む)。旧アプリの JapanHolidays と同じ規則。
 * 2028年以降は春分・秋分の日を計算で求めるため、暫定(provisional)とする。
 */
import type { DateString } from './types.ts';

const cache = new Map<number, Record<DateString, string>>();
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

function holidaysOf(year: number): Record<DateString, string> {
  const cached = cache.get(year);
  if (cached) return cached;
  const days: Record<DateString, string> = {};
  const set = (month: number, day: number, name: string) =>
    (days[`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`] = name);
  const monday = (month: number, n: number) =>
    1 + ((8 - new Date(Date.UTC(year, month - 1, 1)).getUTCDay()) % 7) + 7 * (n - 1);
  const fixed: Array<[number, number, string]> = [
    [1, 1, '元日'],
    [2, 11, '建国記念の日'],
    [2, 23, '天皇誕生日'],
    [4, 29, '昭和の日'],
    [5, 3, '憲法記念日'],
    [5, 4, 'みどりの日'],
    [5, 5, 'こどもの日'],
    [8, 11, '山の日'],
    [11, 3, '文化の日'],
    [11, 23, '勤労感謝の日'],
  ];
  for (const [month, day, name] of fixed) set(month, day, name);
  set(1, monday(1, 2), '成人の日');
  set(7, monday(7, 3), '海の日');
  set(9, monday(9, 3), '敬老の日');
  set(10, monday(10, 2), 'スポーツの日');
  set(
    3,
    year === 2026
      ? 20
      : year === 2027
        ? 21
        : Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4)),
    '春分の日'
  );
  set(
    9,
    year <= 2027 ? 23 : Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4)),
    '秋分の日'
  );
  const national = { ...days };
  for (let t = Date.UTC(year, 0, 2); t < Date.UTC(year + 1, 0, 1) - 86_400_000; t += 86_400_000) {
    const key = iso(t);
    if (!national[key] && national[iso(t - 86_400_000)] && national[iso(t + 86_400_000)])
      days[key] = '国民の休日';
  }
  for (const date of Object.keys(national).sort())
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) {
      let t = Date.parse(`${date}T00:00:00Z`) + 86_400_000;
      while (national[iso(t)]) t += 86_400_000;
      days[iso(t)] = '振替休日';
    }
  cache.set(year, days);
  return days;
}

/** 祝日の名前(暫定なら「（暫定）」付き)。祝日でなければ空文字。 */
export function holidayName(date: DateString): string {
  const name = holidaysOf(Number(date.slice(0, 4)))[date];
  if (!name) return '';
  return Number(date.slice(0, 4)) >= 2028 ? `${name}（暫定）` : name;
}
