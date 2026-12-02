/**
 * 外部ライブラリを使わずに、ブラウザー上で .xlsx を作る。
 * 文字列はインライン文字列で保存するので、入力された名称が数式として解釈されることはない。
 */
import type { ReportCell, ReportTable } from '../domain/reports/common.ts';

export interface XlsxSheet {
  name: string;
  rows: ReportCell[][];
  widths?: number[];
}

const encoder = new TextEncoder();
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

const xml = (s: string): string =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** 無圧縮の zip。 */
export function zip(files: Record<string, string>): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  let centralSize = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = encoder.encode(name);
    const d = encoder.encode(body);
    const crc = crc32(d);
    const local = new Uint8Array(30 + n.length);
    const v = new DataView(local.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x800, true);
    v.setUint16(12, 33, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, d.length, true);
    v.setUint32(22, d.length, true);
    v.setUint16(26, n.length, true);
    local.set(n, 30);
    const h = new Uint8Array(46 + n.length);
    const w = new DataView(h.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x800, true);
    w.setUint16(14, 33, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, d.length, true);
    w.setUint32(24, d.length, true);
    w.setUint16(28, n.length, true);
    w.setUint32(42, offset, true);
    h.set(n, 46);
    parts.push(local, d);
    central.push(h);
    offset += local.length + d.length;
    centralSize += h.length;
  }
  const tail = new Uint8Array(22);
  const t = new DataView(tail.buffer);
  t.setUint32(0, 0x06054b50, true);
  t.setUint16(8, central.length, true);
  t.setUint16(10, central.length, true);
  t.setUint32(12, centralSize, true);
  t.setUint32(16, offset, true);
  const all = [...parts, ...central, tail];
  const result = new Uint8Array(offset + centralSize + 22);
  let pos = 0;
  for (const part of all) {
    result.set(part, pos);
    pos += part.length;
  }
  return result;
}

const columnName = (index: number): string => {
  let s = '';
  for (let i = index + 1; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};

/** シート名に使えない文字を除き、31文字以内・重複なしにする。 */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = (raw.replace(/[\\/?*[\]:]/g, '_').trim() || 'シート').slice(0, 31);
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)}_${i}`;
    used.add(name.toLowerCase());
    return name;
  });
}

function sheetXml(rows: ReportCell[][], widths: number[]): string {
  const body = rows
    .map(
      (row, i) =>
        `<row r="${i + 1}">${row
          .map((value, j) => {
            const ref = `${columnName(j)}${i + 1}`;
            const style = i === 0 ? 1 : typeof value === 'string' && value.includes('\n') ? 2 : 0;
            return typeof value === 'number'
              ? `<c r="${ref}" s="${style}"><v>${value}</v></c>`
              : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
          })
          .join('')}</row>`
    )
    .join('');
  const last = columnName(Math.max(1, ...rows.map((r) => r.length)) - 1);
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}">` +
    `<dimension ref="A1:${last}${Math.max(1, rows.length)}"/>` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<sheetFormatPr defaultRowHeight="18"/><cols>${widths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('')}</cols><sheetData>${body}</sheetData></worksheet>`
  );
}

/** 列幅(文字数)。全角は2、半角は1として、最も長い行から決める。 */
function autoWidths(rows: ReportCell[][]): number[] {
  const count = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: count }, (_, j) => {
    let max = 6;
    for (const row of rows)
      for (const line of String(row[j] ?? '').split('\n')) {
        const width = [...line].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0xff ? 2 : 1), 0);
        max = Math.max(max, width);
      }
    return Math.min(60, max + 2);
  });
}

export function buildXlsx(sheets: XlsxSheet[]): Uint8Array {
  const list = sheets.length ? sheets : [{ name: 'シート', rows: [[]] }];
  const names = sheetNames(list.map((s) => s.name));
  const rel = (n: number) => `<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/`;
  const files: Record<string, string> = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      list
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join('') +
      '</Types>',
    '_rels/.rels':
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
      .map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
      .map((_, i) => `${rel(i + 1)}worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('')}${rel(list.length + 1)}styles" Target="styles.xml"/></Relationships>`,
    // 0: 標準 / 1: 見出し(白字・濃い背景・太字) / 2: 改行を含む文字(折り返す)
    'xl/styles.xml':
      `<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Yu Gothic"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Yu Gothic"/></font></fonts>` +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123E47"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  };
  list.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s.rows, s.widths ?? autoWidths(s.rows))));
  return zip(files);
}

/** レポートの表を、1表1シートのブックにする。見出し行・本体・合計行の順。 */
export function tablesToSheets(tables: ReportTable[]): XlsxSheet[] {
  return tables.map((table) => ({
    name: table.title,
    rows: [table.columns.map((c) => c.label), ...table.rows, ...(table.foot ?? [])],
  }));
}
