// @ts-nocheck
/**
 * 各データページと同じ日付範囲・絞り込み条件で、Excelへ出力する。
 */

function dataExcelTable(name, headers, body, range, widths, note = '') {
  return routeExcelSheet(
    name,
    headers,
    body.map((row, index) =>
      row.map((value) =>
        value && typeof value === 'object'
          ? value
          : routeExcelCell(value, index % 2 ? '#f3f6fa' : '#ffffff')
      )
    ),
    widths,
    {
      title: name,
      period: range.from + ' ～ ' + range.to,
      filters: '画面で選択した表示期間の適用済み運航便',
      note: note || '時刻はJST。未設定は合計から除外しています。',
    }
  );
}
function aircraftDataExcelSheets() {
  const range = dataReportRange('aircraft-data'),
    kind = $('aircraft-data-kind').value,
    model = buildAircraftData(range, kind),
    summary = [],
    monthly = [],
    details = [];
  for (const machine of model.aircraft) {
    const total = aircraftDataTotals(Object.values(machine.months));
    summary.push([
      machine.name,
      [...machine.types].join(' / '),
      total.flights,
      formatBlock(total.minutes),
      total.minutes,
      total.unknown,
    ]);
    let cumulative = { flights: 0, minutes: 0, unknown: 0 };
    for (const month of model.months) {
      const row = machine.months[month];
      cumulative = aircraftDataTotals([cumulative, row]);
      monthly.push([
        machine.name,
        month,
        row.flights,
        formatBlock(row.minutes),
        row.minutes,
        row.unknown,
        cumulative.flights,
        formatBlock(cumulative.minutes),
      ]);
    }
  }
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const daily = integratedDaily(day);
    for (const f of daily.flights) {
      if ((kind === 'regular' && f.charter) || (kind === 'charter' && !f.charter)) continue;
      const m = daily.machines.find((m) => m.id === f.aircraft),
        block = f.blockUnset ? null : Math.max(0, minutes(f.arr) - minutes(f.dep));
      details.push([
        day,
        f.charter ? 'チャーター' : '定期便',
        daily.code,
        m?.name || '未割当',
        m?.type || '',
        f.id,
        f.from,
        f.to,
        f.dep,
        f.arr,
        block === null ? '未設定' : formatBlock(block),
        block,
      ]);
    }
  }
  const note =
    '便の種類：' +
    (kind === 'regular' ? '定期便' : kind === 'charter' ? 'チャーター' : 'すべて') +
    ' ／ BTは時間＋分。';
  return [
    dataExcelTable(
      '機材別合計',
      ['機番', '機種', '期間便数', '総BT', 'BT 分', 'BT未設定便数'],
      summary,
      range,
      [18, 20, 14, 16, 14, 18],
      note
    ),
    dataExcelTable(
      '月別機材データ',
      ['機番', '月', '便数', 'BT', 'BT 分', '未設定便数', '累積便数', '累積BT'],
      monthly,
      range,
      [18, 14, 12, 16, 14, 16, 14, 16],
      note
    ),
    dataExcelTable(
      '日別運航便',
      [
        '日付',
        '便の種類',
        'コード',
        '機番',
        '機種',
        '便名',
        '出発空港',
        '到着空港',
        '出発 JST',
        '到着 JST',
        'BT',
        'BT 分',
      ],
      details,
      range,
      [16, 16, 14, 18, 14, 16, 14, 14, 14, 14, 16, 14],
      note
    ),
  ];
}
function flightDataExcelSheets() {
  const range = dataReportRange('flight-data'),
    months = buildFlightData(range),
    rows = [],
    details = [],
    codes = new Map(),
    total = { regular: 0, charter: 0, seats: 0, unknown: 0 };
  for (const [month, row] of months) {
    rows.push([month, row.regular, row.charter, row.regular + row.charter, row.seats, row.unknown]);
    for (const key of ['regular', 'charter', 'seats', 'unknown']) total[key] += row[key];
    for (const [key, item] of row.codes) {
      details.push([
        month,
        item.kind === 'charter' ? 'チャーター' : '定期便',
        item.code,
        item.flights,
        item.seats,
        item.unknown,
      ]);
      if (!codes.has(key)) codes.set(key, { ...item });
      else {
        const c = codes.get(key);
        c.flights += item.flights;
        c.seats += item.seats;
        c.unknown += item.unknown;
      }
    }
  }
  rows.push([
    '期間合計',
    total.regular,
    total.charter,
    total.regular + total.charter,
    total.seats,
    total.unknown,
  ]);
  return [
    dataExcelTable(
      '月別便数',
      ['月', '定期便', 'チャーター', '合計便数', '提供座席数', '座席未設定便数'],
      rows,
      range,
      [18, 16, 16, 16, 20, 20]
    ),
    dataExcelTable(
      '月別コード内訳',
      ['月', '便の種類', 'コード', '便数', '提供座席数', '座席未設定便数'],
      details,
      range,
      [16, 18, 16, 16, 20, 20]
    ),
    dataExcelTable(
      '期間コード合計',
      ['便の種類', 'コード', '便数', '提供座席数', '座席未設定便数'],
      [...codes.values()].map((c) => [
        c.kind === 'charter' ? 'チャーター' : '定期便',
        c.code,
        c.flights,
        c.seats,
        c.unknown,
      ]),
      range,
      [18, 16, 16, 20, 20]
    ),
  ];
}
function airportDataExcelSheets() {
  const range = dataReportRange('airport-data'),
    airportsModel = buildAirportData(range),
    summary = [],
    monthly = [],
    days = [],
    movements = [],
    calendars = [];
  const shift = (duty) => (Number.isFinite(duty) ? (duty > 540 ? '2 Shift' : '1 Shift') : '—'),
    duration = (duty) => (Number.isFinite(duty) ? formatBlock(duty) : '—');
  for (const airport of airportsModel) {
    const total = airportTotals(airport.days),
      longest = airportLongestDuty(airport.days);
    summary.push([
      airport.code,
      airports[airport.code] || '',
      total.departures + total.arrivals,
      total.departures,
      total.arrivals,
      airport.days.length,
      duration(longest),
      shift(longest),
      total.seats,
      total.unknown,
    ]);
    for (const month of [...new Set(airport.days.map((d) => d.day.slice(0, 7)))]) {
      const rows = airport.days.filter((d) => d.day.startsWith(month)),
        t = airportTotals(rows),
        longest = airportLongestDuty(rows);
      monthly.push([
        airport.code,
        month,
        t.departures,
        t.arrivals,
        duration(longest),
        shift(longest),
        t.seats,
        t.unknown,
      ]);
    }
    for (const d of airport.days)
      days.push([
        airport.code,
        d.day,
        d.departures,
        d.arrivals,
        airportTime(d.start),
        airportTime(d.end),
        duration(d.duty),
        shift(d.duty),
        d.seats,
        d.unknown,
      ]);
    const rows = [],
      heights = [],
      merges = [];
    let month = range.from.slice(0, 7);
    while (month <= range.to.slice(0, 7)) {
      const start = rows.length + 1;
      rows.push(
        [
          {
            value: airport.code + ' ' + (airports[airport.code] || '') + ' ／ ' + month,
            fill: '#233b59',
            ink: '#ffffff',
            bold: true,
          },
        ],
        airportTimetableWeekdays.map((value) => ({ value, fill: '#eaf0f6', grid: true }))
      );
      heights.push(30, 22);
      merges.push('A' + start + ':G' + start);
      for (const week of airportTimetableWeeks(month, range, airport.code)) {
        rows.push(
          week.map((d) => ({
            value: d ? d.number + '日' : '',
            fill: d ? '#e6f0fa' : '#f3f4f6',
            bold: true,
            grid: true,
          }))
        );
        heights.push(22);
        const count = Math.max(1, ...week.map((d) => d?.movements.length || 0));
        for (let i = 0; i < count; i++) {
          rows.push(
            week.map((d) => {
              const f = d?.movements[i];
              return {
                value: f
                  ? f.direction === '到着'
                    ? f.time + ' 着 ' + f.id + ' ' + f.other
                    : f.id + ' ' + f.other + ' 発 ' + f.time
                  : d && !d.movements.length && i === 0
                    ? '運航なし'
                    : '',
                fill: f ? f.color : '#ffffff',
                ink: f ? barText(f.color) : '#61758a',
                grid: true,
                align: f?.direction === '出発' ? 'right' : 'left',
              };
            })
          );
          heights.push(23);
        }
        for (const d of week)
          if (d)
            for (const f of d.movements)
              movements.push([airport.code, d.date, f.time, f.direction, f.id, f.other]);
      }
      rows.push([]);
      heights.push(10);
      const [y, m] = month.split('-').map(Number);
      month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
    }
    calendars.push([
      airport.code + '_発着カレンダー',
      rows,
      Array(7).fill(27),
      { merges, rowHeights: heights, freezeRows: 2, autoFilter: false, landscape: true },
    ]);
  }
  const note =
    '勤務開始：最初の出発便90分前。終了：最後の出発便30分後。9時間超は2 Shift、9時間以下は1 Shift。出発便がない日は勤務時間なし。';
  return [
    dataExcelTable(
      '空港別合計',
      [
        '空港',
        '空港名',
        '便数',
        '出発便',
        '到着便',
        '運航日数',
        '最長勤務時間',
        'シフト',
        '出発便提供席数',
        '座席未設定便数',
      ],
      summary,
      range,
      [14, 24, 12, 12, 12, 14, 20, 14, 20, 20],
      note
    ),
    dataExcelTable(
      '月別空港データ',
      [
        '空港',
        '月',
        '出発便',
        '到着便',
        '最長勤務時間',
        'シフト',
        '出発便提供席数',
        '座席未設定便数',
      ],
      monthly,
      range,
      [14, 16, 12, 12, 20, 14, 20, 20],
      note
    ),
    dataExcelTable(
      '日別勤務時間',
      [
        '空港',
        '日付',
        '出発便',
        '到着便',
        '勤務開始 JST',
        '勤務終了 JST',
        '勤務時間',
        'シフト',
        '出発便提供席数',
        '座席未設定便数',
      ],
      days,
      range,
      [14, 16, 12, 12, 20, 20, 18, 14, 20, 20],
      note
    ),
    ...calendars,
    dataExcelTable(
      '発着一覧',
      ['空港', '日付', '時刻 JST', '発着', '便名', '相手先空港'],
      movements,
      range,
      [14, 16, 16, 12, 16, 18]
    ),
  ];
}
for (const [prefix, title, build] of [
  ['aircraft-data', '機材別データ', aircraftDataExcelSheets],
  ['airport-data', '空港別データ', airportDataExcelSheets],
  ['flight-data', '便数データ', flightDataExcelSheets],
]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = prefix + '-excel';
  button.textContent = 'Excel出力';
  $(prefix + '-page')
    .querySelector('.panel-title')
    .append(button);
  button.onclick = async () => {
    button.disabled = true;
    try {
      const range = dataReportRange(prefix);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const sheets = build();
      download(
        title + '_' + range.from + '_' + range.to + '.xlsx',
        exportWorkbookExcel(sheets),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      toast(title + 'をExcelに出力しました。');
    } catch (error) {
      toast('Excel出力に失敗しました：' + error.message);
    } finally {
      button.disabled = false;
    }
  };
}
