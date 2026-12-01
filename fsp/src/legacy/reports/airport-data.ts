// @ts-nocheck
/**
 * 空港別の業務量データを、確定済みAOGを含む適用済み運航から集計して表示する。
 */

const airportDataButton = document.createElement('button');
airportDataButton.id = 'airport-data-open';
airportDataButton.textContent = '空港別データ';
document
  .querySelector('.sidebar-action-output .sidebar-action-buttons')
  .appendChild(airportDataButton);
const airportDataPage = document.createElement('div');
airportDataPage.id = 'airport-data-page';
airportDataPage.hidden = true;
airportDataPage.innerHTML =
  '<div class="panel-title"><h1>空港別データ</h1><button id="airport-data-window">別ウィンドウで表示</button></div><div class="panel aircraft-data-controls"><label>集計期間<select id="airport-data-period"></select></label><label hidden>空港<select id="airport-data-airport"></select></label></div><p id="airport-data-range" class="muted"></p><p class="muted">適用済みの運航便を集計。勤務時間は最初の出発便の90分前から最後の出発便の30分後まで（便間の待機を含む）です。出発便がない日は「—」と表示します。実際の勤務シフト・休憩は含めません。提供座席数は出発便分です。</p><div id="airport-data-list"></div>';
document.querySelector('main').appendChild(airportDataPage);
$('airport-data-period').innerHTML = $('aircraft-data-period').innerHTML;
let airportDataModel = [];
function buildAirportData(range, kind = '', getDaily = integratedDaily) {
  const result = new Map();
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const daily = getDaily(day);
    for (const f of daily.flights) {
      if (f.cancelled || (kind === 'regular' && f.charter) || (kind === 'charter' && !f.charter))
        continue;
      for (const departure of [true, false]) {
        const code = departure ? f.from : f.to;
        if (!code) continue;
        if (!result.has(code)) result.set(code, { code, days: new Map() });
        const days = result.get(code).days;
        if (!days.has(day))
          days.set(day, {
            day,
            departures: 0,
            arrivals: 0,
            start: Infinity,
            end: -Infinity,
            first: Infinity,
            last: -Infinity,
            seats: 0,
            unknown: 0,
            routes: new Set(),
          });
        const row = days.get(day),
          time = minutes(departure ? f.dep : f.arr);
        row[departure ? 'departures' : 'arrivals']++;
        row.routes.add(departure ? f.to : f.from);
        row.first = Math.min(row.first, time);
        row.last = Math.max(row.last, time);
        if (departure) {
          row.start = Math.min(row.start, time - 90);
          row.end = Math.max(row.end, time + 30);
        }
        if (departure) {
          const machine = daily.machines.find((m) => m.id === f.aircraft),
            configured = Number(
              $(machine?.type === 'ATR72' ? 'integrated-seats72' : 'integrated-seats42').value
            ),
            capacity = Number.isFinite(f.seats)
              ? f.seats
              : machine && ['ATR42', 'ATR72'].includes(machine.type) && configured > 0
                ? configured
                : null;
          const seats = buildSeatRequestCell(daily, f, capacity).effectiveSeats;
          if (Number.isFinite(seats)) row.seats += seats;
          else row.unknown++;
        }
      }
    }
  }
  return [...result.values()]
    .map((a) => ({
      ...a,
      days: [...a.days.values()].map((d) => ({
        ...d,
        start: d.departures ? d.start : null,
        end: d.departures ? d.end : null,
        duty: d.departures ? d.end - d.start : null,
      })),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}
function airportDutyText(value) {
  if (!Number.isFinite(value)) return '—';
  const two = value > 540;
  return (
    formatBlock(value) +
    ' <span class="airport-shift ' +
    (two ? 'two-shifts' : 'one-shift') +
    '">' +
    (two ? '2 Shift' : '1 Shift') +
    '</span>'
  );
}
function airportTime(value) {
  if (value === null) return '—';
  const offset = Math.floor(value / 1440),
    time = ((value % 1440) + 1440) % 1440;
  return (
    (offset < 0 ? '前日 ' : offset > 0 ? '翌日 ' : '') +
    String(Math.floor(time / 60)).padStart(2, '0') +
    ':' +
    String(time % 60).padStart(2, '0')
  );
}
function airportTotals(rows) {
  return rows.reduce(
    (a, r) => ({
      departures: a.departures + r.departures,
      arrivals: a.arrivals + r.arrivals,
      duty: a.duty + r.duty,
      seats: a.seats + r.seats,
      unknown: a.unknown + r.unknown,
    }),
    { departures: 0, arrivals: 0, duty: 0, seats: 0, unknown: 0 }
  );
}
function airportLongestDuty(days) {
  const values = days.map((d) => d.duty).filter(Number.isFinite);
  return values.length ? Math.max(...values) : null;
}
function airportWeekdayCounts(days) {
  const counts = Array(7).fill(0);
  for (const day of new Set(days.map((d) => d.day)))
    counts[new Date(day + 'T00:00:00Z').getUTCDay()]++;
  return counts;
}
function airportWeekdaySummary(days) {
  const counts = airportWeekdayCounts(days);
  return (
    '<div class="airport-weekday-counts" aria-label="曜日別の運航日数"><span>運航日数</span>' +
    [1, 2, 3, 4, 5, 6, 0]
      .map((i) => '<span><b>' + '日月火水木金土'[i] + '</b> ' + counts[i] + '日</span>')
      .join('') +
    '</div>'
  );
}
function airportDutyGroups(days) {
  const groups = new Map();
  for (const day of days) {
    const key = day.start + ':' + day.end;
    if (!groups.has(key))
      groups.set(key, { start: day.start, end: day.end, duty: day.duty, days: [] });
    groups.get(key).days.push(day);
  }
  return [...groups.values()].sort((a, b) => a.start - b.start || a.end - b.end);
}
function airportDutyRows(days) {
  const count = (values) => {
    const min = Math.min(...values),
      max = Math.max(...values);
    return min === max ? String(min) : min + '〜' + max;
  };
  return airportDutyGroups(days)
    .map(
      (group) =>
        '<tr><td><details><summary>' +
        group.days.length +
        '日</summary><div style="white-space:normal;min-width:100px">' +
        airportWeekdaySummary(group.days) +
        group.days.map((d) => esc(d.day)).join('<br>') +
        '</div></details></td><td>' +
        count(group.days.map((d) => d.departures)) +
        ' ／ ' +
        count(group.days.map((d) => d.arrivals)) +
        '</td><td>' +
        (group.start === null ? '—' : airportTime(group.start) + '〜' + airportTime(group.end)) +
        '</td><td>' +
        airportDutyText(group.duty) +
        '</td></tr>'
    )
    .join('');
}
function renderAirportData(refresh = true) {
  if (refresh) {
    const range = dataReportRange('airport-data');
    airportDataModel = buildAirportData(range);
    $('airport-data-range').textContent = range.from + ' 〜 ' + range.to;
    const selected = $('airport-data-airport').value;
    $('airport-data-airport').innerHTML =
      '<option value="">すべての空港</option>' +
      airportDataModel
        .map(
          (a) =>
            '<option value="' +
            esc(a.code) +
            '">' +
            esc(a.code + ' ' + (airports[a.code] || '')) +
            '</option>'
        )
        .join('');
    $('airport-data-airport').value = airportDataModel.some((a) => a.code === selected)
      ? selected
      : '';
  }
  const chosen = '';
  $('airport-data-list').classList.toggle('airport-data-grid', !chosen);
  $('airport-data-list').innerHTML =
    airportDataModel
      .filter((a) => !chosen || a.code === chosen)
      .map((a) => {
        const total = airportTotals(a.days),
          months = [...new Set(a.days.map((d) => d.day.slice(0, 7)))];
        if (!chosen)
          return (
            '<section class="panel airport-overview-card"><div class="panel-title"><h2>' +
            esc(a.code) +
            ' <small>' +
            esc(airports[a.code] || '') +
            '</small></h2></div><div class="airport-overview-totals"><span>便数<b>' +
            (total.departures + total.arrivals) +
            '便</b><small>出発便 ' +
            total.departures +
            ' ／ 到着便 ' +
            total.arrivals +
            '</small></span><span>最長勤務時間<b>' +
            airportDutyText(airportLongestDuty(a.days)) +
            '</b></span><span>運航日<b>' +
            a.days.length +
            '日</b></span><span>出発便提供席数<b>' +
            total.seats.toLocaleString() +
            '席</b><small>' +
            (total.unknown ? '未設定 ' + total.unknown + '便' : '') +
            '</small></span></div>' +
            '<table><thead><tr><th>月</th><th>出発便</th><th>到着便</th><th>最長勤務時間</th></tr></thead><tbody>' +
            months
              .map((month) => {
                const t = airportTotals(a.days.filter((d) => d.day.startsWith(month)));
                return (
                  '<tr><th>' +
                  month +
                  '</th><td>' +
                  t.departures +
                  '</td><td>' +
                  t.arrivals +
                  '</td><td>' +
                  airportDutyText(
                    airportLongestDuty(a.days.filter((d) => d.day.startsWith(month)))
                  ) +
                  '</td></tr>'
                );
              })
              .join('') +
            '</tbody></table><details class="airport-inline-days"><summary>勤務時間別の便数・対象日</summary><div class="scroll"><table><thead><tr><th>対象日</th><th>出発便／到着便（1日）</th><th>勤務開始〜終了</th><th>勤務時間（1日）</th></tr></thead><tbody>' +
            airportDutyRows(a.days) +
            '</tbody></table></div></details></section>'
          );
      })
      .join('') ||
    '<section class="panel">この条件に該当する適用済みの運航便はありません。</section>';
}
function showAirportData() {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  airportDataPage.hidden = false;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  const season = calendarSeason();
  $('airport-data-period').value = season.key || season.kind + season.year;
  airportDataButton.setAttribute('aria-pressed', 'true');
  renderAirportData();
  refreshAirportTimetable();
  window.scrollTo?.({ top: 0 });
}
const settingsBeforeAirportData = showSettingsPage;
showSettingsPage = function (show) {
  airportDataPage.hidden = true;
  airportDataButton.setAttribute('aria-pressed', 'false');
  return settingsBeforeAirportData(show);
};
airportDataButton.onclick = showAirportData;
$('airport-data-airport').onchange = () => renderAirportData(false);
$('airport-data-window').onclick = () => openDataReportWindow(airportDataPage);
$('plan-list').addEventListener('click', (e) => {
  if (!airportDataPage.hidden && e.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeAirportData = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (!airportDataPage.hidden) {
    showSettingsPage(false);
    return;
  }
  return createBeforeAirportData();
};

const airportTimetableView = document.createElement('section');
airportTimetableView.className = 'panel';
airportTimetableView.innerHTML = `<div class="panel-title"><h2>配布用時刻表</h2></div>
 <div class="actions airport-timetable-controls"><label>空港 <select id="airport-timetable-airport"></select></label><button type="button" id="airport-timetable-export">Excel出力</button></div>
 <div id="airport-timetable-report"></div>`;
airportDataPage.append(airportTimetableView);
const airportTimetableWeekdays = [...'月火水木金土日'];

function airportTimetableWeeks(month, range, airport, getDaily = integratedDaily) {
  const [year, number] = month.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const weeks = [];
  for (let index = 0; index < offset + length; index += 7) {
    weeks.push(
      Array.from({ length: 7 }, (_, column) => {
        const number = index + column - offset + 1;
        const date = month + '-' + String(number).padStart(2, '0');
        if (number < 1 || number > length || date < range.from || date > range.to) return null;
        const movements = [];
        if (airport)
          for (const flight of getDaily(date).flights) {
            if (flight.cancelled) continue;
            const color = barColor(flight);
            if (flight.to === airport)
              movements.push({
                direction: '到着',
                time: flight.arr,
                id: flight.id,
                color,
                other: flight.from,
              });
            if (flight.from === airport)
              movements.push({
                direction: '出発',
                time: flight.dep,
                id: flight.id,
                color,
                other: flight.to,
              });
          }
        movements.sort(
          (a, b) =>
            a.time.localeCompare(b.time) ||
            a.direction.localeCompare(b.direction) ||
            a.id.localeCompare(b.id)
        );
        return { date, number, movements };
      })
    );
  }
  return weeks;
}

function airportTimetableSelection() {
  const airport = $('airport-timetable-airport').value;
  const range = dataReportRange('airport-data'),
    months = [];
  for (let month = range.from.slice(0, 7); month <= range.to.slice(0, 7);) {
    months.push({ month, weeks: airportTimetableWeeks(month, range, airport) });
    const [year, number] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  }
  return { airport, range, months, title: `${airports[airport] || airport} 発着時刻表（JST）` };
}

function renderAirportTimetable() {
  const { airport, title, range, months } = airportTimetableSelection();
  $('airport-timetable-export').disabled = !airport;
  const cell = (day) => {
    if (!day) return '<td class="airport-timetable-empty"></td>';
    const lines = day.movements
      .map((f) => {
        const arrival = f.direction === '到着';
        const time = `<strong class="airport-movement-time">${esc(f.time)}</strong>`;
        const icon = `<span class="airport-movement-icon" role="img" aria-label="${f.direction}" title="${f.direction}">${arrival ? '🛬' : '🛫'}</span>`;
        const flight = `<span class="airport-movement-flight" title="${esc(airports[f.other] || f.other)}">${esc(f.id)} · ${esc(f.other)}</span>`;
        return `<div class="airport-timetable-movement ${arrival ? 'arrival' : 'departure'}" style="background:${esc(f.color)};color:${esc(barText(f.color))}">${arrival ? time + icon + flight : flight + icon + time}</div>`;
      })
      .join('');
    return `<td><b class="airport-timetable-day">${day.number}</b>${lines || '<div class="muted">運航なし</div>'}</td>`;
  };
  $('airport-timetable-report').innerHTML = airport
    ? `<h3>${esc(title)}</h3><p>${range.from} 〜 ${range.to}</p>${months.map(({ month, weeks }) => `<section class="airport-timetable-month"><h4>${month.replace('-', '年')}月</h4><div class="scroll"><table class="airport-timetable-calendar"><thead><tr>${airportTimetableWeekdays.map((day) => `<th scope="col">${day}</th>`).join('')}</tr></thead><tbody>${weeks.map((week) => `<tr>${week.map(cell).join('')}</tr>`).join('')}</tbody></table></div></section>`).join('')}`
    : '<p>対象期間に運航便はありません。</p>';
}

function refreshAirportTimetable() {
  const select = $('airport-timetable-airport'),
    previous = select.value;
  select.replaceChildren(
    ...airportDataModel.map(({ code }) => new Option(`${airports[code] || code}（${code}）`, code))
  );
  if ([...select.options].some((option) => option.value === previous)) select.value = previous;
  renderAirportTimetable();
}

$('airport-timetable-airport').onchange = renderAirportTimetable;
$('airport-data-period').onchange = () => {
  renderAirportData();
  refreshAirportTimetable();
};
$('airport-timetable-export').onclick = () => {
  try {
    const { airport, range, months, title } = airportTimetableSelection();
    if (!airport) return;
    const list = [['日付（JST）', '時刻（JST）', '発着', '便名', '相手先空港']];
    const sheets = months.map(({ month, weeks }) => {
      const rows = [
        [{ value: title + ' ' + month, fill: '#e6f0fa', bold: true, fontSize: 15 }],
        [...airportTimetableWeekdays],
      ];
      const heights = [30, 22];
      for (const week of weeks) {
        rows.push(
          week.map((day) => ({
            value: day ? `${day.number}日` : '',
            fill: day ? '#e6f0fa' : '#f3f4f6',
            bold: true,
            grid: true,
          }))
        );
        heights.push(21);
        const count = Math.max(1, ...week.map((day) => day?.movements.length || 0));
        for (let i = 0; i < count; i++) {
          rows.push(
            week.map((day) => {
              const f = day?.movements[i];
              return {
                value: f
                  ? f.direction === '到着'
                    ? `${f.time} 🛬 ${f.id} ${f.other}`
                    : `${f.id} ${f.other} 🛫 ${f.time}`
                  : day && !day.movements.length && i === 0
                    ? '運航なし'
                    : '',
                fill: f ? f.color : day ? '#ffffff' : '#f3f4f6',
                ink: f ? barText(f.color) : undefined,
                grid: true,
                align: f?.direction === '出発' ? 'right' : 'left',
              };
            })
          );
          heights.push(16);
        }
        for (const day of week)
          if (day)
            for (const f of day.movements)
              list.push([day.date, f.time, f.direction, f.id, f.other]);
      }
      return [
        month,
        rows,
        Array(7).fill(27),
        {
          merges: ['A1:G1'],
          rowHeights: heights,
          freezeRows: 2,
          autoFilter: false,
          landscape: true,
        },
      ];
    });
    sheets.push(['発着一覧', list, [16, 15, 12, 16, 18]]);
    download(
      `${airport}_発着時刻表_${range.from}_${range.to}.xlsx`,
      exportWorkbookExcel(sheets),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  } catch (error) {
    toast('Excel出力に失敗しました。' + error.message);
  }
};
