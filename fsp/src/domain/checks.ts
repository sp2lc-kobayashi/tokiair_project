/**
 * ある日の運航の課題(エラー・注意)を調べる。旧アプリの Toki.check と同じ規則。
 * 画面に依存しない純粋な関数で、その日のダイヤコードの便・設定と、機材イベントから計算する。
 *
 * 課題の種類ごとに、1つの関数にしてある(下の CHECKS に一覧)。各関数は同じ入力(CheckInput)を受け取り、
 * 見つけた課題の配列を返す。何をエラーにするかは、関数名の下の説明を読めばわかる。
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
  /** 前日に運航する便(前日が運航なし、または季節の初日なら省略)。前日の最終便と当日の最初の便のつながりを調べる。 */
  previousDayFlights?: Flight[];
}

/** 課題の種類ごとの関数が受け取る入力。 */
interface CheckInput {
  flights: Flight[];
  dayCode: DayCode;
  date: DateString;
  context: CheckContext;
  /** 機材ごとの便。出発時刻の順。機材が未割り当ての便は含まない。 */
  byAircraft: Map<Id, Flight[]>;
  airportName: (code: string) => string;
  aircraftName: (id: Id) => string;
}

type Check = (input: CheckInput) => Issue[];

const error = (message: string, flightIds: Id[]): Issue => ({ severity: 'error', message, flightIds });
const warning = (message: string, flightIds: Id[]): Issue => ({ severity: 'warning', message, flightIds });

// ---- 空港・委託先などの時間制約(DayCodeSettings.constraints) ----

const actionLabel = { dep: '出発', arr: '到着' } as const;
const constraintLabel = { airport: '空港運用時間', contractor: '委託先対応時間', other: '制約時間' };

/** 制約の空港で発着する便の、その発着(出発・到着)を並べる。 */
function* constrainedMovements({ flights, dayCode, airportName }: CheckInput) {
  for (const constraint of dayCode.settings.constraints)
    for (const flight of flights)
      for (const [airport, time, action] of [
        [flight.from, flight.dep, actionLabel.dep],
        [flight.to, flight.arr, actionLabel.arr],
      ] as const) {
        if (airport !== constraint.airport) continue;
        const inside =
          constraint.start <= constraint.end
            ? time >= constraint.start && time <= constraint.end
            : time >= constraint.start || time <= constraint.end;
        yield {
          flight,
          constraint,
          time,
          inside,
          where: `${flight.flightNumber}：${airportName(airport)}の${action} ${time}`,
          note: constraint.name ? `（${constraint.name}）` : '',
        };
      }
}

/**
 * 【エラー】制約の時間帯(開始〜終了。終了が開始より前なら日をまたぐ帯)の外で、その空港を発着している。
 * 空港運用時間・委託先対応時間・その他の制約のどれでも判定する。
 */
const outsideConstraintHours: Check = (input) =>
  [...constrainedMovements(input)]
    .filter((m) => !m.inside)
    .map((m) =>
      error(
        `${m.where} は${constraintLabel[m.constraint.kind]} ${m.constraint.start}〜${m.constraint.end}${m.note}の範囲外です。`,
        [m.flight.id]
      )
    );

/** 【注意】空港運用時間の開始ちょうどに発着している(開港時刻ちょうど)。 */
const atOpeningTime: Check = (input) =>
  [...constrainedMovements(input)]
    .filter((m) => m.inside && m.constraint.kind === 'airport' && m.time === m.constraint.start)
    .map((m) => warning(`${m.where} は開港時刻 ${m.constraint.start}${m.note}ちょうどです。`, [m.flight.id]));

/** 【注意】空港運用時間の終了まで30分未満で発着している(閉港30分前を超えている)。 */
const nearClosingTime: Check = (input) =>
  [...constrainedMovements(input)]
    .filter((m) => m.inside && m.constraint.kind === 'airport')
    .map((m) => ({ m, remaining: (toMinutes(m.constraint.end) - toMinutes(m.time) + 1440) % 1440 }))
    .filter(({ remaining }) => remaining < 30)
    .map(({ m, remaining }) =>
      warning(
        `${m.where} は閉港時刻 ${m.constraint.end}${m.note}まで${remaining}分です（閉港30分前を超えています）。`,
        [m.flight.id]
      )
    );

// ---- 機材 ----

/** 【エラー】その日が「運航不可」のイベントの期間にあたる機材に、便が割り当てられている。 */
const aircraftUnavailable: Check = ({ flights, date, context, aircraftName }) =>
  context.events
    .filter((e) => e.blocksAircraft && e.start <= date && date <= e.end)
    .flatMap((e) => {
      const assigned = flights.filter((f) => f.aircraftId === e.aircraftId);
      return assigned.length
        ? [
            error(
              `${aircraftName(e.aircraftId)}：${e.title}（${e.start}〜${e.end}）中に${assigned.length}便が割り当てられています。`,
              assigned.map((f) => f.id)
            ),
          ]
        : [];
    });

/** 【エラー】機材が割り当てられていない便がある。 */
const aircraftUnassigned: Check = ({ flights }) =>
  flights.filter((f) => !f.aircraftId).map((f) => error(`${f.flightNumber}：機材が未割り当てです。`, [f.id]));

// ---- 便そのもの ----

/** 【エラー】到着時刻が出発時刻以前(同日内で到着しない)。 */
const arrivalNotAfterDeparture: Check = ({ flights }) =>
  flights
    .filter((f) => toMinutes(f.arr) <= toMinutes(f.dep))
    .map((f) => error(`${f.flightNumber}：到着時刻は出発時刻より後にしてください（同日内）。`, [f.id]));

/** 【エラー】出発空港と到着空港が同じ。 */
const sameAirport: Check = ({ flights }) =>
  flights.filter((f) => f.from === f.to).map((f) => error(`${f.flightNumber}：出発・到着空港が同じです。`, [f.id]));

/**
 * 【エラー】同じダイヤコードの中に、同じ便名の便が複数ある(便名は、ダイヤコードの中で一意にする)。
 * 違うダイヤコードに同じ便名があるのは問題ない。ここでは、1つのダイヤコードの便だけを見る。
 */
const duplicateFlightNumber: Check = ({ flights }) => {
  const byNumber = new Map<string, Flight[]>();
  for (const f of flights) {
    const key = f.flightNumber.trim();
    if (key) byNumber.set(key, [...(byNumber.get(key) ?? []), f]);
  }
  return [...byNumber]
    .filter(([, list]) => list.length > 1)
    .map(([number, list]) => error(`${number}：同じダイヤコードに同じ便名が${list.length}便あります。便名は重複しないようにしてください。`, list.map((f) => f.id)));
};

// ---- 同じ機材の、前後の便の関係 ----

/** 【エラー】同じ機材に割り当てた便の運航時間(出発〜到着)が重なっている。 */
const aircraftOverlap: Check = ({ byAircraft, aircraftName }) => {
  const issues: Issue[] = [];
  for (const [aircraftId, sorted] of byAircraft)
    for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length; j++)
        if (toMinutes(sorted[j].dep) < toMinutes(sorted[i].arr))
          issues.push(
            error(
              `${aircraftName(aircraftId)}：${sorted[i].flightNumber} と ${sorted[j].flightNumber} の運航時間が重複しています。`,
              [sorted[i].id, sorted[j].id]
            )
          );
  return issues;
};

/** 同じ機材で、出発時刻の順に隣り合う便の組(前の便, 次の便, 間の分数)。 */
function* consecutivePairs(byAircraft: Map<Id, Flight[]>) {
  for (const [aircraftId, sorted] of byAircraft)
    for (let i = 1; i < sorted.length; i++) {
      const [prev, next] = [sorted[i - 1], sorted[i]];
      yield { aircraftId, prev, next, gap: toMinutes(next.dep) - toMinutes(prev.arr) };
    }
}

/** 【エラー】前の便の到着地と、次の便の出発地が違う(機材が移動できていない)。 */
const routeDisconnected: Check = ({ byAircraft, aircraftName, airportName }) =>
  [...consecutivePairs(byAircraft)]
    .filter(({ prev, next }) => prev.to !== next.from)
    .map(({ aircraftId, prev, next }) =>
      error(
        `${aircraftName(aircraftId)}：${prev.flightNumber} 到着地 ${airportName(prev.to)} から ${next.flightNumber} 出発地 ${airportName(next.from)} へつながりません。`,
        [prev.id, next.id]
      )
    );

/** 【エラー】つながる2便の間(折り返し)が、設定の「最短の折り返し時間」より短い。 */
const turnBelowMinimum: Check = ({ byAircraft, context, aircraftName }) => {
  const minTurn = context.minTurnMinutes ?? 0;
  return [...consecutivePairs(byAircraft)]
    .filter(({ prev, next, gap }) => prev.to === next.from && gap >= 0 && gap < minTurn)
    .map(({ aircraftId, prev, next, gap }) =>
      error(
        `${aircraftName(aircraftId)}：${prev.flightNumber} → ${next.flightNumber} の折り返しは ${gap} 分（最短 ${minTurn} 分未満）。`,
        [prev.id, next.id]
      )
    );
};

/**
 * 【エラー】つながる2便の間(折り返し)が、そのダイヤコードの「折り返し時間」より短い。
 * 最短の折り返し時間を下回るものは turnBelowMinimum で出すので、ここでは重ねて出さない。
 */
const turnBelowDayCodeSetting: Check = ({ byAircraft, dayCode, context, aircraftName }) => {
  const minTurn = context.minTurnMinutes ?? 0;
  const { turnMinutes } = dayCode.settings;
  return [...consecutivePairs(byAircraft)]
    .filter(({ prev, next, gap }) => prev.to === next.from && gap >= minTurn && gap < turnMinutes)
    .map(({ aircraftId, prev, next, gap }) =>
      error(
        `${aircraftName(aircraftId)}：${prev.flightNumber} → ${next.flightNumber} の折り返しは ${gap} 分（設定 ${turnMinutes} 分未満）。`,
        [prev.id, next.id]
      )
    );
};

/**
 * 【エラー】前日の最後の便の到着地と、当日の最初の便の出発地が違う(機材が夜の間に移動できない)。
 * 同じ機材どうしで比べる。前日に運航のない機材や、前日が運航なしの日は調べない。
 */
const overnightDisconnected: Check = ({ byAircraft, context, aircraftName, airportName }) => {
  const previous = context.previousDayFlights;
  if (!previous?.length) return [];
  const issues: Issue[] = [];
  for (const [aircraftId, sorted] of byAircraft) {
    const last = previous
      .filter((f) => f.aircraftId === aircraftId)
      .sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep))
      .at(-1);
    const first = sorted[0];
    if (last && last.to !== first.from)
      issues.push(
        error(
          `${aircraftName(aircraftId)}：前日の最終便 ${last.flightNumber} の到着地 ${airportName(last.to)} から、${first.flightNumber} の出発地 ${airportName(first.from)} へつながりません。`,
          [first.id]
        )
      );
  }
  return issues;
};

/** 課題の種類の一覧。課題はこの順に並ぶ。 */
export const CHECKS: ReadonlyArray<Check> = [
  outsideConstraintHours,
  atOpeningTime,
  nearClosingTime,
  aircraftUnavailable,
  aircraftUnassigned,
  arrivalNotAfterDeparture,
  sameAirport,
  duplicateFlightNumber,
  aircraftOverlap,
  routeDisconnected,
  turnBelowMinimum,
  turnBelowDayCodeSetting,
  overnightDisconnected,
];

export function checkDay(flights: Flight[], dayCode: DayCode, date: DateString, context: CheckContext): Issue[] {
  const byAircraft = new Map<Id, Flight[]>();
  for (const f of flights) if (f.aircraftId) byAircraft.set(f.aircraftId, [...(byAircraft.get(f.aircraftId) ?? []), f]);
  for (const list of byAircraft.values()) list.sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep));

  const input: CheckInput = {
    flights,
    dayCode,
    date,
    context,
    byAircraft,
    airportName: (code) => context.airports.find((a) => a.code === code)?.name ?? code,
    aircraftName: (id) => context.aircraft.find((a) => a.id === id)?.registration ?? '不明な機材',
  };
  return CHECKS.flatMap((check) => check(input));
}
