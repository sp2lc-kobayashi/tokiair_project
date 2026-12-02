/**
 * 確認画面のレポート。どれも ScheduleData と期間から ReportTable を作る。
 * 今のデータで埋められない列(勤務時間など)は、列ごと作らずに「拡張点」として注記する。
 */
import { eachDate, weekdayOf } from '../dates.ts';
import { formatBlock, toMinutes } from '../time.ts';
import type { FleetEvent, ScheduleData } from '../types.ts';
import { aircraftLabel, airportLabel, compressDates, monthOf, operatedFlights } from './common.ts';
import type { DateRange, ReportCell, ReportTable } from './common.ts';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const seatText = (seats: number, unknown: number): string =>
  unknown && !seats ? '未設定' : `${seats.toLocaleString('ja-JP')}${unknown ? `(未設定${unknown}便)` : ''}`;

/** 統合スケジュール: 日ごとに、運航するダイヤコード・便数・機材ごとの便を並べる。 */
export function integratedSchedule(data: ScheduleData, range: DateRange): ReportTable[] {
  const flights = operatedFlights(data, range);
  const byDate = new Map<string, typeof flights>();
  for (const item of flights) byDate.set(item.date, [...(byDate.get(item.date) ?? []), item]);
  const usedIds = new Set(flights.map((f) => f.aircraft?.id).filter(Boolean));
  const machines = data.aircraft.filter((a) => usedIds.has(a.id));
  const hasUnassigned = flights.some((f) => !f.aircraft);
  const columns = [
    { label: '日付' },
    { label: '曜日', align: 'center' as const },
    { label: 'コード', align: 'center' as const },
    { label: '便数', align: 'right' as const },
    { label: '提供座席数', align: 'right' as const },
    { label: 'BT', align: 'right' as const },
    ...machines.map((a) => ({ label: aircraftLabel(a) })),
    ...(hasUnassigned ? [{ label: '未割り当て' }] : []),
  ];
  const cellOf = (items: typeof flights) =>
    items.map((i) => `${i.flight.flightNumber} ${i.flight.from}-${i.flight.to} ${i.flight.dep}-${i.flight.arr}`).join('\n');
  const rows: ReportCell[][] = [];
  for (const date of eachDate(range.from, range.to)) {
    const items = byDate.get(date);
    if (!items) continue;
    const seats = items.reduce((sum, i) => sum + (i.seats ?? 0), 0);
    const unknown = items.filter((i) => i.seats === null).length;
    rows.push([
      date,
      WEEKDAYS[weekdayOf(date)],
      items[0].dayCode.code,
      items.length,
      seatText(seats, unknown),
      formatBlock(items.reduce((sum, i) => sum + i.blockMinutes, 0)),
      ...machines.map((a) => cellOf(items.filter((i) => i.aircraft?.id === a.id))),
      ...(hasUnassigned ? [cellOf(items.filter((i) => !i.aircraft))] : []),
    ]);
  }
  return [
    {
      title: '統合スケジュール',
      note: '【拡張点】機材変更(日別)・座席数変更・エラー件数の行は、データの移行後にこの表へ列を足す。',
      columns,
      rows,
    },
  ];
}

/** 空港別データ: 空港ごとの月別の出発・到着便数と、発着の一覧。 */
export function airportData(data: ScheduleData, range: DateRange): ReportTable[] {
  const flights = operatedFlights(data, range);
  const summary = new Map<string, { dep: number; arr: number }>();
  const movements: Array<{ airport: string; date: string; time: string; kind: string; flight: string; other: string }> = [];
  const bump = (airport: string, month: string, kind: 'dep' | 'arr') => {
    const key = `${airport}|${month}`;
    const entry = summary.get(key) ?? { dep: 0, arr: 0 };
    entry[kind]++;
    summary.set(key, entry);
  };
  for (const { date, flight } of flights) {
    bump(flight.from, monthOf(date), 'dep');
    bump(flight.to, monthOf(date), 'arr');
    movements.push({ airport: flight.from, date, time: flight.dep, kind: '出発', flight: flight.flightNumber, other: flight.to });
    movements.push({ airport: flight.to, date, time: flight.arr, kind: '到着', flight: flight.flightNumber, other: flight.from });
  }
  const summaryRows = [...summary.entries()]
    .map(([key, v]) => ({ airport: key.split('|')[0], month: key.split('|')[1], ...v }))
    .sort((a, b) => a.airport.localeCompare(b.airport) || a.month.localeCompare(b.month))
    .map((r): ReportCell[] => [airportLabel(data, r.airport), r.month, r.dep, r.arr]);
  movements.sort(
    (a, b) =>
      a.airport.localeCompare(b.airport) || a.date.localeCompare(b.date) || toMinutes(a.time) - toMinutes(b.time)
  );
  return [
    {
      title: '空港別 月別便数',
      note: '【拡張点】最長勤務時間・勤務時間別の便数は、勤務の定義を決めてから列を足す。',
      columns: [{ label: '空港' }, { label: '月' }, { label: '出発便', align: 'right' }, { label: '到着便', align: 'right' }],
      rows: summaryRows,
    },
    {
      title: '発着一覧',
      columns: [
        { label: '空港' }, { label: '日付' }, { label: '時刻' }, { label: '発着', align: 'center' },
        { label: '便名' }, { label: '相手先空港' },
      ],
      rows: movements.map((m): ReportCell[] => [airportLabel(data, m.airport), m.date, m.time, m.kind, m.flight, m.other]),
    },
  ];
}

/** 機材別データ: 機材ごとの便数・ブロックタイム(月別・累積)と、エンジン整備の期間。 */
export function aircraftData(data: ScheduleData, range: DateRange): ReportTable[] {
  const flights = operatedFlights(data, range);
  const machines = [...data.aircraft, undefined];
  const totals: ReportCell[][] = [];
  const monthly: ReportCell[][] = [];
  for (const machine of machines) {
    const own = flights.filter((f) => f.aircraft?.id === machine?.id);
    if (!own.length) continue;
    const days = new Set(own.map((f) => f.date)).size;
    const block = own.reduce((sum, f) => sum + f.blockMinutes, 0);
    totals.push([aircraftLabel(machine), machine?.type ?? '', days, own.length, formatBlock(block)]);
    const months = [...new Set(own.map((f) => monthOf(f.date)))].sort();
    let flightSum = 0;
    let blockSum = 0;
    for (const month of months) {
      const inMonth = own.filter((f) => monthOf(f.date) === month);
      const monthBlock = inMonth.reduce((sum, f) => sum + f.blockMinutes, 0);
      flightSum += inMonth.length;
      blockSum += monthBlock;
      monthly.push([aircraftLabel(machine), month, inMonth.length, formatBlock(monthBlock), flightSum, formatBlock(blockSum)]);
    }
  }
  const engine = data.events
    .filter((e) => e.title.includes('エンジン整備') && e.end >= range.from && e.start <= range.to)
    .sort((a, b) => a.start.localeCompare(b.start));
  const engineRow = (e: FleetEvent): ReportCell[] => [
    aircraftLabel(data.aircraft.find((a) => a.id === e.aircraftId)),
    e.start,
    e.end,
    eachDate(e.start, e.end).length,
    e.note,
  ];
  return [
    {
      title: '機材別 運航実績',
      columns: [
        { label: '機材' }, { label: '機種' }, { label: '運航日数', align: 'right' },
        { label: '便数', align: 'right' }, { label: 'BT', align: 'right' },
      ],
      rows: totals,
    },
    {
      title: '機材別 月別',
      columns: [
        { label: '機材' }, { label: '月' }, { label: '月別便数', align: 'right' }, { label: '月別BT', align: 'right' },
        { label: '累積便数', align: 'right' }, { label: '累積BT', align: 'right' },
      ],
      rows: monthly,
    },
    {
      title: 'エンジン整備',
      note: 'イベントのタイトルに「エンジン整備」を含むものを表示します。',
      columns: [
        { label: '機材' }, { label: '開始' }, { label: '終了' }, { label: '日数', align: 'right' }, { label: 'メモ' },
      ],
      rows: engine.map(engineRow),
    },
  ];
}

/** 路線別時刻表: 路線ごとに、同じ便名・時刻・機材の運航をまとめて、期間の便数・提供座席数・運航日を示す。 */
export function routeTimetable(data: ScheduleData, range: DateRange): ReportTable[] {
  interface Pattern {
    route: string;
    flightNumber: string;
    dep: string;
    arr: string;
    aircraft: string;
    codes: Set<string>;
    dates: string[];
    seats: number;
    unknown: number;
  }
  const patterns = new Map<string, Pattern>();
  for (const item of operatedFlights(data, range)) {
    const { flight } = item;
    const key = [flight.from, flight.to, flight.flightNumber, flight.dep, flight.arr, item.aircraft?.id ?? ''].join('|');
    let pattern = patterns.get(key);
    if (!pattern) {
      pattern = {
        route: `${flight.from}→${flight.to}`, flightNumber: flight.flightNumber, dep: flight.dep, arr: flight.arr,
        aircraft: aircraftLabel(item.aircraft), codes: new Set(), dates: [], seats: 0, unknown: 0,
      };
      patterns.set(key, pattern);
    }
    pattern.codes.add(item.dayCode.code);
    pattern.dates.push(item.date);
    if (item.seats === null) pattern.unknown++;
    else pattern.seats += item.seats;
  }
  const routes = new Map<string, Pattern[]>();
  for (const p of patterns.values()) routes.set(p.route, [...(routes.get(p.route) ?? []), p]);
  return [...routes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([route, list]) => {
      list.sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep) || a.flightNumber.localeCompare(b.flightNumber));
      return {
        title: route,
        columns: [
          { label: '便名' }, { label: '出発' }, { label: '到着' }, { label: '機材' }, { label: 'コード' },
          { label: '期間便数', align: 'right' as const }, { label: '期間提供席数', align: 'right' as const }, { label: '運航日' },
        ],
        rows: list.map((p): ReportCell[] => [
          p.flightNumber, p.dep, p.arr, p.aircraft, [...p.codes].sort().join('・'),
          p.dates.length, seatText(p.seats, p.unknown), compressDates(p.dates),
        ]),
        foot: [['合計', '', '', '', '', list.reduce((s, p) => s + p.dates.length, 0), '', '']],
      };
    });
}

/** ダイヤ一覧: 期間にかかるダイヤコードと、その便。 */
export function scheduleList(data: ScheduleData, range: DateRange): ReportTable[] {
  const operated = operatedFlights(data, range);
  const daysOf = new Map<string, string[]>();
  for (const item of operated) {
    const dates = daysOf.get(item.dayCode.id) ?? [];
    if (dates.at(-1) !== item.date) dates.push(item.date); // 同じ日の2便目以降は数えない
    daysOf.set(item.dayCode.id, dates);
  }
  const codes = data.dayCodes
    .filter((d) => daysOf.has(d.id))
    .sort((a, b) => a.seasonKey.localeCompare(b.seasonKey) || a.code.localeCompare(b.code, 'ja', { numeric: true }));
  const flightById = new Map(data.flights.map((f) => [f.id, f]));
  const aircraftById = new Map(data.aircraft.map((a) => [a.id, a]));
  const ruleText = (id: string) =>
    data.weekRules
      .filter((r) => r.dayCodeId === id)
      .map((r) => `${r.start.slice(5)}〜${r.end.slice(5)} ${[...r.weekdays].sort().map((w) => WEEKDAYS[w]).join('')}`)
      .join(' / ');
  const flightRows: ReportCell[][] = [];
  for (const code of codes)
    for (const id of code.flightIds) {
      const f = flightById.get(id);
      if (!f) continue;
      flightRows.push([
        code.code, f.flightNumber, `${f.from}→${f.to}`, f.dep, f.arr,
        aircraftLabel(f.aircraftId ? aircraftById.get(f.aircraftId) : undefined),
        f.kind === 'charter' ? 'チャーター' : '定期便',
      ]);
    }
  return [
    {
      title: 'ダイヤコード',
      columns: [
        { label: 'シーズン' }, { label: 'コード', align: 'center' }, { label: '便数', align: 'right' },
        { label: '期間の運航日数', align: 'right' }, { label: '運航日' }, { label: '週ダイヤ' },
      ],
      rows: codes.map((c): ReportCell[] => [
        c.seasonKey, c.code, c.flightIds.length, daysOf.get(c.id)!.length, compressDates(daysOf.get(c.id)!), ruleText(c.id),
      ]),
    },
    {
      title: 'ダイヤコード別 便一覧',
      columns: [
        { label: 'コード', align: 'center' }, { label: '便名' }, { label: '区間' }, { label: '出発' },
        { label: '到着' }, { label: '機材' }, { label: '種別' },
      ],
      rows: flightRows,
    },
  ];
}

