import type { DateString, Weekday } from './types.ts';

const DAY_MS = 86_400_000;

const toTime = (date: DateString): number => Date.parse(`${date}T00:00:00Z`);
const fromTime = (time: number): DateString => new Date(time).toISOString().slice(0, 10);

/** 'YYYY-MM-DD'として正しい実在の日付か。 */
export function isValidDate(value: unknown): value is DateString {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(toTime(value)) &&
    fromTime(toTime(value)) === value
  );
}

export const addDays = (date: DateString, days: number): DateString =>
  fromTime(toTime(date) + days * DAY_MS);

export const weekdayOf = (date: DateString): Weekday =>
  new Date(toTime(date)).getUTCDay() as Weekday;

/** start〜end(両端を含む)の全ての日付。 */
export function eachDate(start: DateString, end: DateString): DateString[] {
  const dates: DateString[] = [];
  for (let time = toTime(start); time <= toTime(end); time += DAY_MS) dates.push(fromTime(time));
  return dates;
}
