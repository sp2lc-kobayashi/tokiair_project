import { DEFAULT_AIRCRAFT_TYPES } from './display.ts';
import type { ScheduleData } from './types.ts';

/**
 * 古い版(v2)で保存したデータに、後から加えた項目の初期値を補う。
 *   v3: aircraftTypes(型式ごとの座席数)・flightDefaults(便名の既定値)・Aircraft.serviceStart(稼働開始日)
 * 項目が既にあれば何もしない。
 */
export function fillNewerFields(data: ScheduleData): ScheduleData {
  if (!Array.isArray(data.aircraftTypes) || !data.aircraftTypes.length)
    data.aircraftTypes = DEFAULT_AIRCRAFT_TYPES.map((t) => ({ ...t }));
  if (!Array.isArray(data.flightDefaults)) data.flightDefaults = [];
  for (const a of data.aircraft) if (typeof a.serviceStart !== 'string') a.serviceStart = '';
  return data;
}
