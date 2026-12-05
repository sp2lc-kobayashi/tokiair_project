import { DEFAULT_AIRCRAFT_TYPES } from './display.ts';
import type { ScheduleData } from './types.ts';
import { upgradeVersions } from './versions.ts';

/**
 * 古い版(v2)で保存したデータに、後から加えた項目の初期値を補う。
 *   v3: aircraftTypes(型式ごとの座席数)・flightDefaults(便名の既定値)・Aircraft.serviceStart(稼働開始日)
 *   v4: turnSettings(最短の折り返し時間と、新しいダイヤコードの初期値)
 *   v5: 版管理(版の形が変わり、versionFlights が加わった)
 * 項目が既にあれば何もしない。
 */
export function fillNewerFields(data: ScheduleData): ScheduleData {
  if (!Array.isArray(data.aircraftTypes) || !data.aircraftTypes.length)
    data.aircraftTypes = DEFAULT_AIRCRAFT_TYPES.map((t) => ({ ...t }));
  if (!Array.isArray(data.flightDefaults)) data.flightDefaults = [];
  const t = data.turnSettings;
  const valid = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 240;
  if (!t || !valid(t.minMinutes) || !valid(t.defaultMinutes) || t.defaultMinutes < t.minMinutes) {
    // 既存のダイヤコードの折り返し時間を、そのままエラーにしないよう、最短は既存の最小値(30分以下)にする。
    const minMinutes = Math.min(30, ...(data.dayCodes ?? []).map((d) => d.settings.turnMinutes));
    data.turnSettings = { minMinutes, defaultMinutes: Math.max(30, minMinutes) };
  }
  for (const a of data.aircraft) if (typeof a.serviceStart !== 'string') a.serviceStart = '';
  upgradeVersions(data); // v5: 版管理(旧形式の版を新しい形にし、versionFlights を補う)
  return data;
}
