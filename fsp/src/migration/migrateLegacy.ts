/**
 * 旧アプリ(legacy)のlocalStorageの内容を、新しいデータモデル(ScheduleData)へ変換する。
 *
 * 旧データを読むだけで、旧キーには一切書き込まない。画面にも依存しない。
 * 新アプリには、旧データ用の画面や分岐は持たせない。旧形式を知っているのは、このフォルダだけである。
 *
 * 旧形式の要点:
 *  - ダイヤ(plan、名前が'A'などのダイヤコード)は、全日付分の days と、機材・制約のコピーを丸ごと抱えている。
 *  - plan.data.flights が、そのダイヤコードの「便の雛形」。period.dates が、そのダイヤを適用する日付の一覧。
 *  - planLibrary.assignments[日付] = planId が、日付ごとの「運航するダイヤ」の確定結果。
 *  - 便の id は便名であり、機材の id は plan ごとのローカルな'M1'などである。
 */
import { addDays, eachDate, isValidDate, weekdayOf } from '../domain/dates.ts';
import { createSeason, parseSeasonKey, seasonContaining, seasonKey } from '../domain/season.ts';
import { emptyScheduleData } from '../domain/types.ts';
import type {
  Aircraft,
  Airport,
  CalendarEntry,
  Constraint,
  DateString,
  DayCode,
  Flight,
  Id,
  ScheduleData,
  Weekday,
  WeekRule,
} from '../domain/types.ts';
import { unpackLegacy } from './unpackLegacy.ts';

/** 旧データを読み出すための、最小限のストレージ。localStorageがそのまま当てはまる。 */
export interface ReadableStorage {
  getItem(key: string): string | null;
}

export const LEGACY_KEYS = {
  library: 'toki-plan-library-v1',
  state: 'toki-dec2026-v1',
  airports: 'toki-airports-v1',
  airportNames: 'toki-airport-display-names-v1',
  events: 'toki-fleet-events-v1',
} as const;

export interface MigrationReport {
  /** 旧データが見つかったか。false なら初期データを返している。 */
  foundLegacyData: boolean;
  /** 利用者の確認が必要な点、または新モデルへ移せずに残した点。 */
  warnings: string[];
  /** 変換後に全日付を旧データと突き合わせた結果、運航するダイヤが食い違った日数。0であること。 */
  mismatchedDays: number;
}

export interface MigrationResult {
  data: ScheduleData;
  report: MigrationReport;
}

// 旧データは型を持たない。形がバラバラであることが、このフォルダが存在する理由なので、緩く受ける。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const DEFAULT_AIRPORTS: Airport[] = [
  { code: 'KIJ', name: '新潟' },
  { code: 'OKD', name: '札幌' },
  { code: 'NGO', name: '名古屋' },
  { code: 'UKB', name: '神戸' },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const FLIGHT_KNOWN_KEYS = new Set([
  'id',
  'from',
  'to',
  'dep',
  'arr',
  'aircraft',
  'color',
  'manualColor',
]);

function readJson(storage: ReadableStorage, key: string, warnings: string[]): Loose {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(unpackLegacy(raw));
  } catch (error) {
    warnings.push(`${key} を読み込めませんでした(${(error as Error).message})。`);
    return null;
  }
}

/** 旧アプリの Toki.isPlanApplied と同じ判定。 */
function isPlanApplied(data: Loose, day: DateString): boolean {
  if (!Array.isArray(data.days?.[day]) || data.days[day].length === 0) return false;
  const weekday = weekdayOf(day);
  return (data.periods || []).some(
    (p: Loose) =>
      (p.dates || []).includes(day) &&
      day >= p.start &&
      day <= p.end &&
      p.weekdays.includes(weekday) &&
      (!p.ranges ||
        p.ranges.some(
          (r: Loose) => day >= r.start && day <= r.end && (r.weekdays || p.weekdays).includes(weekday)
        ))
  );
}

interface LegacyPlan {
  id: string;
  name: string;
  seasonKey?: string;
  date?: string;
  updated?: string;
  data: Loose;
}

function loadPlans(storage: ReadableStorage, warnings: string[]) {
  const library = readJson(storage, LEGACY_KEYS.library, warnings);
  if (library && Array.isArray(library.items) && library.items.length) {
    return { plans: library.items as LegacyPlan[], assignments: library.assignments as Loose };
  }
  const state = readJson(storage, LEGACY_KEYS.state, warnings);
  if (state && state.days && typeof state.days === 'object') {
    // 旧アプリも、一覧が無いときは保存中の状態から1件の一覧を作る。
    return {
      plans: [{ id: 'legacy-current', name: 'これまでの検討ダイヤ', data: state }] as LegacyPlan[],
      assignments: undefined,
    };
  }
  return { plans: [] as LegacyPlan[], assignments: undefined };
}

/** 旧アプリの initializeAssignments と同じ規則で、日付ごとの運航ダイヤを決める。 */
function legacyOwners(plans: LegacyPlan[], assignments: Loose): Map<DateString, LegacyPlan> {
  const byId = new Map(plans.map((p) => [p.id, p]));
  const stored =
    assignments && typeof assignments === 'object' && !Array.isArray(assignments)
      ? (assignments as Record<string, string | null>)
      : null;
  const resolved = new Map<DateString, string | null>();
  if (stored) {
    for (const [day, id] of Object.entries(stored)) resolved.set(day, id);
  } else {
    const ordered = [...plans].sort((a, b) => (a.updated || '').localeCompare(b.updated || ''));
    for (const plan of ordered)
      for (const period of plan.data.periods || [])
        for (const day of period.dates || [])
          if (isPlanApplied(plan.data, day)) resolved.set(day, plan.id);
  }
  // 割り当てが無い日は、適用済みのダイヤがあればそれが運航する(旧アプリの appliedPlansForDate と同じ)。
  for (const plan of plans)
    for (const period of plan.data.periods || [])
      for (const day of period.dates || [])
        if (!resolved.has(day) && isPlanApplied(plan.data, day)) resolved.set(day, plan.id);

  const owners = new Map<DateString, LegacyPlan>();
  for (const [day, id] of resolved) {
    const plan = id ? byId.get(id) : undefined;
    if (plan && isValidDate(day) && isPlanApplied(plan.data, day)) owners.set(day, plan);
  }
  return owners;
}

/** 日付の集合を、曜日ごとの「7日おきの連続」にまとめて、週ダイヤの期間へ圧縮する。 */
function compressDates(dates: Iterable<DateString>): Array<{ start: DateString; end: DateString; weekdays: Weekday[] }> {
  const byWeekday = new Map<Weekday, DateString[]>();
  for (const date of [...new Set(dates)].sort()) {
    const weekday = weekdayOf(date);
    byWeekday.set(weekday, [...(byWeekday.get(weekday) ?? []), date]);
  }
  const runs = new Map<string, Weekday[]>();
  for (const [weekday, list] of byWeekday) {
    let start = list[0];
    for (let i = 0; i < list.length; i++) {
      const last = i === list.length - 1 || list[i + 1] !== addDays(list[i], 7);
      if (!last) continue;
      const key = `${start}|${list[i]}`;
      runs.set(key, [...(runs.get(key) ?? []), weekday]);
      start = list[i + 1];
    }
  }
  return [...runs]
    .map(([key, weekdays]) => {
      const [start, end] = key.split('|');
      return { start, end, weekdays: weekdays.sort((a, b) => a - b) };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

const signature = (flights: Loose[]): string =>
  JSON.stringify(flights.map((f) => [f.id, f.from, f.to, f.dep, f.arr, f.aircraft || '']));

/** 旧データを読み取り、新しいデータモデルへ変換する。旧キーは変更しない。 */
export function migrateLegacy(
  storage: ReadableStorage,
  newId: () => Id = () => crypto.randomUUID()
): MigrationResult {
  const warnings: string[] = [];
  const data = emptyScheduleData();
  const { plans, assignments } = loadPlans(storage, warnings);

  // 空港: 既定 + 利用者が追加したもの。表示名の上書きを反映する。
  const airports = new Map(DEFAULT_AIRPORTS.map((a) => [a.code, a.name]));
  const savedAirports = readJson(storage, LEGACY_KEYS.airports, warnings) ?? {};
  for (const [code, name] of Object.entries(savedAirports))
    if (typeof name === 'string' && name.trim()) airports.set(code, name);
  const displayNames = readJson(storage, LEGACY_KEYS.airportNames, warnings) ?? {};
  for (const [code, name] of Object.entries(displayNames))
    if (typeof name === 'string' && name.trim() && airports.has(code)) airports.set(code, name);

  // 機材: 登録記号で名寄せする。旧データは plan ごとに機材のコピーを持ち、id('M1')も plan ごとに別物だった。
  const aircraftByRegistration = new Map<string, Aircraft>();
  const aircraftFor = (machine: Loose): Aircraft => {
    const registration = String(machine.name ?? '').trim();
    const key = registration.toUpperCase();
    let aircraft = aircraftByRegistration.get(key);
    if (!aircraft) {
      aircraft = {
        id: newId(),
        registration,
        type: typeof machine.type === 'string' ? machine.type : '',
        shortName: '',
      };
      aircraftByRegistration.set(key, aircraft);
    } else if (!aircraft.type && typeof machine.type === 'string') aircraft.type = machine.type;
    return aircraft;
  };

  // 機材イベント。旧データは機材を登録記号で指していた。
  const legacyEvents = readJson(storage, LEGACY_KEYS.events, warnings);
  const migrateEvents = () => {
    if (!Array.isArray(legacyEvents)) return;
    for (const e of legacyEvents) {
      if (!e || !isValidDate(e.start) || !isValidDate(e.end) || typeof e.aircraft !== 'string') {
        warnings.push('形式の正しくないイベントを1件、変換しませんでした。');
        continue;
      }
      data.events.push({
        id: newId(),
        title: String(e.title ?? '').trim() || 'イベント',
        aircraftId: aircraftFor({ name: e.aircraft }).id,
        start: e.start,
        end: e.end,
        category: typeof e.type === 'string' ? e.type : 'other',
        blocksAircraft: !!e.blocks,
        note: typeof e.note === 'string' ? e.note : '',
        color: COLOR.test(e.color ?? '') ? e.color : null,
      });
    }
  };

  if (!plans.length) {
    migrateEvents();
    data.airports = [...airports].map(([code, name]) => ({ code, name }));
    data.aircraft = [...aircraftByRegistration.values()];
    return {
      data,
      report: { foundLegacyData: data.events.length > 0, warnings, mismatchedDays: 0 },
    };
  }

  const seasons = new Map<string, ReturnType<typeof createSeason>>();
  const dayCodeByPlan = new Map<string, DayCode>();
  const usedCodes = new Set<string>();
  const unknownAirports = new Set<string>();
  let skippedCharters = 0;

  for (const plan of plans) {
    const d = plan.data;
    // シーズン
    let parsed = parseSeasonKey(plan.seasonKey ?? d.season?.key);
    if (!parsed) {
      const anchor = [plan.date, d.season?.from, ...(d.periods || []).map((p: Loose) => p.start)].find(
        isValidDate
      );
      parsed = seasonContaining(anchor ?? '2026-03-29');
      warnings.push(`ダイヤ「${plan.name}」にシーズンの記録が無いため、日付から${parsed.kind}${parsed.year}と推定しました。`);
    }
    const key = seasonKey(parsed.kind, parsed.year);
    if (!seasons.has(key)) seasons.set(key, createSeason(parsed.kind, parsed.year));

    // 機材の対応表(plan内のid → 共通の機材id)
    const machineMap = new Map<string, Aircraft>();
    for (const machine of d.machines || []) machineMap.set(machine.id, aircraftFor(machine));

    // 便の雛形。AOG表示中などで flights が無い古い形式は、適用期間の雛形か、最初の運航日から補う。
    const activePeriod = (d.periods || []).find((p: Loose) => p.id === d.editingPeriodId);
    const template: Loose[] = (
      Array.isArray(d.flights)
        ? d.flights
        : activePeriod?.flights ||
          (d.periods || []).find((p: Loose) => Array.isArray(p.flights))?.flights ||
          Object.values(d.days || {}).find((fs) => Array.isArray(fs) && fs.length) ||
          []
    ) as Loose[];

    const flightIds: Id[] = [];
    for (const f of template) {
      if (f.charter || f.readOnlyCharter) {
        skippedCharters++;
        continue;
      }
      let aircraftId: Id | null = null;
      if (f.aircraft) {
        const aircraft = machineMap.get(f.aircraft);
        if (aircraft) aircraftId = aircraft.id;
        else warnings.push(`ダイヤ「${plan.name}」の便${f.id}の機材${f.aircraft}が見つからないため、未割り当てにしました。`);
      }
      for (const code of [f.from, f.to])
        if (typeof code === 'string' && !airports.has(code)) unknownAirports.add(code);
      const extra = Object.fromEntries(Object.entries(f).filter(([k]) => !FLIGHT_KNOWN_KEYS.has(k)));
      const flight: Flight = {
        id: newId(),
        flightNumber: String(f.id ?? ''),
        from: String(f.from ?? ''),
        to: String(f.to ?? ''),
        dep: TIME.test(f.dep) ? f.dep : '00:00',
        arr: TIME.test(f.arr) ? f.arr : '00:00',
        aircraftId,
        kind: 'regular',
        color: COLOR.test(f.color ?? '') ? f.color : null,
        colorManual: !!f.manualColor,
        ...(Object.keys(extra).length ? { extra } : {}),
      };
      data.flights.push(flight);
      flightIds.push(flight.id);
    }

    // ダイヤコード。同じシーズンで名前が重なる場合は区別できるよう印を付ける。
    let code = String(plan.name).trim() || plan.id;
    let n = 1;
    while (usedCodes.has(`${key}/${code}`)) code = `${plan.name}(${++n})`;
    if (code !== plan.name) warnings.push(`同じシーズンに同名のダイヤコード「${plan.name}」があったため、「${code}」としました。`);
    usedCodes.add(`${key}/${code}`);

    const constraints: Constraint[] = (Array.isArray(d.constraints) ? d.constraints : []).filter(
      (c: Loose) => c && TIME.test(c.start) && TIME.test(c.end) && typeof c.airport === 'string'
    );
    const dayCode: DayCode = {
      id: newId(),
      seasonKey: key,
      code,
      flightIds,
      settings: {
        turnMinutes: Number.isInteger(d.turn) ? d.turn : 30,
        constraints,
        aircraftBases: (d.machines || []).map((m: Loose) => ({
          aircraftId: machineMap.get(m.id)!.id,
          start: String(m.start ?? ''),
          end: typeof m.end === 'string' && m.end ? m.end : null,
        })),
      },
    };
    data.dayCodes.push(dayCode);
    dayCodeByPlan.set(plan.id, dayCode);
  }

  // 週ダイヤ: 各ダイヤの適用期間(期間・曜日)から作る。
  const owners = legacyOwners(plans, assignments);
  const rules: Array<WeekRule & { planId: string }> = [];
  for (const plan of plans) {
    const dayCode = dayCodeByPlan.get(plan.id)!;
    const season = seasons.get(dayCode.seasonKey)!;
    for (const period of plan.data.periods || []) {
      const ranges = period.ranges?.length
        ? period.ranges
        : [{ start: period.start, end: period.end, weekdays: period.weekdays }];
      for (const range of ranges) {
        if (!isValidDate(range.start) || !isValidDate(range.end)) continue;
        const start = range.start < season.start ? season.start : range.start;
        const end = range.end > season.end ? season.end : range.end;
        if (start > end) continue;
        const weekdays = [...new Set<Weekday>(range.weekdays || period.weekdays)].sort();
        if (weekdays.length)
          rules.push({ id: newId(), seasonKey: season.key, start, end, weekdays, dayCodeId: dayCode.id, planId: plan.id });
      }
    }
  }

  // 旧データの「日付ごとの運航ダイヤ」と突き合わせ、週ダイヤで表せない日をカレンダーへ、
  // 旧データでは運航していないのに週ダイヤが当たってしまう日を、週ダイヤから外す。
  const ruleOf = (list: typeof rules, date: DateString) =>
    list.find((r) => date >= r.start && date <= r.end && r.weekdays.includes(weekdayOf(date)));
  const covered = new Set<DateString>(owners.keys());
  for (const r of rules) for (const date of eachDate(r.start, r.end)) if (r.weekdays.includes(weekdayOf(date))) covered.add(date);

  const calendar: CalendarEntry[] = [];
  const removed = new Map<string, Set<DateString>>();
  for (const date of [...covered].sort()) {
    const owner = owners.get(date);
    const rule = ruleOf(rules, date);
    const ruleOwner = rule?.planId;
    if (owner && ruleOwner !== owner.id)
      calendar.push({ date, dayCodeId: dayCodeByPlan.get(owner.id)!.id });
    else if (!owner && rule) {
      const set = removed.get(rule.id) ?? new Set<DateString>();
      set.add(date);
      removed.set(rule.id, set);
    }
  }
  const finalRules: WeekRule[] = [];
  for (const rule of rules) {
    const { planId: _planId, ...plain } = rule;
    const drop = removed.get(rule.id);
    if (!drop) {
      finalRules.push(plain);
      continue;
    }
    const keep = eachDate(rule.start, rule.end).filter(
      (date) => rule.weekdays.includes(weekdayOf(date)) && !drop.has(date)
    );
    for (const part of compressDates(keep)) finalRules.push({ ...plain, id: newId(), ...part });
  }
  data.weekRules = finalRules;
  data.calendar = calendar;

  // 日別に個別編集された日(雛形と便が違う日)は、新モデルでは表せないので知らせる。
  for (const [date, plan] of owners) {
    const template = (Array.isArray(plan.data.flights) ? plan.data.flights : []).filter(
      (f: Loose) => !f.charter && !f.readOnlyCharter
    );
    const day = (plan.data.days[date] || []).filter((f: Loose) => !f.charter && !f.readOnlyCharter);
    if (Array.isArray(plan.data.flights) && signature(template) !== signature(day)) {
      const label = `ダイヤ「${plan.name}」の個別編集日`;
      const existing = warnings.findIndex((w) => w.startsWith(label));
      if (existing < 0)
        warnings.push(`${label}: ${date} など。雛形と便が異なる日があります(機材差し替え・AOG等の日別データは、該当機能の移行時に引き継ぎます)。`);
    }
  }

  for (const code of unknownAirports) {
    airports.set(code, code);
    warnings.push(`空港${code}の名称が不明のため、コードを名称にしました。`);
  }
  if (skippedCharters) warnings.push(`ダイヤの便に含まれるチャーター${skippedCharters}件は、チャーターの移行時に引き継ぎます。`);

  migrateEvents();
  data.airports = [...airports].map(([code, name]) => ({ code, name }));
  data.aircraft = [...aircraftByRegistration.values()];
  data.seasons = [...seasons.values()].sort((a, b) => a.start.localeCompare(b.start));

  // 検証: 全ての日付で、旧データと新データの運航ダイヤが一致すること。
  let mismatchedDays = 0;
  const idToPlan = new Map([...dayCodeByPlan].map(([planId, dc]) => [dc.id, planId]));
  for (const date of covered) {
    const entry = calendar.find((c) => c.date === date);
    const rule = finalRules.find((r) => date >= r.start && date <= r.end && r.weekdays.includes(weekdayOf(date)));
    const actual = entry ? idToPlan.get(entry.dayCodeId) : rule ? idToPlan.get(rule.dayCodeId) : undefined;
    if (actual !== owners.get(date)?.id) mismatchedDays++;
  }
  if (mismatchedDays) warnings.push(`${mismatchedDays}日で、旧データと運航するダイヤが一致しませんでした。`);

  return { data, report: { foundLegacyData: true, warnings, mismatchedDays } };
}
