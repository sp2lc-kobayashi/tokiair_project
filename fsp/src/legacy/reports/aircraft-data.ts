// @ts-nocheck
/**
 * 機材別の月次稼働データを、路線データと同じ適用済み運航から集計して表示する。
 */

let showingAircraftData = false,
  aircraftDataModel = null;
const aircraftDataButton = document.createElement('button');
aircraftDataButton.id = 'aircraft-data-open';
aircraftDataButton.type = 'button';
aircraftDataButton.textContent = '機材別データ';
document
  .querySelector('.sidebar-action-output .sidebar-action-buttons')
  .appendChild(aircraftDataButton);
const aircraftDataPage = document.createElement('div');
aircraftDataPage.id = 'aircraft-data-page';
aircraftDataPage.hidden = true;
aircraftDataPage.innerHTML =
  '<div class="panel-title"><h1>機材別データ</h1></div><div class="panel aircraft-data-controls"><label>集計期間<select id="aircraft-data-period"></select></label><label hidden>機材<select id="aircraft-data-machine"><option value="">すべての機材</option></select></label><label>便の種類<select id="aircraft-data-kind"><option value="">すべて</option><option value="regular">定期便</option><option value="charter">チャーター</option></select></label></div><p id="aircraft-data-range" class="muted"></p><div id="aircraft-data-summary" class="route-timetable-summary"></div><p class="muted">適用済みの便を当日の機材で集計。累積は選択期間の開始日から各月末まで。ブロックタイムは時間＋分で表示します。</p><div id="aircraft-data-list" class="aircraft-data-list"></div>';
document.querySelector('main').appendChild(aircraftDataPage);
$('aircraft-data-period').innerHTML = Array.from({ length: 11 }, (_, i) => 2026 + i)
  .flatMap((year) => [
    '<option value="FY' +
      year +
      '" ' +
      (year + '-04-01' > END ? 'disabled' : '') +
      '>FY' +
      year +
      '（4月〜翌3月）</option>',
    ...['S', 'W'].map(
      (kind) =>
        '<option value="' +
        kind +
        year +
        '" ' +
        (!seasonRange(year, kind).available ? 'disabled' : '') +
        '>' +
        year +
        '年 ' +
        (kind === 'S' ? '夏' : '冬') +
        'ダイヤ</option>'
    ),
  ])
  .join('');
function aircraftDataRange(value) {
  const fiscal = /^FY(\d{4})$/.exec(value);
  if (fiscal) {
    const year = Number(fiscal[1]);
    return { from: year + '-04-01', to: year + 1 + '-03-31' > END ? END : year + 1 + '-03-31' };
  }
  const season = /^([SW])(\d{4})$/.exec(value);
  if (!season) throw Error('集計期間を選択してください。');
  return seasonRange(Number(season[2]), season[1]);
}
function dataReportRange(prefix) {
  const select = $(prefix + '-period');
  if (select.value !== 'custom') return aircraftDataRange(select.value);
  const from = $(prefix + '-from')?.value,
    to = $(prefix + '-to')?.value;
  if (!validDate(from) || !validDate(to) || from > to)
    throw Error('開始日・終了日を確認してください。');
  return { key: 'custom', from, to };
}
function buildAircraftData(range, kind = '') {
  const months = [];
  let cursor = range.from.slice(0, 7);
  while (cursor <= range.to.slice(0, 7)) {
    months.push(cursor);
    const [year, month] = cursor.split('-').map(Number);
    cursor = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  }
  const aircraft = new Map();
  function ensureMachine(name, type = '') {
    if (!aircraft.has(name))
      aircraft.set(name, {
        name,
        types: new Set(),
        months: Object.fromEntries(
          months.map((month) => [month, { flights: 0, minutes: 0, unknown: 0 }])
        ),
      });
    if (type) aircraft.get(name).types.add(type);
    return aircraft.get(name);
  }
  for (const machine of state.machines) ensureMachine(machine.name, machine.type);
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const daily = integratedDaily(day);
    for (const machine of daily.machines) ensureMachine(machine.name, machine.type);
    for (const flight of daily.flights) {
      if ((kind === 'regular' && flight.charter) || (kind === 'charter' && !flight.charter))
        continue;
      const machine = daily.machines.find((item) => item.id === flight.aircraft);
      const result = ensureMachine(machine?.name || '未割当', machine?.type),
        monthly = result.months[day.slice(0, 7)];
      monthly.flights++;
      const duration = minutes(flight.arr) - minutes(flight.dep);
      if (flight.blockUnset || !Number.isFinite(duration) || duration < 0) monthly.unknown++;
      else monthly.minutes += duration;
    }
  }
  return {
    range,
    months,
    aircraft: [...aircraft.values()].sort((a, b) =>
      a.name === '未割当'
        ? 1
        : b.name === '未割当'
          ? -1
          : a.name.localeCompare(b.name, undefined, { numeric: true })
    ),
  };
}
function aircraftDataTotals(rows) {
  return rows.reduce(
    (total, row) => ({
      flights: total.flights + row.flights,
      minutes: total.minutes + row.minutes,
      unknown: total.unknown + row.unknown,
    }),
    { flights: 0, minutes: 0, unknown: 0 }
  );
}
function aircraftBlockText(total) {
  return formatBlock(total.minutes) + (total.unknown ? ' ＋ 未設定' + total.unknown + '便' : '');
}
function renderAircraftData(refresh = true) {
  if (refresh || !aircraftDataModel) {
    aircraftDataModel = buildAircraftData(
      dataReportRange('aircraft-data'),
      $('aircraft-data-kind').value
    );
    const selected = $('aircraft-data-machine').value;
    $('aircraft-data-machine').innerHTML =
      '<option value="">すべての機材</option>' +
      aircraftDataModel.aircraft
        .map(
          (machine) =>
            '<option value="' + esc(machine.name) + '">' + esc(machine.name) + '</option>'
        )
        .join('');
    $('aircraft-data-machine').value = aircraftDataModel.aircraft.some(
      (machine) => machine.name === selected
    )
      ? selected
      : '';
  }
  const machines = aircraftDataModel.aircraft;
  const overall = aircraftDataTotals(machines.flatMap((machine) => Object.values(machine.months)));
  $('aircraft-data-range').textContent =
    aircraftDataModel.range.from + ' 〜 ' + aircraftDataModel.range.to;
  $('aircraft-data-summary').innerHTML =
    '<span><b>' +
    machines.length +
    '</b> 機材</span><span><b>' +
    overall.flights.toLocaleString() +
    '</b> 便</span><span><b>' +
    formatBlock(overall.minutes) +
    '</b> ブロックタイム' +
    (overall.unknown ? ' ＋ 未設定' + overall.unknown + '便' : '') +
    '</span>';
  $('aircraft-data-list').innerHTML = machines
    .map((machine) => {
      const total = aircraftDataTotals(Object.values(machine.months));
      let cumulative = { flights: 0, minutes: 0, unknown: 0 };
      const rows = aircraftDataModel.months
        .map((month) => {
          const monthly = machine.months[month];
          cumulative = aircraftDataTotals([cumulative, monthly]);
          return (
            '<tr><th>' +
            month.replace('-', '年') +
            '月</th><td>' +
            monthly.flights.toLocaleString() +
            '</td><td>' +
            aircraftBlockText(monthly) +
            '</td><td class="aircraft-data-cumulative">' +
            cumulative.flights.toLocaleString() +
            '</td><td class="aircraft-data-cumulative">' +
            aircraftBlockText(cumulative) +
            '</td></tr>'
          );
        })
        .join('');
      return (
        '<section class="panel aircraft-data-card"><h2>' +
        esc(machine.name) +
        ' <small>' +
        esc([...machine.types].join(' / ')) +
        '</small></h2><div class="aircraft-data-card-totals"><span>期間便数 <b>' +
        total.flights.toLocaleString() +
        '便</b></span><span>期間ブロックタイム <b>' +
        aircraftBlockText(total) +
        '</b></span></div><div class="scroll"><table><thead><tr><th>月</th><th>月別便数</th><th>月別BT</th><th>累積便数</th><th>累積BT</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div></section>'
      );
    })
    .join('');
}
function showAircraftData() {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  showingAircraftData = true;
  aircraftDataPage.hidden = false;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  const season = calendarSeason();
  $('aircraft-data-period').value = season.key || season.kind + season.year;
  aircraftDataButton.setAttribute('aria-pressed', 'true');
  renderAircraftData();
  window.scrollTo?.({ top: 0 });
}
const settingsBeforeAircraftData = showSettingsPage;
showSettingsPage = function (show) {
  showingAircraftData = false;
  aircraftDataPage.hidden = true;
  aircraftDataButton.setAttribute('aria-pressed', 'false');
  return settingsBeforeAircraftData(show);
};
aircraftDataButton.onclick = showAircraftData;

$('aircraft-data-period').onchange = $('aircraft-data-kind').onchange = () => renderAircraftData();
$('aircraft-data-machine').onchange = () => renderAircraftData(false);
$('plan-list').addEventListener('click', (event) => {
  if (showingAircraftData && event.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeAircraftData = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (showingAircraftData) {
    showSettingsPage(false);
    return;
  }
  return createBeforeAircraftData();
};
const refreshBeforeAircraftData = refreshAllSchedules;
refreshAllSchedules = function () {
  const visible = showingAircraftData,
    result = refreshBeforeAircraftData();
  if (visible) {
    $('planner-content').hidden = true;
    document.querySelector('header.editing-header').hidden = true;
    renderAircraftData();
  }
  return result;
};

const aircraftSeparateButton = document.createElement('button');
aircraftSeparateButton.type = 'button';
aircraftSeparateButton.textContent = '別ウィンドウで表示';
aircraftSeparateButton.onclick = () => openDataReportWindow(aircraftDataPage);
aircraftDataPage.querySelector('.panel-title').appendChild(aircraftSeparateButton);
