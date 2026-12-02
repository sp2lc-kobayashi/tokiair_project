import { addDays } from './dates.ts';
import type { DateString, Season } from './types.ts';

/** 指定した年月の最終日曜日(month は1〜12)。 */
function lastSunday(year: number, month: number): DateString {
  const lastDay = new Date(Date.UTC(year, month, 0));
  lastDay.setUTCDate(lastDay.getUTCDate() - lastDay.getUTCDay());
  return lastDay.toISOString().slice(0, 10);
}

export const seasonKey = (kind: 'S' | 'W', year: number): string => `${kind}${year}`;

/** シーズンの期間を求める。夏は3月最終日曜〜10月最終日曜の前日、冬はその次の3月最終日曜の前日まで。 */
export function seasonRange(kind: 'S' | 'W', year: number): { start: DateString; end: DateString } {
  const start = lastSunday(year, kind === 'S' ? 3 : 10);
  const next = kind === 'S' ? lastSunday(year, 10) : lastSunday(year + 1, 3);
  return { start, end: addDays(next, -1) };
}

/** 新しいシーズン(下書き)を作る。 */
export function createSeason(kind: 'S' | 'W', year: number): Season {
  return {
    key: seasonKey(kind, year),
    kind,
    year,
    ...seasonRange(kind, year),
    status: 'draft',
    submittedAt: null,
  };
}

/** 'S2026'形式のキーを分解する。形式が違えば null。 */
export function parseSeasonKey(key: unknown): { kind: 'S' | 'W'; year: number } | null {
  const match = typeof key === 'string' ? /^([SW])(\d{4})$/.exec(key) : null;
  return match ? { kind: match[1] as 'S' | 'W', year: Number(match[2]) } : null;
}

/** 日付を含むシーズン。冬ダイヤは年をまたぐため、前年の冬にも当たる。 */
export function seasonContaining(date: DateString): { kind: 'S' | 'W'; year: number } {
  const year = Number(date.slice(0, 4));
  for (const candidate of [
    { kind: 'W' as const, year: year - 1 },
    { kind: 'S' as const, year },
    { kind: 'W' as const, year },
  ]) {
    const { start, end } = seasonRange(candidate.kind, candidate.year);
    if (date >= start && date <= end) return candidate;
  }
  // 3月最終日曜より前は前年の冬、それ以外は必ずどれかに含まれるため、ここへは来ない。
  return { kind: 'W', year: year - 1 };
}
