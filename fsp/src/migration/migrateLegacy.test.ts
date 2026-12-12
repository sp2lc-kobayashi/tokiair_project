import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eachDate, weekdayOf } from '../domain/dates.ts';
import { dayCodesContainingFlight, flightsOnDate, resolveDay } from '../domain/resolve.ts';
import { openScheduleRepository } from '../repository/openScheduleRepository.ts';
import { SCHEMA_VERSION } from '../repository/localStorageScheduleRepository.ts';
import { migrateLegacy } from './migrateLegacy.ts';

/** テスト用のlocalStorage代わり。 */
class MemoryStorage {
  readonly map = new Map<string, string>();
  getItem = (key: string) => this.map.get(key) ?? null;
  setItem = (key: string, value: string) => void this.map.set(key, value);
  removeItem = (key: string) => void this.map.delete(key);
}

let counter = 0;
const nextId = () => `id-${++counter}`;

type Flight = Record<string, unknown>;
const flight = (id: string, from: string, to: string, dep: string, arr: string, aircraft = 'M1'): Flight => ({
  id,
  from,
  to,
  dep,
  arr,
  aircraft,
});

/** 旧形式のダイヤ(plan)を作る。dates が適用日、ranges が適用期間の記録。 */
function legacyPlan(
  id: string,
  name: string,
  flights: Flight[],
  machines: Array<Record<string, unknown>>,
  periods: Array<{ ranges: Array<{ start: string; end: string; weekdays: number[] }>; dates: string[] }>
) {
  const days: Record<string, Flight[]> = {};
  for (const p of periods) for (const d of p.dates) days[d] = structuredClone(flights);
  return {
    id,
    name,
    seasonKey: 'W2026',
    updated: `2026-0${id.length}-01T00:00:00Z`,
    data: {
      version: 1,
      turn: 30,
      machines,
      season: { key: 'W2026', kind: 'W', year: 2026 },
      flights,
      days,
      periods: periods.map((p, i) => ({
        id: `P${id}${i}`,
        name,
        start: p.ranges.map((r) => r.start).sort()[0],
        end: p.ranges.map((r) => r.end).sort().at(-1),
        ranges: p.ranges,
        weekdays: [...new Set(p.ranges.flatMap((r) => r.weekdays))],
        dates: p.dates,
        flights,
      })),
    },
  };
}

const datesOf = (start: string, end: string, weekdays: number[]) =>
  eachDate(start, end).filter((d) => weekdays.includes(weekdayOf(d)));

function buildLegacyStorage() {
  const start = '2026-10-25';
  const end = '2026-12-30';
  const exception = '2026-11-02'; // 月曜。Aの週ダイヤ(金土日月)の中で、この日だけBで運航する。
  const unflown = '2026-12-28'; // 月曜。誰も運航しない日。

  const aFlights = [flight('BV101', 'KIJ', 'OKD', '10:15', '11:50'), flight('BV102', 'OKD', 'KIJ', '12:20', '14:00')];
  const bFlights = [flight('BV101', 'KIJ', 'OKD', '09:00', '10:35', 'M1'), flight('BV401', 'KIJ', 'NGO', '08:35', '09:55', 'M2')];
  const plans = [
    legacyPlan(
      'Da',
      'A',
      aFlights,
      [{ id: 'M1', name: 'JA01QQ', type: 'ATR72', start: 'KIJ' }],
      [{
        ranges: [{ start, end, weekdays: [5, 6, 0, 1] }],
        dates: datesOf(start, end, [5, 6, 0, 1]).filter((d) => d !== exception && d !== unflown),
      }]
    ),
    legacyPlan(
      'Dbb',
      'B',
      bFlights,
      // 別のダイヤでは、同じ'M1'が別の機体を指している。
      [
        { id: 'M1', name: 'JA02QQ', type: 'ATR72', start: 'KIJ' },
        { id: 'M2', name: 'JA03QQ', type: 'ATR42', start: 'KIJ', end: 'NGO' },
      ],
      [{
        ranges: [
          { start, end, weekdays: [2, 3, 4] },
          { start: exception, end: exception, weekdays: [1] },
        ],
        dates: [...datesOf(start, end, [2, 3, 4]), exception],
      }]
    ),
    // 未適用の下書き
    legacyPlan('Dccc', 'C', [flight('BV201', 'KIJ', 'UKB', '07:00', '08:40')], [{ id: 'M1', name: 'JA01QQ', type: 'ATR72', start: 'KIJ' }], []),
  ];
  const assignments: Record<string, string> = {};
  for (const [id, p] of [['Da', plans[0]], ['Dbb', plans[1]]] as const)
    for (const period of p.data.periods) for (const d of period.dates) assignments[d] = id;
  assignments[exception] = 'Dbb';

  const storage = new MemoryStorage();
  storage.setItem('toki-plan-library-v1', JSON.stringify({ version: 1, activeId: 'Da', items: plans, assignments }));
  storage.setItem('toki-airports-v1', JSON.stringify({ HSG: '佐賀' }));
  return { storage, plans, exception, unflown, start, end };
}

test('旧データを、IDを持つ便・ダイヤコード・週ダイヤ・カレンダーへ変換する', () => {
  const { storage, exception, unflown } = buildLegacyStorage();
  const { data, report } = migrateLegacy(storage, nextId);

  assert.equal(report.foundLegacyData, true);
  assert.equal(report.mismatchedDays, 0);

  // 機材は登録記号で名寄せされ、plan ごとにバラバラだった 'M1' の意味も正しく対応する。
  assert.deepEqual(data.aircraft.map((a) => a.registration).sort(), ['JA01QQ', 'JA02QQ', 'JA03QQ']);
  const aircraftOf = (n: string) => data.aircraft.find((a) => a.id === n)?.registration;

  // 便は全て一意なidを持ち、便名とは別物である。
  assert.equal(new Set(data.flights.map((f) => f.id)).size, data.flights.length);
  const a = data.dayCodes.find((d) => d.code === 'A')!;
  const b = data.dayCodes.find((d) => d.code === 'B')!;
  assert.equal(a.seasonKey, 'W2026');
  const aOnMonday = flightsOnDate(data, '2026-10-26');
  assert.deepEqual(aOnMonday.map((f) => f.flightNumber), ['BV101', 'BV102']);
  assert.equal(aircraftOf(aOnMonday[0].aircraftId!), 'JA01QQ');
  const bOnTuesday = flightsOnDate(data, '2026-10-27');
  assert.deepEqual(bOnTuesday.map((f) => f.flightNumber), ['BV101', 'BV401']);
  assert.equal(aircraftOf(bOnTuesday[0].aircraftId!), 'JA02QQ');
  assert.equal(aircraftOf(bOnTuesday[1].aircraftId!), 'JA03QQ');

  // 同じ便名でも、別のダイヤコードの便は別の便として扱われる(時刻を変えても影響しない)。
  assert.notEqual(aOnMonday[0].id, bOnTuesday[0].id);
  assert.deepEqual(dayCodesContainingFlight(data, aOnMonday[0].id).map((d) => d.code), ['A']);

  // 週ダイヤに従う日 / カレンダーで指定した日 / 運航しない日。
  assert.equal(resolveDay(data, '2026-10-26')?.source, 'weekRule');
  assert.equal(resolveDay(data, exception)?.dayCode.id, b.id);
  assert.equal(resolveDay(data, exception)?.source, 'calendar');
  assert.equal(resolveDay(data, unflown), null);
  assert.equal(data.calendar.length, 1);

  // 未適用のダイヤコードも、便を持った状態で残る。
  assert.equal(data.dayCodes.find((d) => d.code === 'C')?.flightIds.length, 1);

  // 空港: 既定 + 追加分。シーズンは便の記録から作られる。
  assert.deepEqual(data.airports.map((x) => x.code).sort(), ['HSG', 'KIJ', 'NGO', 'OKD', 'UKB']);
  assert.deepEqual(data.seasons.map((s) => [s.key, s.start, s.end]), [
    ['W2026', '2026-10-25', '2027-03-27'],
  ]);
});

test('変換は旧データを一切書き換えず、2回目以降は再変換しない', async () => {
  const { storage } = buildLegacyStorage();
  const before = new Map(storage.map);

  const first = await openScheduleRepository(storage, nextId);
  assert.ok(first.migration);
  for (const [key, value] of before) assert.equal(storage.getItem(key), value, `${key} が変更された`);

  const saved = await first.repository.load();
  const second = await openScheduleRepository(storage, nextId);
  assert.equal(second.migration, null);
  assert.deepEqual(await second.repository.load(), saved);
});

test('旧データが無ければ、既定の空港だけを持つ初期データになる', async () => {
  const storage = new MemoryStorage();
  const { repository, migration } = await openScheduleRepository(storage, nextId);
  assert.equal(migration?.foundLegacyData, false);
  const data = (await repository.load())!;
  assert.deepEqual(data.airports.map((a) => a.code), ['KIJ', 'OKD', 'NGO', 'UKB']);
  assert.equal(data.dayCodes.length, 0);
});

test('壊れた旧データでも例外にせず、警告として報告する', () => {
  const storage = new MemoryStorage();
  storage.setItem('toki-plan-library-v1', '{broken');
  const { report } = migrateLegacy(storage, nextId);
  assert.equal(report.foundLegacyData, false);
  assert.equal(report.warnings.length, 1);
});

test('旧データの設定(便名の既定値・稼働開始日・座席数)を取り込み、v2の保存データも新しい版へ上げる', async () => {
  const { storage } = buildLegacyStorage();
  storage.setItem('toki-flight-defaults-v1', JSON.stringify({ BV401: { from: 'KIJ', to: 'OKD', block: 80, color: '#5373af' }, BV999: { from: 'XXX', to: 'KIJ', block: 80 } }));
  storage.setItem('toki-machine-service-start-v1', JSON.stringify({ JA01QQ: '2026-12-01' }));
  storage.setItem('toki-aircraft-capacities-v1', JSON.stringify({ ATR72: 70 }));
  const { repository } = await openScheduleRepository(storage, nextId);
  const data = (await repository.load())!;
  assert.deepEqual(data.flightDefaults.map((d) => [d.flightNumber, d.blockMinutes]), [['BV401', 80]]); // 空港が無い BV999 は取り込まない
  assert.equal(data.aircraft.find((a) => a.registration === 'JA01QQ')?.serviceStart, '2026-12-01');
  assert.deepEqual(data.aircraftTypes, [{ type: 'ATR72', seats: 70 }, { type: 'ATR42', seats: 46 }]);

  // v2 で保存されたデータ(新しい項目なし)を開き直すと、新しい項目を補って 新しい版で保存し直す。
  for (const key of ['aircraftTypes', 'flightDefaults']) storage.removeItem(`fsp2:${key}`);
  storage.setItem('fsp2:meta', JSON.stringify({ schemaVersion: 2, savedAt: '' }));
  const reopened = await openScheduleRepository(storage, nextId);
  assert.equal(reopened.repository.schemaVersion(), SCHEMA_VERSION);
  const upgraded = (await reopened.repository.load())!;
  assert.equal(upgraded.flightDefaults.length, 1);
  assert.equal(upgraded.aircraftTypes[0].seats, 70);
});

test('旧データの乗員セット・運航管理者セット・整備士セットとメモを、同じ名前のダイヤコードへ取り込む', async () => {
  const { storage } = buildLegacyStorage();
  storage.setItem('toki-crew-sets-v1', JSON.stringify({ Dbb: [{ id: 'crew-1', flights: ['BV401', 'BV101', 'BV999'] }, { id: 'crew-2', flights: ['BV101'] }] }));
  storage.setItem('toki-dispatch-sets-v1', JSON.stringify({ Dbb: [{ start: 480, machineId: 'M2' }, { start: 1000, duration: 500 }] }));
  storage.setItem('toki-mechanic-sets-v1', JSON.stringify({ Da: [{ start: 360, duration: 600, flightId: 'BV101' }] }));
  storage.setItem('toki-crew-sets-memo-v1', '乗員のメモ');
  const { repository } = await openScheduleRepository(storage, nextId);
  const data = (await repository.load())!;
  const b = data.dayCodes.find((d) => d.code === 'B')!;
  const a = data.dayCodes.find((d) => d.code === 'A')!;
  const numbers = (ids: string[]) => ids.map((id) => data.flights.find((f) => f.id === id)!.flightNumber);
  assert.deepEqual(data.crewSets.map((s) => [s.dayCodeId, numbers(s.flightIds)]), [
    [b.id, ['BV401', 'BV101']], // 無い便(BV999)は外す
    [b.id, []], // 別のセットに入っている便は、二重に入れない
  ]);
  const registration = (id: string | null) => data.aircraft.find((x) => x.id === id)?.registration ?? null;
  assert.deepEqual(
    data.staffShifts.map((s) => [s.role, s.dayCodeId, s.start, s.duration, registration(s.aircraftId)]),
    [
      ['mechanic', a.id, 360, 600, 'JA01QQ'], // 便BV101の機材(ダイヤAの'M1')
      ['dispatch', b.id, 480, 660, 'JA03QQ'], // ダイヤBの'M2'はJA03QQ
    ] // 旧データのダイヤの順(A→B)。24:00を超える枠(1000+500)は取り込まない
  );
  assert.equal(data.staffMemos.crew, '乗員のメモ');
});
