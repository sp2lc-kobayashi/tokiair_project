/**
 * 統合スケジュール。旧画面と同じく、日を列、項目を行にした1枚の表(区分・項目・内容と、日ごとのセル)にまとめる。
 *
 * 旧画面からの変更:
 * - チャーターは、チャーター便を持つ日に「○」を付ける(チャーター名・チャーターコードは持たない)。
 * - 座席数は機種ごとの座席数のみ。座席ブロック(座席数の変更)は未実装で、反映する場所は seatsFor()。
 * 空欄の行(メモ・予約座席数・Load Factor)は、データを移行・登録したら埋める拡張点として残す。
 */
import { eachDate, weekdayOf } from '../dates.ts';
import { dayCodeColor, eventColor } from '../display.ts';
import { holidayName } from '../holidays.ts';
import { seasonCalendar } from '../seasonView.ts';
import { formatBlock } from '../time.ts';
import type { Aircraft, DateString, ScheduleData } from '../types.ts';
import { aircraftLabel, operatedFlights } from './common.ts';
import type { DateRange, OperatedFlight, ReportTable } from './common.ts';

export interface IntegratedCell {
  text: string | number;
  /** セルの背景色。 */
  color?: string;
  /** 重ねたときに見せる詳細。 */
  detail?: string;
}

export interface IntegratedRow {
  group: string;
  label: string;
  detail: string;
  cells: IntegratedCell[];
  /** 機材ごとの稼働のセル(色を付けて見せる行)。 */
  fleet?: boolean;
}

export interface IntegratedDay {
  date: DateString;
  weekday: number;
  holiday: string;
}

export interface IntegratedModel {
  range: DateRange;
  days: IntegratedDay[];
  rows: IntegratedRow[];
  totals: { flights: number; regular: number; charter: number; block: number };
  /** 座席数が分からない定期便の数。 */
  missingSeats: number;
}

const empty: IntegratedCell = { text: '' };
const CHARTER_COLOR = '#eee5fa';
const WEEKDAYS = '日月火水木金土';

/** その日に運航できる機材(稼働開始日以降)。 */
const operating = (aircraft: Aircraft, date: DateString): boolean => !aircraft.serviceStart || aircraft.serviceStart <= date;

export function buildIntegrated(data: ScheduleData, range: DateRange): IntegratedModel {
  const dates = range.from <= range.to ? eachDate(range.from, range.to) : [];
  const days = dates.map((date) => ({ date, weekday: weekdayOf(date), holiday: holidayName(date) }));
  const flightsByDate = new Map<DateString, OperatedFlight[]>();
  for (const item of operatedFlights(data, range)) {
    const list = flightsByDate.get(item.date) ?? [];
    list.push(item);
    flightsByDate.set(item.date, list);
  }
  const eventsOn = (date: DateString) => data.events.filter((e) => e.start <= date && date <= e.end);

  // チェック(課題)の件数は、カレンダーと同じ計算を使う。
  const issueCount = new Map<DateString, number>();
  for (const season of data.seasons)
    if (season.end >= range.from && season.start <= range.to)
      for (const day of seasonCalendar(data, season)) issueCount.set(day.date, day.issues.length);

  const machines = data.aircraft.filter((a) => dates.some((d) => operating(a, d)));
  const rows: IntegratedRow[] = [];
  const add = (group: string, label: string, detail: string, cells: IntegratedCell[], fleet = false) =>
    rows.push({ group, label, detail, cells, fleet });
  const perDay = (fn: (date: DateString, flights: OperatedFlight[]) => IntegratedCell | string | number): IntegratedCell[] =>
    dates.map((date) => {
      const value = fn(date, flightsByDate.get(date) ?? []);
      return typeof value === 'object' ? value : { text: value };
    });

  add('全体', 'メモ', '定期便メモ', dates.map(() => empty)); // 拡張点: 日別メモの移行後に埋める

  for (const machine of machines)
    add('機材整備・イベント', aircraftLabel(machine), '整備・イベント', perDay((date) => {
      if (!operating(machine, date)) return empty;
      const events = eventsOn(date).filter((e) => e.aircraftId === machine.id);
      return {
        text: events.map((e) => e.title).join('\n'),
        color: events.length ? `${eventColor(events[0], data.aircraft)}22` : undefined,
        detail: events.map((e) => `${e.title} ${e.start}〜${e.end}`).join('\n'),
      };
    }));

  for (const machine of machines)
    add('機材', aircraftLabel(machine), '便数・稼働時間', perDay((date, flights) => {
      if (!operating(machine, date)) return empty;
      const own = flights.filter((f) => f.aircraft?.id === machine.id);
      return {
        text: own.length ? `${own.length}便\n${own[0].flight.dep}–${own[own.length - 1].flight.arr}` : '—',
        color: own.length ? '#edf4fb' : '#f7f8fa',
        detail: own.map((f) => `${f.flight.flightNumber} ${f.flight.from}−${f.flight.to} ${f.flight.dep}〜${f.flight.arr}`).join('\n'),
      };
    }), true);

  const machineName = (id: string) => aircraftLabel(data.aircraft.find((a) => a.id === id));
  add('機材', '使用不可機材', '全日運航不可', perDay((date) =>
    [...new Set(eventsOn(date).filter((e) => e.blocksAircraft).map((e) => machineName(e.aircraftId)))].join('\n')
  ));
  add('機材', 'ENG W/W', '対象機材', perDay((date) => {
    const names = [...new Set(eventsOn(date).filter((e) => e.title.includes('エンジン整備')).map((e) => machineName(e.aircraftId)))];
    return { text: names.join('\n'), color: names.length ? '#edf4fb' : undefined };
  }));

  add('ダイヤ', '定期便', 'ダイヤコード', perDay((_, flights) => {
    const code = flights[0]?.dayCode.code ?? '';
    return { text: code, color: code ? `${dayCodeColor(code)}22` : undefined };
  }));
  add('ダイヤ', 'チャーター', 'チャーター便あり', perDay((_, flights) =>
    flights.some((f) => f.flight.kind === 'charter') ? { text: '○', color: CHARTER_COLOR } : empty
  ));

  add('運航集計', '総便数', '定期便＋チャーター', perDay((_, flights) => flights.length || ''));
  add('運航集計', '総ブロックタイム', '時間＋分', perDay((_, flights) =>
    flights.length ? formatBlock(flights.reduce((sum, f) => sum + f.blockMinutes, 0)) : ''
  ));
  add('運航集計', 'チェック', 'エラー・注意の件数', perDay((date) => {
    const n = issueCount.get(date) ?? 0;
    return { text: n, color: n ? '#fff0f1' : '#edf6ef' };
  }));

  // 計画提供座席数: 定期便を、便名・区間ごとに1行。
  const regular = [...flightsByDate.values()].flat().filter((f) => f.flight.kind === 'regular');
  const lines = [...new Map(regular.map((f) => [`${f.flight.flightNumber}|${f.flight.from}|${f.flight.to}`, f.flight])).values()].sort(
    (a, b) => a.flightNumber.localeCompare(b.flightNumber, undefined, { numeric: true }) || (a.from + a.to).localeCompare(b.from + b.to)
  );
  let missingSeats = 0;
  const seatValues: Array<Array<number | '未設定' | ''>> = [];
  for (const line of lines) {
    const values = dates.map((date) => {
      const match = (flightsByDate.get(date) ?? []).find(
        (f) => f.flight.kind === 'regular' && f.flight.flightNumber === line.flightNumber && f.flight.from === line.from && f.flight.to === line.to
      );
      if (!match) return '' as const;
      if (match.seats === null) {
        missingSeats++;
        return '未設定' as const;
      }
      return match.seats;
    });
    seatValues.push(values);
    add('計画提供座席数', `${line.from}−${line.to}`, line.flightNumber, values.map((v) => ({ text: v })));
  }
  add('計画提供座席数', '合計', '定期便', dates.map((_, i) => {
    const values = seatValues.map((v) => v[i]);
    return { text: values.includes('未設定') ? '未設定' : values.reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0) };
  }));

  // 予約座席数: 予約データは持たないので空欄(拡張点)。
  for (const line of lines) add('予約座席数', `${line.from}−${line.to}`, line.flightNumber, dates.map(() => empty));
  add('予約座席数', '合計', '予約データ未登録', dates.map(() => empty));
  add('予約座席数', 'Load Factor', '予約データ未登録', dates.map(() => empty));

  const all = [...flightsByDate.values()].flat();
  return {
    range,
    days,
    rows,
    totals: {
      flights: all.length,
      regular: regular.length,
      charter: all.length - regular.length,
      block: all.reduce((sum, f) => sum + f.blockMinutes, 0),
    },
    missingSeats,
  };
}

/** Excel用の表。画面と同じ行・列で、色は付けない。 */
export function integratedTables(model: IntegratedModel): ReportTable[] {
  return [
    {
      title: '統合スケジュール',
      columns: [
        { label: '区分' },
        { label: '項目' },
        { label: '内容・便名' },
        ...model.days.map((d) => ({
          label: `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8))}(${WEEKDAYS[d.weekday]})`,
          align: 'center' as const,
        })),
      ],
      rows: model.rows.map((r) => [r.group, r.label, r.detail, ...r.cells.map((c) => c.text)]),
    },
  ];
}
