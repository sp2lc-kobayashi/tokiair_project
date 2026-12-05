import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkDay } from './checks.ts';
import type { CheckContext } from './checks.ts';
import type { DayCode, FleetEvent, Flight } from './types.ts';

const flight = (id: string, from: string, to: string, dep: string, arr: string, aircraftId: string | null = 'ac1'): Flight => ({
  id, flightNumber: id.toUpperCase(), from, to, dep, arr, aircraftId, kind: 'regular', color: null, colorManual: false,
});
const dayCode = (settings: Partial<DayCode['settings']> = {}): DayCode => ({
  id: 'd1', seasonKey: 'W2026', code: 'A', flightIds: [],
  settings: { turnMinutes: 30, constraints: [], aircraftBases: [], ...settings },
});
const context: CheckContext = {
  airports: [{ code: 'KIJ', name: '新潟' }, { code: 'OKD', name: '札幌' }],
  aircraft: [{ id: 'ac1', registration: 'JA01QQ', type: 'ATR72', shortName: '', serviceStart: '' }],
  events: [],
  minTurnMinutes: 20,
};
const run = (flights: Flight[], code = dayCode(), ctx = context) => checkDay(flights, code, '2026-11-01', ctx);
const messages = (issues: ReturnType<typeof run>) => issues.map((i) => `${i.severity}:${i.message}`);

test('問題のない日は、課題なし', () => {
  assert.deepEqual(run([flight('a', 'KIJ', 'OKD', '10:00', '11:35'), flight('b', 'OKD', 'KIJ', '12:30', '14:00')]), []);
});

test('機材未割り当て', () => {
  assert.deepEqual(messages(run([flight('a', 'KIJ', 'OKD', '10:00', '11:35', null)])), ['error:A：機材が未割り当てです。']);
});

test('到着が出発以前 / 出発・到着空港が同じ', () => {
  assert.match(messages(run([flight('a', 'KIJ', 'OKD', '10:00', '10:00')]))[0], /到着時刻は出発時刻より後/);
  assert.match(messages(run([flight('a', 'KIJ', 'KIJ', '10:00', '11:00')]))[0], /出発・到着空港が同じ/);
});

test('同じダイヤコードに同じ便名が複数あるとエラー(違うダイヤコードどうしなら問題ない)', () => {
  const dup = { ...flight('b', 'OKD', 'KIJ', '12:30', '14:00'), flightNumber: 'A' };
  const issues = run([flight('a', 'KIJ', 'OKD', '10:00', '11:35'), dup]);
  assert.deepEqual(messages(issues), ['error:A：同じダイヤコードに同じ便名が2便あります。便名は重複しないようにしてください。']);
  assert.deepEqual(issues[0].flightIds, ['a', 'b']);
  // 1日に運航するのは1つのダイヤコードの便だけなので、別のダイヤコードの同じ便名は互いに見られない
  assert.deepEqual(run([flight('a', 'KIJ', 'OKD', '10:00', '11:35')]), []);
});

test('同じ機材の運航時間の重複', () => {
  const issues = run([flight('a', 'KIJ', 'OKD', '10:00', '11:35'), flight('b', 'KIJ', 'OKD', '11:00', '12:35')]);
  assert.ok(messages(issues).some((m) => m.includes('A と B の運航時間が重複')));
});

test('前の到着地と次の出発地がつながらない', () => {
  const issues = run([flight('a', 'KIJ', 'OKD', '10:00', '11:35'), flight('b', 'KIJ', 'OKD', '13:00', '14:35')]);
  assert.match(messages(issues)[0], /A 到着地 札幌 から B 出発地 新潟 へつながりません/);
});

test('折り返し: 最短未満と、ダイヤコードの設定未満を区別して出す', () => {
  const a = flight('a', 'KIJ', 'OKD', '10:00', '11:35');
  const turnAfter = (min: number) => flight('b', 'OKD', 'KIJ', `${String(11 + Math.floor((35 + min) / 60)).padStart(2, '0')}:${String((35 + min) % 60).padStart(2, '0')}`, '14:00');
  assert.match(messages(run([a, turnAfter(15)]))[0], /15 分（最短 20 分未満）/); // 最短未満は1件だけ
  assert.equal(run([a, turnAfter(15)]).length, 1);
  assert.match(messages(run([a, turnAfter(25)]))[0], /25 分（設定 30 分未満）/);
  assert.deepEqual(run([a, turnAfter(30)]), []);
});

test('前日の最終便の到着地と、当日の最初の便の出発地が違う(同じ機材どうしで比べる)', () => {
  const today = [flight('c', 'KIJ', 'OKD', '08:00', '09:35')];
  const yesterday = [flight('a', 'KIJ', 'OKD', '08:00', '09:35'), flight('b', 'OKD', 'NGO', '18:00', '19:35')];
  const ctx = { ...context, airports: [...context.airports, { code: 'NGO', name: '名古屋' }] };
  const issues = run(today, dayCode(), { ...ctx, previousDayFlights: yesterday });
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /前日の最終便 B の到着地 名古屋 から、C の出発地 新潟/);
  assert.deepEqual(issues[0].flightIds, ['c']);
  // 前日の最終便の到着地が合っていれば出ない。前日の運航がない/別の機材なら調べない。
  assert.deepEqual(run(today, dayCode(), { ...ctx, previousDayFlights: [flight('z', 'OKD', 'KIJ', '18:00', '19:35')] }), []);
  assert.deepEqual(run(today, dayCode(), { ...ctx, previousDayFlights: [flight('z', 'OKD', 'NGO', '18:00', '19:35', 'other')] }), []);
  assert.deepEqual(run(today, dayCode(), ctx), []);
});

test('機材が使えない期間のイベント', () => {
  const event: FleetEvent = { id: 'e1', title: '整備', aircraftId: 'ac1', start: '2026-10-30', end: '2026-11-02', blocksAircraft: true, note: '', color: null };
  assert.match(messages(run([flight('a', 'KIJ', 'OKD', '10:00', '11:35')], dayCode(), { ...context, events: [event] }))[0], /JA01QQ：整備.*1便が割り当て/);
  assert.deepEqual(run([flight('a', 'KIJ', 'OKD', '10:00', '11:35')], dayCode(), { ...context, events: [{ ...event, blocksAircraft: false }] }), []);
});

test('時間制約: 範囲外はエラー、開港ちょうど・閉港30分前は注意(空港運用時間のみ)', () => {
  const airport = dayCode({ constraints: [{ kind: 'airport', airport: 'KIJ', start: '07:00', end: '22:00', name: '' }] });
  assert.match(messages(run([flight('a', 'KIJ', 'OKD', '06:50', '08:30')], airport))[0], /error:A：新潟の出発 06:50 は空港運用時間 07:00〜22:00の範囲外/);
  assert.match(messages(run([flight('a', 'KIJ', 'OKD', '07:00', '08:30')], airport))[0], /warning:.*開港時刻 07:00/);
  assert.match(messages(run([flight('a', 'OKD', 'KIJ', '20:00', '21:45')], airport))[0], /warning:.*閉港時刻 22:00.*15分/);
  const contractor = dayCode({ constraints: [{ kind: 'contractor', airport: 'KIJ', start: '07:00', end: '22:00', name: '' }] });
  assert.deepEqual(run([flight('a', 'KIJ', 'OKD', '07:00', '08:30')], contractor), []); // 委託先は注意を出さない
  assert.equal(run([flight('a', 'KIJ', 'OKD', '06:50', '08:30')], contractor).length, 1);
  // 日をまたぐ帯(22:00〜06:00)
  const night = dayCode({ constraints: [{ kind: 'other', airport: 'KIJ', start: '22:00', end: '06:00', name: '' }] });
  assert.deepEqual(run([flight('a', 'KIJ', 'OKD', '23:00', '23:50')], night), []);
  assert.equal(run([flight('a', 'KIJ', 'OKD', '12:00', '12:50')], night).length, 1);
});
