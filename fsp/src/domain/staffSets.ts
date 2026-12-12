/**
 * 乗員セットと、運航管理者・整備士の勤務枠の規則と操作。画面にも保存先にも依存しない。
 *
 * - 乗員セット: ダイヤコードの便を、1組の乗員が続けて担当する便のまとまりに分ける。
 *   勤務時間は「最初の出発〜最後の到着」に、前後の準備・片付けの時間(CREW_DUTY_EXTRA_MINUTES)を足したもの。
 * - 勤務枠(運航管理者セット・整備士セット): ダイヤコードの運航時間(便が飛んでいる時間)を、勤務枠でカバーする。
 *   カバーされていない時間を「未カバー」として示し、自動配置は未カバーの最初の時刻から既定の勤務時間で枠を足していく。
 *
 * どちらもダイヤコードごとに持つ。ダイヤコード・便・機材が消えたときは pruneStaffSets で参照を整理する。
 */
import { toMinutes } from './time.ts';
import type { CrewSet, Flight, Id, ScheduleData, StaffMemos, StaffRole, StaffShift } from './types.ts';

type NewId = () => Id;

/** 乗員の勤務時間に足す、最初の便の前と最後の便の後の時間(分)。 */
export const CREW_DUTY_EXTRA_MINUTES = 90;
/** 勤務枠の既定の長さ(11時間)。 */
export const STAFF_DEFAULT_DURATION = 660;
/** 1日の分。勤務枠の終了はこれを超えない。 */
const DAY = 1440;

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  dispatch: '運航管理者',
  mechanic: '整備士',
};

function findDayCode(data: ScheduleData, dayCodeId: Id) {
  const dayCode = data.dayCodes.find((d) => d.id === dayCodeId);
  if (!dayCode) throw new Error('ダイヤコードが見つかりません。');
  return dayCode;
}

function findItem<T extends { id: Id }>(list: T[], id: Id, label: string): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Error(`${label}が見つかりません。`);
  return item;
}

// ---- 乗員セット ----

export const crewSetsOf = (data: ScheduleData, dayCodeId: Id): CrewSet[] =>
  data.crewSets.filter((s) => s.dayCodeId === dayCodeId);

export function addCrewSet(data: ScheduleData, dayCodeId: Id, newId: NewId): CrewSet {
  findDayCode(data, dayCodeId);
  const set: CrewSet = { id: newId(), dayCodeId, flightIds: [] };
  data.crewSets.push(set);
  return set;
}

export function deleteCrewSet(data: ScheduleData, id: Id): void {
  findItem(data.crewSets, id, '乗員セット');
  data.crewSets = data.crewSets.filter((s) => s.id !== id);
}

/**
 * 便をセットに入れる。既にそのセットにあれば外す。
 * 別のセットに入っている便は、先にそのセットから外す必要がある(取り違えを防ぐため、黙って移さない)。
 * 戻り値は、操作後にその便がセットに入っているか。
 */
export function toggleCrewFlight(data: ScheduleData, setId: Id, flightId: Id): boolean {
  const set = findItem(data.crewSets, setId, '乗員セット');
  const dayCode = findDayCode(data, set.dayCodeId);
  if (!dayCode.flightIds.includes(flightId)) throw new Error('このダイヤコードの便ではありません。');
  if (set.flightIds.includes(flightId)) {
    set.flightIds = set.flightIds.filter((id) => id !== flightId);
    return false;
  }
  const sets = crewSetsOf(data, set.dayCodeId);
  const other = sets.findIndex((s) => s.id !== set.id && s.flightIds.includes(flightId));
  if (other >= 0) throw new Error(`この便はセット${other + 1}に割り当て済みです。そのセットから外してから選んでください。`);
  set.flightIds.push(flightId);
  return true;
}

/** セットの番号(1から)。 */
export const crewSetNumber = (data: ScheduleData, dayCodeId: Id, setId: Id): number =>
  crewSetsOf(data, dayCodeId).findIndex((s) => s.id === setId) + 1;

export interface CrewConnection {
  from: Flight;
  to: Flight;
  /** 前の便の到着から次の便の出発までの分。負なら重なっている。 */
  gap: number;
}

export interface CrewSetSummary {
  /** 出発時刻の順。 */
  flights: Flight[];
  /** 勤務時間(分)。便が無ければ null。 */
  dutyMinutes: number | null;
  connections: CrewConnection[];
}

/** セットの便・勤務時間・便間の時間。flights はそのダイヤコードの便(セットに無い便は無視する)。 */
export function crewSetSummary(set: CrewSet, flights: Flight[]): CrewSetSummary {
  const byId = new Map(flights.map((f) => [f.id, f]));
  const ordered = set.flightIds
    .map((id) => byId.get(id))
    .filter((f): f is Flight => !!f)
    .sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep) || a.flightNumber.localeCompare(b.flightNumber));
  const connections = ordered.slice(1).map((to, i) => ({ from: ordered[i], to, gap: toMinutes(to.dep) - toMinutes(ordered[i].arr) }));
  const dutyMinutes = ordered.length
    ? Math.max(...ordered.map((f) => toMinutes(f.arr))) - Math.min(...ordered.map((f) => toMinutes(f.dep))) + CREW_DUTY_EXTRA_MINUTES
    : null;
  return { flights: ordered, dutyMinutes, connections };
}

// ---- 運航管理者・整備士の勤務枠 ----

export const staffShiftsOf = (data: ScheduleData, dayCodeId: Id, role: StaffRole): StaffShift[] =>
  data.staffShifts.filter((s) => s.dayCodeId === dayCodeId && s.role === role);

function validateShift(shift: Pick<StaffShift, 'start' | 'duration'>): void {
  if (!Number.isInteger(shift.start) || shift.start < 0) throw new Error('開始時刻を正しく入力してください。');
  if (!Number.isInteger(shift.duration) || shift.duration < 1) throw new Error('勤務時間は1分以上にしてください。');
  if (shift.start + shift.duration > DAY) throw new Error('勤務の終了が24:00を超えないようにしてください。');
}

/** 担当者を1人足す。開始は最初の便の出発(便が無ければ6:00)、勤務時間は既定の11時間。 */
export function addStaffShift(data: ScheduleData, dayCodeId: Id, role: StaffRole, flights: Flight[], newId: NewId): StaffShift {
  findDayCode(data, dayCodeId);
  const first = flights.length ? Math.min(...flights.map((f) => toMinutes(f.dep))) : 360;
  const shift: StaffShift = {
    id: newId(),
    role,
    dayCodeId,
    start: Math.max(0, Math.min(DAY - STAFF_DEFAULT_DURATION, first)),
    duration: STAFF_DEFAULT_DURATION,
    aircraftId: null,
  };
  data.staffShifts.push(shift);
  return shift;
}

export function updateStaffShift(
  data: ScheduleData,
  id: Id,
  patch: Partial<Pick<StaffShift, 'start' | 'duration' | 'aircraftId'>>
): void {
  const shift = findItem(data.staffShifts, id, '勤務枠');
  const next = { ...shift, ...patch };
  validateShift(next);
  if (next.aircraftId !== null && !data.aircraft.some((a) => a.id === next.aircraftId)) throw new Error('機材が見つかりません。');
  Object.assign(shift, patch);
}

export function deleteStaffShift(data: ScheduleData, id: Id): void {
  findItem(data.staffShifts, id, '勤務枠');
  data.staffShifts = data.staffShifts.filter((s) => s.id !== id);
}

/** 便が飛んでいるのに、どの勤務枠にも入っていない分の一覧(0時からの分)。 */
export function uncoveredMinutes(flights: Flight[], shifts: Array<Pick<StaffShift, 'start' | 'duration'>>): number[] {
  const busy = new Uint8Array(DAY);
  for (const f of flights) for (let t = toMinutes(f.dep); t < toMinutes(f.arr) && t < DAY; t++) busy[t] = 1;
  for (const s of shifts) for (let t = Math.max(0, s.start); t < s.start + s.duration && t < DAY; t++) busy[t] = 0;
  const missing: number[] = [];
  for (let t = 0; t < DAY; t++) if (busy[t]) missing.push(t);
  return missing;
}

/**
 * 勤務枠を自動で配置し直す(そのダイヤコード・職種の既存の枠は置き換える)。
 * 未カバーの最初の時刻から既定の勤務時間の枠を足すことを、未カバーが無くなるまで繰り返す。
 */
export function autoStaffShifts(data: ScheduleData, dayCodeId: Id, role: StaffRole, flights: Flight[], newId: NewId): StaffShift[] {
  findDayCode(data, dayCodeId);
  data.staffShifts = data.staffShifts.filter((s) => !(s.dayCodeId === dayCodeId && s.role === role));
  const added: StaffShift[] = [];
  let missing = uncoveredMinutes(flights, added);
  while (missing.length) {
    added.push({
      id: newId(),
      role,
      dayCodeId,
      start: Math.min(DAY - STAFF_DEFAULT_DURATION, missing[0]),
      duration: STAFF_DEFAULT_DURATION,
      aircraftId: null,
    });
    missing = uncoveredMinutes(flights, added);
  }
  data.staffShifts.push(...added);
  return added;
}

/** '11+00' または '11:00' 形式の勤務時間を分に。正しくなければ例外。 */
export function parseDuration(value: string): number {
  const match = value.normalize('NFKC').trim().match(/^(\d{1,2})\s*[:+]\s*([0-5]\d)$/);
  if (!match) throw new Error('勤務時間は11+00 または11:00のように、時間と分で入力してください。');
  return Number(match[1]) * 60 + Number(match[2]);
}

// ---- メモ・整理 ----

export function setStaffMemo(data: ScheduleData, kind: keyof StaffMemos, text: string): void {
  data.staffMemos[kind] = text;
}

/**
 * 消えたダイヤコード・便・機材への参照を整理する。
 * ダイヤコードが無いセット・勤務枠は削除し、ダイヤコードから外れた便はセットから外し、無い機材は「機材を決めない」にする。
 */
export function pruneStaffSets(data: ScheduleData): void {
  const codes = new Map(data.dayCodes.map((d) => [d.id, new Set(d.flightIds)]));
  data.crewSets = data.crewSets.filter((s) => codes.has(s.dayCodeId));
  for (const set of data.crewSets) {
    const ids = codes.get(set.dayCodeId)!;
    if (set.flightIds.some((id) => !ids.has(id))) set.flightIds = set.flightIds.filter((id) => ids.has(id));
  }
  const aircraft = new Set(data.aircraft.map((a) => a.id));
  data.staffShifts = data.staffShifts.filter((s) => codes.has(s.dayCodeId));
  for (const shift of data.staffShifts) if (shift.aircraftId !== null && !aircraft.has(shift.aircraftId)) shift.aircraftId = null;
}
