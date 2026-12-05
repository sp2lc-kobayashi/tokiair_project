import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addAircraft,
  renameFlight,
  registerAirport,
  setDayCodeTurn,
  setTurnSettings,
  unregisterAirport,
  addEvent,
  addFlight,
  deleteAircraft,
  deleteEvent,
  deleteFlightDefault,
  saveAirport,
  saveFlightDefault,
  setAircraftTypeSeats,
  updateAircraft,
  addWeekRule,
  moveWeekRule,
  createDayCode,
  deleteDayCode,
  detachFlight,
  duplicateDayCode,
  ensureSeason,
  isolateDay,
  moveFlights,
  setCalendarEntry,
  updateFlight,
} from './operations.ts';
import { checkDay } from './checks.ts';
import { dayCodesContainingFlight, flightsOnDate, resolveDay } from './resolve.ts';
import { emptyScheduleData } from './types.ts';
import type { ScheduleData } from './types.ts';

let n = 0;
const newId = () => `id${++n}`;

/** W2026に、金土日月→A・火水木→B の週ダイヤと、便を持つデータ。 */
function setup() {
  const data: ScheduleData = emptyScheduleData();
  data.airports = [
    { code: 'KIJ', name: '新潟' },
    { code: 'OKD', name: '札幌' },
  ];
  data.aircraft = [{ id: 'ac1', registration: 'JA01QQ', type: 'ATR72', shortName: '', serviceStart: '' }];
  ensureSeason(data, 'W', 2026);
  const a = createDayCode(data, 'W2026', 'A', newId);
  const b = createDayCode(data, 'W2026', 'B', newId);
  const input = { from: 'KIJ', to: 'OKD', dep: '10:00', arr: '11:35', aircraftId: 'ac1', kind: 'regular' as const };
  const shared = addFlight(data, a.id, { ...input, flightNumber: 'bv101' }, newId, [b.id]);
  const onlyA = addFlight(data, a.id, { ...input, flightNumber: 'BV102', from: 'OKD', to: 'KIJ', dep: '12:00', arr: '13:40' }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [5, 6, 0, 1], dayCodeId: a.id }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [2, 3, 4], dayCodeId: b.id }, newId);
  return { data, a, b, shared, onlyA };
}

test('共有した便の変更は、載せている全てのコードに反映される', () => {
  const { data, a, b, shared } = setup();
  assert.equal(shared.flightNumber, 'BV101');
  assert.deepEqual(dayCodesContainingFlight(data, shared.id).map((d) => d.code), ['A', 'B']);
  updateFlight(data, shared.id, { dep: '10:30', arr: '12:05' });
  assert.equal(flightsOnDate(data, '2026-10-26')[0].dep, '10:30'); // 月曜(A)
  assert.equal(flightsOnDate(data, '2026-10-27')[0].dep, '10:30'); // 火曜(B)
  assert.equal(resolveDay(data, '2026-10-26')?.dayCode.id, a.id);
  assert.equal(resolveDay(data, '2026-10-27')?.dayCode.id, b.id);
});

test('この日だけ別のコードにする: 共有なら元の変更が届き、複製なら届かない', () => {
  const { data, shared } = setup();
  const sharedDay = isolateDay(data, '2026-11-02', 'A/1102', 'share', newId);
  const copiedDay = isolateDay(data, '2026-11-09', 'A/1109', 'copy', newId);
  assert.equal(resolveDay(data, '2026-11-02')?.source, 'calendar');
  assert.equal(resolveDay(data, '2026-11-02')?.dayCode.id, sharedDay.id);
  updateFlight(data, shared.id, { dep: '09:00', arr: '10:35' });
  assert.equal(flightsOnDate(data, '2026-11-02')[0].dep, '09:00');
  assert.equal(flightsOnDate(data, '2026-11-09')[0].dep, '10:00');
  assert.equal(copiedDay.flightIds.includes(shared.id), false);
  // 指定を外すと週ダイヤに戻る。
  setCalendarEntry(data, '2026-11-02', null);
  assert.equal(resolveDay(data, '2026-11-02')?.source, 'weekRule');
});

test('便を外すと、どのコードにも載らない便は削除される', () => {
  const { data, a, b, shared, onlyA } = setup();
  detachFlight(data, a.id, shared.id);
  assert.ok(data.flights.some((f) => f.id === shared.id), 'Bに残っている');
  detachFlight(data, b.id, shared.id);
  assert.ok(!data.flights.some((f) => f.id === shared.id));
  detachFlight(data, a.id, onlyA.id);
  assert.equal(data.flights.length, 0);
});

test('コードを削除すると、週ダイヤ・カレンダーの指定と、残らない便も消える', () => {
  const { data, a } = setup();
  setCalendarEntry(data, '2026-11-03', a.id);
  deleteDayCode(data, a.id);
  assert.equal(data.weekRules.length, 1);
  assert.equal(data.calendar.length, 0);
  assert.equal(data.flights.length, 1);
  assert.equal(resolveDay(data, '2026-10-26'), null);
});

test('規則に反する操作は例外になり、利用者向けのメッセージを返す', () => {
  const { data, a } = setup();
  assert.throws(() => createDayCode(data, 'W2026', ' A ', newId), /すでに「A」/);
  assert.throws(
    () => addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-01', end: '2026-10-30', weekdays: [1], dayCodeId: a.id }, newId),
    /シーズン内/
  );
  assert.throws(() => setCalendarEntry(data, '2027-04-01', a.id), /別のシーズン/);
  assert.throws(() => updateFlight(data, data.flights[0].id, { from: 'XXX' }), /未登録/);
});

test('別のシーズンへは、同じ名前で便を複製する', () => {
  const { data, a } = setup();
  ensureSeason(data, 'S', 2027);
  const copy = duplicateDayCode(data, a.id, 'A', 'share', newId, 'S2027');
  assert.equal(copy.seasonKey, 'S2027');
  assert.equal(copy.code, 'A');
  assert.equal(copy.flightIds.some((id) => a.flightIds.includes(id)), false, 'シーズンをまたいで便は共有しない');
});

// 画面ではデータを Vue の reactive(Proxy)で包む。structuredClone は Proxy を複製できないため、
// 素のデータだけでテストしていると、ブラウザでだけ失敗する不具合を見逃す。
import { reactive } from 'vue';
import { createVersion } from './versions.ts';

test('Vue の reactive で包んだデータでも、複製・この日だけ別のコード・版の保存ができる', () => {
  const { data: plain, a } = setup();
  const data = reactive(plain) as ScheduleData;
  const copied = duplicateDayCode(data, a.id, 'A-2', 'copy', newId);
  assert.equal(copied.flightIds.length, a.flightIds.length);
  assert.notDeepEqual(copied.flightIds, a.flightIds);
  const shared = duplicateDayCode(data, a.id, 'A-3', 'share', newId);
  assert.deepEqual(shared.flightIds, a.flightIds);
  const day = isolateDay(data, '2026-11-02', 'A/1102', 'copy', newId);
  assert.equal(resolveDay(data, '2026-11-02')?.dayCode.id, day.id);
  assert.ok(createVersion(data, 'W2026', '', newId).flightCount > 0);
});

test('週ダイヤの並びを入れ替えると、重なる日の優先が変わる', () => {
  const { data, a, b } = setup();
  const [first, second] = data.weekRules;
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [1], dayCodeId: b.id }, () => 'r3');
  assert.equal(resolveDay(data, '2026-10-26')?.dayCode.id, a.id); // 月曜: 先に登録したAが優先
  moveWeekRule(data, 'r3', -1);
  moveWeekRule(data, 'r3', -1);
  assert.deepEqual(data.weekRules.map((r) => r.id), ['r3', first.id, second.id]);
  assert.equal(resolveDay(data, '2026-10-26')?.dayCode.id, b.id);
  moveWeekRule(data, 'r3', -1); // 先頭では何も起きない
  assert.equal(data.weekRules[0].id, 'r3');
});

test('設定の操作: 空港・便名の既定値・機材・座席数', () => {
  const { data, onlyA } = setup();
  assert.deepEqual(saveAirport(data, ' sdj ', '仙台'), { code: 'SDJ', name: '仙台' });
  assert.throws(() => saveAirport(data, 'SD', '仙台'), /英字3文字/);
  saveAirport(data, 'SDJ', '仙台空港');
  assert.equal(data.airports.find((a) => a.code === 'SDJ')?.name, '仙台空港');

  assert.equal(saveFlightDefault(data, { number: '401', from: 'KIJ', to: 'OKD', block: '1+35', color: '#5373af' }), 'BV401');
  saveFlightDefault(data, { number: '401', from: 'KIJ', to: 'OKD', block: '1+40', color: '#5373af' });
  assert.deepEqual(data.flightDefaults.map((d) => d.blockMinutes), [100]);
  assert.throws(() => saveFlightDefault(data, { number: '401', from: 'KIJ', to: 'KIJ', block: '1+35', color: '#5373af' }), /空港/);
  deleteFlightDefault(data, 'BV401');
  assert.equal(data.flightDefaults.length, 0);

  const added = addAircraft(data, { registration: 'JA02QQ', type: 'ATR42' }, () => 'ac2');
  assert.throws(() => addAircraft(data, { registration: 'ja02qq', type: '' }, () => 'ac3'), /既にあります/);
  updateAircraft(data, added.id, { serviceStart: '2026-12-01' });
  assert.throws(() => updateAircraft(data, added.id, { serviceStart: '2026-13-01' }), /稼働開始日/);

  setAircraftTypeSeats(data, 'ATR72', 70);
  assert.throws(() => setAircraftTypeSeats(data, 'ATR72', 0), /座席数/);

  assert.equal(onlyA.aircraftId, 'ac1');
  addEvent(data, { title: '整備', aircraftId: 'ac1', start: '2026-11-01', end: '2026-11-02', blocksAircraft: true, note: '', color: null }, () => 'ev1');
  assert.throws(() => deleteAircraft(data, 'ac1'), /イベント/);
  deleteEvent(data, 'ev1');
  assert.equal(deleteAircraft(data, 'ac1'), 2); // 便は未割り当てになる
  assert.equal(data.flights.every((f) => f.aircraftId === null), true);
});

test('折り返し時間: 最短未満はエラー、ダイヤコードの設定も最短未満にできない', () => {
  const { data, a } = setup();
  assert.equal(a.settings.turnMinutes, 30); // setup の既定(新規ダイヤコードの初期値)
  setTurnSettings(data, 40, 45);
  assert.equal(createDayCode(data, 'W2026', 'C', () => 'c1').settings.turnMinutes, 45);
  assert.throws(() => setTurnSettings(data, 50, 45), /最短/);
  assert.throws(() => setDayCodeTurn(data, a.id, 39), /最短/);
  setDayCodeTurn(data, a.id, 41);

  // KIJ→OKD 10:00-11:35 のあと、OKD→KIJ 12:00 発(折り返し25分)
  const flights = data.flights.filter((f) => f.aircraftId === 'ac1');
  const context = { airports: data.airports, aircraft: data.aircraft, events: [], minTurnMinutes: 40 };
  const gap = checkDay(flights, a, '2026-10-26', context).filter((i) => i.message.includes('折り返し'));
  assert.equal(gap.length, 1);
  assert.match(gap[0].message, /最短 40 分未満/);
  // ダイヤコードの設定(41)が最短(40)より長い場合は、設定の値で判定する
  const loose = checkDay(flights.map((f) => (f.dep === '12:00' ? { ...f, dep: '12:00' } : f)), a, '2026-10-26', { ...context, minTurnMinutes: 20 });
  assert.match(loose.find((i) => i.message.includes('折り返し'))!.message, /設定 41 分未満/);
});

test('空港の登録を外す: 使っている空港は外せない', () => {
  const { data } = setup();
  registerAirport(data, 'HND', '東京');
  assert.throws(() => unregisterAirport(data, 'KIJ'), /使われている/);
  unregisterAirport(data, 'HND');
  assert.equal(data.airports.some((x) => x.code === 'HND'), false);
});

test('便名を変えると、便名登録の内容(路線・ブロックタイム・バー色)が反映される', () => {
  const { data, onlyA } = setup();
  saveFlightDefault(data, { number: '401', from: 'OKD', to: 'KIJ', block: '1+30', color: '#e4c13b' });
  assert.equal(renameFlight(data, onlyA.id, 'bv401'), true);
  const f = data.flights.find((x) => x.id === onlyA.id)!;
  assert.deepEqual([f.flightNumber, f.from, f.to, f.dep, f.arr, f.color, f.colorManual], ['BV401', 'OKD', 'KIJ', '12:00', '13:30', '#e4c13b', false]);
  // 登録のない便名は、便名だけ変える。チャーター便名は自由(BVを付けない)。
  assert.equal(renameFlight(data, onlyA.id, 'CHT20261124A'), false);
  assert.equal(data.flights.find((x) => x.id === onlyA.id)!.flightNumber, 'CHT20261124A');
  // 翌日にかかる登録は、便を変えずに拒否する。
  saveFlightDefault(data, { number: '9', from: 'KIJ', to: 'OKD', block: '5+00', color: '#5373af' });
  updateFlight(data, onlyA.id, { dep: '20:00', arr: '21:00' });
  assert.throws(() => renameFlight(data, onlyA.id, 'BV9'), /翌日/);
  assert.equal(data.flights.find((x) => x.id === onlyA.id)!.flightNumber, 'CHT20261124A');
});

test('複数の便をまとめて動かすと、ブロックタイムを保って時刻と機材が変わる', () => {
  const { data, shared, onlyA } = setup();
  moveFlights(data, [shared.id, onlyA.id], { minutes: 15 });
  assert.deepEqual([shared.dep, shared.arr, onlyA.dep, onlyA.arr], ['10:15', '11:50', '12:15', '13:55']);
  moveFlights(data, [shared.id, onlyA.id], { aircraftStep: 1 });
  assert.deepEqual([shared.aircraftId, onlyA.aircraftId], [null, null]);
  moveFlights(data, [shared.id, onlyA.id], { aircraftId: 'ac1' });
  assert.deepEqual([shared.aircraftId, onlyA.aircraftId], ['ac1', 'ac1']);
});

test('1便でも動かせなければ、どの便も変更しない', () => {
  const { data, shared, onlyA } = setup();
  const before = JSON.stringify(data.flights);
  assert.throws(() => moveFlights(data, [shared.id, onlyA.id], { minutes: 11 * 60 }), /同日内/);
  assert.throws(() => moveFlights(data, [shared.id, onlyA.id], { aircraftStep: -1 }), /機材の行/);
  assert.equal(JSON.stringify(data.flights), before);
});
