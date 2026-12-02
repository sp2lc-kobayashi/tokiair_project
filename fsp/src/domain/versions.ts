import { clone } from './clone.ts';
import type { ScheduleData, ScheduleVersion } from './types.ts';

/** シーズンの、版として写すデータ。 */
export function seasonSnapshot(data: ScheduleData, seasonKey: string): ScheduleVersion['snapshot'] {
  const dayCodes = data.dayCodes.filter((d) => d.seasonKey === seasonKey);
  const flightIds = new Set(dayCodes.flatMap((d) => d.flightIds));
  return clone({
    flights: data.flights.filter((f) => flightIds.has(f.id)),
    dayCodes,
    weekRules: data.weekRules.filter((r) => r.seasonKey === seasonKey),
    calendar: data.calendar.filter((c) => dayCodes.some((d) => d.id === c.dayCodeId)),
  });
}

/** シーズンの最新の版。 */
export const latestVersion = (data: ScheduleData, seasonKey: string): ScheduleVersion | null =>
  data.versions
    .filter((v) => v.seasonKey === seasonKey)
    .reduce<ScheduleVersion | null>((latest, v) => (!latest || v.number > latest.number ? v : latest), null);

/** 最新の版を共有した後に、シーズンのデータが変わったか。 */
export function changedSinceVersion(data: ScheduleData, version: ScheduleVersion): boolean {
  return JSON.stringify(seasonSnapshot(data, version.seasonKey)) !== JSON.stringify(version.snapshot);
}
