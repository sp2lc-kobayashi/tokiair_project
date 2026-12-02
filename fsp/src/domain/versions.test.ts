import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBackup, createBackup } from './backup.ts';
import { sha256Hex } from './hash.ts';
import { addFlight, addWeekRule, createDayCode, ensureSeason, isolateDay, updateFlight } from './operations.ts';
import { emptyScheduleData } from './types.ts';
import type { ScheduleData } from './types.ts';
import { diffSchedules } from './versionDiff.ts';
import {
  activeVersions, changedSinceVersion, collectPool, createVersion, exportVersionFile, hashOfSeason, importVersionFile, latestVersion,
  markExported, purgeVersionBody, purgeableVersions, removeVersion, restoreVersion, seasonData, upgradeVersions, verifyVersion, versionData, versionName,
} from './versions.ts';

let n = 0;
const newId = () => `v${++n}`;

function setup() {
  const data: ScheduleData = emptyScheduleData();
  data.airports = [{ code: 'KIJ', name: '新潟' }, { code: 'OKD', name: '札幌' }, { code: 'XXX', name: '未使用' }];
  data.aircraft = [{ id: 'ac1', registration: 'JA01QQ', type: 'ATR72', shortName: '', serviceStart: '' }];
  data.aircraftTypes = [{ type: 'ATR72', seats: 72 }, { type: 'ATR42', seats: 46 }];
  ensureSeason(data, 'W', 2026);
  const a = createDayCode(data, 'W2026', 'A', newId);
  const f1 = addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV101', from: 'KIJ', to: 'OKD', dep: '10:00', arr: '11:35' }, newId);
  addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV102', from: 'OKD', to: 'KIJ', dep: '12:00', arr: '13:40' }, newId);
  addWeekRule(data, { seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [0, 1, 2, 3, 4, 5, 6], dayCodeId: a.id }, newId);
  return { data, a, f1 };
}
const at = (iso: string) => new Date(iso);

test('sha256: 既知の値', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Hex('あ').length, 64);
});

test('版の作成: 機材・型式・空港名は使われている分だけ写し、後から設定を変えても版は変わらない', () => {
  const { data } = setup();
  const v = createVersion(data, 'W2026', ' 航空局へ提出 ', newId, at('2026-10-31T03:00:00Z'));
  assert.equal(v.number, 1);
  assert.equal(v.note, '航空局へ提出');
  assert.equal(v.flightCount, 2);
  assert.deepEqual(v.body!.airports.map((a) => a.code).sort(), ['KIJ', 'OKD']);
  assert.deepEqual(v.body!.aircraftTypes.map((t) => t.type), ['ATR72']);
  data.airports[0].name = '変更後';
  data.aircraft[0].registration = 'JA99ZZ';
  const view = versionData(data, v);
  assert.equal(view.airports.find((a) => a.code === 'KIJ')!.name, '新潟');
  assert.equal(view.aircraft[0].registration, 'JA01QQ');
  assert.ok(verifyVersion(data, v));
  assert.throws(() => createVersion(data, 'S2027', '', newId), /見つかりません/);
  ensureSeason(data, 'S', 2027);
  assert.throws(() => createVersion(data, 'S2027', '', newId), /ダイヤコードがない/);
  assert.match(versionName(data, v), /^2026-10-3[01]_W2026$/);
});

test('版は便を共有する: 変わった便の分しか増えず、変更の有無はハッシュで分かる', () => {
  const { data, f1 } = setup();
  const v1 = createVersion(data, 'W2026', '', newId, at('2026-10-31T03:00:00Z'));
  assert.equal(Object.keys(data.versionFlights).length, 2);
  assert.equal(changedSinceVersion(data, v1), false);
  const v1b = createVersion(data, 'W2026', '', newId, at('2026-10-31T05:00:00Z'));
  assert.equal(Object.keys(data.versionFlights).length, 2); // 同じ内容なら増えない
  assert.equal(v1b.number, 2);
  assert.match(versionName(data, v1b), /_W2026 v2$/); // 同じ日に複数あれば番号が付く
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' });
  assert.equal(changedSinceVersion(data, v1), true);
  const v2 = createVersion(data, 'W2026', '', newId, at('2026-11-02T03:00:00Z'));
  assert.equal(Object.keys(data.versionFlights).length, 3); // 変わった1便だけ増える
  assert.equal(latestVersion(data, 'W2026')!.id, v2.id);
  assert.equal(hashOfSeason(data, 'W2026'), v2.hash);
});

test('差分: 変更・新設・運休と、ダイヤコードの割り当てが違う日', () => {
  const { data, a, f1 } = setup();
  const v1 = createVersion(data, 'W2026', '', newId);
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' });
  addFlight(data, a.id, { kind: 'regular', aircraftId: 'ac1', flightNumber: 'BV103', from: 'KIJ', to: 'OKD', dep: '15:00', arr: '16:35' }, newId);
  const day = isolateDay(data, '2026-11-04', 'A/1104', 'copy', newId);
  data.flights = data.flights.filter((f) => !(day.flightIds.includes(f.id) && f.flightNumber === 'BV102'));
  day.flightIds = day.flightIds.filter((id) => data.flights.some((f) => f.id === id));
  const diff = diffSchedules(versionData(data, v1), seasonData(data, 'W2026'), '2026-10-25', '2026-12-30');
  assert.deepEqual(diff.flights.map((f) => [f.kind, f.flightNumber]), [['変更', 'BV101'], ['新設', 'BV103'], ['運休', 'BV102']]);
  assert.deepEqual(diff.assignments, [{ label: 'A → A/1104', dates: ['2026-11-04'] }]);
  assert.equal(diff.same, false);
  assert.equal(diffSchedules(versionData(data, v1), versionData(data, v1), '2026-10-25', '2026-12-30').same, true);
});

test('論理削除と復元・物理削除(書き出し済みの削除済みだけ)・ファイルから戻す', () => {
  const { data, f1 } = setup();
  const v1 = createVersion(data, 'W2026', 'メモ', newId, at('2026-10-31T03:00:00Z'));
  updateFlight(data, f1.id, { dep: '10:30', arr: '12:05' });
  const v2 = createVersion(data, 'W2026', '', newId, at('2026-11-02T03:00:00Z'));
  removeVersion(data, v1.id);
  assert.deepEqual(activeVersions(data).map((v) => v.id), [v2.id]);
  assert.equal(latestVersion(data, 'W2026')!.id, v2.id);
  restoreVersion(data, v1.id);
  assert.equal(activeVersions(data).length, 2);
  assert.throws(() => restoreVersion(data, v1.id), /削除されていません/);
  assert.throws(() => purgeVersionBody(data, v1.id), /削除した版だけ/);
  removeVersion(data, v1.id);
  assert.throws(() => purgeVersionBody(data, v1.id), /書き出していない/);
  assert.equal(purgeableVersions(data).length, 0);
  const text = exportVersionFile(data, v1.id, at('2026-11-03T00:00:00Z'));
  markExported(data, v1.id);
  assert.equal(purgeableVersions(data).length, 1);
  const before = Object.keys(data.versionFlights).length;
  purgeVersionBody(data, v1.id);
  assert.equal(data.versions.find((v) => v.id === v1.id)!.body, null);
  assert.equal(Object.keys(data.versionFlights).length, before - 1); // v1だけが使っていた便が消える
  assert.throws(() => versionData(data, data.versions.find((v) => v.id === v1.id)!), /中身がありません/);
  // ファイルから戻す
  const restored = importVersionFile(data, text);
  assert.equal(restored.action, 'restored');
  assert.ok(verifyVersion(data, restored.version));
  assert.equal(restored.version.deletedAt !== null, true); // 削除済みのまま(復元は別の操作)
  assert.throws(() => importVersionFile(data, text), /すでにあります/);
  assert.equal(collectPool(data), 0);
});

test('版のファイル: 別の端末への取り込みと、書き換えの検出', () => {
  const { data } = setup();
  const v = createVersion(data, 'W2026', 'メモ', newId, at('2026-10-31T03:00:00Z'));
  const text = exportVersionFile(data, v.id);
  const other = emptyScheduleData();
  const imported = importVersionFile(other, text);
  assert.equal(imported.action, 'added');
  assert.equal(imported.version.id, v.id);
  assert.equal(imported.version.hash, v.hash);
  assert.equal(imported.version.note, 'メモ');
  assert.ok(verifyVersion(other, imported.version));
  const tampered = JSON.parse(text);
  tampered.content.flights[0].dep = '09:00';
  assert.throws(() => importVersionFile(emptyScheduleData(), JSON.stringify(tampered)), /一致しません/);
  assert.throws(() => importVersionFile(emptyScheduleData(), '{"format":"x"}'), /版のファイルではありません/);
  assert.throws(() => importVersionFile(emptyScheduleData(), 'xx'), /JSON/);
});

test('旧形式の版は新しい形に変わり、バックアップにも版と便のプールが入る', () => {
  const { data } = setup();
  const content = { flights: structuredClone(data.flights), dayCodes: structuredClone(data.dayCodes), weekRules: structuredClone(data.weekRules), calendar: [] };
  (data.versions as unknown[]).push({ id: 'old1', seasonKey: 'W2026', number: 3, sharedAt: '2026-10-01T00:00:00Z', note: 'x', snapshot: content });
  upgradeVersions(data);
  const v = data.versions[0];
  assert.equal(v.createdAt, '2026-10-01T00:00:00Z');
  assert.equal(v.number, 3);
  assert.ok(verifyVersion(data, v));
  const backup = createBackup(data);
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.data.versions.length, 1);
  assert.ok(verifyVersion(parsed.data, parsed.data.versions[0]));
  const broken = JSON.parse(JSON.stringify(backup));
  broken.data.versionFlights = {};
  assert.throws(() => parseBackup(JSON.stringify(broken)), /版が参照する便/);
});
