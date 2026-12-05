/**
 * 路線別(便別)データ。同じ便名・時刻の運航を「時刻パターン」にまとめ、路線(または便名)ごとに並べる。
 * 画面(ui/review/RoutePanel.vue)は rich なモデル(RoutePattern)を、Excel は routeTables() が作る表を使う。
 */
import { eachDate, weekdayOf } from '../dates.ts';
import { toMinutes } from '../time.ts';
import type { ScheduleData } from '../types.ts';
import { aircraftLabel, compressDates, monthOf, operatedFlights } from './common.ts';
import type { DateRange, ReportCell, ReportTable } from './common.ts';

export interface RouteDay {
  code: string;
  machine: string;
  /** 提供座席数と、機材の座席数。分からなければ null。 */
  seats: number | null;
  baseSeats: number | null;
}

export interface RoutePattern {
  id: string;
  from: string;
  to: string;
  flightNumber: string;
  dep: string;
  arr: string;
  kind: 'regular' | 'charter';
  days: Map<string, RouteDay>;
  machines: Set<string>;
  codes: Set<string>;
}

export interface RouteFilter {
  /** 路線ごとにまとめるか、便名ごとにまとめるか。 */
  group: 'route' | 'flight';
  /** 空なら全て。 */
  kind: '' | 'regular' | 'charter';
  /** 'KIJ–OKD' 形式の路線。空なら全ての路線。 */
  routes: string[];
  /** 便別のとき、特定の便名だけ。空なら全て。 */
  flight: string;
}

export const defaultRouteFilter = (): RouteFilter => ({ group: 'route', kind: '', routes: [], flight: '' });

export const routeKey = (p: Pick<RoutePattern, 'from' | 'to'>): string => `${p.from}–${p.to}`;

/** 新潟(KIJ)を先頭にした路線の並び。往復は同じ路線として隣り合わせ、往路→復路の順。 */
function compareRoutePatterns(a: RoutePattern, b: RoutePattern): number {
  const pair = (p: RoutePattern) =>
    [p.from, p.to].sort((l, r) => (l === 'KIJ' ? -1 : r === 'KIJ' ? 1 : l.localeCompare(r)));
  const first = pair(a);
  const second = pair(b);
  return (
    first.join('–').localeCompare(second.join('–')) ||
    Number(a.from !== first[0]) - Number(b.from !== second[0]) ||
    toMinutes(a.dep) - toMinutes(b.dep) ||
    a.flightNumber.localeCompare(b.flightNumber, undefined, { numeric: true })
  );
}

export function buildRoutePatterns(data: ScheduleData, range: DateRange): RoutePattern[] {
  const patterns = new Map<string, RoutePattern>();
  for (const item of operatedFlights(data, range)) {
    const { flight } = item;
    const key = JSON.stringify([flight.from, flight.to, flight.flightNumber, flight.dep, flight.arr, flight.kind]);
    let pattern = patterns.get(key);
    if (!pattern) {
      pattern = {
        id: `route-pattern-${patterns.size}`,
        from: flight.from,
        to: flight.to,
        flightNumber: flight.flightNumber,
        dep: flight.dep,
        arr: flight.arr,
        kind: flight.kind,
        days: new Map(),
        machines: new Set(),
        codes: new Set(),
      };
      patterns.set(key, pattern);
    }
    const machine = item.aircraft
      ? aircraftLabel(item.aircraft) + (item.aircraft.type ? ` / ${item.aircraft.type}` : '')
      : '未割り当て';
    pattern.days.set(item.date, { code: item.dayCode.code, machine, seats: item.seats, baseSeats: item.baseSeats });
    pattern.machines.add(machine);
    pattern.codes.add(item.dayCode.code);
  }
  return [...patterns.values()].sort(compareRoutePatterns);
}

export function filterRoutePatterns(patterns: RoutePattern[], filter: RouteFilter): RoutePattern[] {
  return patterns.filter(
    (p) =>
      (!filter.routes.length || filter.routes.includes(routeKey(p))) &&
      (!filter.kind || p.kind === filter.kind) &&
      (filter.group !== 'flight' || !filter.flight || p.flightNumber === filter.flight)
  );
}

export interface SeatTotals {
  flights: number;
  seats: number;
  baseSeats: number;
  blocked: number;
  /** 座席数が分からない便の数。 */
  missing: number;
  missingBase: number;
}

export function seatTotals(days: RouteDay[]): SeatTotals {
  const total: SeatTotals = { flights: days.length, seats: 0, baseSeats: 0, blocked: 0, missing: 0, missingBase: 0 };
  for (const day of days) {
    if (day.seats === null) total.missing++;
    else total.seats += day.seats;
    if (day.baseSeats === null) total.missingBase++;
    else total.baseSeats += day.baseSeats;
    if (day.seats !== null && day.baseSeats !== null) total.blocked += Math.max(0, day.baseSeats - day.seats);
  }
  return total;
}

export function seatText(total: SeatTotals, base = false): string {
  const missing = base ? total.missingBase : total.missing;
  const value = base ? total.baseSeats : total.seats;
  if (total.flights && missing === total.flights) return `未設定(${missing}便)`;
  return `${value.toLocaleString('ja-JP')}席${missing ? ` ＋ 未設定${missing}便` : ''}`;
}

/** 運航曜日('毎日'・'月・火・金')と、最初と最後の運航日。 */
export function patternDates(pattern: RoutePattern): { first: string; last: string; weekdays: string } {
  const days = [...pattern.days.keys()].sort();
  const weekdays = new Set(days.map(weekdayOf));
  const order = [1, 2, 3, 4, 5, 6, 0] as const;
  return {
    first: days[0],
    last: days[days.length - 1],
    weekdays: weekdays.size === 7 ? '毎日' : order.filter((w) => weekdays.has(w)).map((w) => '日月火水木金土'[w]).join('・'),
  };
}

export interface RouteGroup {
  key: string;
  title: string;
  subtitle: string;
  patterns: RoutePattern[];
}

export function routeGroups(data: ScheduleData, patterns: RoutePattern[], byFlight: boolean): RouteGroup[] {
  const groupKey = (p: RoutePattern) => (byFlight ? p.flightNumber : `${p.from}–${p.to}`);
  const keys = [...new Set(patterns.map(groupKey))];
  if (byFlight) keys.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const name = (code: string) => data.airports.find((a) => a.code === code)?.name ?? '';
  return keys.map((key) => {
    const rows = patterns.filter((p) => groupKey(p) === key);
    const first = rows[0];
    return {
      key,
      title: byFlight ? key : `${first.from} → ${first.to}`,
      subtitle: byFlight
        ? [...new Set(rows.map((p) => `${p.from} → ${p.to}`))].join(' ／ ')
        : `${name(first.from)} → ${name(first.to)}`,
      patterns: rows,
    };
  });
}

export const groupDays = (group: RouteGroup): RouteDay[] => group.patterns.flatMap((p) => [...p.days.values()]);

/** 期間の月('2026-10'の並び)。 */
export const monthsOf = (range: DateRange): string[] =>
  range.from > range.to ? [] : [...new Set(eachDate(range.from, range.to).map(monthOf))];

/** 表(Excel用)。画面は同じモデルを RoutePanel が描く。 */
export function routeTables(
  data: ScheduleData,
  range: DateRange,
  filter: RouteFilter = defaultRouteFilter(),
  view: 'timetable' | 'seats' | 'both' = 'both'
): ReportTable[] {
  const byFlight = filter.group === 'flight';
  const patterns = filterRoutePatterns(buildRoutePatterns(data, range), filter);
  const groups = routeGroups(data, patterns, byFlight);
  const tables: ReportTable[] = [];
  if (view !== 'seats')
    for (const group of groups) {
      const total = seatTotals(groupDays(group));
      tables.push({
        title: `${byFlight ? '便' : '路線'} ${group.title}`,
        note: group.subtitle,
        columns: [
          { label: byFlight ? '路線' : '便名' }, { label: '出発' }, { label: '到着' }, { label: '機材' }, { label: 'コード' },
          { label: '期間便数', align: 'right' }, { label: '期間提供席数', align: 'right' }, { label: '運航日' },
        ],
        rows: group.patterns.map((p): ReportCell[] => {
          const dates = patternDates(p);
          return [
            (byFlight ? `${p.from} → ${p.to}` : p.flightNumber) + (p.kind === 'charter' ? '(チャーター)' : ''),
            p.dep, p.arr, [...p.machines].join('\n'), [...p.codes].sort().join('・'),
            p.days.size, seatText(seatTotals([...p.days.values()])),
            `${p.days.size}日／${dates.weekdays} ${dates.first}〜${dates.last}\n${compressDates([...p.days.keys()])}`,
          ];
        }),
        foot: [[`${byFlight ? '便別' : '路線別'}合計`, '', '', '', '', total.flights, seatText(total), '']],
      });
    }
  if (view !== 'timetable') {
    const months = monthsOf(range);
    const row = (label: string, days: RouteDay[], monthDays: (m: string, all: RouteDay[]) => RouteDay[]): ReportCell[] => {
      const total = seatTotals(days);
      return [
        label, total.flights, seatText(total, true), total.blocked, seatText(total),
        ...months.map((m) => {
          const monthly = seatTotals(monthDays(m, days));
          return `${seatText(monthly)} (${monthly.flights}便)`;
        }),
      ];
    };
    const overall = patterns.flatMap((p) => [...p.days.entries()]);
    const byMonth = (m: string, entries: Array<[string, RouteDay]>) => entries.filter(([d]) => d.startsWith(m)).map(([, v]) => v);
    tables.push({
      title: `${byFlight ? '便別' : '路線別'} 提供座席数`,
      note: '座席ブロックは確認済みの席数(座席数変更は未実装のため、今は常に0)。',
      columns: [
        { label: byFlight ? '便名' : '路線' }, { label: '運航便数', align: 'right' }, { label: '機材座席数', align: 'right' },
        { label: '座席ブロック', align: 'right' }, { label: '期間提供座席数', align: 'right' },
        ...months.map((m) => ({ label: m.replace('-', '年') + '月', align: 'right' as const })),
      ],
      rows: groups.map((g) => {
        const entries = g.patterns.flatMap((p) => [...p.days.entries()]);
        return row(g.title, groupDays(g), (m) => byMonth(m, entries));
      }),
      foot: [row('合計', overall.map(([, v]) => v), (m) => byMonth(m, overall))],
    });
  }
  return tables;
}
