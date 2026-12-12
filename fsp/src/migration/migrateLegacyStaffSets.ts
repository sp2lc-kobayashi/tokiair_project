/**
 * 旧アプリの乗員セット・運航管理者セット・整備士セットを、新しいデータ(crewSets・staffShifts・staffMemos)へ取り込む。
 * 旧キーは読むだけで変更しない。新アプリで既にセットや勤務枠を作っていれば、何もしない(二重に取り込まない)。
 *
 *   乗員セット      toki-crew-sets-v1      { planId: [{ id, flights: [便名] }] }
 *   運航管理者セット toki-dispatch-sets-v1  { planId: [{ start(分), duration?(分), machineId?, flightId? }] }
 *   整備士セット     toki-mechanic-sets-v1  (運航管理者セットと同じ形)
 *   メモ            toki-crew-sets-memo-v1 / toki-dispatch-memo-v1 / toki-mechanic-memo-v1 (文字列そのまま)
 *
 * 旧データのダイヤ(plan)は、シーズンと名前が同じダイヤコードに対応させる。便は便名で、機材(plan内の'M1'など)は登録記号で対応を取る。
 * ダイヤパレットの勤務枠は、ダイヤパレットがまだ新しいデータに無いため取り込まない。
 */
import { parseSeasonKey, seasonKey } from '../domain/season.ts';
import { STAFF_DEFAULT_DURATION } from '../domain/staffSets.ts';
import type { DayCode, Id, ScheduleData, StaffRole } from '../domain/types.ts';
import { LEGACY_KEYS } from './migrateLegacy.ts';
import type { ReadableStorage } from './migrateLegacy.ts';
import { unpackLegacy } from './unpackLegacy.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const readJson = (storage: ReadableStorage, key: string): Loose => {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(unpackLegacy(raw));
  } catch {
    return null;
  }
};
const isRecord = (v: unknown): v is Record<string, Loose> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function importLegacyStaffSets(data: ScheduleData, storage: ReadableStorage, newId: () => Id = () => crypto.randomUUID()): void {
  const memoKeys = { crew: 'toki-crew-sets-memo-v1', dispatch: 'toki-dispatch-memo-v1', mechanic: 'toki-mechanic-memo-v1' } as const;
  for (const [kind, key] of Object.entries(memoKeys) as Array<[keyof typeof memoKeys, string]>) {
    const text = storage.getItem(key);
    if (text && !data.staffMemos[kind]) data.staffMemos[kind] = text;
  }
  if (data.crewSets.length || data.staffShifts.length) return;

  const crew = readJson(storage, 'toki-crew-sets-v1');
  const shifts: Record<StaffRole, Loose> = {
    dispatch: readJson(storage, 'toki-dispatch-sets-v1'),
    mechanic: readJson(storage, 'toki-mechanic-sets-v1'),
  };
  if (!isRecord(crew) && !isRecord(shifts.dispatch) && !isRecord(shifts.mechanic)) return;
  const library = readJson(storage, LEGACY_KEYS.library);
  const plans: Loose[] = Array.isArray(library?.items) ? library.items : [];

  const flightById = new Map(data.flights.map((f) => [f.id, f]));
  const aircraftByRegistration = new Map(data.aircraft.map((a) => [a.registration.trim().toUpperCase(), a.id]));

  for (const plan of plans) {
    if (!plan || typeof plan.id !== 'string') continue;
    const parsed = parseSeasonKey(plan.seasonKey ?? plan.data?.season?.key);
    if (!parsed) continue;
    const key = seasonKey(parsed.kind, parsed.year);
    const name = String(plan.name ?? '').trim();
    const dayCode: DayCode | undefined = data.dayCodes.find((d) => d.seasonKey === key && d.code === name);
    if (!dayCode) continue;
    // 便名 → このダイヤコードの便 id
    const flightIdByNumber = new Map<string, Id>();
    for (const id of dayCode.flightIds) {
      const flight = flightById.get(id);
      if (flight && !flightIdByNumber.has(flight.flightNumber)) flightIdByNumber.set(flight.flightNumber, id);
    }
    const machines: Loose[] = Array.isArray(plan.data?.machines) ? plan.data.machines : [];
    const aircraftOf = (machineId: unknown): Id | null => {
      const machine = machines.find((m) => m?.id === machineId);
      return machine ? (aircraftByRegistration.get(String(machine.name ?? '').trim().toUpperCase()) ?? null) : null;
    };
    const legacyFlights: Loose[] = Array.isArray(plan.data?.flights) ? plan.data.flights : [];

    const groups = isRecord(crew) && Array.isArray(crew[plan.id]) ? crew[plan.id] : [];
    const used = new Set<Id>();
    for (const group of groups) {
      if (!group || !Array.isArray(group.flights)) continue;
      const flightIds = group.flights
        .map((number: unknown) => flightIdByNumber.get(String(number)))
        .filter((id: Id | undefined): id is Id => !!id && !used.has(id));
      flightIds.forEach((id: Id) => used.add(id));
      data.crewSets.push({ id: newId(), dayCodeId: dayCode.id, flightIds });
    }

    for (const role of ['dispatch', 'mechanic'] as const) {
      const list = isRecord(shifts[role]) && Array.isArray(shifts[role][plan.id]) ? shifts[role][plan.id] : [];
      for (const g of list) {
        const duration = Number.isInteger(g?.duration) ? g.duration : STAFF_DEFAULT_DURATION;
        if (!g || !Number.isInteger(g.start) || g.start < 0 || duration < 1 || g.start + duration > 1440) continue;
        const machineId = g.machineId ?? legacyFlights.find((f) => f?.id === g.flightId)?.aircraft;
        data.staffShifts.push({ id: newId(), role, dayCodeId: dayCode.id, start: g.start, duration, aircraftId: aircraftOf(machineId) });
      }
    }
  }
}
