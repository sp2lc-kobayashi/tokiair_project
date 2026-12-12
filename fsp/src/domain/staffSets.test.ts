import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackup, parseBackup } from './backup.ts';
import { addFlight, createDayCode, deleteAircraft, deleteDayCode, detachFlight, ensureSeason } from './operations.ts';
import {
  addCrewSet,
  addStaffShift,
  autoStaffShifts,
  crewSetSummary,
  crewSetsOf,
  deleteCrewSet,
  parseDuration,
  staffShiftsOf,
  toggleCrewFlight,
  uncoveredMinutes,
  updateStaffShift,
} from './staffSets.ts';
import { fillNewerFields } from './normalize.ts';
import { emptyScheduleData } from './types.ts';
import type { ScheduleData } from './types.ts';

let n = 0;
const newId = () => `id${++n}`;

/** W2026のダイヤコードAに、7:00〜21:30まで飛ぶ便を3便持つデータ。 */
function setup() {
  const data: ScheduleData = emptyScheduleData();
  data.airports = [
    { code: 'KIJ', name: '新潟' },
    { code: 'OKD', name: '札幌' },
  ];
  data.aircraft = [{ id: 'ac1', registration: 'JA01QQ', type: 'ATR72', shortName: '', serviceStart: '' }];
  ensureSeason(data, 'W', 2026);
  const a = createDayCode(data, 'W2026', 'A', newId);
  const base = { aircraftId: 'ac1', kind: 'regular' as const };
  const f1 = addFlight(data, a.id, { ...base, flightNumber: 'BV101', from: 'KIJ', to: 'OKD', dep: '07:00', arr: '08:35' }, newId);
  const f2 = addFlight(data, a.id, { ...base, flightNumber: 'BV102', from: 'OKD', to: 'KIJ', dep: '09:15', arr: '10:55' }, newId);
  const f3 = addFlight(data, a.id, { ...base, flightNumber: 'BV103', from: 'KIJ', to: 'OKD', dep: '20:00', arr: '21:30' }, newId);
  return { data, a, flights: [f1, f2, f3] };
}

test('乗員セット: 便の出し入れ、別のセットの便は入れられない、勤務時間と便間の時間', () => {
  const { data, a, flights } = setup();
  const [f1, f2, f3] = flights;
  const s1 = addCrewSet(data, a.id, newId);
  const s2 = addCrewSet(data, a.id, newId);
  assert.equal(toggleCrewFlight(data, s1.id, f2.id), true);
  assert.equal(toggleCrewFlight(data, s1.id, f1.id), true);
  assert.throws(() => toggleCrewFlight(data, s2.id, f1.id), /セット1に割り当て済み/);
  const summary = crewSetSummary(s1, flights);
  assert.deepEqual(summary.flights.map((f) => f.flightNumber), ['BV101', 'BV102']); // 出発順
  assert.equal(summary.dutyMinutes, 10 * 60 + 55 - 7 * 60 + 90); // 7:00〜10:55 + 90分
  assert.deepEqual(summary.connections.map((c) => c.gap), [40]);
  assert.equal(toggleCrewFlight(data, s1.id, f1.id), false); // もう一度押すと外れる
  assert.equal(crewSetSummary(s2, flights).dutyMinutes, null);
  toggleCrewFlight(data, s2.id, f3.id);
  deleteCrewSet(data, s2.id);
  assert.deepEqual(crewSetsOf(data, a.id).map((s) => s.id), [s1.id]);
});

test('勤務枠: 未カバーの計算、自動配置、入力の検証', () => {
  const { data, a, flights } = setup();
  assert.equal(uncoveredMinutes(flights, []).length, 95 + 100 + 90);
  const shift = addStaffShift(data, a.id, 'dispatch', flights, newId);
  assert.deepEqual([shift.start, shift.duration], [420, 660]); // 最初の出発から11時間
  assert.equal(uncoveredMinutes(flights, staffShiftsOf(data, a.id, 'dispatch')).length, 90); // 20:00〜21:30が残る
  assert.throws(() => updateStaffShift(data, shift.id, { start: 900 }), /24:00/);
  updateStaffShift(data, shift.id, { duration: 30, aircraftId: 'ac1' });
  assert.throws(() => updateStaffShift(data, shift.id, { aircraftId: 'none' }), /機材/);

  const added = autoStaffShifts(data, a.id, 'dispatch', flights, newId);
  // 7:00から11時間。残る20:00は、終了が24:00を超えないよう13:00開始にする。
  assert.deepEqual(added.map((s) => [s.start, s.duration]), [[420, 660], [780, 660]]);
  assert.equal(uncoveredMinutes(flights, staffShiftsOf(data, a.id, 'dispatch')).length, 0);
  assert.equal(staffShiftsOf(data, a.id, 'dispatch').length, 2); // 既存の枠は置き換わる
  assert.equal(staffShiftsOf(data, a.id, 'mechanic').length, 0); // 職種ごとに別

  assert.equal(parseDuration('11+00'), 660);
  assert.equal(parseDuration('９：３０'), 570);
  assert.throws(() => parseDuration('11'), /時間と分/);
});

test('ダイヤコード・便・機材が消えると、セットと勤務枠の参照を整理する', () => {
  const { data, a, flights } = setup();
  const set = addCrewSet(data, a.id, newId);
  toggleCrewFlight(data, set.id, flights[0].id);
  toggleCrewFlight(data, set.id, flights[1].id);
  const shift = addStaffShift(data, a.id, 'mechanic', flights, newId);
  updateStaffShift(data, shift.id, { aircraftId: 'ac1' });

  detachFlight(data, a.id, flights[0].id);
  assert.deepEqual(data.crewSets[0].flightIds, [flights[1].id]);
  deleteAircraft(data, 'ac1');
  assert.equal(data.staffShifts[0].aircraftId, null);
  deleteDayCode(data, a.id);
  assert.deepEqual([data.crewSets.length, data.staffShifts.length], [0, 0]);
});

test('バックアップと古い保存データ: 乗員セット・勤務枠・メモを保ち、無い版では初期値を補う', () => {
  const { data, a, flights } = setup();
  const set = addCrewSet(data, a.id, newId);
  toggleCrewFlight(data, set.id, flights[0].id);
  addStaffShift(data, a.id, 'dispatch', flights, newId);
  data.staffMemos.mechanic = 'メモ';
  const restored = parseBackup(JSON.stringify(createBackup(data))).data;
  assert.deepEqual(restored.crewSets, data.crewSets);
  assert.deepEqual(restored.staffShifts, data.staffShifts);
  assert.equal(restored.staffMemos.mechanic, 'メモ');

  const old = { ...data } as Partial<ScheduleData>;
  delete old.crewSets;
  delete old.staffShifts;
  delete old.staffMemos;
  const filled = fillNewerFields(old as ScheduleData);
  assert.deepEqual([filled.crewSets, filled.staffShifts, filled.staffMemos], [[], [], { crew: '', dispatch: '', mechanic: '' }]);
});
