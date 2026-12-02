/**
 * 大きなデータ(10年・20シーズン分)で、主要な操作にかかる時間を測る。
 * 目安は0.2秒。基準は回帰の検出用で、超えたら設計を見直すきっかけにする。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScheduleStore } from '../app/scheduleStore.ts';
import type { ScheduleRepository } from '../repository/scheduleRepository.ts';
import { checkDay } from './checks.ts';
import { addWeekRule, createDayCode, ensureSeason, setCalendarEntry, updateFlight } from './operations.ts';
import { flightsOfDayCode } from './resolve.ts';
import { seasonCalendar } from './seasonView.ts';
import { toClock } from './time.ts';
import { emptyScheduleData } from './types.ts';
import type { ScheduleData } from './types.ts';

const BUDGET_MS = 200;

function largeData(): ScheduleData {
  let n = 0;
  const newId = () => `id${++n}`;
  const data = emptyScheduleData();
  data.airports = ['KIJ', 'OKD', 'NGO', 'UKB', 'HSG'].map((code) => ({ code, name: code }));
  data.aircraft = ['JA01QQ', 'JA02QQ', 'JA03QQ', 'JA04QQ'].map((r, i) => ({ id: `ac${i}`, registration: r, type: 'ATR72', shortName: '' }));
  for (let year = 2026; year <= 2035; year++)
    for (const kind of ['S', 'W'] as const) {
      const season = ensureSeason(data, kind, year);
      for (let c = 0; c < 10; c++) {
        const code = createDayCode(data, season.key, `${'ABCDEFGHIJ'[c]}`, newId);
        for (let i = 0; i < 24; i++) {
          const dep = 360 + i * 40;
          const flight = {
            id: newId(),
            flightNumber: `BV${100 + i}`,
            from: i % 2 ? 'OKD' : 'KIJ',
            to: i % 2 ? 'KIJ' : 'OKD',
            dep: toClock(dep),
            arr: toClock(dep + 35),
            aircraftId: `ac${i % 4}`,
            kind: 'regular' as const,
            color: null,
            colorManual: false,
          };
          data.flights.push(flight);
          code.flightIds.push(flight.id);
        }
      }
      const codes = data.dayCodes.filter((d) => d.seasonKey === season.key);
      addWeekRule(data, { seasonKey: season.key, start: season.start, end: season.end, weekdays: [5, 6, 0, 1], dayCodeId: codes[0].id }, newId);
      addWeekRule(data, { seasonKey: season.key, start: season.start, end: season.end, weekdays: [2, 3, 4], dayCodeId: codes[1].id }, newId);
      for (let i = 0; i < 30; i++) {
        const date = new Date(Date.parse(`${season.start}T00:00:00Z`) + i * 5 * 86_400_000).toISOString().slice(0, 10);
        setCalendarEntry(data, date, codes[2 + (i % 8)].id);
      }
      data.events.push({ id: newId(), title: '整備', aircraftId: 'ac0', start: season.start, end: season.start, category: 'maintenance', blocksAircraft: true, note: '', color: null });
    }
  return data;
}

function time(label: string, fn: () => void): number {
  fn(); // 1回目(JITの準備)は測らない。
  const start = performance.now();
  fn();
  const ms = performance.now() - start;
  console.log(`  ${label}: ${ms.toFixed(1)}ms`);
  return ms;
}

test('大きなデータでも、主要な操作は目安の時間内に終わる', async () => {
  const data = largeData();
  assert.ok(data.flights.length >= 4800);
  const season = data.seasons[10];

  assert.ok(time('シーズンのカレンダー計算', () => void seasonCalendar(data, season)) < BUDGET_MS);

  const code = data.dayCodes.find((d) => d.seasonKey === season.key)!;
  assert.ok(
    time('1日分の課題チェック', () =>
      void checkDay(flightsOfDayCode(data, code), code, season.start, { airports: data.airports, aircraft: data.aircraft, events: data.events })
    ) < BUDGET_MS
  );

  const saved: string[] = [];
  const repository: ScheduleRepository = {
    load: async () => null,
    save: async (d) => void saved.push(JSON.stringify(d)),
  };
  const store = createScheduleStore(repository, data);
  const flightId = code.flightIds[0];
  let minute = 0;
  assert.ok(
    time('便の時刻を変更(取り消し用の控えを含む)', () =>
      store.mutate((d) => updateFlight(d, flightId, { dep: toClock(400 + (minute += 5)), arr: toClock(435 + minute) }))
    ) < BUDGET_MS
  );
  assert.ok(time('変更後のカレンダー再計算', () => void seasonCalendar(store.raw(), season)) < BUDGET_MS);
  assert.ok(time('取り消し', () => store.undo()) < BUDGET_MS);
  assert.ok(time('保存', () => void store.flush()) < BUDGET_MS);
  assert.ok(saved.length > 0);
});
