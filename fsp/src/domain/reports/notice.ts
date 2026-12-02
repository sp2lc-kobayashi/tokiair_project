/**
 * 運航計画変更届出書。「現行」と「変更後」のダイヤを、期間内の日ごとに比べて、変更・新設・運休の便を求める。
 *
 * 現行・変更後には、今のデータか、共有した版(ScheduleVersion)を選べる。
 * 便は便名で対応を取る(複製した便は id が違っても、同じ便名なら同じ便とみなす)。
 */
import { eachDate } from '../dates.ts';
import { clone } from '../clone.ts';
import { flightsOnDate } from '../resolve.ts';
import { toMinutes } from '../time.ts';
import type { DateString, Flight, ScheduleData } from '../types.ts';
import { compressDates } from './common.ts';
import type { DateRange } from './common.ts';

/** 比べるダイヤの出どころ。version は共有した版の id。 */
export type NoticeSource = { kind: 'live' } | { kind: 'version'; id: string };

export type NoticeChangeKind = '変更' | '新設' | '運休';

export interface NoticeChange {
  kind: NoticeChangeKind;
  flightNumber: string;
  route: string;
  /** 現行・変更後の出発〜到着('08:00-09:20')。無ければ空。 */
  before: string;
  after: string;
  dates: DateString[];
}

export interface NoticeComparison {
  range: DateRange;
  changes: NoticeChange[];
  /** 変更がある最初の日(実施予定日の既定値)。変更が無ければ空。 */
  firstChangeDate: DateString | '';
}

/** ダイヤの出どころから、その時点のデータを作る。見つからなければ例外。 */
export function dataForSource(data: ScheduleData, source: NoticeSource): ScheduleData {
  if (source.kind === 'live') return data;
  const version = data.versions.find((v) => v.id === source.id);
  if (!version) throw new Error('共有した版が見つかりません。');
  return { ...data, ...clone(version.snapshot) };
}

const signature = (f: Flight): string => `${f.from}>${f.to} ${f.dep}-${f.arr}`;
const times = (f: Flight | undefined): string => (f ? `${f.dep}-${f.arr}` : '');

export function compareSchedules(
  current: ScheduleData,
  changed: ScheduleData,
  range: DateRange
): NoticeComparison {
  const groups = new Map<string, NoticeChange>();
  let firstChangeDate: DateString | '' = '';
  if (range.from <= range.to)
    for (const date of eachDate(range.from, range.to)) {
      const before = new Map(flightsOnDate(current, date).map((f) => [f.flightNumber, f]));
      const after = new Map(flightsOnDate(changed, date).map((f) => [f.flightNumber, f]));
      const add = (kind: NoticeChangeKind, b: Flight | undefined, a: Flight | undefined) => {
        const f = (a ?? b)!;
        const key = [kind, f.flightNumber, b ? signature(b) : '', a ? signature(a) : ''].join('|');
        const group = groups.get(key) ?? {
          kind,
          flightNumber: f.flightNumber,
          route: `${(b ?? f).from}→${(b ?? f).to}`,
          before: times(b),
          after: times(a),
          dates: [],
        };
        group.dates.push(date);
        groups.set(key, group);
        if (!firstChangeDate) firstChangeDate = date;
      };
      for (const [number, b] of before) {
        const a = after.get(number);
        if (!a) add('運休', b, undefined);
        else if (signature(a) !== signature(b)) add('変更', b, a);
      }
      for (const [number, a] of after) if (!before.has(number)) add('新設', undefined, a);
    }
  const order: Record<NoticeChangeKind, number> = { 変更: 0, 新設: 1, 運休: 2 };
  const changes = [...groups.values()].sort(
    (a, b) =>
      order[a.kind] - order[b.kind] ||
      a.flightNumber.localeCompare(b.flightNumber) ||
      toMinutes((a.after || a.before).slice(0, 5)) - toMinutes((b.after || b.before).slice(0, 5))
  );
  return { range, changes, firstChangeDate };
}

/** 届出書に書く、会社や宛先の記載事項。 */
export interface NoticeSettings {
  docNo: string;
  /** 'YYYY-MM-DD'。空なら「Ｘ月Ｘ日」。 */
  issueDate: string;
  /** 実施予定日の開始日。空なら変更がある最初の日。 */
  effective: string;
  addressee: string;
  company: string;
  representative: string;
  address: string;
  remark: string;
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
});

const esc = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fullWidth = (text: string): string => text.replace(/[0-9]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
const jpDate = (date: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${fullWidth(m[1])}年${fullWidth(String(Number(m[2])))}月${fullWidth(String(Number(m[3])))}日` : 'Ｘ月Ｘ日';
};

/**
 * 届出書の HTML(印刷・PDF保存用の1文書)。
 * 【拡張点】Word(.docx)出力や、別紙(カレンダー＋ダイヤコード別)の表現は、この HTML と同じ NoticeComparison から作る。
 */
export function noticeHtml(settings: NoticeSettings, comparison: NoticeComparison): string {
  const effective = settings.effective || comparison.firstChangeDate;
  const rows = comparison.changes
    .map(
      (c) =>
        `<tr class="${c.kind}"><td>${c.kind}</td><td>${esc(c.flightNumber)}</td><td>${esc(c.route)}</td>` +
        `<td>${esc(c.before) || '―'}</td><td>${esc(c.after) || '―'}</td><td class="dates">${esc(compressDates(c.dates))}</td></tr>`
    )
    .join('');
  const style =
    '@page{size:A4;margin:20mm}body{font-family:"Yu Mincho","MS Mincho",serif;color:#000;font-size:11pt;line-height:1.7}' +
    '.right{text-align:right}.title{text-align:center;font-size:17pt;letter-spacing:.2em;margin:18pt 0}' +
    'table{width:100%;border-collapse:collapse;margin:8pt 0}th,td{border:1px solid #000;padding:3pt 5pt;font-size:10pt;vertical-align:top}' +
    'th{background:#eee}td.dates{width:34%}.addr{white-space:pre-line}' +
    '@media screen{tr.変更 td,tr.新設 td,tr.運休 td{background:#fff6c8}}';
  return (
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>運航計画変更届出書</title><style>${style}</style></head><body>` +
    `<div class="right">${esc(settings.docNo)}<br>${jpDate(settings.issueDate)}</div>` +
    `<div class="addr">${esc(settings.addressee)}</div>` +
    `<div class="right">${esc(settings.company)}<br>${esc(settings.representative)}<br>${esc(settings.address)}</div>` +
    '<div class="title">運航計画変更届出書</div>' +
    '<p>航空法第１０７条の２の規定に基づき、運航計画を下記のとおり変更したいので届け出ます。</p>' +
    `<p>（１）実施予定日　${effective ? jpDate(effective) : 'Ｘ月Ｘ日'}</p>` +
    '<p>（２）変更内容</p>' +
    (rows
      ? `<table><thead><tr><th>区分</th><th>便名</th><th>路線</th><th>現行</th><th>変更後</th><th>実施日</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p>変更はありません。</p>') +
    `<p>（３）備考　${esc(settings.remark)}</p></body></html>`
  );
}
