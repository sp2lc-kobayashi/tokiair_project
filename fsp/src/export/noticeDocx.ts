/**
 * 運航計画変更届出書の Word(.docx)。外部ライブラリを使わず、WordprocessingML を直接組み立てる。
 * 内容は画面・PDFと同じ NoticeResult から作る(体裁は旧画面のWord出力と同じ)。
 */
import {
  ANNEX_REF,
  CHANGE_LABELS,
  CHANGE_MARKS,
  LEAD,
  WDN,
  annexColor,
  changeSummary,
  comparisonSections,
  effectiveLines,
  issueText,
  lineLabel,
  period,
  shortTime,
  table1Data,
} from '../domain/reports/notice.ts';
import type { ChangeKind, CompareRow, NoticeResult, NoticeSettings } from '../domain/reports/notice.ts';
import { zip } from './xlsx.ts';

const X = (t: unknown): string =>
  String(t ?? '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const MIN = 'MS Mincho';
const GOT = 'Yu Gothic';
const hexOf = (c: string): string => (/^#?[0-9a-fA-F]{6}$/.test(c || '') ? c.replace('#', '').toUpperCase() : '536B89');
const inkOn = (h: string): string => {
  const n = parseInt(h, 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170 ? '222222' : 'FFFFFF';
};

interface RunOpts { font?: string; sz?: number; b?: boolean; color?: string; sp?: number; fill?: string; u?: boolean; strike?: boolean }
interface ParaOpts { keep?: boolean; pb?: boolean; bdrB?: string; before?: number; after?: number; line?: number; ind?: number; hang?: number; jc?: string }
interface CellOpts { w: number; span?: number; nob?: boolean; fill?: string; mar?: number; marX?: number; va?: string; bdr?: string; vm?: 'restart' | 'continue' }
interface RowOpts { split?: boolean; h?: number; head?: boolean }
interface TblOpts { jc?: string; border?: string; bsz?: number; cm?: number; cmx?: number }

function R(t: string, o: RunOpts = {}): string {
  const f = o.font || MIN;
  const sz = o.sz || 21;
  return (
    `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}"/>${o.b ? '<w:b/>' : ''}${o.strike ? '<w:strike/>' : ''}` +
    `${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.sp ? `<w:spacing w:val="${o.sp}"/>` : ''}` +
    `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${o.u ? '<w:u w:val="single"/>' : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:rPr>` +
    `<w:t xml:space="preserve">${X(t)}</w:t></w:r>`
  );
}
function P(runs: string, o: ParaOpts = {}): string {
  return (
    '<w:p><w:pPr>' +
    (o.keep ? '<w:keepNext/>' : '') +
    (o.pb ? '<w:pageBreakBefore/>' : '') +
    (o.bdrB ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="${o.bdrB}"/></w:pBdr>` : '') +
    `<w:spacing w:before="${o.before || 0}" w:after="${o.after || 0}"${o.line ? ` w:line="${o.line}" w:lineRule="exact"` : ''}/>` +
    (o.ind ? `<w:ind w:left="${o.ind}"${o.hang ? ` w:hanging="${o.hang}"` : ''}/>` : '') +
    (o.jc ? `<w:jc w:val="${o.jc}"/>` : '') +
    `</w:pPr>${runs || ''}</w:p>`
  );
}
const BD = (c: string, sz?: number): string =>
  ['top', 'left', 'bottom', 'right'].map((k) => `<w:${k} w:val="single" w:sz="${sz || 4}" w:space="0" w:color="${c}"/>`).join('');
function C(content: string, o: CellOpts): string {
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${o.w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ''}${o.vm ? `<w:vMerge w:val="${o.vm}"/>` : ''}` +
    (o.nob ? `<w:tcBorders>${['top', 'left', 'bottom', 'right'].map((k) => `<w:${k} w:val="nil"/>`).join('')}</w:tcBorders>` : '') +
    (o.bdr ? `<w:tcBorders>${BD(o.bdr, 12)}</w:tcBorders>` : '') +
    (o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : '') +
    (o.mar != null
      ? `<w:tcMar><w:top w:w="${o.mar}" w:type="dxa"/><w:left w:w="${o.marX ?? 60}" w:type="dxa"/><w:bottom w:w="${o.mar}" w:type="dxa"/><w:right w:w="${o.marX ?? 60}" w:type="dxa"/></w:tcMar>`
      : '') +
    `<w:vAlign w:val="${o.va || 'center'}"/></w:tcPr>${content}</w:tc>`
  );
}
const TR = (cells: string[], o: RowOpts = {}): string =>
  `<w:tr><w:trPr>${o.split === false ? '<w:cantSplit/>' : ''}${o.h ? `<w:trHeight w:val="${o.h}" w:hRule="atLeast"/>` : ''}${o.head ? '<w:tblHeader/>' : ''}</w:trPr>${cells.join('')}</w:tr>`;
function TBL(widths: number[], rows: string[], o: TblOpts = {}): string {
  const W = widths.reduce((a, b) => a + b, 0);
  const bsz = o.bsz || 4;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${W}" w:type="dxa"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}` +
    (o.border
      ? `<w:tblBorders>${BD(o.border, o.bsz)}<w:insideH w:val="single" w:sz="${bsz}" w:space="0" w:color="${o.border}"/><w:insideV w:val="single" w:sz="${bsz}" w:space="0" w:color="${o.border}"/></w:tblBorders>`
      : '') +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${o.cm || 30}" w:type="dxa"/><w:left w:w="${o.cmx ?? 80}" w:type="dxa"/><w:bottom w:w="${o.cm || 30}" w:type="dxa"/><w:right w:w="${o.cmx ?? 80}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`
  );
}

/** 区分ごとの行の網掛け(画面・PDFと同じ色)。 */
const KIND_FILL: Record<ChangeKind, string | undefined> = { chg: 'FFF3CD', new: 'E2F2E6', gone: 'F8E0E0', same: undefined };
const kindText = (kind: ChangeKind): string => (kind === 'same' ? '変更なし' : `${CHANGE_MARKS[kind]}${CHANGE_LABELS[kind]}`);

/** 網掛けと、変わった項目の表し方の説明。 */
const keyNote = (): string =>
  P(
    R('区分：', { sz: 16 }) +
      R(' ◆変更 ', { sz: 16, fill: KIND_FILL.chg }) + R('  ') +
      R(' ＋新設 ', { sz: 16, fill: KIND_FILL.new }) + R('  ') +
      R(' －廃止 ', { sz: 16, fill: KIND_FILL.gone }) +
      R('　／　変わった項目は、現行を', { sz: 16 }) + R('取り消し線', { sz: 16, strike: true }) + R('、変更後を', { sz: 16 }) + R('太字・下線', { sz: 16, b: true, u: true }) + R('で示します。', { sz: 16 }),
    { ind: 210, after: 40 }
  );

/** 1行分のセルの文字の装飾。現行側は取り消し線、変更後側は太字・下線。 */
interface CellText { t: string; was?: boolean; hit?: boolean; left?: boolean; span?: number }
function compareCells(row: CompareRow, type: string, form: 'annex' | 'table'): { cur: CellText[]; now: CellText[] } {
  const c = row.cur;
  const n = row.now;
  const isNew = row.kind === 'new';
  const ch = row.changed;
  if (form === 'annex') {
    const cur: CellText[] = c
      ? [{ t: shortTime(c.dep), was: ch.dep }, { t: shortTime(c.arr), was: ch.arr }, { t: lineLabel(c), was: ch.days, left: true }]
      : [{ t: '（なし）', span: 3 }];
    const now: CellText[] =
      row.kind === 'same'
        ? [{ t: '変更なし（同左）', span: 3 }]
        : n
          ? [{ t: shortTime(n.dep), hit: isNew || ch.dep }, { t: shortTime(n.arr), hit: isNew || ch.arr }, { t: lineLabel(n), hit: isNew || ch.days, left: true }]
          : [{ t: '運休', hit: true, span: 3 }];
    return { cur, now };
  }
  const cur: CellText[] = c
    ? [{ t: c.id }, { t: type }, { t: shortTime(c.dep), was: ch.dep }, { t: shortTime(c.arr), was: ch.arr }, { t: lineLabel(c), was: ch.days, left: true }]
    : [{ t: row.id }, { t: type }, { t: '-' }, { t: '-' }, { t: '-' }];
  const now: CellText[] =
    row.kind === 'same'
      ? [{ t: row.id }, { t: type }, { t: '変更なし' }, { t: '変更なし' }, { t: '変更なし' }]
      : n
        ? [{ t: n.id }, { t: type }, { t: shortTime(n.dep), hit: isNew || ch.dep }, { t: shortTime(n.arr), hit: isNew || ch.arr }, { t: (isNew ? '新設　' : '') + lineLabel(n), hit: isNew || ch.days, left: true }]
        : [{ t: row.id }, { t: type }, { t: '運休', hit: true }, { t: '-' }, { t: '-' }];
  return { cur, now };
}

/** （２）を従来の表(期間別)で書く。画面(noticeHtml.ts の tableHtml)と同じ内容。 */
function tableMode(model: NoticeResult['model'], type: string): string[] {
  const out: string[] = [];
  const w = [900, 800, 800, 800, 1803, 900, 800, 800, 800, 1803];
  const WT = w.reduce((a, b) => a + b, 0);
  const sections = comparisonSections(model);
  if (sections.length) out.push(keyNote());
  for (const sec of sections) {
    out.push(P(R(period(sec.start, sec.end), { b: true, sz: 19 }), { keep: true, ind: 210, before: 100, after: 30 }));
    const head = (t: string, i: number) => C(P(R(t, { b: true, sz: 17 }), { jc: 'center' }), { w: w[i], fill: 'F0F0F0' });
    const rows: string[] = [
      TR([C(P(R('運航路線（使用空港名で記載）', { b: true, sz: 17 }), { jc: 'center' }), { w: WT, span: 10, fill: 'F0F0F0' })], { head: true, split: false }),
      TR(
        [
          C(P(R('現行', { b: true, sz: 17 }), { jc: 'center' }), { w: w.slice(0, 5).reduce((a, b) => a + b, 0), span: 5, fill: 'F0F0F0' }),
          C(P(R('変更後', { b: true, sz: 17 }), { jc: 'center' }), { w: w.slice(5).reduce((a, b) => a + b, 0), span: 5, fill: 'F0F0F0' }),
        ],
        { head: true, split: false }
      ),
      TR(['便名', '型式', '発時刻', '着時刻', '備考', '便名', '型式', '発時刻', '着時刻', '備考'].map(head), { head: true, split: false }),
    ];
    let n = 0;
    for (const g of sec.groups) {
      rows.push(TR([C(P(R(g.label, { b: true, sz: 17 }), { keep: true }), { w: WT, span: 10, fill: 'F7F7F7' })], { split: false }));
      for (const row of g.rows) {
        n++;
        const fill = KIND_FILL[row.kind];
        const { cur, now } = compareCells(row, type, 'table');
        const cells = [...cur, ...now].map((x, i) =>
          C(P(R(x.t, { sz: 17, strike: x.was, b: x.hit, u: x.hit, color: row.kind === 'same' ? '666666' : undefined }), { jc: x.left ? 'left' : 'center' }), { w: w[i], fill })
        );
        rows.push(TR(cells, { split: false }));
      }
    }
    if (!n) rows.push(TR([C(P(R('該当なし', { sz: 17 }), { jc: 'center' }), { w: WT, span: 10 })]));
    out.push(TBL(w, rows, { border: '777777', jc: 'center' }), P('', { line: 60 }));
  }
  return out;
}

/** 別紙１ 変更点一覧(件数の概要・路線ごとの件数・便名別新旧対照表)。画面(noticeHtml.ts の changesHtml)と同じ内容。 */
function changesAnnex(result: NoticeResult, settings: NoticeSettings, H1: (t: string) => string, F: string): string[] {
  const out: string[] = [];
  const { model, annex } = result;
  const summary = changeSummary(model);
  out.push(H1('別紙１　変更点一覧（便名別新旧対照表）'));
  out.push(P(R('現行と変更後を便名ごとに比べた一覧です。区分の記号と網掛けで、変更・新設・廃止を示します。運航日の「および」は追加の運航日、「除外」は運航しない日です。', { sz: 17, font: F, color: '555555' }), { after: 100 }));
  const kinds: ChangeKind[] = ['chg', 'new', 'gone', 'same'];
  const tw = [2000, 2000, 2000, 2000, 2206];
  const tiles = [
    ...kinds.map((k, i) =>
      C(P(R(kindText(k), { sz: 16, font: F })) + P(R(String(summary.totals[k]), { sz: 32, b: true, font: F, color: k === 'same' ? '666666' : undefined }) + R(' 件', { sz: 16, font: F })), { w: tw[i], fill: KIND_FILL[k], mar: 60, marX: 120 })
    ),
    C(P(R('運航が変わる日', { sz: 16, font: F })) + P(R(String(annex?.changedDays ?? 0), { sz: 32, b: true, font: F }) + R(' 日（別紙２の太枠）', { sz: 16, font: F })), { w: tw[4], mar: 60, marX: 120 }),
  ];
  out.push(TBL(tw, [TR(tiles, { split: false })], { border: '777777', jc: 'center' }));
  out.push(P(R('路線ごとの件数', { b: true, sz: 20, font: F }), { keep: true, before: 160, after: 40 }));
  const rw = [3006, 1800, 1800, 1800, 1800];
  const rrows = [TR(['路線', '◆変更', '＋新設', '－廃止', '変更なし'].map((t, i) => C(P(R(t, { b: true, sz: 17, font: F }), { jc: 'center' }), { w: rw[i], fill: 'F0F0F0' })), { head: true, split: false })];
  for (const r of summary.routes)
    rrows.push(
      TR(
        [
          C(P(R(r.name, { sz: 17, font: F })), { w: rw[0] }),
          ...kinds.map((k, i) => C(P(R(String(r.counts[k]), { sz: 17, font: F, b: k !== 'same' && r.counts[k] > 0, u: k !== 'same' && r.counts[k] > 0 }), { jc: 'center' }), { w: rw[i + 1] })),
        ],
        { split: false }
      )
    );
  if (!summary.routes.length) rrows.push(TR([C(P(R('該当なし', { sz: 17, font: F }), { jc: 'center' }), { w: 10206, span: 5 })]));
  out.push(TBL(rw, rrows, { border: '777777', jc: 'center' }));
  out.push(P(R('便名別新旧対照表', { b: true, sz: 20, font: F }), { keep: true, before: 160, after: 40 }));
  out.push(keyNote());
  const w = [1150, 950, 950, 750, 750, 2105, 750, 750, 2051];
  const WT = w.reduce((a, b) => a + b, 0);
  const type = settings.acType || '';
  for (const sec of comparisonSections(model)) {
    out.push(P(R(period(sec.start, sec.end), { b: true, sz: 19, font: F }), { keep: true, before: 100, after: 30 }));
    const h = (t: string, i: number, span?: number, vm?: 'restart' | 'continue') =>
      C(P(R(t, { b: true, sz: 16, font: F }), { jc: 'center' }), { w: span ? w.slice(i, i + span).reduce((a, b) => a + b, 0) : w[i], span, fill: 'F0F0F0', vm });
    const rows = [
      TR([h('区分', 0, undefined, 'restart'), h('便名', 1, undefined, 'restart'), h('型式', 2, undefined, 'restart'), h('現行', 3, 3), h('変更後', 6, 3)], { head: true, split: false }),
      TR([h('', 0, undefined, 'continue'), h('', 1, undefined, 'continue'), h('', 2, undefined, 'continue'), h('発時刻', 3), h('着時刻', 4), h('運航日', 5), h('発時刻', 6), h('着時刻', 7), h('運航日', 8)], { head: true, split: false }),
    ];
    for (const g of sec.groups) {
      rows.push(TR([C(P(R(g.label, { b: true, sz: 16, font: F }), { keep: true }), { w: WT, span: 9, fill: 'F7F7F7' })], { split: false }));
      for (const row of g.rows) {
        const fill = KIND_FILL[row.kind];
        const muted = row.kind === 'same' ? '666666' : undefined;
        const { cur, now } = compareCells(row, type, 'annex');
        let col = 3;
        const cells = [
          C(P(R(kindText(row.kind), { sz: 16, font: F, b: row.kind !== 'same', color: muted }), { jc: 'center' }), { w: w[0], fill }),
          C(P(R(row.id, { sz: 16, font: F, color: muted }), { jc: 'center' }), { w: w[1], fill }),
          C(P(R(type, { sz: 16, font: F, color: muted }), { jc: 'center' }), { w: w[2], fill }),
          ...[...cur, ...now].map((x) => {
            const span = x.span ?? 1;
            const width = w.slice(col, col + span).reduce((a, b) => a + b, 0);
            col += span;
            return C(P(R(x.t, { sz: 16, font: F, strike: x.was, b: x.hit, u: x.hit, color: muted }), { jc: x.left ? 'left' : 'center' }), { w: width, span: span > 1 ? span : undefined, fill });
          }),
        ];
        rows.push(TR(cells, { split: false }));
      }
    }
    out.push(TBL(w, rows, { border: '777777', jc: 'center' }));
  }
  return out;
}

function documentXml(settings: NoticeSettings, result: NoticeResult): string {
  const s = settings;
  const CW = 10206;
  const out: string[] = [];
  const ln = (t: string) => String(t || '').split(/\r?\n/).filter((x) => x.trim());
  const body = (t: string) => P(R(t), { ind: 420 });
  const { model, annex: am } = result;
  // ---- 届出書本体 ----
  out.push(P(R(s.docNo), { jc: 'right' }), P(R(issueText(s)), { jc: 'right', after: 200 }));
  for (const t of ln(s.addressee)) out.push(P(R(t)));
  out.push(P('', { after: 60 }));
  for (const t of [...ln(s.company), ...ln(s.representative)]) out.push(P(R(t), { jc: 'right' }));
  out.push(P(R('運航計画変更届出書', { b: true, sz: 34, sp: 60 }), { jc: 'center', before: 200, after: 160 }));
  out.push(P(R(LEAD), { ind: 210, after: 80, line: 330 }));
  out.push(P(R('記', { sz: 22 }), { jc: 'center', before: 120, after: 160 }));
  out.push(P(R('１．氏名又は名称及び住所並びに法人にあっては、その代表者の氏名', { b: true }), { keep: true, before: 80, after: 40 }));
  out.push(body(`会社名： ${s.company}`), body(`住所 ： ${s.address}`));
  out.push(P(R('２．変更しようとする事項', { b: true }), { keep: true, before: 120, after: 30 }));
  out.push(P(R('（１）路線ごとの使用飛行場及び運航回数'), { keep: true, ind: 210, after: 60 }));
  const w1 = [3400, 2400, 2400, 2006];
  const rows: string[] = [];
  rows.push(
    TR(
      ['路線／適用期間', '現行', '変更後 運航回数', '増減'].map((h, i) => C(P(R(h, { b: true, sz: 19 }), { jc: 'center' }), { w: w1[i], fill: 'F0F0F0' })),
      { head: true, split: false }
    )
  );
  const t1 = table1Data(model);
  for (const r of t1) {
    rows.push(TR([C(P(R(r.name, { b: true, sz: 19 }), { keep: true }), { w: CW, span: 4, fill: 'F7F7F7' })], { split: false }));
    for (const u of r.rows) {
      const chg = u.diff !== '変更なし';
      rows.push(
        TR(
          [u.period, u.cur, u.now, u.diff].map((t, i) =>
            C(P(R(t, { sz: 19, b: i === 3 && chg, color: i === 3 && chg ? '8A5A00' : undefined }), { jc: i ? 'center' : 'left' }), { w: w1[i], fill: chg ? 'FFF6DA' : undefined })
          ),
          { split: false }
        )
      );
    }
  }
  if (!t1.length) rows.push(TR([C(P(R('該当なし', { sz: 19 }), { jc: 'center' }), { w: CW, span: 4 })]));
  out.push(TBL(w1, rows, { border: '777777', jc: 'center' }));
  out.push(P(R('（２）発着日時及び使用航空機の型式'), { keep: true, ind: 210, before: 120, after: 30 }));
  const useAnnex = s.mode === 'annex' && !!am && am.list.length > 0;
  if (useAnnex) out.push(body(ANNEX_REF));
  else out.push(...tableMode(model, s.acType || ''));
  out.push(P(R('３．実施予定日', { b: true }), { keep: true, before: 120, after: 30 }));
  for (const e of effectiveLines(model, s)) out.push(body(e));
  out.push(P(R('４．備考', { b: true }), { keep: true, before: 100, after: 30 }));
  for (const t of String(s.remark || '').split(/\r?\n/)) out.push(body(t));
  out.push(P(R('以上'), { jc: 'right', before: 120 }));
  if (useAnnex && am) {
    const F = GOT;
    const H1 = (t: string) => P(R(t, { b: true, sz: 26, font: F, color: '1F3A5F' }), { pb: true, keep: true, bdrB: '1F3A5F', after: 80 });
    // ---- 別紙１(変更点一覧) ----
    out.push(...changesAnnex(result, s, H1, F));
    // ---- 別紙２(運航カレンダー) ----
    out.push(H1(`別紙２　運航カレンダー（${am.rangeFrom.replace(/-/g, '/')} ～ ${am.rangeTo.replace(/-/g, '/')}）`));
    out.push(
      P(
        R('各日に適用するダイヤコードを示します。現行と変更後でコードが違う日は「現行→変更後」で示します。', { sz: 17, font: F, color: '555555' }) +
          R('赤い太枠と「変更」の日は、運航（便名・区間・時刻）が現行と違う日です。', { sz: 17, font: F, color: 'C0392B', b: true }) +
          R('ダイヤコードが同じでも、内容が変わった日は太枠になります。ダイヤコードごとの発着時刻は別紙３のとおりです。', { sz: 17, font: F, color: '555555' }),
        { after: 60 }
      )
    );
    out.push(
      P(
        R(`□ 運航が変わる日（${am.changedDays}日）    `, { b: true, sz: 16, font: F, color: 'C0392B' }) +
        am.list
          .map((c) => {
            const h = hexOf(annexColor(c.name));
            return R(` ${c.name} `, { b: true, sz: 17, font: F, color: inkOn(h), fill: h }) + R(` ${c.status === 'new' ? '新設・' : c.status === 'abolished' ? '廃止・' : ''}${c.days.length}日・${c.perDay}便/日    `, { sz: 16, font: F, color: '444444' });
          })
          .join(''),
        { after: 100 }
      )
    );
    const HW = 5103;
    const cw = [700, 700, 700, 700, 700, 700, 700];
    const mrows: string[] = [];
    const cal = (mo: (typeof am.months)[number]): string => {
      const rs = [
        TR(
          [...WDN].map((w, i) => C(P(R(w, { b: true, sz: 15, font: F, color: i === 0 ? 'C0392B' : i === 6 ? '2F6DB5' : '444444' }), { jc: 'center' }), { w: cw[i], fill: 'F2F2F2', mar: 10 })),
          { split: false }
        ),
      ];
      const cells: Array<(typeof mo.days)[number] | null> = [];
      for (let i = 0; i < mo.pad; i++) cells.push(null);
      for (const d of mo.days) cells.push(d);
      while (cells.length % 7) cells.push(null);
      for (let r = 0; r < cells.length; r += 7)
        rs.push(
          TR(
            cells.slice(r, r + 7).map((d, i) => {
              if (!d) return C(P('', { line: 20 }), { w: cw[i], fill: 'FAFAFA', mar: 10 });
              const red = d.wd === 0 || d.hol;
              const col = !d.inRange ? 'BBBBBB' : red ? 'C0392B' : d.wd === 6 ? '2F6DB5' : '222222';
              let chip: string;
              if (d.code) {
                const h = hexOf(annexColor(d.colorCode));
                chip = P(R(` ${d.code} `, { b: true, sz: d.code.length > 1 ? 11 : 14, font: F, color: inkOn(h), fill: h }), { jc: 'center' });
              } else chip = P('', { line: 140 });
              const chg = d.inRange && d.changed;
              const mark = chg ? P(R('変更', { sz: 10, b: true, font: F, color: 'C0392B' }), { jc: 'center' }) : '';
              return C(P(R(String(d.d), { sz: 15, font: F, color: col })) + chip + mark, { w: cw[i], fill: d.inRange ? undefined : 'FAFAFA', mar: 10, marX: 40, va: 'top', bdr: chg ? 'C0392B' : undefined });
            }),
            { split: false, h: 560 }
          )
        );
      return P(R(`${mo.y}年${mo.m}月`, { b: true, sz: 19, font: F, color: '1F3A5F' }), { keep: true, after: 30 }) + TBL(cw, rs, { border: 'BBBBBB', bsz: 4, cm: 10, cmx: 30 }) + P('', { line: 60 });
    };
    for (let i = 0; i < am.months.length; i += 2) {
      const a = am.months[i];
      const b = am.months[i + 1];
      mrows.push(TR([C(cal(a), { w: HW, nob: true, va: 'top', mar: 20, marX: 100 }), C(b ? cal(b) : P(''), { w: HW, nob: true, va: 'top', mar: 20, marX: 100 })], { split: false }));
    }
    out.push(TBL([HW, HW], mrows, { cm: 0, cmx: 0 }));
    // ---- 別紙３(ダイヤコード別運航表) ----
    out.push(H1('別紙３　ダイヤコード別運航表'));
    out.push(P(R(`各ダイヤコードの1日の運航計画です。型式は ${s.acType || '—'}。`, { sz: 17, font: F, color: '555555' }), { after: 100 }));
    const w2 = [1400, 3300, 1300, 1300, 2906];
    const TAG = { same: { f: 'FFFFFF', c: '777777', t: '変更なし' }, chg: { f: 'FFF1C9', c: '7A5200', t: '' }, new: { f: 'DFF1E4', c: '1D6B34', t: '新設' }, gone: { f: 'F6DCDC', c: '7A1F1F', t: '廃止' } };
    for (const c of am.list) {
      const h = hexOf(annexColor(c.name));
      out.push(P(R(` ${c.name} `, { b: true, sz: 22, font: F, color: inkOn(h), fill: h }) + R(`  ダイヤコード ${c.name}`, { b: true, sz: 22, font: F }) + R(`    ${c.perDay}便/日${c.status === 'new' ? '　新設' : c.status === 'abolished' ? '　廃止' : c.changed ? '　' : '　変更なし'}`, { sz: 18, font: F, color: '555555' }) +
          (c.status === 'both' && c.changed ? R(' 内容に変更あり ', { sz: 16, font: F, b: true, color: '7A5200', fill: 'FFF1C9' }) : ''), { keep: true, before: 200, after: 40 }));
      out.push(P(R(`適用曜日：${c.wds.map((w) => WDN[w]).join('')}　／　${c.status === 'abolished' ? '現行の適用日' : '適用日'}：${c.dates}（${c.days.length}日）`, { sz: 15, font: F, color: '666666' }), { keep: true, after: 60 }));
      const rr = [
        TR(
          ['便名', '区間', '発', '着', '現行からの変更'].map((t, i) => C(P(R(t, { b: true, sz: 16, font: F }), { jc: i === 1 || i === 4 ? 'left' : 'center', keep: true }), { w: w2[i], fill: 'EEEEEE' })),
          { head: true, split: false }
        ),
      ];
      c.rows.forEach((r, ix) => {
        const f = r.f;
        const tg = TAG[r.kind];
        const k = ix !== c.rows.length - 1;
        const col = r.kind === 'same' ? '777777' : '222222';
        const tagRun =
          r.kind === 'chg'
            ? R(` 変更（${r.note}） `, { sz: 15, font: F, color: tg.c, fill: tg.f, b: true })
            : R(` ${tg.t} `, { sz: 15, font: F, color: tg.c, fill: r.kind === 'same' ? undefined : tg.f, b: r.kind !== 'same' });
        rr.push(
          TR(
            [
              C(P(R(f.id, { sz: 17, font: F, color: col, b: r.kind !== 'same' }), { jc: 'center', keep: k }), { w: w2[0] }),
              C(P(R(r.section, { sz: 17, font: F, color: col }), { keep: k }), { w: w2[1] }),
              C(P(R(shortTime(f.dep), { sz: 17, font: F, color: col }), { jc: 'center', keep: k }), { w: w2[2] }),
              C(P(R(shortTime(f.arr), { sz: 17, font: F, color: col }), { jc: 'center', keep: k }), { w: w2[3] }),
              C(P(tagRun, { keep: k }), { w: w2[4] }),
            ],
            { split: false }
          )
        );
      });
      out.push(TBL(w2, rr, { border: 'BBBBBB', jc: 'center' }));
    }
  }
  const sect =
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="800" w:right="850" w:bottom="800" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join('')}${sect}</w:body></w:document>`;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** 届出書の .docx(バイト列)。 */
export function buildNoticeDocx(settings: NoticeSettings, result: NoticeResult): Uint8Array {
  return zip({
    '[Content_Types].xml':
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml':
      `${HEAD}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${MIN}" w:hAnsi="${MIN}" w:eastAsia="${MIN}"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="ja-JP" w:eastAsia="ja-JP"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`,
    'word/document.xml': documentXml(settings, result),
  });
}

export const noticeDocxName = (settings: NoticeSettings): string =>
  `運航計画変更届出書_${String(settings.docNo || '').replace(/[\\/:*?"<>|\s]+/g, '_')}.docx`;
