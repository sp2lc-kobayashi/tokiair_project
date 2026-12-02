/**
 * 確認・出力の各レポートが共有する型と、期間内の運航便の取り出し。
 *
 * 各レポートは「ScheduleData と期間 → ReportTable の配列」という純粋な関数にする。
 * 画面の表示と Excel 出力の両方が同じ ReportTable を読むので、画面と Excel がずれない。
 * 新しいレポートを足すには、この形の関数を1つ書いて ui/review/registry.ts に登録する。
 */
import { eachDate } from '../dates.ts';
import { seatsOf } from '../display.ts';
import { flightsOfDayCode, resolveDay } from '../resolve.ts';
import { toMinutes } from '../time.ts';
import type { Aircraft, DateString, DayCode, Flight, ScheduleData } from '../types.ts';

export interface DateRange {
  from: DateString;
  to: DateString;
}

export type ReportCell = string | number;

export interface ReportColumn {
  label: string;
  align?: 'left' | 'right' | 'center';
}

/** 画面にも Excel のシートにもなる、1枚の表。 */
export interface ReportTable {
  title: string;
  note?: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  /** 合計行など。 */
  foot?: ReportCell[][];
}

/** 期間内のある日に運航する、1つの便。 */
export interface OperatedFlight {
  date: DateString;
  flight: Flight;
  dayCode: DayCode;
  aircraft: Aircraft | undefined;
  /** その日のその便の提供座席数。分からなければ null。 */
  seats: number | null;
  /** 機材の座席数(座席ブロックなどを引く前)。分からなければ null。 */
  baseSeats: number | null;
  blockMinutes: number;
}

/**
 * その日のその便の座席数。
 * 【拡張点】座席数の変更(座席ブロックのリクエスト・確認など)を実装するときは、ここだけを差し替える。
 * 今は、機材の型式ごとの座席数(設定画面)だけで決める。
 */
export function seatsFor(data: ScheduleData, flight: Flight, _date: DateString): number | null {
  const aircraft = flight.aircraftId ? data.aircraft.find((a) => a.id === flight.aircraftId) : undefined;
  return seatsOf(aircraft, data.aircraftTypes);
}

/** 期間内の全ての日の、運航する便(日付順、同じ日は出発時刻順)。運航しない日は含まない。 */
export function operatedFlights(data: ScheduleData, range: DateRange): OperatedFlight[] {
  if (range.from > range.to) return [];
  const aircraftById = new Map(data.aircraft.map((a) => [a.id, a]));
  const perCode = new Map<string, Flight[]>();
  const result: OperatedFlight[] = [];
  for (const date of eachDate(range.from, range.to)) {
    const resolution = resolveDay(data, date);
    if (!resolution) continue;
    const { dayCode } = resolution;
    let flights = perCode.get(dayCode.id);
    if (!flights) {
      flights = [...flightsOfDayCode(data, dayCode)].sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep));
      perCode.set(dayCode.id, flights);
    }
    for (const flight of flights)
      result.push({
        date,
        flight,
        dayCode,
        aircraft: flight.aircraftId ? aircraftById.get(flight.aircraftId) : undefined,
        seats: seatsFor(data, flight, date),
        baseSeats: seatsOf(flight.aircraftId ? aircraftById.get(flight.aircraftId) : undefined, data.aircraftTypes),
        blockMinutes: Math.max(0, toMinutes(flight.arr) - toMinutes(flight.dep)),
      });
  }
  return result;
}

export const aircraftLabel = (aircraft: Aircraft | undefined): string =>
  aircraft ? aircraft.shortName || aircraft.registration : '未割り当て';

export const airportLabel = (data: ScheduleData, code: string): string => {
  const name = data.airports.find((a) => a.code === code)?.name;
  return name ? `${code} ${name}` : code;
};

export const monthOf = (date: DateString): string => date.slice(0, 7);

/** 日付の並びを、連続する日をまとめた「10/25〜10/31, 11/3」のような文字にする。 */
export function compressDates(dates: DateString[]): string {
  const sorted = [...new Set(dates)].sort();
  const parts: string[] = [];
  const short = (d: DateString) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  let start = 0;
  for (let i = 1; i <= sorted.length; i++) {
    const consecutive =
      i < sorted.length && Date.parse(sorted[i]) - Date.parse(sorted[i - 1]) === 86_400_000;
    if (consecutive) continue;
    parts.push(start === i - 1 ? short(sorted[start]) : `${short(sorted[start])}〜${short(sorted[i - 1])}`);
    start = i;
  }
  return parts.join(', ');
}
