import { weekdayOf } from './dates.ts';
import type { DateString, DayCode, Flight, Id, ScheduleData, WeekRule } from './types.ts';

/** その日にどのダイヤコードで運航するか、およびその決まり方。 */
export interface DayResolution {
  dayCode: DayCode;
  /** calendar: カレンダーで指定した日 / weekRule: 週ダイヤに従う日 */
  source: 'calendar' | 'weekRule';
}

const ruleCovers = (rule: WeekRule, date: DateString): boolean =>
  date >= rule.start && date <= rule.end && rule.weekdays.includes(weekdayOf(date));

/**
 * 日付のダイヤコードを決める。カレンダーの指定を優先し、白紙の日は週ダイヤに従う。
 * どちらにも当たらない日(運航しない日)は null。
 */
export function resolveDay(data: ScheduleData, date: DateString): DayResolution | null {
  const byId = (id: Id) => data.dayCodes.find((dayCode) => dayCode.id === id);
  const entry = data.calendar.find((item) => item.date === date);
  if (entry) {
    const dayCode = byId(entry.dayCodeId);
    if (dayCode) return { dayCode, source: 'calendar' };
  }
  const rule = data.weekRules.find((item) => ruleCovers(item, date));
  const dayCode = rule && byId(rule.dayCodeId);
  return dayCode ? { dayCode, source: 'weekRule' } : null;
}

/** ダイヤコードに属する便を、並び順どおりに返す。 */
export function flightsOfDayCode(data: ScheduleData, dayCode: DayCode): Flight[] {
  const byId = new Map(data.flights.map((flight) => [flight.id, flight]));
  return dayCode.flightIds.flatMap((id) => byId.get(id) ?? []);
}

/** その日に運航する便。運航しない日は空。 */
export function flightsOnDate(data: ScheduleData, date: DateString): Flight[] {
  const resolution = resolveDay(data, date);
  return resolution ? flightsOfDayCode(data, resolution.dayCode) : [];
}

/**
 * 便が属しているダイヤコード。便の時刻を変えると、ここに挙がる全てのダイヤコードに影響するため、
 * 編集画面で利用者に知らせるのに使う。
 */
export function dayCodesContainingFlight(data: ScheduleData, flightId: Id): DayCode[] {
  return data.dayCodes.filter((dayCode) => dayCode.flightIds.includes(flightId));
}
