import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackup, parseBackup } from './backup.ts';
import { emptyScheduleData } from './types.ts';

function sample() {
  const data = emptyScheduleData();
  data.aircraftTypes = [{ type: 'ATR72', seats: 70 }];
  data.seasons = [{ key: 'W2026', kind: 'W', year: 2026, start: '2026-10-25', end: '2027-03-27' }];
  data.flights = [{ id: 'f1', flightNumber: 'BV401', from: 'KIJ', to: 'OKD', dep: '10:00', arr: '11:35', aircraftId: null, kind: 'regular', color: null, colorManual: false }];
  data.dayCodes = [{ id: 'd1', seasonKey: 'W2026', code: 'A', flightIds: ['f1'], settings: { turnMinutes: 30, constraints: [], aircraftBases: [] } }];
  data.weekRules = [{ id: 'r1', seasonKey: 'W2026', start: '2026-10-25', end: '2026-12-30', weekdays: [0, 1], dayCodeId: 'd1' }];
  data.calendar = [{ date: '2026-12-24', dayCodeId: 'd1' }];
  return data;
}

test('作ったバックアップを、そのまま読み戻せる', () => {
  const data = sample();
  const text = JSON.stringify(createBackup(data, new Date('2026-12-02T00:00:00Z')));
  const restored = parseBackup(text);
  assert.deepEqual(restored.data, data);
  assert.equal(restored.createdAt, '2026-12-02T00:00:00.000Z');
});

test('古い版(v2)のバックアップは、新しい項目を補って読み込める', () => {
  const file = JSON.parse(JSON.stringify(createBackup(sample())));
  file.schemaVersion = 2;
  delete file.data.aircraftTypes;
  delete file.data.flightDefaults;
  const { data } = parseBackup(JSON.stringify(file));
  assert.deepEqual(data.aircraftTypes.map((t) => t.type), ['ATR72', 'ATR42']);
  assert.deepEqual(data.flightDefaults, []);
});

test('壊れたバックアップは、理由を付けて拒否する', () => {
  const good = JSON.parse(JSON.stringify(createBackup(sample())));
  const bad = (edit: (f: any) => void) => {
    const f = JSON.parse(JSON.stringify(good));
    edit(f);
    return () => parseBackup(JSON.stringify(f));
  };
  assert.throws(() => parseBackup('{'), /JSON/);
  assert.throws(() => parseBackup('{"a":1}'), /バックアップファイルではありません/);
  assert.throws(bad((f) => (f.schemaVersion = 99)), /未対応/);
  assert.throws(bad((f) => delete f.data.flights), /便がありません/);
  assert.throws(bad((f) => f.data.flights.push(f.data.flights[0])), /重複/);
  assert.throws(bad((f) => (f.data.dayCodes[0].flightIds = ['zzz'])), /存在しない便/);
  assert.throws(bad((f) => (f.data.weekRules[0].dayCodeId = 'zzz')), /存在しないダイヤコード/);
  assert.throws(bad((f) => (f.data.calendar[0].dayCodeId = 'zzz')), /存在しないダイヤコード/);
});
