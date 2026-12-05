// @ts-nocheck
/**
 * 共有用のExcelレポートを出力する。
 * 画面と同じ絞り込み条件と座席合計を使う。
 */

function routeExcelColumn(index) {
  let name = '';
  for (index++; index; index = Math.floor((index - 1) / 26))
    name = String.fromCharCode(65 + ((index - 1) % 26)) + name;
  return name;
}
function routeExcelCell(value, fill = '#ffffff', options = {}) {
  return {
    value,
    fill,
    ink: '#233b53',
    align: typeof value === 'number' ? 'right' : 'left',
    numberFormat: typeof value === 'number' ? 3 : 0,
    ...options,
  };
}
function routeExcelSheet(name, headers, body, widths, context, totals) {
  const last = routeExcelColumn(headers.length - 1),
    rows = [
      [],
      [routeExcelCell(context.title + ' ／ ' + name, '#ffffff', { bold: true, fontSize: 16 })],
      [routeExcelCell(context.period)],
      [routeExcelCell(context.filters)],
      [routeExcelCell(context.note, '#ffffff', { ink: '#61758a' })],
      [],
      headers.map((value) =>
        routeExcelCell(value, '#233b59', { ink: '#ffffff', bold: true, align: 'center' })
      ),
      ...body,
    ];
  const lastData = rows.length;
  if (totals) rows.push(totals.map((value) => routeExcelCell(value, '#e3edf7', { bold: true })));
  const heights = rows.map((row, index) =>
    index === 0
      ? 10
      : index === 1
        ? 32
        : index === 4
          ? 36
          : index === 5
            ? 9
            : index === 6
              ? 34
              : Math.max(
                  26,
                  ...row.map(
                    (cell) => String(cell?.value ?? cell ?? '').split('\n').length * 14 + 8
                  )
                )
  );
  return [
    name,
    rows,
    widths,
    {
      merges: [2, 3, 4, 5].map((row) => 'A' + row + ':' + last + row),
      rowHeights: heights,
      freezeRows: 7,
      freezeCols: 2,
      autoFilterRange: 'A7:' + last + Math.max(7, lastData),
      hideGridlines: true,
      landscape: true,
      printRows: 7,
      zoom: 85,
    },
  ];
}
function routeExcelSheets() {
  renderRouteTimetable();
  const patterns = filteredRouteTimetablePatterns();
  if (!patterns.length) throw Error('選択した条件に出力できる便がありません。');
  const byFlight = $('route-timetable-group').value === 'flight',
    groups = routeDataGroups(patterns, byFlight),
    range = routeTimetableModel.range;
  const selectedRoutes = routeTimetableSelection(),
    kind = $('route-timetable-kind').value;
  const now = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
  const context = {
    title: byFlight ? '便別データ' : '路線別データ',
    period: range.from.replaceAll('-', '/') + ' 〜 ' + range.to.replaceAll('-', '/'),
    filters:
      '路線 ' +
      (selectedRoutes.join('、') || 'すべて') +
      ' ／ ' +
      (kind === 'regular' ? '定期便' : kind === 'charter' ? 'チャーター' : '定期便・チャーター') +
      (byFlight ? ' ／ 便名 ' + ($('route-timetable-flight').value || 'すべて') : ''),
    note:
      '出力 ' +
      now +
      ' JST ／ 適用済み計画。提供席は確認済みブロック反映。未設定便の席数は合計から除外。運航日は運航日カレンダーと日別明細を参照。',
  };
  const all = patterns.flatMap((pattern) => [...pattern.days.values()]),
    overall = routeSeatTotals(all);
  const timetable = [];
  for (const group of groups)
    for (const pattern of group.rows) {
      const dates = routeTimetableDates(pattern),
        total = routeSeatTotals([...pattern.days.values()]);
      const capacities = [
        ...new Set([...pattern.days.values()].map((operation) => operation.seats)),
      ]
        .sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b))
        .map((value) => (value === null ? '未設定' : value + '席'))
        .join(' / ');
      const fill = timetable.length % 2 ? '#f3f6fa' : '#ffffff';
      const row = [
        pattern.from + ' → ' + pattern.to,
        pattern.flightId + (pattern.kind === 'charter' ? '（チャーター）' : ''),
        minutes(pattern.dep) / 1440,
        minutes(pattern.arr) / 1440,
        [...pattern.machines].join('\n'),
        [...pattern.codes].sort().join(' / '),
        total.flights,
        dates.weekdays,
        dates.first + ' 〜 ' + dates.last,
        capacities,
        total.seats,
        total.missing,
      ].map((value) => routeExcelCell(value, fill));
      row[2].numberFormat = row[3].numberFormat = 165;
      if (total.missing) row[11] = routeExcelCell(total.missing, '#fff1c2', { bold: true });
      timetable.push(row);
    }
  const timetableTotals = [
    '合計',
    '',
    '',
    '',
    '',
    '',
    overall.flights,
    '',
    '',
    '',
    overall.seats,
    overall.missing,
  ];
  const timetableSheet = routeExcelSheet(
    'ダイヤ一覧',
    [
      '路線',
      '便名',
      '出発 JST',
      '到着 JST',
      '機材・機種',
      'ダイヤコード',
      '運航便数',
      '運航曜日',
      '運航期間（初日〜最終日）',
      '1便の提供席数',
      '期間提供席数',
      '未設定便数',
    ],
    timetable,
    [16, 19, 11, 11, 24, 15, 11, 15, 30, 21, 16, 12],
    context,
    timetableTotals
  );
  const months = [];
  let month = range.from.slice(0, 7);
  while (month <= range.to.slice(0, 7)) {
    months.push(month);
    const [year, number] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  }
  const seatRows = groups.map((group, index) => {
    const operations = group.rows.flatMap((pattern) =>
        [...pattern.days.entries()].map(([day, operation]) => ({ day, ...operation }))
      ),
      total = routeSeatTotals(operations),
      fill = index % 2 ? '#f3f6fa' : '#ffffff';
    const values = [
      group.title,
      group.subtitle,
      total.flights,
      total.baseSeats,
      total.blocked,
      total.seats,
      total.missing,
      ...months.map(
        (value) =>
          routeSeatTotals(operations.filter((operation) => operation.day.startsWith(value))).seats
      ),
    ];
    const row = values.map((value) => routeExcelCell(value, fill));
    row[5].bold = true;
    if (total.missing) row[6] = routeExcelCell(total.missing, '#fff1c2', { bold: true });
    months.forEach((value, i) => {
      if (
        operations.some(
          (operation) => operation.day.startsWith(value) && !Number.isInteger(operation.seats)
        )
      )
        row[i + 7].fill = '#fff1c2';
    });
    return row;
  });
  const monthlyTotals = months.map(
    (value) =>
      routeSeatTotals(
        patterns.flatMap((pattern) =>
          [...pattern.days.entries()]
            .filter(([day]) => day.startsWith(value))
            .map(([, operation]) => operation)
        )
      ).seats
  );
  const seatsSheet = routeExcelSheet(
    '提供座席数',
    [
      byFlight ? '便名' : '路線',
      byFlight ? '路線' : '空港名',
      '運航便数',
      '機材座席数',
      '確認済ブロック',
      '提供座席数',
      '未設定便数',
      ...months.map((value) => value.replace('-', '/') + '\n提供席数'),
    ],
    seatRows,
    [18, 30, 11, 15, 17, 16, 12, ...months.map(() => 16)],
    { ...context, note: context.note + ' 黄色の月は座席未設定便を含む小計。' },
    [
      '合計',
      '',
      overall.flights,
      overall.baseSeats,
      overall.blocked,
      overall.seats,
      overall.missing,
      ...monthlyTotals,
    ]
  );
  const operations = patterns
    .flatMap((pattern) =>
      [...pattern.days.entries()].map(([day, operation]) => ({ day, operation, pattern }))
    )
    .sort(
      (a, b) => a.day.localeCompare(b.day) || compareRouteTimetablePatterns(a.pattern, b.pattern)
    );
  const details = operations.map(({ day, operation, pattern }, index) => {
    const known = Number.isInteger(operation.seats),
      baseKnown = Number.isInteger(operation.baseSeats),
      fill = index % 2 ? '#f3f6fa' : '#ffffff';
    const serial = (Date.parse(day + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000;
    const values = [
      serial,
      '日月火水木金土'[new Date(day + 'T00:00:00Z').getUTCDay()],
      pattern.from + ' → ' + pattern.to,
      pattern.flightId,
      minutes(pattern.dep) / 1440,
      minutes(pattern.arr) / 1440,
      operation.machine,
      operation.code,
      pattern.kind === 'charter' ? 'チャーター' : '定期便',
      baseKnown ? operation.baseSeats : '未設定',
      known && baseKnown ? Math.max(0, operation.baseSeats - operation.seats) : '',
      known ? operation.seats : '未設定',
      operation.pending ? '座席ブロック未確認' : known ? '' : '座席未設定',
    ];
    const row = values.map((value) => routeExcelCell(value, fill));
    row[0].numberFormat = 164;
    row[4].numberFormat = row[5].numberFormat = 165;
    if (!known) row[11].fill = '#fff1c2';
    return row;
  });
  const detailSheet = routeExcelSheet(
    '日別明細',
    [
      '運航日',
      '曜日',
      '路線',
      '便名',
      '出発 JST',
      '到着 JST',
      '機材・機種',
      'ダイヤコード',
      '区分',
      '機材座席数',
      '確認済ブロック',
      '提供座席数',
      '備考',
    ],
    details,
    [15, 8, 17, 16, 11, 11, 26, 16, 14, 15, 17, 16, 26],
    context
  );
  const calendars = routeExcelCalendarSheets(groups, range, context);
  return $('route-timetable-view').value === 'seats'
    ? [seatsSheet, ...calendars, timetableSheet, detailSheet]
    : [timetableSheet, ...calendars, seatsSheet, detailSheet];
}
const routeExcelButton = document.createElement('button');
routeExcelButton.id = 'route-excel';
routeExcelButton.type = 'button';
routeExcelButton.textContent = 'Excel出力';
routeTimetablePage.querySelector('.route-timetable-controls').appendChild(routeExcelButton);
routeExcelButton.onclick = () => {
  try {
    const sheets = routeExcelSheets(),
      range = routeTimetableModel.range;
    const title = $('route-timetable-group').value === 'flight' ? '便別データ' : '路線別データ';
    download(
      title + '_' + range.from + '_' + range.to + '.xlsx',
      exportWorkbookExcel(sheets),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    toast('選択した条件の路線・便別データをExcelに出力しました。');
  } catch (error) {
    toast('Excel出力に失敗しました：' + error.message);
  }
};

function routeExcelCalendarSheets(groups, range, context) {
  const sheets = [],
    used = new Set(),
    make = (value, fill = '#ffffff', ink = '#243b58', bold = false) =>
      routeExcelCell(value, fill, { ink, bold, grid: true, align: 'center' }),
    blank = () => Array.from({ length: 23 }, () => make(''));
  for (const group of groups) {
    const rows = [],
      merges = [],
      heights = [],
      heading = (text, fill = '#233b59', ink = '#ffffff', height = 28) => {
        const row = blank(),
          index = rows.length + 1;
        row[0] = make(text, fill, ink, true);
        rows.push(row);
        heights.push(height);
        merges.push('A' + index + ':W' + index);
      };
    heading('運航日カレンダー ／ ' + group.title + ' ／ ' + group.subtitle);
    heading(context.period, '#eaf0f6', '#243b58', 24);
    heading(
      '色付きの日が運航日です。日付・ダイヤコード・提供座席数を表示。時刻はJST。',
      '#ffffff',
      '#52677f',
      24
    );
    for (const pattern of group.rows) {
      heading(
        pattern.flightId +
          ' ／ ' +
          pattern.from +
          ' → ' +
          pattern.to +
          ' ／ ' +
          pattern.dep +
          '–' +
          pattern.arr +
          ' ／ ' +
          pattern.days.size +
          '便' +
          (pattern.kind === 'charter' ? ' ／ チャーター' : ''),
        '#eaf0f6',
        '#243b58',
        28
      );
      const months = [];
      let cursor = range.from.slice(0, 7);
      while (cursor <= range.to.slice(0, 7)) {
        months.push(cursor);
        const [y, m] = cursor.split('-').map(Number);
        cursor = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
      }
      for (let at = 0; at < months.length; at += 3) {
        const base = rows.length;
        for (let r = 0; r < 9; r++) {
          rows.push(blank());
          heights.push(r === 0 ? 26 : r === 1 ? 22 : r === 8 ? 12 : 60);
        }
        for (const [slot, month] of months.slice(at, at + 3).entries()) {
          const left = slot * 8,
            [year, m] = month.split('-').map(Number),
            first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay(),
            count = new Date(Date.UTC(year, m, 0)).getUTCDate(),
            operations = [...pattern.days.entries()].filter(([day]) => day.startsWith(month)),
            total = routeSeatTotals(operations.map(([, o]) => o));
          rows[base][left] = make(
            year +
              '年' +
              m +
              '月 ／ ' +
              operations.length +
              '便 ／ ' +
              total.seats.toLocaleString() +
              '席' +
              (total.missing ? '（未設定あり）' : ''),
            '#edf3fa',
            '#243b58',
            true
          );
          merges.push(
            routeExcelColumn(left) + (base + 1) + ':' + routeExcelColumn(left + 6) + (base + 1)
          );
          for (let w = 0; w < 7; w++)
            rows[base + 1][left + w] = make(
              '日月火水木金土'[w],
              '#edf3fa',
              w === 0 ? '#b1283d' : w === 6 ? '#2563b8' : '#243b58',
              true
            );
          for (let n = 1; n <= count; n++) {
            const day = month + '-' + String(n).padStart(2, '0'),
              offset = first + n - 1,
              operation = pattern.days.get(day),
              index = base + 2 + Math.floor(offset / 7),
              column = left + (offset % 7);
            if (operation) {
              const color =
                  operation.color ||
                  barColor({ id: pattern.flightId, from: pattern.from, to: pattern.to }),
                text =
                  n +
                  '\n' +
                  (operation.code || 'コードなし') +
                  '\n' +
                  (Number.isInteger(operation.seats) ? operation.seats + '席' : '席数未設定');
              rows[index][column] = { ...make(text, color, barText(color), true), fontSize: 10 };
            } else rows[index][column] = make(String(n), '#f3f5f8', '#a4adba');
          }
        }
      }
    }
    const base = ('運航日_' + group.title).replace(/[\\/?*\[\]:]/g, '_').slice(0, 31);
    let name = base,
      n = 1;
    while (used.has(name)) {
      const suffix = '_' + n++;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name);
    sheets.push([
      name,
      rows,
      Array.from({ length: 23 }, (_, i) => (i === 7 || i === 15 ? 2 : 10)),
      {
        merges,
        rowHeights: heights,
        freezeRows: 3,
        autoFilter: false,
        hideGridlines: true,
        landscape: true,
        printRows: 3,
        zoom: 80,
      },
    ]);
  }
  return sheets;
}
