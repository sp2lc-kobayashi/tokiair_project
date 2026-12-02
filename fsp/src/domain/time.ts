import type { TimeString } from './types.ts';

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 'HH:MM'を0時からの分に。 */
export const toMinutes = (time: TimeString): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** 0時からの分を'HH:MM'に。 */
export const toClock = (minutes: number): TimeString =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** ブロックタイム(分)を'1+20'の形に。 */
export const formatBlock = (minutes: number): string =>
  Number.isInteger(minutes) && minutes >= 0
    ? `${Math.floor(minutes / 60)}+${String(minutes % 60).padStart(2, '0')}`
    : '';

/** '1+20'形式のブロックタイムを分に。正しくなければ例外。 */
export function parseBlock(value: string): number {
  const match = value.normalize('NFKC').trim().match(/^(\d{1,2})\s*\+\s*([0-5]\d)$/);
  if (!match) throw new Error('ブロックタイムは1+20のように時間＋分で入力してください。');
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (minutes < 1 || minutes > 1439)
    throw new Error('ブロックタイムは0+01〜23+59で入力してください。');
  return minutes;
}

/** 出発時刻とブロックタイムから到着時刻を求める。同日内に収まらなければ例外。 */
export function arrivalTime(dep: TimeString, blockMinutes: number): TimeString {
  const end = toMinutes(dep) + blockMinutes;
  if (end >= 1440) throw new Error('翌日到着になります。同日内の便を入力してください。');
  return toClock(end);
}
