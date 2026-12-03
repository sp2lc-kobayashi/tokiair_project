/**
 * 運航計画変更届出書の HTML(画面のプレビューと、印刷・PDF保存用の1文書)。見た目は旧画面と同じ。
 * Word 出力(export/noticeDocx.ts)は、同じ NoticeResult から作る。
 */
import {
  ANNEX_REF,
  LEAD,
  WDN,
  annexColor,
  effectiveLines,
  issueText,
  period,
  routeKey,
  shortTime,
  table1Data,
  lineLabel,
} from './notice.ts';
import type { AnnexModel, NoticeResult, NoticeSettings } from './notice.ts';

const esc = (text: unknown): string =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const CSS = `
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box}
html{background:#e8ecee}
body{margin:0;font-family:"MS Mincho","Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif;color:#000;font-size:10.5pt;line-height:1.7}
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
@media screen{tr.chg td{background:#fff6dc}}
@media print{html{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}
`;

const ANNEX_CSS = `
.annex{break-before:page;page-break-before:always}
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
          `<td class="${x.wd === 0 || x.hol ? 'su' : x.wd === 6 ? 'sa' : ''}${x.inRange ? '' : ' out'}"><span class="n" style="${x.hol && x.wd !== 0 ? 'color:#c0392b' : ''}">${x.d}</span>` +
          (x.code ? `<span class="chip${x.code.length > 1 ? ' long' : ''}" style="background:${annexColor(x.colorCode)}">${esc(x.code)}</span>` : '') +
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
    `<div class="annex"><h2>別紙１　運航カレンダー（${esc(rangeFrom.replace(/-/g, '/'))} ～ ${esc(rangeTo.replace(/-/g, '/'))}）</h2>` +
    `<p class="note">各日に適用するダイヤコードを示します。現行と変更後でコードが違う日は「現行→変更後」で示します。ダイヤコードごとの発着時刻は別紙２のとおりです。</p><div class="legend">${legend}</div><div class="months">${monthHtml}</div></div>`;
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
        `<div class="codeblock"><div class="hd"><span class="chip" style="background:${annexColor(c.name)}">${esc(c.name)}</span><b>ダイヤコード ${esc(c.name)}</b><span>${c.perDay}便/日</span>${c.status === 'both' ? '' : `<span class="tag ${c.status === 'new' ? 'new' : 'gone'}">${c.status === 'new' ? '新設' : '廃止'}</span>`}</div>` +
        `<p class="meta">適用曜日：${esc(c.wds.map((w) => WDN[w]).join(''))}　／　${c.status === 'abolished' ? '現行の適用日' : '適用日'}：${esc(c.dates)}（${c.days.length}日）</p>` +
        `<table><thead><tr><th style="width:14%">便名</th><th>区間</th><th style="width:13%">発</th><th style="width:13%">着</th><th style="width:30%">現行からの変更</th></tr></thead><tbody>${rows}</tbody></table>` +
        '</div>'
      );
    })
    .join('');
  return `${cal}<div class="annex"><h2>別紙２　ダイヤコード別運航表</h2><p class="note">各ダイヤコードの1日の運航計画です。型式は ${esc(settings.acType || '—')}。</p>${blocks}</div>`;
}

/** （２）を従来の表(期間別)で書く。 */
function tableHtml(result: NoticeResult, type: string): string {
  const { model } = result;
  const cell = (f: { id: string; dep: string; arr: string } | null, id: string, label: string): string =>
    f
      ? `<td>${esc(f.id)}</td><td>${esc(type)}</td><td>${shortTime(f.dep)}</td><td>${shortTime(f.arr)}</td><td>${esc(label)}</td>`
      : `<td>${esc(id)}</td><td>${esc(type)}</td><td>-</td><td>-</td><td>-</td>`;
  const same = '<td>変更なし</td><td>変更なし</td><td>変更なし</td>';
  let all = '';
  for (const sec of model.sections) {
    const body: string[] = [];
    const idx = (r: { a: string; b: string }) => model.routes.findIndex((x) => routeKey(x) === routeKey(r));
    const groups = [...sec.rows.values()].sort((x, y) => idx(y.route) - idx(x.route) || (x.dir < y.dir ? -1 : 1));
    for (const g of groups) {
      if (!g.list.length) continue;
      const r = model.routes[idx(g.route)];
      const from = g.dir === 'fwd' ? r.na : r.nb;
      const to = g.dir === 'fwd' ? r.nb : r.na;
      body.push(`<tr><td class="dir" colspan="10">${esc(`${from} ⇒ ${to}`)}</td></tr>`);
      for (const row of g.list) {
        let left: string;
        let right: string;
        if (row.c && row.n) {
          left = cell(row.c, row.id, lineLabel(row.c));
          right = row.same ? `<td>${esc(row.n.id)}</td><td>${esc(type)}</td>${same}` : cell(row.n, row.id, lineLabel(row.n));
        } else if (row.c) {
          left = cell(row.c, row.id, lineLabel(row.c));
          right = `<td>${esc(row.id)}</td><td>${esc(type)}</td><td>運休</td><td>-</td><td>-</td>`;
        } else {
          left = cell(null, row.id, '');
          right = cell(row.n, row.id, lineLabel(row.n!));
        }
        body.push(`<tr class="${row.same ? '' : 'chg'}">${left}${right}</tr>`);
      }
    }
    all +=
      `<div class="period">${esc(period(sec.start, sec.end))}</div>` +
      '<table class="t2"><thead><tr><th colspan="10">運航路線（使用空港名で記載）</th></tr><tr><th colspan="5">現行</th><th colspan="5">変更後</th></tr>' +
      '<tr><th>便名</th><th>型式</th><th>発時刻</th><th>着時刻</th><th>備考</th><th>便名</th><th>型式</th><th>発時刻</th><th>着時刻</th><th>備考</th></tr></thead><tbody>' +
      (body.join('') || '<tr><td colspan="10">該当なし</td></tr>') +
      '</tbody></table>';
  }
  return all;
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
    for (const u of r.rows) t1 += `<tr><td>${esc(u.period)}</td><td>${esc(u.cur)}</td><td>${esc(u.now)}</td><td>${esc(u.diff)}</td></tr>`;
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
    `</div>${useAnnex ? annexHtml(annex, settings) : ''}</body></html>`
  );
}
