/**
 * ダイヤデータを変更する操作。画面に依存せず、渡された ScheduleData をその場で書き換える。
 * 規則に反する操作は例外(メッセージは利用者向け)を投げ、データは変更しない。
 */
import { clone } from './clone.ts';
import { eachDate, isValidDate, weekdayOf } from './dates.ts';
import { resolveDay } from './resolve.ts';
import { pruneStaffSets } from './staffSets.ts';
import { createSeason, seasonKey } from './season.ts';
import { TIME_PATTERN } from './time.ts';
import { arrivalTime, parseBlock, toClock, toMinutes } from './time.ts';
import type {
  Aircraft,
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
    settings: { turnMinutes: data.turnSettings.defaultMinutes, constraints: [], aircraftBases: [] },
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
  pruneStaffSets(data);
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
  dayCode.settings.turnMinutes = Math.max(dayCode.settings.turnMinutes, data.turnSettings.minMinutes);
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

export interface FlightMove {
  /** 出発・到着をずらす分数(ブロックタイムは保つ)。 */
  minutes?: number;
  /** すべての便をこの機材にする(null は未割り当て)。 */
  aircraftId?: Id | null;
  /** 各便を、機材の並び(最後は未割り当て)の中で、この行数だけ上下に移す。 */
  aircraftStep?: number;
}

/** 複数の便をまとめて動かす。1便でも動かせなければ例外を投げ、どの便も変更しない。 */
export function moveFlights(data: ScheduleData, flightIds: Id[], move: FlightMove): void {
  const rows: (Id | null)[] = [...data.aircraft.map((a) => a.id), null];
  const changes = flightIds.map((id) => {
    const flight = find(data.flights, id, '便');
    const dep = toMinutes(flight.dep) + (move.minutes ?? 0);
    const arr = toMinutes(flight.arr) + (move.minutes ?? 0);
    if (dep < 0 || arr >= 1440) throw new Error('すべての便が同日内に収まる時刻にしてください。');
    let aircraftId = move.aircraftId === undefined ? flight.aircraftId : move.aircraftId;
    if (move.aircraftStep) {
      const index = rows.indexOf(aircraftId ?? null) + move.aircraftStep;
      if (index < 0 || index >= rows.length)
        throw new Error('選択したすべての便を移動できる機材の行がありません。');
      aircraftId = rows[index];
    }
    const next = { ...flight, dep: toClock(dep), arr: toClock(arr), aircraftId };
    validateFlight(data, next);
    return { flight, next };
  });
  for (const { flight, next } of changes) Object.assign(flight, next);
}

/**
 * 便名を変更する。便名が「設定 → 便名登録」に登録されていれば、その路線・ブロックタイム・バー色を自動で反映する
 * (出発時刻は変えず、到着時刻をブロックタイムから求める)。登録がなければ便名だけを変える。
 * 反映した場合は true。どれかが規則に反すれば例外を投げ、便は変更しない。
 */
export function renameFlight(data: ScheduleData, flightId: Id, flightNumber: string): boolean {
  const name = flightNumber.normalize('NFKC').trim().toUpperCase();
  const preset = data.flightDefaults.find((d) => d.flightNumber === name);
  if (!preset) {
    updateFlight(data, flightId, { flightNumber: name });
    return false;
  }
  const flight = find(data.flights, flightId, '便');
  updateFlight(data, flightId, {
    flightNumber: name,
    from: preset.from,
    to: preset.to,
    arr: arrivalTime(flight.dep, preset.blockMinutes),
    color: preset.color,
    colorManual: false,
  });
  return true;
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
  pruneStaffSets(data);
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

// ---- 設定: 空港・便名の既定値・機材・型式の座席数 ----

/** 空港を登録する。同じコードがあれば名称を更新する。 */
export function saveAirport(data: ScheduleData, codeInput: string, nameInput: string): { code: string; name: string } {
  const code = codeInput.trim().toUpperCase();
  const name = nameInput.trim();
  if (!/^[A-Z]{3}$/.test(code) || !name || name.length > 60)
    throw new Error('空港コードは英字3文字、空港名は1〜60文字で入力してください。');
  const existing = data.airports.find((a) => a.code === code);
  if (existing) existing.name = name;
  else data.airports.push({ code, name });
  return { code, name };
}

export interface FlightDefaultInput {
  /** 数字1〜6桁(BVは付けない)。 */
  number: string;
  from: string;
  to: string;
  /** '1+20'形式。 */
  block: string;
  color: string;
}

/** 便名の既定値を登録する。同じ便名があれば更新する。 */
export function saveFlightDefault(data: ScheduleData, input: FlightDefaultInput): string {
  const number = input.number.normalize('NFKC').trim();
  if (!/^\d{1,6}$/.test(number)) throw new Error('便名は数字1〜6桁で入力してください。');
  const known = (code: string) => data.airports.some((a) => a.code === code);
  if (!known(input.from) || !known(input.to) || input.from === input.to)
    throw new Error('出発・到着空港を確認してください。');
  if (!/^#[0-9a-f]{6}$/i.test(input.color)) throw new Error('バー色を選んでください。');
  const flightNumber = `BV${number}`;
  const entry = { flightNumber, from: input.from, to: input.to, blockMinutes: parseBlock(input.block), color: input.color };
  const index = data.flightDefaults.findIndex((d) => d.flightNumber === flightNumber);
  if (index >= 0) data.flightDefaults[index] = entry;
  else data.flightDefaults.push(entry);
  return flightNumber;
}

export function deleteFlightDefault(data: ScheduleData, flightNumber: string): void {
  data.flightDefaults = data.flightDefaults.filter((d) => d.flightNumber !== flightNumber);
}

function validateAircraft(data: ScheduleData, a: Aircraft): void {
  if (!a.registration.trim() || a.registration.length > 40) throw new Error('機材名を入力してください(40文字まで)。');
  if (data.aircraft.some((x) => x.id !== a.id && x.registration.toLowerCase() === a.registration.toLowerCase()))
    throw new Error(`機材名「${a.registration}」は既にあります。`);
  if (a.serviceStart && !isValidDate(a.serviceStart)) throw new Error('稼働開始日を確認してください。');
}

export function addAircraft(data: ScheduleData, input: Pick<Aircraft, 'registration' | 'type'>, newId: NewId): Aircraft {
  const aircraft: Aircraft = { id: newId(), registration: input.registration.trim(), type: input.type, shortName: '', serviceStart: '' };
  validateAircraft(data, aircraft);
  data.aircraft.push(aircraft);
  return aircraft;
}

export function updateAircraft(data: ScheduleData, id: Id, patch: Partial<Omit<Aircraft, 'id'>>): void {
  const aircraft = find(data.aircraft, id, '機材');
  const next = { ...aircraft, ...patch };
  if (patch.registration !== undefined) next.registration = patch.registration.trim();
  validateAircraft(data, next);
  Object.assign(aircraft, next);
}

/** 機材を削除する。その機材の便は未割り当てになる。イベントがある機材は、先にイベントを消してもらう。 */
export function deleteAircraft(data: ScheduleData, id: Id): number {
  const aircraft = find(data.aircraft, id, '機材');
  if (data.events.some((e) => e.aircraftId === id))
    throw new Error(`${aircraft.registration} にはイベントがあります。先にイベントを削除してください。`);
  let unassigned = 0;
  for (const f of data.flights)
    if (f.aircraftId === id) {
      f.aircraftId = null;
      unassigned++;
    }
  for (const code of data.dayCodes)
    code.settings.aircraftBases = code.settings.aircraftBases.filter((b) => b.aircraftId !== id);
  data.aircraft = data.aircraft.filter((a) => a.id !== id);
  pruneStaffSets(data);
  return unassigned;
}

/** 型式ごとの座席数を設定する。 */
export function setAircraftTypeSeats(data: ScheduleData, type: string, seats: number): void {
  if (!Number.isInteger(seats) || seats < 1 || seats > 100) throw new Error('座席数は1〜100の整数で指定してください。');
  const entry = data.aircraftTypes.find((t) => t.type === type);
  if (entry) entry.seats = seats;
  else data.aircraftTypes.push({ type, seats });
}

// ---- 折り返し時間 ----

const validTurn = (minutes: number) => Number.isInteger(minutes) && minutes >= 0 && minutes <= 240;

/** 最短の折り返し時間と、新しいダイヤコードの初期値を設定する。初期値は最短以上にする。 */
export function setTurnSettings(data: ScheduleData, minMinutes: number, defaultMinutes: number): void {
  if (!validTurn(minMinutes) || !validTurn(defaultMinutes)) throw new Error('折り返し時間は0〜240分の整数で設定してください。');
  if (defaultMinutes < minMinutes) throw new Error(`新しいダイヤコードの折り返し時間は、最短(${minMinutes}分)以上にしてください。`);
  data.turnSettings = { minMinutes, defaultMinutes };
}

/** ダイヤコードの折り返し時間を設定する。最短未満にはできない。 */
export function setDayCodeTurn(data: ScheduleData, id: Id, minutes: number): void {
  if (!validTurn(minutes)) throw new Error('折り返し時間は0〜240分の整数で入力してください。');
  if (minutes < data.turnSettings.minMinutes)
    throw new Error(`折り返し時間は、最短(${data.turnSettings.minMinutes}分)以上にしてください。最短は設定画面で変更できます。`);
  find(data.dayCodes, id, 'ダイヤコード').settings.turnMinutes = minutes;
}

// ---- 空港の登録(日本の空港一覧から) ----

/** 空港を登録済みにする。名称は一覧の表示名(利用者が付けたもの)。コードは一覧の空港コード。 */
export function registerAirport(data: ScheduleData, code: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 60) throw new Error('表示名は1〜60文字で入力してください。');
  const existing = data.airports.find((a) => a.code === code);
  if (existing) existing.name = trimmed;
  else data.airports.push({ code, name: trimmed });
}

/** 登録を外す。便・便名の既定値・運用制約で使っている空港は外せない。 */
export function unregisterAirport(data: ScheduleData, code: string): void {
  const used =
    data.flights.filter((f) => f.from === code || f.to === code).length +
    data.flightDefaults.filter((d) => d.from === code || d.to === code).length +
    data.dayCodes.filter((c) => c.settings.constraints.some((x) => x.airport === code)).length;
  if (used) throw new Error('この空港は便・便名登録・運用制約で使われているため、登録を外せません。');
  if (data.airports.length <= 2) throw new Error('空港は2つ以上残してください。');
  data.airports = data.airports.filter((a) => a.code !== code);
}
