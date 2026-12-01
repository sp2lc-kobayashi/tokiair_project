// @ts-nocheck
/**
 * 統合スケジュールを、見やすい書式のExcelで出力する。
 * 表示している全行と監査記録は省略しない。
 */

function integratedReportFill(color, fallback = '#ffffff') {
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color || '')) return fallback;
  if (color.length === 7) return color;
  const alpha = parseInt(color.slice(7), 16) / 255;
  return (
    '#' +
    [1, 3, 5]
      .map((at) =>
        Math.round(parseInt(color.slice(at, at + 2), 16) * alpha + 255 * (1 - alpha))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
function integratedReportStats(model, indices) {
  const total = { flights: 0, regular: 0, charter: 0, block: 0, seats: 0, unknown: 0, errors: 0 },
    errorRow = model.rows.find(
      (r) => r.group === '運航集計' && (r.label === 'チェック' || r.label === 'エラー')
    );
  for (const index of indices) {
    const daily = model.days[index];
    total.flights += daily.flights.length;
    total.regular += daily.regular.length;
    total.charter += daily.charters.length;
    total.errors += Number(errorRow?.cells[index]?.text) || 0;
    for (const flight of daily.flights) {
      if (!flight.blockUnset) total.block += Math.max(0, minutes(flight.arr) - minutes(flight.dep));
      const m = daily.machines.find((m) => m.id === flight.aircraft),
        base = Number.isFinite(flight.seats)
          ? flight.seats
          : m?.type === 'ATR72'
            ? Number($('integrated-seats72').value)
            : m?.type === 'ATR42'
              ? Number($('integrated-seats42').value)
              : null;
      const seats = buildSeatRequestCell(daily, flight, base).effectiveSeats;
      if (Number.isFinite(seats)) total.seats += seats;
      else total.unknown++;
    }
  }
  return total;
}
function integratedDesignedSheets(model) {
  const navy = '#203b59',
    ink = '#243b53',
    muted = '#6d8198',
    cell = (value, fill = '#ffffff', options = {}) => ({
      value,
      fill,
      ink,
      grid: true,
      fontSize: 10,
      align: 'center',
      ...options,
    });
  const months = [...new Set(model.days.map((d) => d.day.slice(0, 7)))],
    indices = model.days.map((_, i) => i),
    total = integratedReportStats(model, indices),
    stamp = new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      dateStyle: 'short',
      timeStyle: 'short',
      hour12: false,
    }).format(new Date());
  const summaryRows = [
    [],
    [
      cell('TOKI AIR  /  統合スケジュール', navy, {
        ink: '#ffffff',
        bold: true,
        fontSize: 20,
        align: 'left',
      }),
    ],
    [
      cell(model.from + ' ～ ' + model.to + '  ／  出力 ' + stamp + ' JST', '#edf3fa', {
        align: 'left',
      }),
    ],
    [],
    ['期間総便数', '総提供座席数', '総ブロックタイム', '総エラー件数'].map((v) =>
      cell(v, '#edf3fa', { bold: true })
    ),
    [
      cell(total.flights.toLocaleString() + '便', '#ffffff', { fontSize: 22, bold: true }),
      cell(
        total.seats.toLocaleString() +
          '席' +
          (total.unknown ? '（未設定 ' + total.unknown + '便）' : ''),
        '#ffffff',
        { fontSize: 18, bold: true }
      ),
      cell(formatBlock(total.block), '#ffffff', { fontSize: 22, bold: true }),
      cell(total.errors + '件', total.errors ? '#fff0f2' : '#edf6ef', {
        fontSize: 22,
        bold: true,
        ink: total.errors ? '#b62f45' : '#247451',
      }),
    ],
    [],
    ['月', '便数（定期／チャーター）', '提供座席数', 'ブロックタイム'].map((v) =>
      cell(v, navy, { ink: '#ffffff', bold: true })
    ),
  ];
  for (const month of months) {
    const stats = integratedReportStats(
      model,
      indices.filter((i) => model.days[i].day.startsWith(month))
    );
    summaryRows.push(
      [
        month,
        stats.flights.toLocaleString() + '便（' + stats.regular + '／' + stats.charter + '）',
        stats.seats.toLocaleString() +
          '席' +
          (stats.unknown ? ' ＋ 未設定' + stats.unknown + '便' : ''),
        formatBlock(stats.block),
      ].map((v) => cell(v, '#f3f6fa'))
    );
  }
  summaryRows.push(
    [],
    [cell('読み方', navy, { ink: '#ffffff', bold: true, align: 'left' })],
    [
      cell(
        '月別シート：上部9行と左3列を固定。土曜は青、日曜・祝日は赤。ダイヤコードは画面の色を使用。',
        '#ffffff',
        { align: 'left' }
      ),
    ],
    [
      cell(
        '機材変更は緑、エラーは赤、座席ブロック未確認は黄。長いメモ・便の明細・座席変更履歴は「詳細記録」に収録。',
        '#ffffff',
        { align: 'left' }
      ),
    ],
    [
      cell(
        '適用済みの計画を出力時点で記録しています。予約座席数・搭乗率は元データが未登録のため空欄です。',
        '#ffffff',
        { align: 'left' }
      ),
    ]
  );
  const summaryMerges = ['A2:D2', 'A3:D3'];
  for (let r = summaryRows.length - 4; r <= summaryRows.length; r++)
    if (summaryRows[r - 1]?.length === 1) summaryMerges.push('A' + r + ':D' + r);
  const sheets = [
      [
        'サマリー',
        summaryRows,
        [29, 34, 36, 27],
        {
          merges: summaryMerges,
          rowHeights: summaryRows.map((r, i) =>
            i === 0 ? 10 : i === 1 ? 42 : i === 5 ? 52 : r.length === 1 ? 32 : 28
          ),
          autoFilter: false,
          freezeRows: 8,
          hideGridlines: true,
          landscape: true,
          zoom: 95,
        },
      ],
    ],
    records = [['日付', '区分', '項目', '内容・便名', '記録の種類', '全文']];
  for (const month of months) {
    const selected = indices.filter((i) => model.days[i].day.startsWith(month)),
      days = selected.map((i) => model.days[i]),
      last = routeExcelColumn(selected.length + 2),
      rows = [],
      merges = [],
      heights = [],
      width = selected.length + 3,
      blank = () => Array.from({ length: width }, () => cell(''));
    function banner(text, fill = navy, inkColor = '#ffffff', size = 14, height = 32) {
      const r = Array.from({ length: width }, () => cell('', fill));
      r[0] = cell(text, fill, { ink: inkColor, bold: true, fontSize: size, align: 'left' });
      rows.push(r);
      heights.push(height);
      merges.push('A' + rows.length + ':' + last + rows.length);
    }
    rows.push(blank());
    heights.push(8);
    banner(
      'TOKI AIR  /  統合スケジュール  ' + month.replace('-', '年') + '月',
      navy,
      '#ffffff',
      18,
      38
    );
    banner(
      days[0].day + ' ～ ' + days.at(-1).day + '  ／  出力 ' + stamp + ' JST',
      '#edf3fa',
      muted,
      10,
      25
    );
    const stats = integratedReportStats(model, selected);
    banner(
      stats.flights.toLocaleString() +
        '便  ／  提供 ' +
        stats.seats.toLocaleString() +
        '席' +
        (stats.unknown ? '（未設定 ' + stats.unknown + '便）' : '') +
        '  ／  BT ' +
        formatBlock(stats.block) +
        '  ／  エラー ' +
        stats.errors +
        '件',
      '#edf3fa',
      ink,
      12,
      30
    );
    banner(
      '緑：機材変更　赤：エラー　黄：座席ブロック未確認　／　長文・履歴は「詳細記録」へ',
      '#ffffff',
      muted,
      9,
      24
    );
    rows.push(blank());
    heights.push(8);
    const monthRow = blank(),
      dateRow = blank(),
      weekdayRow = blank();
    for (let column = 0; column < 3; column++) {
      dateRow[column] = cell('', navy);
      weekdayRow[column] = cell('', navy);
    }
    for (const [i, label] of ['区分', '項目', '内容・便名'].entries()) {
      monthRow[i] = cell(label, navy, { ink: '#ffffff', bold: true });
      merges.push(routeExcelColumn(i) + '7:' + routeExcelColumn(i) + '9');
    }
    monthRow[3] = cell(month.replace('-', '年') + '月', navy, { ink: '#ffffff', bold: true });
    if (selected.length > 1) merges.push('D7:' + last + '7');
    for (const [column, d] of days.entries()) {
      const weekday = new Date(d.day + 'T00:00:00Z').getUTCDay(),
        holiday = Toki.holiday(d.day)?.name || '',
        color = holiday || weekday === 0 ? '#b62f45' : weekday === 6 ? '#2563a6' : ink,
        fill = holiday || weekday === 0 ? '#fff0f3' : weekday === 6 ? '#eaf2fc' : '#edf3fa';
      dateRow[column + 3] = cell(Number(d.day.slice(-2)), fill, { ink: color, bold: true });
      weekdayRow[column + 3] = cell(
        '日月火水木金土'[weekday] + (holiday ? '\n' + holiday : ''),
        fill,
        { ink: color, fontSize: 9 }
      );
    }
    rows.push(monthRow, dateRow, weekdayRow);
    heights.push(25, 23, 35);
    let groupStart = 9,
      labelStart = 9;
    function mergeVertical(start, end, column) {
      if (end > start) merges.push(column + (start + 1) + ':' + column + (end + 1));
    }
    for (const [index, r] of model.rows.entries()) {
      const rowIndex = rows.length,
        firstGroup = index === 0 || model.rows[index - 1].group !== r.group,
        firstLabel = firstGroup || model.rows[index - 1].label !== r.label,
        totalRow = r.label === '合計' || r.group === '運航集計',
        background = totalRow ? '#e7eff8' : index % 2 ? '#f7f9fc' : '#ffffff';
      if (firstGroup) {
        if (index) mergeVertical(groupStart, rowIndex - 1, 'A');
        groupStart = rowIndex;
      }
      if (firstLabel) {
        if (index) mergeVertical(labelStart, rowIndex - 1, 'B');
        labelStart = rowIndex;
      }
      const row = [
        cell(firstGroup ? r.group : '', '#e7eef7', { bold: true, align: 'left' }),
        cell(firstLabel ? (r.label === 'チェック' ? 'エラー' : r.label) : '', background, {
          bold: true,
          align: 'left',
        }),
        cell(r.detail, background, { ink: muted, align: 'left', fontSize: 9 }),
      ];
      let height = 28;
      for (const i of selected) {
        const c = r.cells[i],
          d = model.days[i],
          value = c.seatRequestKey
            ? c.effectiveSeats === null
              ? '未設定'
              : c.effectiveSeats
            : c.text;
        let fill = integratedReportFill(c.color, background),
          text = ink,
          bold = totalRow;
        if (r.group === 'ダイヤ' && r.label === '定期便' && value) {
          fill = Toki.planColor(String(value));
          text = barText(fill);
          bold = true;
        }
        if (
          r.detail === '便数・稼働時間' &&
          d.flights.some(
            (f) =>
              f.aircraftChanged && f.aircraft === d.machines.find((m) => m.name === r.label)?.id
          )
        ) {
          fill = '#dff3e6';
          text = '#256545';
          bold = true;
        }
        if (r.group === '運航集計' && (r.label === 'チェック' || r.label === 'エラー')) {
          fill = Number(value) > 0 ? '#fde8ed' : '#eef6f1';
          text = Number(value) > 0 ? '#b62f45' : '#397457';
          bold = true;
        }
        if (c.seatStatus === 'pending') {
          fill = '#fff1c2';
          text = '#8a6114';
        } else if (c.seatStatus === 'approved') fill = '#e4eaf7';
        const lines = String(value ?? '')
          .split('\n')
          .reduce(
            (n, line) =>
              n +
              Math.max(
                1,
                Math.ceil([...line].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 2 : 1), 0) / 9)
              ),
            0
          );
        height = Math.max(height, Math.min(140, lines * 13 + 8));
        row.push(cell(value, fill, { ink: text, bold, fontSize: 10 }));
        if (c.detail || String(value ?? '').length > 60)
          records.push([d.day, r.group, r.label, r.detail, '内容', c.detail || value]);
        if (c.seatAudit)
          records.push([d.day, r.group, r.label, r.detail, '座席変更・確認履歴', c.seatAudit]);
      }
      rows.push(row);
      heights.push(height);
    }
    if (model.rows.length) {
      mergeVertical(groupStart, rows.length - 1, 'A');
      mergeVertical(labelStart, rows.length - 1, 'B');
    }
    sheets.push([
      month,
      rows,
      [16, 18, 25, ...selected.map(() => 9)],
      {
        merges,
        rowHeights: heights,
        freezeRows: 9,
        freezeCols: 3,
        autoFilter: false,
        hideGridlines: true,
        landscape: true,
        printRows: 9,
        zoom: 80,
      },
    ]);
  }
  const body = records
    .slice(1)
    .map((r, i) => r.map((v) => cell(v, i % 2 ? '#f3f6fa' : '#ffffff', { align: 'left' })));
  const detailSheet = routeExcelSheet('詳細記録', records[0], body, [16, 22, 24, 24, 26, 110], {
    title: '統合スケジュール',
    period: model.from + ' ～ ' + model.to,
    filters: 'メモ・便の明細・座席変更履歴',
    note: '月別シートに収まらない内容も省略せず記録しています。',
  });
  for (let i = 0; i < body.length; i++)
    detailSheet[3].rowHeights[i + 7] = Math.min(
      409,
      Math.max(
        detailSheet[3].rowHeights[i + 7],
        String(body[i][5]?.value || '')
          .split('\n')
          .reduce(
            (n, line) =>
              n +
              Math.max(
                1,
                Math.ceil([...line].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 2 : 1), 0) / 110)
              ),
            0
          ) *
          14 +
          8
      )
    );
  sheets.push(detailSheet);
  return sheets;
}
function exportStyledIntegratedSchedule() {
  renderIntegratedSchedule();
  const model = integratedModel;
  if (!model) return;
  download(
    '統合スケジュール_' + model.from + '_' + model.to + '.xlsx',
    exportWorkbookExcel(integratedDesignedSheets(model)),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}
$('integrated-excel').onclick = () => {
  try {
    exportStyledIntegratedSchedule();
  } catch (error) {
    toast('Excel出力に失敗しました：' + error.message);
  }
};
