/**
 * 運航計画変更届出書の HTML(画面のプレビューと、印刷・PDF保存用の1文書)。
 * Word 出力(export/noticeDocx.ts)は、同じ NoticeResult から作る。
 *
 * 変更点を一目で見られるように、次の目印を印刷にも出す(白黒でも区別できるよう、記号・太字・取り消し線を併用する)。
 * - 行: ◆変更(黄)・＋新設(緑)・－廃止(赤)の網掛け。変更なしの行は薄い文字。
 * - 項目: 変わった項目は、現行に取り消し線、変更後に太字・下線。
 * - カレンダー: 運航が現行と違う日を太枠と「変更」で示す(ダイヤコードが同じでも、内容が違えば示す)。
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
  period,
  shortTime,
  table1Data,
  lineLabel,
} from './notice.ts';
import type { AnnexModel, ChangeKind, CompareRow, NoticeResult, NoticeSettings } from './notice.ts';

const esc = (text: unknown): string =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const CSS = `
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box}
html{background:#e8ecee}
body{-webkit-print-color-adjust:exact;print-color-adjust:exact;margin:0;font-family:"MS Mincho","Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif;color:#000;font-size:10.5pt;line-height:1.7}
.sheet{width:210mm;min-height:297mm;margin:10px auto;padding:14mm 12mm;background:#fff;box-shadow:0 2px 10px #0003}
.r{text-align:right}
.title{text-align:center;font-size:16pt;font-weight:700;letter-spacing:.12em;margin:12mm 0 6mm;text-decoration:underline;text-underline-offset:4px}
.sign{margin-top:6mm}
.addr{margin-top:5mm}
p{margin:0}
.lead{text-indent:1em}
.ki{text-align:center;margin:5mm 0}
h3{font-size:10.5pt;font-weight:400;margin:3mm 0 1mm}
.sub{margin:3mm 0 1.5mm 1em}
.period{margin:5mm 0 1.5mm 1em;font-weight:700}
.ind{margin-left:1em}
table{border-collapse:collapse;width:100%}
th,td{border:.6pt solid #000;padding:2pt 3pt;font-size:8.5pt;text-align:center;vertical-align:middle}
th{font-weight:700}
.t1 th,.t1 td{padding:4pt 6pt;font-size:9pt}
td.route{font-weight:700}
tr{break-inside:avoid;page-break-inside:avoid}
thead{display:table-header-group}
td.dir{text-align:left;padding:3pt 6pt}
.end{text-align:right;margin-top:6mm}
tr.k-chg td{background:#fff3cd}tr.k-new td{background:#e2f2e6}tr.k-gone td{background:#f8e0e0}
tr.k-same td{color:#666}
td.was{text-decoration:line-through;color:#555}
td.hit{font-weight:700;text-decoration:underline;text-underline-offset:2px}
td.kind{white-space:nowrap;font-weight:700}
tr.k-same td.kind{font-weight:400}
td.days{text-align:left}
.keynote{font-size:8.5pt;margin:1.5mm 0 1.5mm 1em}
.keynote .sw{display:inline-block;width:3.2mm;height:3.2mm;border:.4pt solid #777;vertical-align:-.4mm;margin:0 1mm 0 3mm}
@media print{html{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}
`;

const ANNEX_CSS = `
.annex{break-before:page;page-break-before:always}
@media screen{.annex{width:210mm;min-height:297mm;margin:10px auto;padding:14mm 12mm;background:#fff;box-shadow:0 2px 10px #0003}}
.annex h2{font-size:13pt;margin:0 0 3mm;padding-bottom:1.5mm;border-bottom:1.2pt solid #222;letter-spacing:.08em}
.annex .note{font-size:8.5pt;color:#444;margin:0 0 3mm}
.legend{margin:0 0 4mm;line-height:2}
.legend .lg{display:inline-block;margin-right:5mm;font-size:8.5pt;white-space:nowrap}
.legend .chip{margin-right:1.5mm}
.chip{display:inline-block;min-width:6.5mm;height:6.5mm;line-height:6.5mm;text-align:center;border-radius:1.2mm;color:#fff;font-weight:700;font-size:9pt;font-family:"Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.months{font-size:0}
.month{display:inline-block;vertical-align:top;width:48.5%;margin:0 1.5% 5mm 0;break-inside:avoid;page-break-inside:avoid;font-size:10.5pt}
.month h4{margin:0 0 1mm;font-size:10.5pt}
.cal{width:100%;border-collapse:collapse;table-layout:fixed}
.cal th{border:0;font-size:7.5pt;padding:1pt 0;color:#444}
.cal th.su,.cal td.su .n{color:#c0392b}.cal th.sa,.cal td.sa .n{color:#2457a6}
.cal td{border:.4pt solid #bbb;height:11.5mm;padding:1mm;vertical-align:top;text-align:left;font-family:"Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif}
.cal td.out{background:#f4f4f4}
.cal td .n{font-size:7.5pt;display:block;line-height:1.1}
.cal td .chip{margin-top:.8mm;min-width:5.5mm;height:5.5mm;line-height:5.5mm;font-size:8pt}
.cal td .chip.long{padding:0 .8mm;font-size:6.5pt}
.cal td.chg{border:1.6pt solid #c0392b}
.cal td .cm{display:block;font-size:6pt;line-height:1;color:#c0392b;font-weight:700;margin-top:.6mm}
.legend .lg.chgday{color:#c0392b;font-weight:700}
.legend .lg.chgday i{display:inline-block;width:4mm;height:4mm;border:1.6pt solid #c0392b;vertical-align:-.8mm;margin-right:1.5mm}
.totals{display:flex;gap:3mm;margin:0 0 4mm;font-family:"Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif}
.totals div{flex:1;border:.6pt solid #777;padding:2mm 3mm}
.totals b{display:block;font-size:16pt;line-height:1.2}
.totals small{font-size:8pt}
.totals .k-chg{background:#fff3cd}.totals .k-new{background:#e2f2e6}.totals .k-gone{background:#f8e0e0}.totals .k-same{color:#555}
.cmp{font-family:"Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif}
.cmp th,.cmp td{font-size:8pt}
.cmp td.l{text-align:left}
.annex h3{font-size:10.5pt;font-weight:700;margin:5mm 0 1.5mm}
.cal td .h{font-size:5.5pt;color:#c0392b;display:block;line-height:1;white-space:nowrap;overflow:hidden}
.codeblock{break-inside:avoid;page-break-inside:avoid;margin:0 0 6mm;font-family:"Yu Gothic","Hiragino Sans","Noto Sans JP",sans-serif}
.codeblock .hd{margin-bottom:1.5mm}
.codeblock .hd *{vertical-align:middle;margin-right:2mm}
.codeblock .hd .chip{min-width:9mm;height:9mm;line-height:9mm;font-size:13pt}
.codeblock .hd b{font-size:11pt}
.codeblock .meta{font-size:8pt;color:#333;margin:0 0 1.5mm}
.codeblock table{font-family:inherit}
.codeblock td.l{text-align:left}
.tag{font-size:7.5pt;padding:0 1.6mm;border-radius:1mm;white-space:nowrap}
.tag.new{background:#dff1e4;color:#1d6b34}.tag.chg{background:#fff1c9;color:#7a5200}.tag.same{color:#777}.tag.gone{background:#f6dcdc;color:#7a1f1f}
.codeblock .hd .tag{font-size:8pt}
`;

const STATUS = { new: '新設・', abolished: '廃止・', both: '' } as const;

/** 「網掛けの意味」の説明行。 */
const KEY_NOTE =
  '<p class="keynote">区分：<span class="sw" style="background:#fff3cd"></span>◆変更<span class="sw" style="background:#e2f2e6"></span>＋新設<span class="sw" style="background:#f8e0e0"></span>－廃止' +
  '　／　変わった項目は、現行を<s>取り消し線</s>、変更後を<b><u>太字・下線</u></b>で示します。</p>';

const kindCell = (kind: ChangeKind): string => `<td class="kind">${kind === 'same' ? '変更なし' : `${CHANGE_MARKS[kind]}${CHANGE_LABELS[kind]}`}</td>`;

/** 別紙１の1行(区分・便名・型式・現行の発着と運航日・変更後の発着と運航日)。 */
function compareRowHtml(row: CompareRow, type: string): string {
  const c = row.cur;
  const n = row.now;
  const was = (hit: boolean) => (hit ? ' class="was"' : '');
  const hit = (on: boolean) => (on ? ' class="hit"' : '');
  const cur = c
    ? `<td${was(row.changed.dep)}>${shortTime(c.dep)}</td><td${was(row.changed.arr)}>${shortTime(c.arr)}</td><td class="days${row.changed.days ? ' was' : ''}">${esc(lineLabel(c))}</td>`
    : '<td colspan="3">（なし）</td>';
  const now =
    row.kind === 'same'
      ? '<td colspan="3">変更なし（同左）</td>'
      : n
        ? `<td${hit(row.kind === 'new' || row.changed.dep)}>${shortTime(n.dep)}</td><td${hit(row.kind === 'new' || row.changed.arr)}>${shortTime(n.arr)}</td><td class="days${row.kind === 'new' || row.changed.days ? ' hit' : ''}">${esc(lineLabel(n))}</td>`
        : '<td colspan="3" class="hit">運休</td>';
  return `<tr class="k-${row.kind}">${kindCell(row.kind)}<td>${esc(row.id)}</td><td>${esc(type)}</td>${cur}${now}</tr>`;
}

/** 別紙１ 変更点一覧(件数の概要・路線ごとの件数・便名別新旧対照表)。 */
function changesHtml(result: NoticeResult, settings: NoticeSettings): string {
  const { model, annex } = result;
  const summary = changeSummary(model);
  const t = summary.totals;
  const tile = (kind: ChangeKind) => `<div class="k-${kind}"><small>${CHANGE_MARKS[kind]}${CHANGE_LABELS[kind]}</small><b>${t[kind]}</b><small>件</small></div>`;
  const totals =
    `<div class="totals">${tile('chg')}${tile('new')}${tile('gone')}${tile('same')}` +
    (annex ? `<div><small>運航が変わる日</small><b>${annex.changedDays}</b><small>日（別紙２の太枠）</small></div>` : '') +
    '</div>';
  const routeRows = summary.routes
    .map((r) => `<tr><td class="l">${esc(r.name)}</td>${(['chg', 'new', 'gone', 'same'] as const).map((k) => `<td${r.counts[k] && k !== 'same' ? ' class="hit"' : ''}>${r.counts[k]}</td>`).join('')}</tr>`)
    .join('');
  const routes =
    '<h3>路線ごとの件数</h3><table class="cmp"><thead><tr><th>路線</th><th>◆変更</th><th>＋新設</th><th>－廃止</th><th>変更なし</th></tr></thead>' +
    `<tbody>${routeRows || '<tr><td colspan="5">該当なし</td></tr>'}</tbody></table>`;
  const type = settings.acType || '';
  const tables = comparisonSections(model)
    .map((sec) => {
      const body = sec.groups
        .map((g) => `<tr><td class="dir" colspan="9">${esc(g.label)}</td></tr>` + g.rows.map((row) => compareRowHtml(row, type)).join(''))
        .join('');
      return (
        `<h3>${esc(period(sec.start, sec.end))}</h3>` +
        '<table class="cmp"><thead><tr><th rowspan="2" style="width:11%">区分</th><th rowspan="2" style="width:9%">便名</th><th rowspan="2" style="width:9%">型式</th><th colspan="3">現行</th><th colspan="3">変更後</th></tr>' +
        '<tr><th style="width:7%">発時刻</th><th style="width:7%">着時刻</th><th>運航日</th><th style="width:7%">発時刻</th><th style="width:7%">着時刻</th><th>運航日</th></tr></thead>' +
        `<tbody>${body || '<tr><td colspan="9">該当なし</td></tr>'}</tbody></table>`
      );
    })
    .join('');
  return (
    '<div class="annex"><h2>別紙１　変更点一覧（便名別新旧対照表）</h2>' +
    '<p class="note">現行と変更後を便名ごとに比べた一覧です。区分の記号と網掛けで、変更・新設・廃止を示します。運航日の「および」は追加の運航日、「除外」は運航しない日です。</p>' +
    totals + routes + '<h3>便名別新旧対照表</h3>' + KEY_NOTE + tables + '</div>'
  );
}

function annexHtml(am: AnnexModel, settings: NoticeSettings): string {
  const { list, months, rangeFrom, rangeTo } = am;
  if (!list.length) return '';
  const legend = list
    .map((c) => `<span class="lg"><span class="chip" style="background:${annexColor(c.name)}">${esc(c.name)}</span>${STATUS[c.status]}${c.days.length}日・${c.perDay}便/日</span>`)
    .join('');
  const monthHtml = months
    .map((mo) => {
      let cells = '';
      for (let i = 0; i < mo.pad; i++) cells += '<td class="out"></td>';
      for (const x of mo.days) {
        cells +=
          (x.wd === 0 && x.d > 1 ? '</tr><tr>' : '') +
          `<td class="${x.wd === 0 || x.hol ? 'su' : x.wd === 6 ? 'sa' : ''}${x.inRange ? '' : ' out'}${x.inRange && x.changed ? ' chg' : ''}"><span class="n" style="${x.hol && x.wd !== 0 ? 'color:#c0392b' : ''}">${x.d}</span>` +
          (x.code ? `<span class="chip${x.code.length > 1 ? ' long' : ''}" style="background:${annexColor(x.colorCode)}">${esc(x.code)}</span>` : '') +
          (x.inRange && x.changed ? '<span class="cm">変更</span>' : '') +
          '</td>';
      }
      const rest = (mo.pad + mo.last) % 7;
      if (rest) for (let i = rest; i < 7; i++) cells += '<td class="out"></td>';
      return (
        `<div class="month"><h4>${mo.y}年${mo.m}月</h4><table class="cal"><thead><tr>` +
        [...WDN].map((w, i) => `<th class="${i === 0 ? 'su' : i === 6 ? 'sa' : ''}">${w}</th>`).join('') +
        `</tr></thead><tbody><tr>${cells}</tr></tbody></table></div>`
      );
    })
    .join('');
  const cal =
    `<div class="annex"><h2>別紙２　運航カレンダー（${esc(rangeFrom.replace(/-/g, '/'))} ～ ${esc(rangeTo.replace(/-/g, '/'))}）</h2>` +
    '<p class="note">各日に適用するダイヤコードを示します。現行と変更後でコードが違う日は「現行→変更後」で示します。' +
    '<b>太枠と「変更」の日は、運航（便名・区間・時刻）が現行と違う日です。</b>ダイヤコードが同じでも、内容が変わった日は太枠になります。ダイヤコードごとの発着時刻は別紙３のとおりです。</p>' +
    `<div class="legend"><span class="lg chgday"><i></i>運航が変わる日（${am.changedDays}日）</span>${legend}</div><div class="months">${monthHtml}</div></div>`;
  const blocks = list
    .map((c) => {
      const rows = c.rows
        .map((r) => {
          const tag =
            r.kind === 'same'
              ? '<span class="tag same">変更なし</span>'
              : r.kind === 'chg'
                ? `<span class="tag chg">変更（${esc(r.note)}）</span>`
                : r.kind === 'gone'
                  ? '<span class="tag gone">廃止</span>'
                  : '<span class="tag new">新設</span>';
          return `<tr><td>${esc(r.f.id)}</td><td class="l">${esc(r.section)}</td><td>${shortTime(r.f.dep)}</td><td>${shortTime(r.f.arr)}</td><td class="l">${tag}</td></tr>`;
        })
        .join('');
      return (
        `<div class="codeblock"><div class="hd"><span class="chip" style="background:${annexColor(c.name)}">${esc(c.name)}</span><b>ダイヤコード ${esc(c.name)}</b><span>${c.perDay}便/日</span>${c.status === 'both' ? (c.changed ? '<span class="tag chg">内容に変更あり</span>' : '<span class="tag same">変更なし</span>') : `<span class="tag ${c.status === 'new' ? 'new' : 'gone'}">${c.status === 'new' ? '新設' : '廃止'}</span>`}</div>` +
        `<p class="meta">適用曜日：${esc(c.wds.map((w) => WDN[w]).join(''))}　／　${c.status === 'abolished' ? '現行の適用日' : '適用日'}：${esc(c.dates)}（${c.days.length}日）</p>` +
        `<table><thead><tr><th style="width:14%">便名</th><th>区間</th><th style="width:13%">発</th><th style="width:13%">着</th><th style="width:30%">現行からの変更</th></tr></thead><tbody>${rows}</tbody></table>` +
        '</div>'
      );
    })
    .join('');
  return `${cal}<div class="annex"><h2>別紙３　ダイヤコード別運航表</h2><p class="note">各ダイヤコードの1日の運航計画です。型式は ${esc(settings.acType || '—')}。</p>${blocks}</div>`;
}

/** （２）を従来の表(期間別)で書く。様式どおり、現行・変更後それぞれ「便名、型式、発時刻、着時刻、備考」。 */
function tableHtml(result: NoticeResult, type: string): string {
  let all = '';
  for (const sec of comparisonSections(result.model)) {
    const body: string[] = [];
    for (const g of sec.groups) {
      body.push(`<tr><td class="dir" colspan="10">${esc(g.label)}</td></tr>`);
      for (const row of g.rows) {
        const c = row.cur;
        const n = row.now;
        const was = (on: boolean) => (on ? ' class="was"' : '');
        const hit = (on: boolean) => (on ? ' class="hit"' : '');
        const isNew = row.kind === 'new';
        const left = c
          ? `<td>${esc(c.id)}</td><td>${esc(type)}</td><td${was(row.changed.dep)}>${shortTime(c.dep)}</td><td${was(row.changed.arr)}>${shortTime(c.arr)}</td><td class="days${row.changed.days ? ' was' : ''}">${esc(lineLabel(c))}</td>`
          : `<td>${esc(row.id)}</td><td>${esc(type)}</td><td>-</td><td>-</td><td>-</td>`;
        const right =
          row.kind === 'same'
            ? `<td>${esc(row.id)}</td><td>${esc(type)}</td><td>変更なし</td><td>変更なし</td><td>変更なし</td>`
            : n
              ? `<td>${esc(n.id)}</td><td>${esc(type)}</td><td${hit(isNew || row.changed.dep)}>${shortTime(n.dep)}</td><td${hit(isNew || row.changed.arr)}>${shortTime(n.arr)}</td><td class="days${isNew || row.changed.days ? ' hit' : ''}">${isNew ? '新設　' : ''}${esc(lineLabel(n))}</td>`
              : `<td>${esc(row.id)}</td><td>${esc(type)}</td><td class="hit">運休</td><td>-</td><td>-</td>`;
        body.push(`<tr class="k-${row.kind}">${left}${right}</tr>`);
      }
    }
    all +=
      `<div class="period">${esc(period(sec.start, sec.end))}</div>` +
      '<table class="t2"><thead><tr><th colspan="10">運航路線（使用空港名で記載）</th></tr><tr><th colspan="5">現行</th><th colspan="5">変更後</th></tr>' +
      '<tr><th>便名</th><th>型式</th><th>発時刻</th><th>着時刻</th><th>備考</th><th>便名</th><th>型式</th><th>発時刻</th><th>着時刻</th><th>備考</th></tr></thead><tbody>' +
      (body.join('') || '<tr><td colspan="10">該当なし</td></tr>') +
      '</tbody></table>';
  }
  return all ? KEY_NOTE + all : all;
}

/** 届出書の HTML。別紙は settings.mode が annex のときだけ付く。 */
export function noticeHtml(settings: NoticeSettings, result: NoticeResult): string {
  const { model, annex } = result;
  const useAnnex = settings.mode === 'annex' && !!annex;
  const lines = (t: string) =>
    String(t || '').split(/\r?\n/).filter((x) => x.trim()).map((x) => `<div>${esc(x)}</div>`).join('');
  let t1 = '';
  for (const r of table1Data(model)) {
    t1 += `<tr><td class="route" colspan="4">${esc(r.name)}</td></tr>`;
    for (const u of r.rows) {
      const chg = u.diff !== '変更なし';
      t1 += `<tr class="${chg ? 'k-chg' : ''}"><td>${esc(u.period)}</td><td>${esc(u.cur)}</td><td${chg ? ' class="hit"' : ''}>${esc(u.now)}</td><td${chg ? ' class="hit"' : ''}>${esc(u.diff)}</td></tr>`;
    }
  }
  if (!t1) t1 = '<tr><td colspan="4">該当なし</td></tr>';
  const eff = effectiveLines(model, settings).map((x) => `<div>${esc(x)}</div>`).join('');
  return (
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>運航計画変更届出書</title><style>${CSS}${ANNEX_CSS}</style></head><body><div class="sheet">` +
    `<div class="r">${esc(settings.docNo)}</div><div class="r">${esc(issueText(settings))}</div>` +
    `<div class="addr">${lines(settings.addressee)}</div>` +
    `<div class="sign r">${lines(settings.company)}${lines(settings.representative)}</div>` +
    '<div class="title">運航計画変更届出書</div>' +
    `<p class="lead">${LEAD}</p>` +
    '<div class="ki">記</div>' +
    '<h3>１．氏名又は名称及び住所並びに法人にあっては、その代表者の氏名</h3>' +
    `<div class="ind">会社名： ${esc(settings.company)}</div><div class="ind">住所 ： ${esc(settings.address)}</div>` +
    '<h3>２．変更しようとする事項</h3>' +
    '<div class="sub">（１）路線ごとの使用飛行場及び運航回数</div>' +
    `<table class="t1"><thead><tr><th>路線（使用空港名で記載）／適用</th><th>現行</th><th>変更後 運航回数</th><th>増減</th></tr></thead><tbody>${t1}</tbody></table>` +
    '<div class="sub" style="margin-top:6mm">（２）発着日時及び使用航空機の型式</div>' +
    (useAnnex ? `<div class="ind" style="margin-top:2mm">${ANNEX_REF}</div>` : tableHtml(result, settings.acType || '')) +
    `<h3 style="margin-top:6mm">３．実施予定日</h3><div class="ind">${eff}</div>` +
    `<h3>４．備考</h3><div class="ind">${esc(settings.remark).replace(/\n/g, '<br>')}</div>` +
    '<div class="end">以上</div>' +
    `</div>${useAnnex ? changesHtml(result, settings) + annexHtml(annex, settings) : ''}</body></html>`
  );
}
