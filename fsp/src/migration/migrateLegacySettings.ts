/**
 * 旧アプリの設定のうち、新しいデータ(ScheduleData)に項目ができたものを取り込む。旧キーは読むだけで変更しない。
 *   便名の既定値  toki-flight-defaults-v1        { 'BV401': { from, to, block(分), color } }
 *   稼働開始日    toki-machine-service-start-v1  { 機材名: 'YYYY-MM-DD' }
 *   型式の座席数  toki-aircraft-capacities-v1    { ATR72: 72, ATR42: 46 }
 *   乗員セット・運航管理者セット・整備士セット(migrateLegacyStaffSets.ts)
 * 新アプリで既に設定した内容は上書きしない(便名の既定値は、無い便名だけ追加する)。
 */
import { isValidDate } from '../domain/dates.ts';
import { fillNewerFields } from '../domain/normalize.ts';
import type { ScheduleData } from '../domain/types.ts';
import type { ReadableStorage } from './migrateLegacy.ts';
import { importLegacyStaffSets } from './migrateLegacyStaffSets.ts';
import { unpackLegacy } from './unpackLegacy.ts';

const read = (storage: ReadableStorage, key: string): Record<string, any> | null => {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const value = JSON.parse(unpackLegacy(raw));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export function importLegacySettings(data: ScheduleData, storage: ReadableStorage): void {
  fillNewerFields(data);
  const airports = new Set(data.airports.map((a) => a.code));

  for (const [id, p] of Object.entries(read(storage, 'toki-flight-defaults-v1') ?? {})) {
    const flightNumber = id.normalize('NFKC').trim().toUpperCase();
    if (!/^BV\d{1,6}$/.test(flightNumber) || data.flightDefaults.some((d) => d.flightNumber === flightNumber)) continue;
    if (!p || !airports.has(p.from) || !airports.has(p.to) || !Number.isInteger(p.block) || p.block < 1 || p.block > 1439) continue;
    const color = /^#[0-9a-f]{6}$/i.test(p.color ?? '') ? p.color : '#5373af';
    data.flightDefaults.push({ flightNumber, from: p.from, to: p.to, blockMinutes: p.block, color });
  }

  for (const [name, day] of Object.entries(read(storage, 'toki-machine-service-start-v1') ?? {})) {
    const aircraft = data.aircraft.find((a) => a.registration === name);
    if (aircraft && !aircraft.serviceStart && isValidDate(day)) aircraft.serviceStart = day;
  }

  const capacities = read(storage, 'toki-aircraft-capacities-v1') ?? {};
  for (const t of data.aircraftTypes) {
    const n = Number(capacities[t.type]);
    if (Number.isInteger(n) && n >= 1 && n <= 100) t.seats = n;
  }

  importLegacyStaffSets(data, storage);
}
