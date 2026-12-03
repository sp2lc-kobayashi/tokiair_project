/**
 * シーズンのカレンダーに表示する、日ごとの情報と、月・シーズンの集計を計算する。
 * 課題チェックと便の集計は「ダイヤコード × その日に有効な機材イベント」が同じなら結果も同じなので、使い回す。
 */
import { checkDay } from './checks.ts';
import type { Issue } from './checks.ts';
import { eachDate, weekdayOf } from './dates.ts';
import { seatsOf } from './display.ts';
import { holidayName } from './holidays.ts';
import { flightsOfDayCode, resolveDay } from './resolve.ts';
import type { DayResolution } from './resolve.ts';
import { toMinutes } from './time.ts';
import type { DateString, FleetEvent, Flight, ScheduleData, Season, Weekday } from './types.ts';

export interface DayTotals {
  flights: number;
  regular: number;
  charter: number;
  /** ブロックタイムの合計(分)。 */
  block: number;
  /** 提供座席数の合計と、座席数が分からない便の数。 */
  seats: number;
  seatsUnknown: number;
}

export interface CalendarDay {
  date: DateString;
  weekday: Weekday;
  holiday: string;
  resolution: DayResolution | null;
  /** その日のダイヤコードのチャーター便。 */
  charters: Flight[];
  /** その日にかかる機材イベント。 */
  events: FleetEvent[];
  issues: Issue[];
  totals: DayTotals;
}

export interface SeasonTotals extends DayTotals {
  issues: number;
  byMonth: Map<string, DayTotals>;
}

const emptyTotals = (): DayTotals => ({ flights: 0, regular: 0, charter: 0, block: 0, seats: 0, seatsUnknown: 0 });

function addTotals(target: DayTotals, source: DayTotals): void {
  target.flights += source.flights;
  target.regular += source.regular;
  target.charter += source.charter;
  target.block += source.block;
  target.seats += source.seats;
  target.seatsUnknown += source.seatsUnknown;
}

export function seasonCalendar(data: ScheduleData, season: Season): CalendarDay[] {
  const cache = new Map<string, { issues: Issue[]; totals: DayTotals; charters: Flight[] }>();
  const aircraftById = new Map(data.aircraft.map((a) => [a.id, a]));

  // 機材ごとの「直近に運航した日の最終便」。運航のない日をはさんでも引き継ぐ(中部で1日泊まる運行など)。
  // シーズンの初日は、前のシーズンのダイヤを見ないので空から始める。
  const lastFlightOf = new Map<string, Flight>();

  return eachDate(season.start, season.end).map((date) => {
    const resolution = resolveDay(data, date);
    const previousFlights = [...lastFlightOf.values()];
    const previousKey = previousFlights.map((f) => `${f.aircraftId}:${f.id}`).sort().join(',');
    if (resolution) {
      const lastOfDay = new Map<string, Flight>();
      for (const f of flightsOfDayCode(data, resolution.dayCode)) {
        if (!f.aircraftId) continue;
        const last = lastOfDay.get(f.aircraftId);
        if (!last || toMinutes(f.dep) >= toMinutes(last.dep)) lastOfDay.set(f.aircraftId, f);
      }
      for (const [id, f] of lastOfDay) lastFlightOf.set(id, f);
    }
    const events = data.events.filter((e) => e.start <= date && date <= e.end);
    let issues: Issue[] = [];
    let totals = emptyTotals();
    let charters: Flight[] = [];
    if (resolution) {
      const { dayCode } = resolution;
      const blocking = events.filter((e) => e.blocksAircraft);
      const key = `${dayCode.id}|${previousKey}|${blocking.map((e) => e.id).join(',')}`;
      let entry = cache.get(key);
      if (!entry) {
        const flights = flightsOfDayCode(data, dayCode);
        const dayTotals = emptyTotals();
        for (const f of flights) {
          dayTotals.flights++;
          if (f.kind === 'charter') dayTotals.charter++;
          else dayTotals.regular++;
          dayTotals.block += Math.max(0, toMinutes(f.arr) - toMinutes(f.dep));
          const seats = seatsOf(f.aircraftId ? aircraftById.get(f.aircraftId) : undefined, data.aircraftTypes);
          if (seats === null) dayTotals.seatsUnknown++;
          else dayTotals.seats += seats;
        }
        entry = {
          issues: checkDay(flights, dayCode, date, { airports: data.airports, aircraft: data.aircraft, events: blocking, minTurnMinutes: data.turnSettings.minMinutes, previousDayFlights: previousFlights }),
          totals: dayTotals,
          charters: flights.filter((f) => f.kind === 'charter'),
        };
        cache.set(key, entry);
      }
      ({ issues, totals, charters } = entry);
    }
    return { date, weekday: weekdayOf(date), holiday: holidayName(date), resolution, charters, events, issues, totals };
  });
}

/** カレンダーの日ごとの情報から、シーズン全体と月ごとの集計を求める。 */
export function seasonTotals(days: CalendarDay[]): SeasonTotals {
  const total: SeasonTotals = { ...emptyTotals(), issues: 0, byMonth: new Map() };
  for (const day of days) {
    addTotals(total, day.totals);
    total.issues += day.issues.length;
    const month = day.date.slice(0, 7);
    let monthTotals = total.byMonth.get(month);
    if (!monthTotals) total.byMonth.set(month, (monthTotals = emptyTotals()));
    addTotals(monthTotals, day.totals);
  }
  return total;
}
