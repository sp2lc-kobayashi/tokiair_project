import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildXlsx, sheetNames, tablesToSheets } from '../../export/xlsx.ts';
import { addEvent, addFlight, addWeekRule, createDayCode, ensureSeason, isolateDay, updateFlight } from '../operations.ts';
import { emptyScheduleData } from '../types.ts';
import type { ScheduleData } from '../types.ts';
import { compressDates, operatedFlights } from './common.ts';
import { createVersion } from '../versions.ts';
import { buildNotice, changeSummary, comparisonSections, dataForSource, defaultNoticeSettings, table1Data } from './notice.ts';
import { noticeHtml } from './noticeHtml.ts';
import { buildNoticeDocx } from '../../export/noticeDocx.ts';
import { aircraftData, airportData, scheduleList } from './reports.ts';
import { buildIntegrated, integratedTables } from './integrated.ts';
import { defaultRouteFilter, routeTables } from './route.ts';

let n = 0;
const newId = () => `r${++n}`;
const RANGE = { from: '2026-10-25', to: '2026-11-07' };

/** W2026: 毎日 A。便は BV101(KIJ→OKD)と BV102(OKD→KIJ)。 */
function setup() {
  const data: ScheduleData = emptyScheduleData();
  data.airports = [{ code: 'KIJ', name: '新潟' }, { code: 'OKD', name: '札幌' }];
  data.aircraft = [{ id: 'ac1', registration: 'JA01QQ', type: 'ATR72', shortName: '', serviceStart: '' }];
  data.aircraftTypes = [{ type: 'ATR72', seats: 72 }];
  ensureSeason(data, 'W', 2026);
  const a = createDayCode(data, 'W2026', 'A', newId);
  const input = { kind: 'regular' as const, aircraftId: 'ac1' };
  const f1 = addFlight(data, a.id, { ...input, flightNumber: 'BV101', from: 'KIJ', to: 'OKD', dep: '10:00', arr: '11:35' }, newId);
  addFlight(data, a.id, { ...input, flightNumber: 'BV102', from: 'OKD', to: 'KIJ', dep: '12:00', arr: '13:40' }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: a.id }, newId);
  return { data, a, f1 };
}

test('期間内の運航便を日付順に取り出し、座席数は型式から求める', () => {
  const { data } = setup();
  const flights = operatedFlights(data, RANGE);
  assert.equal(flights.length, 14 * 2);
  assert.equal(flights[0].date, '2026-10-25');
  assert.equal(flights[0].flight.flightNumber, 'BV101');
  assert.equal(flights[0].seats, 72);
  assert.deepEqual(operatedFlights(data, { from: '2026-11-07', to: '2026-10-25' }), []);
});

test('統合スケジュール・空港・機材・路線・ダイヤ一覧が、期間の便数と一致する', () => {
  const { data } = setup();
  const model = buildIntegrated(data, RANGE);
  assert.equal(model.days.length, 14);
  const row = (group: string, label: string) => model.rows.find((r) => r.group === group && r.label === label)!;
  assert.equal(row('運航集計', '総便数').cells[0].text, 2);
  assert.equal(row('ダイヤ', '定期便').cells[0].text, 'A');
  assert.equal(row('ダイヤ', 'チャーター').cells[0].text, '');
  assert.equal(row('機材', 'JA01QQ').cells[0].text, '2便\n10:00–13:40');
  assert.equal(row('計画提供座席数', 'KIJ−OKD').cells[0].text, 72);
  assert.equal(row('計画提供座席数', '合計').cells[0].text, 144);
  assert.equal(model.totals.flights, 28);
  assert.equal(integratedTables(model)[0].columns.length, 3 + 14);
  const [monthly, movements] = airportData(data, RANGE);
  assert.equal(movements.rows.length, 14 * 4);
  assert.equal(monthly.rows.reduce((sum, r) => sum + (r[2] as number), 0), 28);
  const [totals] = aircraftData(data, RANGE);
  assert.equal(totals.rows[0][3], 28);
  const routes = routeTables(data, RANGE);
  assert.deepEqual(routes.map((t) => t.title), ['路線 KIJ → OKD', '路線 OKD → KIJ', '路線別 提供座席数']);
  assert.equal(routes[0].rows[0][5], 14);
  assert.match(String(routes[0].rows[0][7]), /10\/25〜11\/7$/);
  assert.equal(routes[2].foot![0][1], 28);
  assert.equal(routes[2].foot![0][4], `${(28 * 72).toLocaleString('ja-JP')}席`);
  const byFlight = routeTables(data, RANGE, { ...defaultRouteFilter(), group: 'flight', flight: 'BV102' }, 'timetable');
  assert.deepEqual(byFlight.map((t) => t.title), ['便 BV102']);
  assert.equal(routeTables(data, RANGE, { ...defaultRouteFilter(), kind: 'charter' }, 'timetable').length, 0);
  const [codes, list] = scheduleList(data, RANGE);
  assert.equal(codes.rows[0][3], 14);
  assert.equal(list.rows.length, 2);
});

test('エンジン整備は、タイトルにそれを含むイベントだけを機材別データに出す', () => {
  const { data } = setup();
  addEvent(data, { title: 'エンジン整備', aircraftId: 'ac1', start: '2026-10-28', end: '2026-10-30', blocksAircraft: true, note: '', color: null }, newId);
  addEvent(data, { title: 'AOG', aircraftId: 'ac1', start: '2026-11-01', end: '2026-11-01', blocksAircraft: true, note: '', color: null }, newId);
  const engine = aircraftData(data, RANGE)[2];
  assert.equal(engine.rows.length, 1);
  assert.equal(engine.rows[0][3], 3);
});

const NOTICE_RANGE = { from: '2026-10-25', to: '2026-12-30' };
const notice = (current: ScheduleData, changed: ScheduleData) =>
  buildNotice(current, changed, { current: NOTICE_RANGE, changed: NOTICE_RANGE }, defaultNoticeSettings());

test('届出書: 版と作成中のシーズンを曜日パターンで比べ、変更・新設を路線ごとに求める', () => {
  const { data, a, f1 } = setup();
  const v1 = createVersion(data, 'W2026', '', newId);
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' });
  addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV103', from: 'KIJ', to: 'OKD', dep: '15:00', arr: '16:35' }, newId);
  const result = notice(dataForSource(data, { kind: 'version', id: v1.id }), dataForSource(data, { kind: 'season', key: 'W2026' }));
  assert.equal(result.model.hub, 'KIJ');
  assert.equal(result.model.changed, 2);
  const annexRows = result.annex!.list[0].rows;
  assert.deepEqual(annexRows.map((r) => [r.f.id, r.kind]), [['BV101', 'chg'], ['BV102', 'same'], ['BV103', 'new']]);
  assert.deepEqual(table1Data(result.model)[0].rows[0], { period: '10月25日-12月30日', cur: '7 往復/週', now: '10.5 往復/週', diff: '＋3.5 往復/週' });
  const html = noticeHtml(defaultNoticeSettings(), result);
  assert.match(html, /別紙１/);
  assert.match(html, /BV103/);
  assert.match(noticeHtml({ ...defaultNoticeSettings(), mode: 'table' }, result), /運航路線（使用空港名で記載）/);
  const docx = buildNoticeDocx(defaultNoticeSettings(), result);
  assert.equal(docx[0], 0x50);
  assert.ok(new TextDecoder().decode(docx).includes('運航計画変更届出書'));
  assert.throws(() => dataForSource(data, { kind: 'version', id: 'none' }));
});

test('この日だけ別コード(複製)にした日は、例外日(除外)として届出書に出る', () => {
  const { data } = setup();
  const before = structuredClone(data);
  const day = isolateDay(data, '2026-11-04', 'A/1104', 'copy', newId);
  data.flights = data.flights.filter((f) => !(day.flightIds.includes(f.id) && f.flightNumber === 'BV102'));
  day.flightIds = day.flightIds.filter((id) => data.flights.some((f) => f.id === id));
  const result = notice(before, data);
  assert.equal(result.model.changed, 1);
  assert.match(noticeHtml({ ...defaultNoticeSettings(), mode: 'table' }, result), /11\/4 除外/);
});

test('届出書の別紙: ダイヤコードごとに新設・廃止・変更を判定し、カレンダーは旧→新で示す', () => {
  const { data, a, f1 } = setup();
  const b = createDayCode(data, 'W2026', 'B', newId);
  addFlight(data, b.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV201', from: 'KIJ', to: 'OKD', dep: '09:00', arr: '10:35' }, newId);
  data.weekRules = [];
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-11-14', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: a.id }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-11-15', end: '2026-12-30', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: b.id }, newId);
  const current = structuredClone(data);
  // 変更後: A の BV101 を 10:30 に、BV102 を廃止して BV103 を新設。B は廃止、C を新設。
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' });
  data.flights = data.flights.filter((f) => f.flightNumber !== 'BV102');
  a.flightIds = a.flightIds.filter((id) => data.flights.some((f) => f.id === id));
  addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV103', from: 'OKD', to: 'KIJ', dep: '15:00', arr: '16:35' }, newId);
  const c = createDayCode(data, 'W2026', 'C', newId);
  addFlight(data, c.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV301', from: 'KIJ', to: 'OKD', dep: '08:00', arr: '09:35' }, newId);
  data.weekRules = [];
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-11-14', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: a.id }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-11-15', end: '2026-12-30', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: c.id }, newId);
  const annex = notice(current, data).annex!;
  const sum = annex.list.map((x) => [x.name, x.status, x.rows.map((r) => `${r.f.id}:${r.kind}`).join(',')]);
  assert.deepEqual(sum, [
    ['A', 'both', 'BV101:chg,BV102:gone,BV103:new'],
    ['B', 'abolished', 'BV201:gone'],
    ['C', 'new', 'BV301:new'],
  ]);
  const a0 = annex.list[0].rows;
  assert.equal(a0.find((r) => r.f.id === 'BV101')!.note, '現行 10:00発 11:35着');
  const days = annex.months.flatMap((m) => m.days);
  assert.equal(days.find((d) => d.iso === '2026-11-01')!.code, 'A');
  assert.equal(days.find((d) => d.iso === '2026-11-20')!.code, 'B→C');
});

test('届出書の変更点一覧: 便名ごとの区分と変わった項目、件数、同じコードでも内容が変わった日', () => {
  const { data, a, f1 } = setup();
  const before = structuredClone(data);
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' }); // BV101 の時刻だけを変える(ダイヤコードはAのまま)
  addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV103', from: 'KIJ', to: 'OKD', dep: '15:00', arr: '16:35' }, newId);
  const result = notice(before, data);
  const rows = comparisonSections(result.model).flatMap((s) => s.groups.flatMap((g) => g.rows));
  const bv101 = rows.find((r) => r.id === 'BV101')!;
  assert.equal(bv101.kind, 'chg');
  assert.deepEqual(bv101.changed, { dep: true, arr: true, days: false });
  assert.equal(rows.find((r) => r.id === 'BV103')!.kind, 'new');
  assert.equal(rows.find((r) => r.id === 'BV102')!.kind, 'same');
  assert.deepEqual(changeSummary(result.model).totals, { chg: 1, new: 1, gone: 0, same: 1 });
  // カレンダーはコードが同じ A でも、運航が変わった日として示す
  const day = result.annex!.months.flatMap((m) => m.days).find((d) => d.iso === '2026-11-01')!;
  assert.deepEqual([day.code, day.changed], ['A', true]);
  assert.ok(result.annex!.changedDays > 0);
  assert.equal(result.annex!.list.find((c) => c.name === 'A')!.changed, true);
  const html = noticeHtml(defaultNoticeSettings(), result);
  assert.match(html, /別紙１　変更点一覧/);
  assert.match(html, /別紙２　運航カレンダー/);
  assert.match(html, /別紙３　ダイヤコード別運航表/);
  assert.match(html, /<tr class="k-chg">/);
  assert.match(html, /class="was">10:00/); // 現行の発時刻に取り消し線
  assert.match(html, /class="hit">10:30/); // 変更後の発時刻を太字・下線
  const unchanged = notice(before, before);
  assert.equal(unchanged.annex!.changedDays, 0);
});

test('日付のまとめ表示', () => {
  assert.equal(compressDates(['2026-10-25', '2026-10-26', '2026-10-28']), '10/25〜10/26, 10/28');
});

test('xlsx: zip の先頭とシート名の整理、改行・特殊文字の扱い', () => {
  const bytes = buildXlsx(tablesToSheets([{ title: 'a/b', columns: [{ label: 'x' }], rows: [['<&>'], [1], ['a\nb']] }]));
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('&lt;&amp;&gt;'));
  assert.ok(text.includes('name="a_b"'));
  assert.deepEqual(sheetNames(['A', 'a', 'x'.repeat(40)]).map((s) => s.length), [1, 3, 31]);
});

test('統合スケジュール: チャーター便を持つ日だけ「○」、座席数が不明なら合計は未設定', () => {
  const { data, a } = setup();
  const day = isolateDay(data, '2026-10-26', 'A/1026', 'share', newId);
  addFlight(data, day.id, { kind: 'charter', aircraftId: null, flightNumber: 'CH1', from: 'KIJ', to: 'OKD', dep: '15:00', arr: '16:35' }, newId);
  const model = buildIntegrated(data, RANGE);
  const charter = model.rows.find((r) => r.group === 'ダイヤ' && r.label === 'チャーター')!;
  assert.deepEqual(charter.cells.map((c) => c.text).filter(Boolean), ['○']);
  assert.equal(charter.cells[1].text, '○'); // 10/26
  assert.equal(model.totals.charter, 1);
  assert.ok(a);
});
