/**
 * ダイヤデータを変更する操作。画面に依存せず、渡された ScheduleData をその場で書き換える。
 * 規則に反する操作は例外(メッセージは利用者向け)を投げ、データは変更しない。
 */
import { clone } from './clone.ts';
import { eachDate, isValidDate, weekdayOf } from './dates.ts';
import { resolveDay } from './resolve.ts';
import { createSeason, seasonKey } from './season.ts';
import { TIME_PATTERN } from './time.ts';
import type {
  DateString,
  DayCode,
  FleetEvent,
  Flight,
  Id,
  ScheduleData,
  Season,
  Weekday,
  WeekRule,
} from './types.ts';

export type NewId = () => Id;

function find<T extends { id: Id }>(list: T[], id: Id, label: string): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Error(`${label}が見つかりません。`);
  return item;
}

export const seasonOf = (data: ScheduleData, key: string): Season =>
  data.seasons.find((s) => s.key === key) ??
  (() => {
    throw new Error('シーズンが見つかりません。');
  })();

/** シーズンが無ければ作る。 */
export function ensureSeason(data: ScheduleData, kind: 'S' | 'W', year: number): Season {
  const key = seasonKey(kind, year);
  let season = data.seasons.find((s) => s.key === key);
  if (!season) {
    season = createSeason(kind, year);
    data.seasons.push(season);
    data.seasons.sort((a, b) => a.start.localeCompare(b.start));
  }
  return season;
}

// ---- ダイヤコード ----

function normalizeCode(data: ScheduleData, seasonKeyValue: string, code: string, exceptId?: Id) {
  const value = code.normalize('NFKC').trim();
  if (!value || value.length > 20) throw new Error('ダイヤコードは1〜20文字で入力してください。');
  if (
    data.dayCodes.some((d) => d.seasonKey === seasonKeyValue && d.code === value && d.id !== exceptId)
  )
    throw new Error(`このシーズンには、すでに「${value}」があります。`);
  return value;
}

export function createDayCode(
  data: ScheduleData,
  seasonKeyValue: string,
  code: string,
  newId: NewId
): DayCode {
  seasonOf(data, seasonKeyValue);
  const dayCode: DayCode = {
    id: newId(),
    seasonKey: seasonKeyValue,
    code: normalizeCode(data, seasonKeyValue, code),
    flightIds: [],
    settings: { turnMinutes: 30, constraints: [], aircraftBases: [] },
  };
  data.dayCodes.push(dayCode);
  return dayCode;
}

export function renameDayCode(data: ScheduleData, id: Id, code: string): void {
  const dayCode = find(data.dayCodes, id, 'ダイヤコード');
  dayCode.code = normalizeCode(data, dayCode.seasonKey, code, id);
}

/** どのダイヤコードにも載っていない便を消す。 */
function removeOrphanFlights(data: ScheduleData): void {
  const used = new Set(data.dayCodes.flatMap((d) => d.flightIds));
  data.flights = data.flights.filter((f) => used.has(f.id));
}

/** ダイヤコードを削除する。週ダイヤ・カレンダーの指定も外れる。 */
export function deleteDayCode(data: ScheduleData, id: Id): void {
  find(data.dayCodes, id, 'ダイヤコード');
  data.dayCodes = data.dayCodes.filter((d) => d.id !== id);
  data.weekRules = data.weekRules.filter((r) => r.dayCodeId !== id);
  data.calendar = data.calendar.filter((c) => c.dayCodeId !== id);
  removeOrphanFlights(data);
}

const cloneFlight = (flight: Flight, newId: NewId): Flight => ({
  ...clone(flight),
  id: newId(),
});

/**
 * ダイヤコードを複製する。
 * share: 便を共有する(便の変更は元のコードにも反映される)。copy: 便を新しい id で複製する。
 * targetSeasonKey を指定すると、別のシーズンへ複製する(その場合は必ず便を複製する)。
 */
export function duplicateDayCode(
  data: ScheduleData,
  sourceId: Id,
  code: string,
  mode: 'share' | 'copy',
  newId: NewId,
  targetSeasonKey?: string
): DayCode {
  const source = find(data.dayCodes, sourceId, 'ダイヤコード');
  const seasonKeyValue = targetSeasonKey ?? source.seasonKey;
  seasonOf(data, seasonKeyValue);
  const share = mode === 'share' && seasonKeyValue === source.seasonKey;
  const name = normalizeCode(data, seasonKeyValue, code);
  let flightIds = [...source.flightIds];
  if (!share) {
    const byId = new Map(data.flights.map((f) => [f.id, f]));
    flightIds = source.flightIds.flatMap((id) => {
      const original = byId.get(id);
      if (!original) return [];
      const copy = cloneFlight(original, newId);
      data.flights.push(copy);
      return [copy.id];
    });
  }
  const dayCode: DayCode = {
    id: newId(),
    seasonKey: seasonKeyValue,
    code: name,
    flightIds,
    settings: clone(source.settings),
  };
  data.dayCodes.push(dayCode);
  return dayCode;
}

// ---- 便 ----

export interface FlightInput {
  flightNumber: string;
  from: string;
  to: string;
  dep: string;
  arr: string;
  aircraftId: Id | null;
  kind: Flight['kind'];
  color?: string | null;
}

function validateFlight(data: ScheduleData, f: Omit<Flight, 'id'>): void {
  if (!f.flightNumber.trim() || f.flightNumber.length > 24)
    throw new Error('便名は1〜24文字で入力してください。');
  for (const code of [f.from, f.to])
    if (!data.airports.some((a) => a.code === code)) throw new Error(`空港${code}は未登録です。`);
  if (!TIME_PATTERN.test(f.dep) || !TIME_PATTERN.test(f.arr))
    throw new Error('時刻はHH:MMで入力してください。');
  if (f.aircraftId && !data.aircraft.some((a) => a.id === f.aircraftId))
    throw new Error('機材が見つかりません。');
  if (f.color !== null && !/^#[0-9a-fA-F]{6}$/.test(f.color))
    throw new Error('色の形式が正しくありません。');
}

/** 便を作り、ダイヤコードへ加える。alsoDayCodeIds のコードにも同じ便を載せる。 */
export function addFlight(
  data: ScheduleData,
  dayCodeId: Id,
  input: FlightInput,
  newId: NewId,
  alsoDayCodeIds: Id[] = []
): Flight {
  const targets = [dayCodeId, ...alsoDayCodeIds].map((id) => find(data.dayCodes, id, 'ダイヤコード'));
  const flight: Flight = {
    id: newId(),
    ...input,
    flightNumber: input.flightNumber.normalize('NFKC').trim().toUpperCase(),
    color: input.color ?? null,
    colorManual: !!input.color,
  };
  validateFlight(data, flight);
  data.flights.push(flight);
  for (const target of targets) if (!target.flightIds.includes(flight.id)) target.flightIds.push(flight.id);
  return flight;
}

/** 便を変更する。この便を載せている全てのダイヤコードに反映される。 */
export function updateFlight(data: ScheduleData, flightId: Id, patch: Partial<Omit<Flight, 'id'>>): void {
  const flight = find(data.flights, flightId, '便');
  const next = { ...flight, ...patch };
  if (patch.flightNumber !== undefined)
    next.flightNumber = patch.flightNumber.normalize('NFKC').trim().toUpperCase();
  validateFlight(data, next);
  Object.assign(flight, next);
}

/** 既存の便を、ダイヤコードにも載せる(便を共有する)。 */
export function attachFlight(data: ScheduleData, dayCodeId: Id, flightId: Id): void {
  const dayCode = find(data.dayCodes, dayCodeId, 'ダイヤコード');
  find(data.flights, flightId, '便');
  if (!dayCode.flightIds.includes(flightId)) dayCode.flightIds.push(flightId);
}

/** 便をダイヤコードから外す。どのコードにも載らなくなった便は削除する。 */
export function detachFlight(data: ScheduleData, dayCodeId: Id, flightId: Id): void {
  const dayCode = find(data.dayCodes, dayCodeId, 'ダイヤコード');
  dayCode.flightIds = dayCode.flightIds.filter((id) => id !== flightId);
  removeOrphanFlights(data);
}

// ---- 週ダイヤ・カレンダー ----

function validateRule(data: ScheduleData, rule: Omit<WeekRule, 'id'>): void {
  const season = seasonOf(data, rule.seasonKey);
  const dayCode = find(data.dayCodes, rule.dayCodeId, 'ダイヤコード');
  if (dayCode.seasonKey !== rule.seasonKey)
    throw new Error('別のシーズンのダイヤコードは配置できません。');
  if (!isValidDate(rule.start) || !isValidDate(rule.end) || rule.start > rule.end)
    throw new Error('期間を正しく入力してください。');
  if (rule.start < season.start || rule.end > season.end)
    throw new Error(`期間はシーズン内（${season.start}〜${season.end}）にしてください。`);
  if (!rule.weekdays.length) throw new Error('曜日を1つ以上選んでください。');
}

export function addWeekRule(data: ScheduleData, input: Omit<WeekRule, 'id'>, newId: NewId): WeekRule {
  const rule: WeekRule = { ...input, weekdays: sortWeekdays(input.weekdays), id: newId() };
  validateRule(data, rule);
  data.weekRules.push(rule);
  return rule;
}

export function updateWeekRule(data: ScheduleData, id: Id, patch: Partial<Omit<WeekRule, 'id'>>): void {
  const rule = find(data.weekRules, id, '週ダイヤ');
  const next = { ...rule, ...patch };
  next.weekdays = sortWeekdays(next.weekdays);
  validateRule(data, next);
  Object.assign(rule, next);
}

export function deleteWeekRule(data: ScheduleData, id: Id): void {
  data.weekRules = data.weekRules.filter((r) => r.id !== id);
}

/**
 * 同じシーズンの週ダイヤの中で、優先順位を1つ上げる(direction=-1)/下げる(direction=1)。
 * 重なる日は上の行が優先されるので、並びの入れ替えがそのまま優先順位の変更になる。
 */
export function moveWeekRule(data: ScheduleData, id: Id, direction: -1 | 1): void {
  const rule = find(data.weekRules, id, '週ダイヤ');
  const siblings = data.weekRules.filter((r) => r.seasonKey === rule.seasonKey);
  const target = siblings[siblings.indexOf(rule) + direction];
  if (!target) return;
  const a = data.weekRules.indexOf(rule);
  const b = data.weekRules.indexOf(target);
  [data.weekRules[a], data.weekRules[b]] = [data.weekRules[b], data.weekRules[a]];
}

/** 日曜始まりの並び(カレンダーと同じ)にそろえる。 */
const sortWeekdays = (days: Weekday[]): Weekday[] => [...new Set(days)].sort((a, b) => a - b);

/** その日の運航を、指定したダイヤコードにする。null なら指定を外して週ダイヤに従わせる。 */
export function setCalendarEntry(data: ScheduleData, date: DateString, dayCodeId: Id | null): void {
  if (!isValidDate(date)) throw new Error('日付が正しくありません。');
  data.calendar = data.calendar.filter((c) => c.date !== date);
  if (dayCodeId) {
    const dayCode = find(data.dayCodes, dayCodeId, 'ダイヤコード');
    const season = seasonOf(data, dayCode.seasonKey);
    if (date < season.start || date > season.end)
      throw new Error('別のシーズンのダイヤコードは指定できません。');
    data.calendar.push({ date, dayCodeId });
    data.calendar.sort((a, b) => a.date.localeCompare(b.date));
  }
}

/** その日のダイヤコードを複製し(share/copy)、その日だけ新しいコードで運航させる。 */
export function isolateDay(
  data: ScheduleData,
  date: DateString,
  code: string,
  mode: 'share' | 'copy',
  newId: NewId
): DayCode {
  const current = resolveDay(data, date);
  if (!current) throw new Error('この日は運航するダイヤコードがありません。');
  const dayCode = duplicateDayCode(data, current.dayCode.id, code, mode, newId);
  setCalendarEntry(data, date, dayCode.id);
  return dayCode;
}

/** ダイヤコードで運航する日(シーズン内)。 */
export function datesUsingDayCode(data: ScheduleData, dayCodeId: Id): DateString[] {
  const dayCode = find(data.dayCodes, dayCodeId, 'ダイヤコード');
  const season = seasonOf(data, dayCode.seasonKey);
  return eachDate(season.start, season.end).filter(
    (date) => resolveDay(data, date)?.dayCode.id === dayCodeId
  );
}

/** 週ダイヤどうしで、同じ日に重なるものの組。先に登録したものが優先される。 */
export function overlappingRules(data: ScheduleData, seasonKeyValue: string): Array<[WeekRule, WeekRule]> {
  const rules = data.weekRules.filter((r) => r.seasonKey === seasonKeyValue);
  const pairs: Array<[WeekRule, WeekRule]> = [];
  for (let i = 0; i < rules.length; i++)
    for (let j = i + 1; j < rules.length; j++) {
      const a = rules[i];
      const b = rules[j];
      const start = a.start > b.start ? a.start : b.start;
      const end = a.end < b.end ? a.end : b.end;
      if (start > end) continue;
      const shared = a.weekdays.filter((w) => b.weekdays.includes(w));
      if (shared.length && eachDate(start, end).some((d) => shared.includes(weekdayOf(d))))
        pairs.push([a, b]);
    }
  return pairs;
}

// ---- 機材イベント ----

function validateEvent(data: ScheduleData, e: Omit<FleetEvent, 'id'>): void {
  if (!e.title.trim() || e.title.length > 80) throw new Error('イベント名は1〜80文字で入力してください。');
  if (!data.aircraft.some((a) => a.id === e.aircraftId)) throw new Error('機材を選んでください。');
  if (!isValidDate(e.start) || !isValidDate(e.end) || e.start > e.end)
    throw new Error('期間を正しく入力してください。');
}

export function addEvent(data: ScheduleData, input: Omit<FleetEvent, 'id'>, newId: NewId): FleetEvent {
  const event: FleetEvent = { ...input, title: input.title.trim(), id: newId() };
  validateEvent(data, event);
  data.events.push(event);
  return event;
}

export function updateEvent(data: ScheduleData, id: Id, patch: Partial<Omit<FleetEvent, 'id'>>): void {
  const event = find(data.events, id, 'イベント');
  const next = { ...event, ...patch };
  validateEvent(data, next);
  Object.assign(event, next);
}

export function deleteEvent(data: ScheduleData, id: Id): void {
  data.events = data.events.filter((e) => e.id !== id);
}

// ---- バックアップからの復元 ----

/** 全データを、バックアップの内容に置き換える。 */
export function replaceAllData(data: ScheduleData, next: ScheduleData): void {
  for (const key of Object.keys(next) as Array<keyof ScheduleData>) (data[key] as unknown) = next[key];
}
