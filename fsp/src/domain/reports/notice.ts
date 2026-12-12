/**
 * 運航計画変更届出書(航空法第107条の2)。「現行」と「変更後」のダイヤを曜日パターンで比べ、
 * 旧画面と同じ構成(路線ごとの運航回数、実施予定日、別紙のカレンダーとダイヤコード別運航表)の届出書の元データを作る。
 *
 * ここは表示にも出力形式にも依存しない。同じ NoticeResult から、画面(noticeHtml.ts)と Word(export/noticeDocx.ts)を作る。
 * 現行・変更後には、版(ScheduleVersion)か、作成中のシーズンを選べる。便は便名で対応を取る。
 */
import { addDays, eachDate, weekdayOf } from '../dates.ts';
import { dayCodeColor } from '../display.ts';
import { holidayName } from '../holidays.ts';
import { flightsOfDayCode, resolveDay } from '../resolve.ts';
import type { DateString, Flight, ScheduleData } from '../types.ts';
import { seasonData, versionData } from '../versions.ts';
import type { DateRange } from './common.ts';

/** 比べるダイヤの出どころ。version は版の id、season は作成中のシーズン(キー)。 */
export type NoticeSource = { kind: 'version'; id: string } | { kind: 'season'; key: string };

/** ダイヤの出どころから、その時点のデータを作る。見つからない・中身がなければ例外。 */
export function dataForSource(data: ScheduleData, source: NoticeSource): ScheduleData {
  if (source.kind === 'season') return seasonData(data, source.key);
  const version = data.versions.find((v) => v.id === source.id);
  if (!version) throw new Error('版が見つかりません。');
  return versionData(data, version);
}

/** 出どころのシーズン全体の期間(比べる期間の既定値)。 */
export function sourceSpan(data: ScheduleData, source: NoticeSource): DateRange {
  const key = source.kind === 'season' ? source.key : (data.versions.find((v) => v.id === source.id)?.seasonKey ?? '');
  const season = source.kind === 'version' ? data.versions.find((v) => v.id === source.id)?.body?.season : data.seasons.find((s) => s.key === key);
  return { from: season?.start ?? '', to: season?.end ?? '' };
}

/** 届出書に書く、会社や宛先などの記載事項と、表示の設定。 */
export interface NoticeSettings {
  docNo: string;
  /** 'YYYY-MM-DD'。空なら「Ｘ月Ｘ日」。 */
  issueDate: string;
  /** 実施予定日の開始日。空なら路線ごとの最初の変更日。 */
  effective: string;
  addressee: string;
  company: string;
  representative: string;
  address: string;
  remark: string;
  /** 型式の表記(空欄可)。 */
  acType: string;
  /** （２）の表現。annex: 別紙(カレンダー＋ダイヤコード別) / table: 従来の表(期間別)。 */
  mode: 'annex' | 'table';
  /** 路線の並び順(拠点以外の空港コード、カンマ区切り)。 */
  routeOrder: string;
  /** 空港の表示名('OKD=丘珠,NGO=中部')。未指定は空港マスターの名称。 */
  names: string;
}

export const defaultNoticeSettings = (): NoticeSettings => ({
  docNo: `TOKI-${new Date().getFullYear()}-00X`,
  issueDate: '',
  effective: '',
  addressee: '東京航空局長\n大辻　統 殿',
  company: 'トキエア株式会社',
  representative: '代表取締役 長谷川 政樹',
  address: '新潟県新潟市東区松浜町３７１０番地 新潟空港ターミナル１階',
  remark: '特記なし。',
  acType: 'ATR72/42',
  mode: 'annex',
  routeOrder: 'OKD,NGO,UKB',
  names: 'OKD=丘珠,NGO=中部',
});

// ---------- 表記ヘルパー ----------
export const WDN = '日月火水木金土';
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const fullWidth = (text: string | number): string =>
  String(text).replace(/[0-9]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
export const jpDate = (date: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  return m ? `${fullWidth(Number(m[1]))}年${fullWidth(Number(m[2]))}月${fullWidth(Number(m[3]))}日` : '';
};
/** '08:05' → '8:05'。 */
export const shortTime = (t: string): string => (t ? String(Number(t.slice(0, 2))) + t.slice(2) : '');
export const monthDay = (d: DateString): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const plainDate = (d: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  return m ? `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日` : '';
};
export const period = (a: string, b: string): string => `${plainDate(a)}～${plainDate(b)}`;
const monthDayJp = (a: string, b: string): string =>
  `${Number(a.slice(5, 7))}月${Number(a.slice(8))}日-${Number(b.slice(5, 7))}月${Number(b.slice(8))}日`;
const parseNames = (text: string): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const part of String(text || '').split(/[\s,、，]+/)) {
    const m = /^([A-Za-z]{3})[=＝:：](.+)$/.exec(part.trim());
    if (m) map[m[1].toUpperCase()] = m[2].trim();
  }
  return map;
};
const dayCount = (a: DateString, b: DateString): number => eachDate(a, b).length;

// ---------- 日別の便 ----------
export interface NoticeFlight {
  id: string; // 便名
  from: string;
  to: string;
  dep: string;
  arr: string;
}
export interface NoticeDay {
  day: DateString;
  flights: NoticeFlight[];
  /** その日のダイヤコード('A'など)。 */
  code: string;
}

const toNoticeFlight = (f: Flight): NoticeFlight => ({
  id: f.flightNumber,
  from: f.from,
  to: f.to,
  dep: f.dep,
  arr: f.arr,
});
const sig = (fs: NoticeFlight[]): string => fs.map((f) => [f.id, f.from, f.to, f.dep, f.arr].join('|')).sort().join('\n');
const ident = (f: NoticeFlight): string => [f.id, f.from, f.to, f.dep, f.arr].join('|');

/** 期間内の、運航する日ごとの便とダイヤコード。 */
export function collectDays(data: ScheduleData, range: DateRange): NoticeDay[] {
  if (!range.from || !range.to || range.from > range.to) return [];
  const cache = new Map<string, NoticeFlight[]>();
  const out: NoticeDay[] = [];
  for (const day of eachDate(range.from, range.to)) {
    const resolution = resolveDay(data, day);
    if (!resolution) continue;
    const { dayCode } = resolution;
    let flights = cache.get(dayCode.id);
    if (!flights) {
      flights = flightsOfDayCode(data, dayCode).map(toNoticeFlight);
      cache.set(dayCode.id, flights);
    }
    out.push({ day, flights, code: dayCode.code });
  }
  return out;
}

// ---------- 期間の自動分割 ----------
/**
 * 曜日ごとに「便構成が変わった日」を探し(1回きりの日は例外として無視)、
 * 1週間以内に集まった変更日は最初の日にまとめて区切る。7日未満の区間は前の区間に併合する。
 */
export function segmentDays(days: NoticeDay[]): Array<{ start: DateString; end: DateString; days: NoticeDay[] }> {
  if (!days.length) return [];
  const bounds = new Set<DateString>();
  for (let wd = 0; wd < 7; wd++) {
    const seq = days.filter((d) => weekdayOf(d.day) === wd).map((d) => ({ day: d.day, s: sig(d.flights) }));
    const runs: Array<{ s: string; start: DateString; n: number }> = [];
    for (const x of seq) {
      const last = runs.at(-1);
      if (last && last.s === x.s) last.n++;
      else runs.push({ s: x.s, start: x.day, n: 1 });
    }
    let prev: string | null = null;
    for (const r of runs) {
      if (r.n < 2) continue;
      if (prev !== null && r.s !== prev) bounds.add(r.start);
      prev = r.s;
    }
  }
  const first = days[0].day;
  const last = days.at(-1)!.day;
  const cuts: DateString[] = [];
  for (const b of [...bounds].filter((b) => b > first && b <= last).sort()) {
    const c = cuts.at(-1);
    if (c && b <= addDays(c, 6)) continue;
    cuts.push(b);
  }
  const segs: Array<[DateString, DateString]> = [];
  let start = first;
  for (const c of cuts) {
    segs.push([start, addDays(c, -1)]);
    start = c;
  }
  segs.push([start, last]);
  const merged: Array<[DateString, DateString]> = [];
  for (const sg of segs) {
    if (merged.length && dayCount(sg[0], sg[1]) < 7) merged.at(-1)![1] = sg[1];
    else merged.push([sg[0], sg[1]]);
  }
  if (merged.length > 1 && dayCount(merged[0][0], merged[0][1]) < 7) {
    merged[1][0] = merged[0][0];
    merged.shift();
  }
  return merged.map(([a, b]) => ({ start: a, end: b, days: days.filter((d) => d.day >= a && d.day <= b) }));
}

// ---------- 区間 → 便の一覧(曜日・例外日つき) ----------
export interface NoticeLine extends NoticeFlight {
  wds: Set<number>;
  /** 「および○/○」の日。 */
  add: Set<DateString>;
  /** 「○/○ 除外」の日。 */
  excl: Set<DateString>;
}
export interface BuiltLines {
  lines: NoticeLine[];
  /** 運航日が1日もない曜日。 */
  missing: number[];
  count: number;
}

/** 曜日ごとに最も多い構成を基本とし、他の日は「および○/○」「○/○ 除外」の例外にする。 */
export function buildLines(days: NoticeDay[], withExceptions: boolean): BuiltLines {
  const byWd = Array.from({ length: 7 }, () => new Map<string, { n: number; fs: NoticeFlight[]; dates: DateString[] }>());
  for (const { day, flights } of days) {
    const wd = weekdayOf(day);
    const s = sig(flights);
    const e = byWd[wd].get(s) ?? { n: 0, fs: flights, dates: [] };
    e.n++;
    e.dates.push(day);
    byWd[wd].set(s, e);
  }
  const lines = new Map<string, NoticeLine>();
  const missing: number[] = [];
  const line = (f: NoticeFlight): NoticeLine => {
    const k = ident(f);
    let l = lines.get(k);
    if (!l) {
      l = { id: f.id, from: f.from, to: f.to, dep: f.dep, arr: f.arr, wds: new Set(), add: new Set(), excl: new Set() };
      lines.set(k, l);
    }
    return l;
  };
  for (let wd = 0; wd < 7; wd++) {
    const entries = [...byWd[wd].values()].sort((a, b) => b.n - a.n || (a.dates[0] < b.dates[0] ? -1 : 1));
    if (!entries.length) {
      missing.push(wd);
      continue;
    }
    const main = entries[0];
    const mainSet = new Set(main.fs.map(ident));
    for (const f of main.fs) line(f).wds.add(wd);
    if (!withExceptions) continue;
    for (const e of entries.slice(1)) {
      const here = new Set(e.fs.map(ident));
      for (const f of e.fs) if (!mainSet.has(ident(f))) for (const d of e.dates) line(f).add.add(d);
      for (const f of main.fs) if (!here.has(ident(f))) for (const d of e.dates) line(f).excl.add(d);
    }
  }
  return { lines: [...lines.values()], missing, count: days.length };
}

export function formatDates(set: Iterable<DateString>): string {
  const days = [...set].sort();
  const parts: string[] = [];
  for (let i = 0; i < days.length; ) {
    let j = i;
    while (j + 1 < days.length && addDays(days[j], 1) === days[j + 1]) j++;
    parts.push(j > i ? `${monthDay(days[i])}-${monthDay(days[j])}` : monthDay(days[i]));
    i = j + 1;
  }
  return parts.join(',');
}
const weekdayLabel = (set: Set<number>): string =>
  [...set].sort((a, b) => WD_ORDER.indexOf(a) - WD_ORDER.indexOf(b)).map((w) => WDN[w]).join('');
/** 便の運航日の表記('月火水木金'、'金および11/3'、'月 11/4 除外')。 */
export function lineLabel(l: NoticeLine): string {
  const w = weekdayLabel(l.wds);
  let t = w;
  if (l.add.size) t += (w ? 'および' : '') + formatDates(l.add);
  if (l.excl.size) t += (t ? ' ' : '') + formatDates(l.excl) + ' 除外';
  return t;
}
const lineKey = (l: NoticeLine): string =>
  [ident(l), weekdayLabel(l.wds), formatDates(l.add), formatDates(l.excl)].join('#');

// ---------- 現行 vs 変更後 ----------
export interface NoticeRoute {
  a: string;
  b: string;
  /** 路線名('丘珠＝新潟'の元になる、空港の表示名)。 */
  na: string;
  nb: string;
  changeStart: DateString | '';
  changeEnd: DateString | '';
}
interface RouteKey {
  a: string;
  b: string;
  fwd: boolean;
}
export interface NoticeRow {
  id: string;
  c: NoticeLine | null;
  n: NoticeLine | null;
  same: boolean;
}
export interface NoticeRowGroup {
  route: RouteKey;
  dir: 'fwd' | 'rev';
  list: NoticeRow[];
}
export interface NoticeSection {
  start: DateString;
  end: DateString;
  rows: Map<string, NoticeRowGroup>;
  /** 路線ごとの週あたり片道便数(現行・変更後)。キーは routeKey。 */
  counts: Map<string, { cur: number; now: number }>;
  missing: number[];
}
export interface NoticeModel {
  hub: string;
  routes: NoticeRoute[];
  sections: NoticeSection[];
  warnings: string[];
  rowCount: number;
  changed: number;
  nm: (code: string) => string;
}
export const routeKey = (r: { a: string; b: string }): string => `${r.a}>${r.b}`;

export function compare(
  segments: Array<{ start: DateString; end: DateString; built: BuiltLines; base: BuiltLines }>,
  settings: Pick<NoticeSettings, 'names' | 'routeOrder'>,
  airportNames: Record<string, string> = {}
): NoticeModel {
  const nameMap = parseNames(settings.names);
  const nm = (c: string): string => nameMap[c] || airportNames[c] || c;
  const warnings: string[] = [];
  const allLines = segments.flatMap((s) => [...s.base.lines, ...s.built.lines]);
  const cnt: Record<string, number> = {};
  for (const l of allLines) {
    cnt[l.from] = (cnt[l.from] || 0) + 1;
    cnt[l.to] = (cnt[l.to] || 0) + 1;
  }
  const hub = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
  const routeOf = (f: NoticeFlight): RouteKey => {
    if (f.from === hub) return { a: hub, b: f.to, fwd: true };
    if (f.to === hub) return { a: hub, b: f.from, fwd: false };
    const [a, b] = [f.from, f.to].sort();
    return { a, b, fwd: f.from === a };
  };
  const routes = new Map<string, { a: string; b: string }>();
  for (const l of allLines) {
    const r = routeOf(l);
    routes.set(routeKey(r), { a: r.a, b: r.b });
  }
  const legs = (lines: NoticeLine[], r: { a: string; b: string }): number =>
    lines.filter((l) => routeKey(routeOf(l)) === routeKey(r)).reduce((n, l) => n + l.wds.size, 0);
  const num = (id: string): number => Number(String(id).replace(/\D/g, '')) || 0;
  let rowCount = 0;
  let changed = 0;
  const sections: NoticeSection[] = segments.map((seg) => {
    const rows = new Map<string, NoticeRowGroup>();
    const base = seg.base;
    const ids = [...new Set([...base.lines, ...seg.built.lines].map((l) => l.id))];
    const push = (c: NoticeLine | null, n: NoticeLine | null, same: boolean) => {
      const r = routeOf((c ?? n)!);
      const dir = r.fwd ? 'fwd' : 'rev';
      const k = `${routeKey(r)}|${dir}`;
      if (!rows.has(k)) rows.set(k, { route: r, dir, list: [] });
      rows.get(k)!.list.push({ id: (c ?? n)!.id, c, n, same });
      rowCount++;
      if (!same) changed++;
    };
    for (const id of ids) {
      const cs = base.lines.filter((l) => l.id === id);
      const ns = seg.built.lines.filter((l) => l.id === id);
      const used = new Set<NoticeLine>();
      const usedN = new Set<NoticeLine>();
      const overlap = (a: NoticeLine, b: NoticeLine) => [...a.wds].filter((w) => b.wds.has(w)).length;
      const sameRoute = (a: NoticeLine, b: NoticeLine) =>
        routeKey(routeOf(a)) === routeKey(routeOf(b)) && routeOf(a).fwd === routeOf(b).fwd;
      const pairs: Array<[NoticeLine, NoticeLine]> = [];
      // 同じ時刻の便を先に対応づけ、残りは曜日が重なるもの同士を対応づける
      for (const pass of [0, 1])
        for (const n of ns.slice().sort((a, b) => b.wds.size - a.wds.size)) {
          if (usedN.has(n)) continue;
          let best: NoticeLine | null = null;
          let bs = -1;
          for (const c of cs) {
            if (used.has(c) || !sameRoute(c, n)) continue;
            const eqTime = c.dep === n.dep && c.arr === n.arr;
            if (pass === 0 && !eqTime) continue;
            if (pass === 1 && overlap(c, n) === 0) continue;
            const score = (lineKey(c) === lineKey(n) ? 1000 : 0) + overlap(c, n);
            if (score > bs) {
              bs = score;
              best = c;
            }
          }
          if (best) {
            used.add(best);
            usedN.add(n);
            pairs.push([best, n]);
          }
        }
      for (const [c, n] of pairs) push(c, n, lineKey(c) === lineKey(n));
      for (const n of ns) if (!usedN.has(n)) push(null, n, false);
      for (const c of cs) if (!used.has(c)) push(c, null, false);
    }
    for (const g of rows.values())
      g.list.sort(
        (x, y) =>
          num(x.id) - num(y.id) ||
          x.id.localeCompare(y.id) ||
          [...(x.n ?? x.c)!.wds][0] - [...(y.n ?? y.c)!.wds][0]
      );
    const counts = new Map<string, { cur: number; now: number }>();
    for (const r of routes.values()) counts.set(routeKey(r), { cur: legs(base.lines, r), now: legs(seg.built.lines, r) });
    return { start: seg.start, end: seg.end, rows, counts, missing: seg.built.missing };
  });
  const order = (settings.routeOrder || '').split(/[\s,、，]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const rank = (r: { a: string; b: string }): number =>
    r.a === hub ? (order.indexOf(r.b) >= 0 ? order.indexOf(r.b) : 100) : 200;
  const list: NoticeRoute[] = [...routes.values()]
    .sort((x, y) => rank(x) - rank(y) || (x.a + x.b).localeCompare(y.a + y.b))
    .map((r) => {
      const diffs = sections.filter((s) =>
        [...s.rows.values()].some((g) => routeKey(g.route) === routeKey(r) && g.list.some((x) => !x.same))
      );
      return {
        ...r,
        na: nm(r.a),
        nb: nm(r.b),
        changeStart: diffs[0]?.start ?? '',
        changeEnd: diffs.at(-1)?.end ?? '',
      };
    });
  for (const r of list)
    if (sections.some((s) => { const c = s.counts.get(routeKey(r))!; return c.cur % 2 || c.now % 2; }))
      warnings.push(`${r.na}＝${r.nb}：往路と復路の便数が一致しない区間があるため、往復数を0.5単位で表示しています。`);
  return { hub, routes: list, sections, warnings, rowCount, changed, nm };
}

// ---------- 届出書の各項目 ----------
export interface Table1Group {
  name: string;
  rows: Array<{ period: string; cur: string; now: string; diff: string }>;
}
/** （１）路線ごとの運航回数。同じ数字が続く区間はまとめる。 */
export function table1Data(model: NoticeModel): Table1Group[] {
  const out: Table1Group[] = [];
  for (const r of model.routes) {
    const used: Array<{ start: DateString; end: DateString; c: { cur: number; now: number } }> = [];
    for (const sec of model.sections) {
      const c = sec.counts.get(routeKey(r))!;
      if (!(c.cur || c.now)) continue;
      const last = used.at(-1);
      if (last && last.c.cur === c.cur && last.c.now === c.now) last.end = sec.end;
      else used.push({ start: sec.start, end: sec.end, c });
    }
    if (!used.length) continue;
    out.push({
      name: `${r.na}＝${r.nb}`,
      rows: used.map((u) => {
        const d = (u.c.now - u.c.cur) / 2;
        const f = (n: number) => `${n / 2} 往復/週`;
        return {
          period: monthDayJp(u.start, u.end),
          cur: f(u.c.cur),
          now: d === 0 ? '変更なし' : f(u.c.now),
          diff: d === 0 ? '変更なし' : `${d > 0 ? '＋' : '－'}${Math.abs(d)} 往復/週`,
        };
      }),
    });
  }
  return out;
}

// ---------- 便名別の新旧対照(変更点を一目で見るための表) ----------
/** 便の比較結果。same: 変更なし / chg: 変更 / new: 新設 / gone: 廃止(運休)。 */
export type ChangeKind = 'same' | 'chg' | 'new' | 'gone';
export const CHANGE_LABELS: Record<ChangeKind, string> = { chg: '変更', new: '新設', gone: '廃止', same: '変更なし' };
/** 表の「区分」の記号。白黒で印刷しても区別できるよう、色に頼らない。 */
export const CHANGE_MARKS: Record<ChangeKind, string> = { chg: '◆', new: '＋', gone: '－', same: '' };

export interface CompareRow {
  id: string;
  kind: ChangeKind;
  /** 現行・変更後の便。新設は cur が、廃止は now が null。 */
  cur: NoticeLine | null;
  now: NoticeLine | null;
  /** 変わった項目(kind が chg のとき)。 */
  changed: { dep: boolean; arr: boolean; days: boolean };
}
export interface CompareGroup {
  /** '新潟 ⇒ 丘珠'。 */
  label: string;
  rows: CompareRow[];
}
export interface CompareSection {
  start: DateString;
  end: DateString;
  groups: CompareGroup[];
}

const kindOf = (row: NoticeRow): ChangeKind => (row.c && row.n ? (row.same ? 'same' : 'chg') : row.n ? 'new' : 'gone');

/** 区間ごと・路線と方向ごとに、便名で新旧を並べた表。路線は「路線の並び順」の順、方向は往路(拠点発)→復路。 */
export function comparisonSections(model: NoticeModel): CompareSection[] {
  const idx = (r: { a: string; b: string }) => model.routes.findIndex((x) => routeKey(x) === routeKey(r));
  return model.sections.map((sec) => ({
    start: sec.start,
    end: sec.end,
    groups: [...sec.rows.values()]
      .filter((g) => g.list.length)
      .sort((x, y) => idx(x.route) - idx(y.route) || (x.dir < y.dir ? -1 : 1))
      .map((g) => {
        const r = model.routes[idx(g.route)];
        const [from, to] = g.dir === 'fwd' ? [r.na, r.nb] : [r.nb, r.na];
        return {
          label: `${from} ⇒ ${to}`,
          rows: g.list.map((row) => {
            const kind = kindOf(row);
            const both = kind === 'chg' && row.c && row.n;
            return {
              id: row.id,
              kind,
              cur: row.c,
              now: row.n,
              changed: {
                dep: !!both && row.c!.dep !== row.n!.dep,
                arr: !!both && row.c!.arr !== row.n!.arr,
                days: !!both && lineLabel(row.c!) !== lineLabel(row.n!),
              },
            };
          }),
        };
      }),
  }));
}

export interface ChangeSummary {
  /** 全区間の件数(行数)。 */
  totals: Record<ChangeKind, number>;
  /** 路線ごとの件数。'丘珠＝新潟' の形の名前。 */
  routes: Array<{ name: string; counts: Record<ChangeKind, number> }>;
}
const zeroCounts = (): Record<ChangeKind, number> => ({ chg: 0, new: 0, gone: 0, same: 0 });

/** 変更点の件数(区分ごと、路線ごと)。 */
export function changeSummary(model: NoticeModel): ChangeSummary {
  const totals = zeroCounts();
  const routes = model.routes.map((r) => ({ key: routeKey(r), name: `${r.na}＝${r.nb}`, counts: zeroCounts() }));
  for (const sec of model.sections)
    for (const g of sec.rows.values())
      for (const row of g.list) {
        const kind = kindOf(row);
        totals[kind]++;
        const route = routes.find((r) => r.key === routeKey(g.route));
        if (route) route.counts[kind]++;
      }
  return { totals, routes: routes.filter((r) => Object.values(r.counts).some(Boolean)).map(({ name, counts }) => ({ name, counts })) };
}

/** ３．実施予定日(路線ごと)。 */
export function effectiveLines(model: NoticeModel, settings: Pick<NoticeSettings, 'effective'>): string[] {
  const list = model.routes
    .filter((r) => r.changeStart)
    .map(
      (r) =>
        `${r.na}＝${r.nb}：` +
        (settings.effective
          ? `${plainDate(settings.effective)}～${plainDate(r.changeEnd)}`
          : period(r.changeStart, r.changeEnd))
    );
  return list.length
    ? list
    : [settings.effective ? `${plainDate(settings.effective)}～` : `${fullWidth(new Date().getFullYear())}年Ｘ月Ｘ日～`];
}
export const issueText = (settings: Pick<NoticeSettings, 'issueDate'>): string =>
  settings.issueDate ? jpDate(settings.issueDate) : `${fullWidth(new Date().getFullYear())}年Ｘ月Ｘ日`;

export const LEAD =
  '今般、国内定期航空運送事業の運航計画を変更しますので、航空法（昭和２７年法律第２３１号）第１０７条の２及び航空法施行規則（昭和２７年運輸省令第５６号）第２１９条の規定に基づき、下記のとおりお届けします。';
export const ANNEX_REF =
  '変更内容は別紙１（変更点一覧・便名別新旧対照表）、運航日・発着時刻・使用航空機の型式は別紙２（運航カレンダー）及び別紙３（ダイヤコード別運航表）のとおり。';

// ---------- 別紙(カレンダー／ダイヤコード別運航表) ----------
/** 便の比較結果。same: 変更なし / chg: 変更 / new: 新設 / gone: 廃止。 */
export type AnnexKind = 'same' | 'chg' | 'new' | 'gone';
export interface AnnexCode {
  name: string;
  /** new: 変更後にだけある(新設) / abolished: 現行にだけある(廃止) / both: 新旧どちらにもある。 */
  status: 'new' | 'abolished' | 'both';
  /** 適用日。廃止のコードは現行の適用日。 */
  days: DateString[];
  /** 1日の便数。廃止のコードは現行の便数。 */
  perDay: number;
  wds: number[];
  dates: string;
  /** 新設・廃止のほか、同じコードでも便の内容が現行と違えば true。 */
  changed: boolean;
  rows: Array<{
    f: NoticeFlight;
    section: string;
    kind: AnnexKind;
    /** 変更の内容('現行 7:35発')。kind が chg のときだけ。 */
    note: string;
  }>;
}
export interface AnnexMonth {
  y: number;
  m: number;
  pad: number;
  last: number;
  days: Array<{
    d: number;
    iso: DateString;
    wd: number;
    /** カレンダーに出すコード。新旧が同じなら 'A'、違えば 'A→B'(旧→新)。 */
    code: string;
    /** 色を決めるコード(新があれば新、なければ旧)。 */
    colorCode: string;
    hol: boolean;
    inRange: boolean;
    /** その日の運航(便名・区間・時刻)が現行と違うか。ダイヤコードが同じでも、内容が違えば true。 */
    changed: boolean;
  }>;
}
export interface AnnexModel {
  list: AnnexCode[];
  months: AnnexMonth[];
  rangeFrom: DateString;
  rangeTo: DateString;
  /** 運航が現行と違う日数。 */
  changedDays: number;
}
export const annexColor = (code: string): string => dayCodeColor(code);

interface CodeUse {
  days: DateString[];
  flights: NoticeFlight[];
  wd: Map<number, number>;
}
const codeUses = (days: NoticeDay[]): Map<string, CodeUse> => {
  const out = new Map<string, CodeUse>();
  for (const d of days) {
    const k = d.code || '—';
    const u: CodeUse = out.get(k) ?? { days: [], flights: d.flights, wd: new Map() };
    u.days.push(d.day);
    const wd = weekdayOf(d.day);
    u.wd.set(wd, (u.wd.get(wd) || 0) + 1);
    out.set(k, u);
  }
  return out;
};

/**
 * 別紙。ダイヤコードごとに現行と変更後を比べる。
 * - 変更後にだけあるコードは「新設」、現行にだけあるコードは「廃止」。
 * - 両方にあるコードは、便名で突き合わせる。両方にあれば(違いがあれば)「変更」、変更後だけは「新設」、現行だけは「廃止」。
 * - カレンダーは、新旧で同じコードの日はそのコード、違う日は「旧→新」。
 */
export function annexModel(days: NoticeDay[], curDays: NoticeDay[], nm: (c: string) => string, rangeFrom: DateString, rangeTo: DateString): AnnexModel {
  const now = codeUses(days);
  const old = codeUses(curDays);
  const sec = (f: NoticeFlight): string => `${nm(f.from)} → ${nm(f.to)}`;
  const byDep = <T extends { f: NoticeFlight }>(rows: T[]): T[] => rows.slice().sort((x, y) => (x.f.dep < y.f.dep ? -1 : x.f.dep > y.f.dep ? 1 : 0));
  const names = [...new Set([...now.keys(), ...old.keys()])].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  const list: AnnexCode[] = names.map((name) => {
    const n = now.get(name);
    const o = old.get(name);
    const use = (n ?? o)!;
    const wds = [...use.wd.keys()].sort((a, b) => WD_ORDER.indexOf(a) - WD_ORDER.indexOf(b));
    let rows: AnnexCode['rows'];
    if (n && !o) rows = n.flights.map((f) => ({ f, section: sec(f), kind: 'new' as const, note: '' }));
    else if (o && !n) rows = o.flights.map((f) => ({ f, section: sec(f), kind: 'gone' as const, note: '' }));
    else {
      rows = [];
      for (const f of n!.flights) {
        const prev = o!.flights.find((x) => x.id === f.id);
        if (!prev) rows.push({ f, section: sec(f), kind: 'new', note: '' });
        else if (ident(prev) === ident(f)) rows.push({ f, section: sec(f), kind: 'same', note: '' });
        else {
          const parts = [prev.dep !== f.dep ? `${shortTime(prev.dep)}発` : '', prev.arr !== f.arr ? `${shortTime(prev.arr)}着` : '', prev.from !== f.from || prev.to !== f.to ? `${nm(prev.from)}→${nm(prev.to)}` : ''].filter(Boolean);
          rows.push({ f, section: sec(f), kind: 'chg', note: `現行 ${parts.join(' ')}` });
        }
      }
      for (const f of o!.flights) if (!n!.flights.some((x) => x.id === f.id)) rows.push({ f, section: sec(f), kind: 'gone', note: '' });
    }
    return {
      name,
      status: n && o ? 'both' : n ? 'new' : 'abolished',
      days: use.days,
      perDay: use.flights.length,
      wds,
      dates: formatDates(use.days),
      changed: !(n && o) || rows.some((r) => r.kind !== 'same'),
      rows: byDep(rows),
    };
  });
  const newSig = new Map(days.map((d) => [d.day, sig(d.flights)]));
  const oldSig = new Map(curDays.map((d) => [d.day, sig(d.flights)]));
  const changedOn = (iso: DateString): boolean => (newSig.get(iso) ?? '') !== (oldSig.get(iso) ?? '');
  const newByDay = new Map(days.map((d) => [d.day, d.code || '—']));
  const oldByDay = new Map(curDays.map((d) => [d.day, d.code || '—']));
  const label = (iso: DateString): { code: string; colorCode: string } => {
    const a = oldByDay.get(iso);
    const b = newByDay.get(iso);
    if (a && b) return { code: a === b ? b : `${a}→${b}`, colorCode: b };
    if (b) return { code: `なし→${b}`, colorCode: b };
    if (a) return { code: `${a}→なし`, colorCode: a };
    return { code: '', colorCode: '' };
  };
  const months: AnnexMonth[] = [];
  let y = Number(rangeFrom.slice(0, 4));
  let m = Number(rangeFrom.slice(5, 7));
  const ey = Number(rangeTo.slice(0, 4));
  const em = Number(rangeTo.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    const pad = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ds: AnnexMonth['days'] = [];
    for (let d = 1; d <= last; d++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      ds.push({ d, iso, wd: (pad + d - 1) % 7, ...label(iso), hol: !!holidayName(iso), inRange: iso >= rangeFrom && iso <= rangeTo, changed: changedOn(iso) });
    }
    months.push({ y, m, pad, last, days: ds });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  const changedDays = months.flatMap((mo) => mo.days).filter((d) => d.inRange && d.changed).length;
  return { list, months, rangeFrom, rangeTo, changedDays };
}

// ---------- 全体の組み立て ----------
export interface NoticeResult {
  model: NoticeModel;
  annex: AnnexModel | null;
  /** 変更後を分けた区間。 */
  segments: Array<{ start: DateString; end: DateString }>;
  warnings: string[];
}

/** 現行・変更後のデータと期間から、届出書の元データを作る。 */
export function buildNotice(
  current: ScheduleData,
  changed: ScheduleData,
  ranges: { current: DateRange; changed: DateRange },
  settings: NoticeSettings
): NoticeResult {
  const warnings: string[] = [];
  const curDays = collectDays(current, ranges.current);
  const newDays = collectDays(changed, ranges.changed);
  const empty = '：この範囲に適用済みの運航日がありません。ダイヤの期間設定か、日付の範囲を確認してください。';
  if (!curDays.length) warnings.push(`現行（${ranges.current.from}〜${ranges.current.to}）${empty}`);
  if (!newDays.length) warnings.push(`変更後（${ranges.changed.from}〜${ranges.changed.to}）${empty}`);
  // 現行は、変更後の各区間と同じ日付の運航だけを取り出して比べる(期間の途中で現行が変わっていても、同じ時期どうしで比べる)。
  const segments = segmentDays(newDays).map((sg) => ({
    ...sg,
    built: buildLines(sg.days, true),
    base: buildLines(curDays.filter((d) => d.day >= sg.start && d.day <= sg.end), false),
  }));
  for (const sg of segments) {
    const miss = sg.base.missing.filter((w) => !sg.built.missing.includes(w));
    if (curDays.length && miss.length)
      warnings.push(`${monthDay(sg.start)}〜${monthDay(sg.end)}：現行は${miss.map((w) => WDN[w]).join('')}曜日に運航がなく、運航なしとして扱っています。`);
  }
  for (const sg of segments)
    if (sg.built.missing.length)
      warnings.push(`${monthDay(sg.start)}〜${monthDay(sg.end)}：${sg.built.missing.map((w) => WDN[w]).join('')}曜日は運航日がなく、運航なしとして扱っています。`);
  const airportNames = Object.fromEntries(changed.airports.concat(current.airports).map((a) => [a.code, a.name]));
  const model = compare(segments, settings, airportNames);
  warnings.push(...new Set(model.warnings));
  if (ranges.current.from === ranges.changed.from && ranges.current.to === ranges.changed.to && JSON.stringify(curDays) === JSON.stringify(newDays))
    warnings.unshift('現行と変更後が同じ内容です。');
  else if (!model.changed && model.rowCount) warnings.push('現行と変更後に差異がありません（すべて「変更なし」になります）。');
  const allDays = [...curDays, ...newDays].map((d) => d.day).sort();
  const annex = allDays.length ? annexModel(newDays, curDays, model.nm, allDays[0], allDays.at(-1)!) : null;
  return { model, annex, segments: segments.map(({ start, end }) => ({ start, end })), warnings };
}
