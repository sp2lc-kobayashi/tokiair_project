/**
 * 2つのダイヤ(版どうし、または版と作成中のシーズン)の差分。
 * 日ごとに、運航する便とダイヤコードを比べ、変更・新設・運休の便と、ダイヤコードの割り当てが違う日を求める。
 * 便は便名で対応を取る(複製した便は id が違っても、同じ便名なら同じ便とみなす)。
 */
import { eachDate } from './dates.ts';
import { flightsOnDate, resolveDay } from './resolve.ts';
import { toMinutes } from './time.ts';
import type { DateString, Flight, ScheduleData } from './types.ts';
import { compressDates } from './reports/common.ts';

export type DiffKind = '変更' | '新設' | '運休';

export interface FlightDiff {
  kind: DiffKind;
  flightNumber: string;
  route: string;
  /** 比べる前・後の出発〜到着('08:00-09:20')。無ければ空。 */
  before: string;
  after: string;
  dates: DateString[];
}

export interface AssignmentDiff {
  /** 'A → B'(運航なしは「なし」)。 */
  label: string;
  dates: DateString[];
}

export interface ScheduleDiff {
  from: DateString;
  to: DateString;
  flights: FlightDiff[];
  assignments: AssignmentDiff[];
  /** 差分がない。 */
  same: boolean;
}

const signature = (f: Flight): string => `${f.from}>${f.to} ${f.dep}-${f.arr}`;
const times = (f: Flight | undefined): string => (f ? `${f.dep}-${f.arr}` : '');

/** 期間 [from, to] の日ごとに、before と after を比べる。 */
export function diffSchedules(before: ScheduleData, after: ScheduleData, from: DateString, to: DateString): ScheduleDiff {
  const groups = new Map<string, FlightDiff>();
  const assigned = new Map<string, AssignmentDiff>();
  if (from <= to)
    for (const date of eachDate(from, to)) {
      const bCode = resolveDay(before, date)?.dayCode.code ?? 'なし';
      const aCode = resolveDay(after, date)?.dayCode.code ?? 'なし';
      if (bCode !== aCode) {
        const label = `${bCode} → ${aCode}`;
        const g = assigned.get(label) ?? { label, dates: [] };
        g.dates.push(date);
        assigned.set(label, g);
      }
      const b = new Map(flightsOnDate(before, date).map((f) => [f.flightNumber, f]));
      const a = new Map(flightsOnDate(after, date).map((f) => [f.flightNumber, f]));
      const add = (kind: DiffKind, bf: Flight | undefined, af: Flight | undefined) => {
        const f = (af ?? bf)!;
        const key = [kind, f.flightNumber, bf ? signature(bf) : '', af ? signature(af) : ''].join('|');
        const g = groups.get(key) ?? {
          kind,
          flightNumber: f.flightNumber,
          route: `${(bf ?? f).from}→${(bf ?? f).to}`,
          before: times(bf),
          after: times(af),
          dates: [],
        };
        g.dates.push(date);
        groups.set(key, g);
      };
      for (const [number, bf] of b) {
        const af = a.get(number);
        if (!af) add('運休', bf, undefined);
        else if (signature(af) !== signature(bf)) add('変更', bf, af);
      }
      for (const [number, af] of a) if (!b.has(number)) add('新設', undefined, af);
    }
  const order: Record<DiffKind, number> = { 変更: 0, 新設: 1, 運休: 2 };
  const flights = [...groups.values()].sort(
    (x, y) =>
      order[x.kind] - order[y.kind] ||
      x.flightNumber.localeCompare(y.flightNumber) ||
      toMinutes((x.after || x.before).slice(0, 5)) - toMinutes((y.after || y.before).slice(0, 5))
  );
  const assignments = [...assigned.values()];
  return { from, to, flights, assignments, same: !flights.length && !assignments.length };
}

export const datesText = (dates: DateString[]): string => compressDates(dates);
