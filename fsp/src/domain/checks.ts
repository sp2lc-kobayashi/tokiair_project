/**
 * ある日の運航の課題(エラー・注意)を調べる。旧アプリの Toki.check と同じ規則。
 * 画面に依存しない純粋な関数で、その日のダイヤコードの便・設定と、機材イベントから計算する。
 */
import { toMinutes } from './time.ts';
import type { Airport, Aircraft, DateString, DayCode, FleetEvent, Flight, Id } from './types.ts';

export interface Issue {
  /** error: 運航できない・規則違反 / warning: 注意 */
  severity: 'error' | 'warning';
  message: string;
  /** 関係する便。 */
  flightIds: Id[];
}

export interface CheckContext {
  airports: Airport[];
  aircraft: Aircraft[];
  events: FleetEvent[];
  /** 最短の折り返し時間(分)。ダイヤコードの設定がこれより短くても、最短で判定する。 */
  minTurnMinutes?: number;
}

const actionLabel = { dep: '出発', arr: '到着' } as const;
const constraintLabel = { airport: '空港運用時間', contractor: '委託先対応時間', other: '制約時間' };

export function checkDay(
  flights: Flight[],
  dayCode: DayCode,
  date: DateString,
  context: CheckContext
): Issue[] {
  const issues: Issue[] = [];
  const add = (severity: Issue['severity'], message: string, ids: Id[]) =>
    issues.push({ severity, message, flightIds: ids });
  const airportName = (code: string) =>
    context.airports.find((a) => a.code === code)?.name ?? code;
  const aircraftName = (id: Id) =>
    context.aircraft.find((a) => a.id === id)?.registration ?? '不明な機材';
  const { turnMinutes, constraints } = dayCode.settings;
  const minTurn = context.minTurnMinutes ?? 0;

  // 空港・委託先などの時間制約
  for (const c of constraints)
    for (const f of flights)
      for (const [airport, time, action] of [
        [f.from, f.dep, actionLabel.dep],
        [f.to, f.arr, actionLabel.arr],
      ] as const) {
        if (airport !== c.airport) continue;
        const inside =
          c.start <= c.end ? time >= c.start && time <= c.end : time >= c.start || time <= c.end;
        const note = c.name ? `（${c.name}）` : '';
        if (!inside) {
          add(
            'error',
            `${f.flightNumber}：${airportName(airport)}の${action} ${time} は${constraintLabel[c.kind]} ${c.start}〜${c.end}${note}の範囲外です。`,
            [f.id]
          );
          continue;
        }
        if (c.kind !== 'airport') continue;
        if (time === c.start)
          add(
            'warning',
            `${f.flightNumber}：${airportName(airport)}の${action} ${time} は開港時刻 ${c.start}${note}ちょうどです。`,
            [f.id]
          );
        const remaining = (toMinutes(c.end) - toMinutes(time) + 1440) % 1440;
        if (remaining < 30)
          add(
            'warning',
            `${f.flightNumber}：${airportName(airport)}の${action} ${time} は閉港時刻 ${c.end}${note}まで${remaining}分です（閉港30分前を超えています）。`,
            [f.id]
          );
      }

  // 機材が使えない期間
  for (const e of context.events)
    if (e.blocksAircraft && e.start <= date && date <= e.end) {
      const assigned = flights.filter((f) => f.aircraftId === e.aircraftId);
      if (assigned.length)
        add(
          'error',
          `${aircraftName(e.aircraftId)}：${e.title}（${e.start}〜${e.end}）中に${assigned.length}便が割り当てられています。`,
          assigned.map((f) => f.id)
        );
    }

  // 便ごとの基本的な整合性
  for (const f of flights) {
    if (!f.aircraftId) add('error', `${f.flightNumber}：機材が未割り当てです。`, [f.id]);
    if (toMinutes(f.arr) <= toMinutes(f.dep))
      add('error', `${f.flightNumber}：到着時刻は出発時刻より後にしてください（同日内）。`, [f.id]);
    if (f.from === f.to) add('error', `${f.flightNumber}：出発・到着空港が同じです。`, [f.id]);
  }

  // 機材ごとの重複・接続・折り返し
  const byAircraft = new Map<Id, Flight[]>();
  for (const f of flights)
    if (f.aircraftId) byAircraft.set(f.aircraftId, [...(byAircraft.get(f.aircraftId) ?? []), f]);
  for (const [aircraftId, list] of byAircraft) {
    const name = aircraftName(aircraftId);
    const sorted = [...list].sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep));
    for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length; j++)
        if (toMinutes(sorted[j].dep) < toMinutes(sorted[i].arr))
          add(
            'error',
            `${name}：${sorted[i].flightNumber} と ${sorted[j].flightNumber} の運航時間が重複しています。`,
            [sorted[i].id, sorted[j].id]
          );
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      const gap = toMinutes(b.dep) - toMinutes(a.arr);
      if (a.to !== b.from)
        add(
          'error',
          `${name}：${a.flightNumber} 到着地 ${airportName(a.to)} から ${b.flightNumber} 出発地 ${airportName(b.from)} へつながりません。`,
          [a.id, b.id]
        );
      else if (gap >= 0 && gap < minTurn)
        add(
          'error',
          `${name}：${a.flightNumber} → ${b.flightNumber} の折り返しは ${gap} 分（最短 ${minTurn} 分未満）。`,
          [a.id, b.id]
        );
      else if (gap >= 0 && gap < turnMinutes)
        add(
          'error',
          `${name}：${a.flightNumber} → ${b.flightNumber} の折り返しは ${gap} 分（設定 ${turnMinutes} 分未満）。`,
          [a.id, b.id]
        );
    }
  }
  return issues;
}
