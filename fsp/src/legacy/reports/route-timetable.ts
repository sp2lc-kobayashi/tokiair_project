// @ts-nocheck
/**
 * 路線別時刻表(シーズン)を、適用済みの日別運航(機材変更を含む)から集計して表示する。
 */

let showingRouteTimetable = false,
  routeTimetableModel = null;
const routeTimetableButton = document.createElement('button');
routeTimetableButton.id = 'route-timetable-open';
routeTimetableButton.type = 'button';
routeTimetableButton.textContent = '路線別データ';
$('integrated-open').insertAdjacentElement('afterend', routeTimetableButton);
const routeTimetablePage = document.createElement('div');
routeTimetablePage.id = 'route-timetable-page';
routeTimetablePage.hidden = true;
routeTimetablePage.innerHTML =
  '<div class="panel-title"><h1>路線別データ</h1></div><div class="panel route-timetable-controls"><label>ダイヤ期間 <select id="route-timetable-season"></select></label><div class="route-filter-field"><span>路線</span><details id="route-timetable-route"><summary id="route-timetable-route-title">すべての路線</summary><div id="route-timetable-route-options"></div></details></div><label>集計単位 <select id="route-timetable-group"><option value="route">路線別</option><option value="flight">便別</option></select></label><label id="route-flight-filter" hidden>便名 <select id="route-timetable-flight"><option value="">すべての便</option></select></label><label>表示 <select id="route-timetable-view"><option value="timetable">ダイヤ一覧</option><option value="seats">提供座席数</option></select></label><label>便の種類 <select id="route-timetable-kind"><option value="">すべて</option><option value="regular">定期便</option><option value="charter">チャーター</option></select></label></div><p id="route-timetable-range" class="muted"></p><div id="route-timetable-summary" class="route-timetable-summary"></div><p class="muted">適用済みの便を集計しています。提供座席数は機種別座席設定と確認済み座席ブロックを反映します。「運航日」から各日を確認できます。</p><div id="route-timetable-list"></div>';
document.querySelector('main').appendChild(routeTimetablePage);
$('route-timetable-season').innerHTML = Array.from({ length: 11 }, (_, i) => 2026 + i)
  .map(
    (year) =>
      '<optgroup label="FY' +
      year +
      '">' +
      '<option value="FY' +
      year +
      '" ' +
      (year + '-04-01' > END ? 'disabled' : '') +
      '>' +
      year +
      '年度（4月〜翌3月）</option>' +
      ['S', 'W']
        .map(
          (kind) =>
            '<option value="' +
            kind +
            year +
            '">' +
            year +
            '年 ' +
            (kind === 'S' ? '夏' : '冬') +
            'ダイヤ</option>'
        )
        .join('') +
      '</optgroup>'
  )
  .join('');
function routeTimetablePeriod(value) {
  if (value === 'custom') {
    const from = $('route-timetable-from').value,
      to = $('route-timetable-to').value;
    if (!validDate(from) || !validDate(to) || from > to)
      throw Error('開始日・終了日を確認してください。');
    return { key: 'custom', name: '期間指定', from, to };
  }
  const fiscal = /^FY(20\d{2})$/.exec(value);
  if (fiscal) {
    const year = Number(fiscal[1]),
      from = year + '-04-01',
      to = year + 1 + '-03-31';
    if (year < 2026 || year > 2036 || from > END) throw Error('年度が範囲外です。');
    return { key: value, name: year + '年度', from, to: to > END ? END : to };
  }
  const season = /^([SW])(20\d{2})$/.exec(value);
  if (!season) throw Error('ダイヤ期間を選択してください。');
  return seasonRange(Number(season[2]), season[1]);
}
function routeTimetableSelection() {
  return [...$('route-timetable-route-options').querySelectorAll('[data-route-filter]')]
    .filter((input) => input.checked)
    .map((input) => input.value);
}
function setRouteTimetableSelection(selection) {
  const selected = new Set(Array.isArray(selection) ? selection : selection ? [selection] : []);
  for (const input of $('route-timetable-route-options').querySelectorAll('[data-route-filter]'))
    input.checked = selected.has(input.value);
  const routes = routeTimetableSelection();
  const all = $('route-timetable-route-options').querySelector('[data-route-filter-all]');
  if (all) all.checked = !routes.length;
  const label = routes.length ? routes.join('、') : 'すべての路線';
  $('route-timetable-route-title').textContent = label;
  $('route-timetable-route-title').title = label;
}
$('route-timetable-route').onchange = (event) => {
  if (event.target.hasAttribute('data-route-filter-all')) setRouteTimetableSelection([]);
  else setRouteTimetableSelection(routeTimetableSelection());
  renderRouteTimetable(false);
};
$('route-timetable-route').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') $('route-timetable-route').open = false;
});
document.addEventListener('pointerdown', (event) => {
  if (!$('route-timetable-route').contains(event.target)) $('route-timetable-route').open = false;
});
function compareRouteTimetablePatterns(a, b) {
  const pair = (pattern) =>
    [pattern.from, pattern.to].sort((left, right) =>
      left === 'KIJ' ? -1 : right === 'KIJ' ? 1 : left.localeCompare(right)
    );
  const first = pair(a),
    second = pair(b);
  const routeOrder = first.join('–').localeCompare(second.join('–'));
  const directionOrder = Number(a.from !== first[0]) - Number(b.from !== second[0]);
  return (
    routeOrder ||
    directionOrder ||
    a.dep.localeCompare(b.dep) ||
    a.flightId.localeCompare(b.flightId, undefined, { numeric: true })
  );
}
function buildRouteTimetable(range) {
  const patterns = new Map();
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const daily = integratedDaily(day);
    for (const flight of daily.flights) {
      const kind = flight.charter ? 'charter' : 'regular';
      const key = JSON.stringify([flight.from, flight.to, flight.id, flight.dep, flight.arr, kind]);
      if (!patterns.has(key))
        patterns.set(key, {
          id: 'route-pattern-' + patterns.size,
          from: flight.from,
          to: flight.to,
          flightId: flight.id,
          dep: flight.dep,
          arr: flight.arr,
          kind,
          days: new Map(),
          machines: new Set(),
          codes: new Set(),
        });
      const pattern = patterns.get(key),
        machine = daily.machines.find((item) => item.id === flight.aircraft);
      const charterCode = flight.charter
        ? charterGroups.items.find((group) => group.id === flight.charterGroupId)?.code ||
          'チャーター'
        : '';
      const code = flight.charter ? charterCode : daily.code;
      const machineName = machine
        ? machine.name + (machine.type ? ' / ' + machine.type : '')
        : '未割当';
      const configured = Number(
        $(machine?.type === 'ATR72' ? 'integrated-seats72' : 'integrated-seats42').value
      );
      const capacity = !machine
        ? null
        : Number.isFinite(flight.seats)
          ? flight.seats
          : ['ATR72', 'ATR42'].includes(machine.type) &&
              Number.isInteger(configured) &&
              configured >= 1 &&
              configured <= 100
            ? configured
            : null;
      const seatCell = buildSeatRequestCell(daily, flight, capacity);
      pattern.days.set(day, {
        code,
        machine: machineName,
        color: barColor(flight),
        baseSeats: capacity,
        seats: seatCell.effectiveSeats,
        pending: seatCell.seatStatus === 'pending',
      });
      pattern.machines.add(machineName);
      if (code) pattern.codes.add(code);
    }
  }
  return { range, patterns: [...patterns.values()].sort(compareRouteTimetablePatterns) };
}
function routeTimetableDates(pattern) {
  const days = [...pattern.days.keys()].sort(),
    weekdays = [...new Set(days.map((day) => new Date(day + 'T00:00:00Z').getUTCDay()))];
  const order = [1, 2, 3, 4, 5, 6, 0];
  return {
    first: days[0],
    last: days.at(-1),
    weekdays:
      weekdays.length === 7
        ? '毎日'
        : order
            .filter((day) => weekdays.includes(day))
            .map((day) => '日月火水木金土'[day])
            .join('・'),
  };
}
function routeTimetableMonths(pattern) {
  const range = routeTimetableModel.range;
  let month = range.from.slice(0, 7),
    html = '';
  while (month <= range.to.slice(0, 7)) {
    const [year, number] = month.split('-').map(Number),
      first = new Date(Date.UTC(year, number - 1, 1)).getUTCDay(),
      count = new Date(Date.UTC(year, number, 0)).getUTCDate();
    let cells =
      ['日', '月', '火', '水', '木', '金', '土']
        .map((day) => '<span class="route-month-weekday">' + day + '</span>')
        .join('') + '<span></span>'.repeat(first);
    for (let day = 1; day <= count; day++) {
      const value = month + '-' + String(day).padStart(2, '0'),
        operation = pattern.days.get(value);
      cells += operation
        ? '<button type="button" data-route-day="' +
          value +
          '" title="' +
          esc(
            value +
              ' ' +
              pattern.flightId +
              ' ' +
              pattern.dep +
              '–' +
              pattern.arr +
              ' ／ ' +
              operation.code +
              ' ／ ' +
              operation.machine +
              ' ／ 提供 ' +
              (operation.seats === null ? '未設定' : operation.seats + '席')
          ) +
          '" aria-label="' +
          esc(value + ' のダイヤを開く') +
          '">' +
          day +
          '</button>'
        : '<span class="route-month-off">' + day + '</span>';
    }
    html +=
      '<div class="route-operation-month"><strong>' +
      year +
      '年 ' +
      number +
      '月</strong><div>' +
      cells +
      '</div></div>';
    month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  }
  return html;
}
function routeSeatTotals(operations) {
  const result = {
    flights: operations.length,
    seats: 0,
    baseSeats: 0,
    blocked: 0,
    missing: 0,
    missingBase: 0,
    pending: 0,
  };
  for (const operation of operations) {
    if (Number.isInteger(operation.seats)) result.seats += operation.seats;
    else result.missing++;
    if (Number.isInteger(operation.baseSeats)) result.baseSeats += operation.baseSeats;
    else result.missingBase++;
    if (Number.isInteger(operation.seats) && Number.isInteger(operation.baseSeats))
      result.blocked += Math.max(0, operation.baseSeats - operation.seats);
    if (operation.pending) result.pending++;
  }
  return result;
}
function routeSeatText(total, base = false) {
  const missing = base ? total.missingBase : total.missing,
    value = base ? total.baseSeats : total.seats;
  if (total.flights && missing === total.flights) return '未設定（' + missing + '便）';
  return value.toLocaleString() + '席' + (missing ? ' ＋ 未設定' + missing + '便' : '');
}
function routeDataGroups(patterns, byFlight) {
  const keys = [
    ...new Set(
      patterns.map((pattern) => (byFlight ? pattern.flightId : pattern.from + '–' + pattern.to))
    ),
  ];
  if (byFlight) keys.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return keys.map((key) => {
    const rows = patterns.filter(
        (pattern) => (byFlight ? pattern.flightId : pattern.from + '–' + pattern.to) === key
      ),
      first = rows[0];
    return {
      rows,
      title: byFlight ? key : first.from + ' → ' + first.to,
      subtitle: byFlight
        ? [...new Set(rows.map((pattern) => pattern.from + ' → ' + pattern.to))].join(' ／ ')
        : (airports[first.from] || '') + ' → ' + (airports[first.to] || ''),
    };
  });
}
function renderRouteSeatTable(patterns) {
  const months = [];
  let month = routeTimetableModel.range.from.slice(0, 7);
  while (month <= routeTimetableModel.range.to.slice(0, 7)) {
    months.push(month);
    const [year, number] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  }
  const byFlight = $('route-timetable-group').value === 'flight',
    groups = routeDataGroups(patterns, byFlight);
  const all = patterns.flatMap((pattern) => [...pattern.days.values()]),
    overall = routeSeatTotals(all);
  if (!groups.length)
    return '<div class="panel muted">この条件に該当する適用済みの便はありません。</div>';
  const rows = groups
    .map((group) => {
      const selected = group.rows;
      const operations = selected.flatMap((pattern) =>
        [...pattern.days.entries()].map(([day, operation]) => ({ day, ...operation }))
      );
      const total = routeSeatTotals(operations);
      return (
        '<tr><td><strong>' +
        esc(group.title) +
        '</strong><small>' +
        esc(group.subtitle) +
        '</small></td><td>' +
        total.flights.toLocaleString() +
        '便</td><td>' +
        routeSeatText(total, true) +
        '</td><td>' +
        total.blocked.toLocaleString() +
        '席</td><td class="route-seat-total">' +
        routeSeatText(total) +
        '</td>' +
        months
          .map((value) => {
            const monthly = routeSeatTotals(
              operations.filter((operation) => operation.day.startsWith(value))
            );
            return (
              '<td>' + routeSeatText(monthly) + '<small>' + monthly.flights + '便</small></td>'
            );
          })
          .join('') +
        '</tr>'
      );
    })
    .join('');
  return (
    '<section class="panel route-timetable-card"><h2>' +
    (byFlight ? '便別' : '路線別') +
    ' 提供座席数</h2><p class="muted">' +
    (byFlight ? '便名ごとに集計。' : '出発地 → 到着地の片道ごとに集計。') +
    'ブロックは確認済みの席数です。' +
    (overall.pending
      ? '未確認の座席ブロック ' + overall.pending + '便は確認後に反映されます。'
      : '') +
    '</p><div class="scroll"><table class="route-seat-table"><thead><tr><th>' +
    (byFlight ? '便名' : '路線') +
    '</th><th>運航便数</th><th>機材座席数</th><th>座席ブロック</th><th>期間提供座席数</th>' +
    months.map((value) => '<th>' + value.replace('-', '年') + '月</th>').join('') +
    '</tr></thead><tbody>' +
    rows +
    '</tbody><tfoot><tr><th>合計</th><td>' +
    overall.flights.toLocaleString() +
    '便</td><td>' +
    routeSeatText(overall, true) +
    '</td><td>' +
    overall.blocked.toLocaleString() +
    '席</td><td class="route-seat-total">' +
    routeSeatText(overall) +
    '</td>' +
    months
      .map(
        (value) =>
          '<td>' +
          routeSeatText(
            routeSeatTotals(
              patterns.flatMap((pattern) =>
                [...pattern.days.entries()]
                  .filter(([day]) => day.startsWith(value))
                  .map(([, operation]) => operation)
              )
            )
          ) +
          '</td>'
      )
      .join('') +
    '</tr></tfoot></table></div></section>'
  );
}
function filteredRouteTimetablePatterns() {
  const routes = routeTimetableSelection(),
    kind = $('route-timetable-kind').value;
  const flight =
    $('route-timetable-group').value === 'flight' ? $('route-timetable-flight').value : '';
  return routeTimetableModel.patterns.filter(
    (pattern) =>
      (!routes.length || routes.includes(pattern.from + '–' + pattern.to)) &&
      (!kind || pattern.kind === kind) &&
      (!flight || pattern.flightId === flight)
  );
}
function renderRouteTimetable(refresh = true) {
  if (refresh || !routeTimetableModel) {
    routeTimetableModel = buildRouteTimetable(
      routeTimetablePeriod($('route-timetable-season').value)
    );
    const previous = routeTimetableSelection();
    const routes = [
      ...new Set(routeTimetableModel.patterns.map((pattern) => pattern.from + '–' + pattern.to)),
    ];
    $('route-timetable-route-options').innerHTML =
      '<label><input type="checkbox" data-route-filter-all>すべての路線</label>' +
      routes
        .map(
          (route) =>
            '<label><input type="checkbox" data-route-filter value="' +
            route +
            '">' +
            route +
            '</label>'
        )
        .join('');
    setRouteTimetableSelection(previous.filter((route) => routes.includes(route)));
    const previousFlight = $('route-timetable-flight').value;
    const flights = [
      ...new Set(routeTimetableModel.patterns.map((pattern) => pattern.flightId)),
    ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    $('route-timetable-flight').innerHTML =
      '<option value="">すべての便</option>' +
      flights
        .map((flight) => '<option value="' + esc(flight) + '">' + esc(flight) + '</option>')
        .join('');
    $('route-timetable-flight').value = flights.includes(previousFlight) ? previousFlight : '';
  }
  const byFlight = $('route-timetable-group').value === 'flight';
  $('route-flight-filter').hidden = !byFlight;
  const patterns = filteredRouteTimetablePatterns();
  const routes = [...new Set(patterns.map((pattern) => pattern.from + '–' + pattern.to))];
  const seats = routeSeatTotals(patterns.flatMap((pattern) => [...pattern.days.values()]));
  routeTimetablePage.querySelector('h1').textContent = byFlight ? '便別データ' : '路線別データ';
  $('route-timetable-range').textContent =
    routeTimetableModel.range.from + ' 〜 ' + routeTimetableModel.range.to;
  $('route-timetable-summary').innerHTML =
    '<span><b>' +
    routes.length +
    '</b> 路線</span><span><b>' +
    patterns.length +
    '</b> 時刻パターン</span><span><b>' +
    patterns.reduce((sum, pattern) => sum + pattern.days.size, 0).toLocaleString() +
    '</b> 運航便</span><span><b>' +
    seats.seats.toLocaleString() +
    '</b> 提供席' +
    (seats.missing ? ' ＋ 未設定' + seats.missing + '便' : '') +
    '</span>';
  if ($('route-timetable-view').value === 'seats') {
    $('route-timetable-list').innerHTML = renderRouteSeatTable(patterns);
    return;
  }
  $('route-timetable-list').innerHTML =
    routeDataGroups(patterns, byFlight)
      .map((group) => {
        const rows = group.rows,
          groupSeats = routeSeatTotals(group.rows.flatMap((pattern) => [...pattern.days.values()]));
        return (
          '<section class="panel route-timetable-card"><h2>' +
          esc(group.title) +
          ' <small>' +
          esc(group.subtitle) +
          '</small></h2><div class="scroll"><table><thead><tr><th>' +
          (byFlight ? '路線' : '便名') +
          '</th><th>出発</th><th>到着</th><th>機材</th><th>コード</th><th>期間便数</th><th>期間提供席数</th><th>運航日</th></tr></thead><tbody>' +
          rows
            .map((pattern) => {
              const dates = routeTimetableDates(pattern),
                seatTotals = routeSeatTotals([...pattern.days.values()]);
              return (
                '<tr><td><strong>' +
                esc(byFlight ? pattern.from + ' → ' + pattern.to : pattern.flightId) +
                '</strong>' +
                (pattern.kind === 'charter'
                  ? '<small class="route-charter-tag">チャーター</small>'
                  : '') +
                '</td><td class="route-flight-time">' +
                esc(pattern.dep) +
                '</td><td class="route-flight-time">' +
                esc(pattern.arr) +
                '</td><td class="route-machine-list">' +
                [...pattern.machines].map(esc).join('<br>') +
                '</td><td>' +
                [...pattern.codes]
                  .sort()
                  .map(
                    (code) =>
                      '<span class="route-code-label" style="background:' +
                      Toki.planColor(code) +
                      '">' +
                      esc(code) +
                      '</span>'
                  )
                  .join(' ') +
                '</td><td>' +
                seatTotals.flights.toLocaleString() +
                '便</td><td class="route-seat-total">' +
                routeSeatText(seatTotals) +
                '</td><td><details data-route-pattern="' +
                pattern.id +
                '"><summary><b>' +
                pattern.days.size +
                '日</b> ／ ' +
                esc(dates.weekdays) +
                '<small>' +
                dates.first +
                ' 〜 ' +
                dates.last +
                '</small></summary><div class="route-operation-months"></div></details></td></tr>'
              );
            })
            .join('') +
          '</tbody><tfoot><tr><th colspan="5">' +
          (byFlight ? '便別' : '路線別') +
          '合計</th><td>' +
          groupSeats.flights.toLocaleString() +
          '便</td><td class="route-seat-total"><strong>' +
          routeSeatText(groupSeats) +
          '</strong></td><td></td></tr></tfoot></table></div></section>'
        );
      })
      .join('') || '<div class="panel muted">この条件に該当する適用済みの便はありません。</div>';
}
$('route-timetable-list').addEventListener(
  'toggle',
  (event) => {
    const details = event.target.closest?.('[data-route-pattern]');
    if (!details?.open) return;
    const pattern = routeTimetableModel.patterns.find(
      (item) => item.id === details.dataset.routePattern
    );
    if (pattern)
      details.querySelector('.route-operation-months').innerHTML = routeTimetableMonths(pattern);
  },
  true
);
$('route-timetable-list').onclick = (event) => {
  const button = event.target.closest('[data-route-day]');
  if (!button) return;
  showSettingsPage(false);
  selectAppliedDate(button.dataset.routeDay);
  render();
  renderSidebar();
};
function showRouteTimetable() {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  showingRouteTimetable = true;
  routeTimetablePage.hidden = false;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  $('route-timetable-season').value =
    calendarSeason().key || calendarSeason().kind + calendarSeason().year;
  syncRouteCustomPeriod();
  $('route-timetable-view').value = 'timetable';
  routeTimetableButton.setAttribute('aria-pressed', 'true');
  renderRouteTimetable();
  window.scrollTo?.({ top: 0 });
}
const settingsBeforeRouteTimetable = showSettingsPage;
showSettingsPage = function (show) {
  showingRouteTimetable = false;
  routeTimetablePage.hidden = true;
  routeTimetableButton.setAttribute('aria-pressed', 'false');
  return settingsBeforeRouteTimetable(show);
};
routeTimetableButton.onclick = showRouteTimetable;

$('route-timetable-season').insertAdjacentHTML(
  'beforeend',
  '<option value="custom">日付で指定中</option>'
);
const routeRangeFields = document.createElement('div');
routeRangeFields.id = 'route-custom-period';
routeRangeFields.className = 'actions';
routeRangeFields.hidden = false;
routeRangeFields.innerHTML =
  '<label>開始日<input id="route-timetable-from" type="date" min="' +
  START +
  '" max="' +
  END +
  '"></label><span>〜</span><label>終了日<input id="route-timetable-to" type="date" min="' +
  START +
  '" max="' +
  END +
  '"></label>';
const routeDatePanel = document.createElement('section');
routeDatePanel.className = 'panel route-date-panel';
routeDatePanel.innerHTML = '<strong class="route-date-title">表示期間</strong>';
const routeSeasonLabel = $('route-timetable-season').closest('label');
routeSeasonLabel.firstChild.textContent = '年度・シーズンで設定 ';
routeDatePanel.append(routeRangeFields, routeSeasonLabel);
routeTimetablePage.querySelector('.route-timetable-controls').before(routeDatePanel);
function syncRouteCustomPeriod() {
  const custom = $('route-timetable-season').value === 'custom';
  routeRangeFields.hidden = false;
  if (!custom) {
    const range = routeTimetablePeriod($('route-timetable-season').value);
    $('route-timetable-from').value = range.from;
    $('route-timetable-to').value = range.to;
  }
}
function refreshRoutePeriodSafely(refresh = true) {
  try {
    renderRouteTimetable(refresh);
  } catch (error) {
    routeTimetableModel = null;
    $('route-timetable-range').textContent = error.message;
    $('route-timetable-summary').textContent = '';
    $('route-timetable-list').textContent = '開始日・終了日を正しく指定してください。';
  }
}
$('route-timetable-season').onchange = () => {
  syncRouteCustomPeriod();
  refreshRoutePeriodSafely();
};
$('route-timetable-from').onchange = $('route-timetable-to').onchange = () => {
  $('route-timetable-season').value = 'custom';
  refreshRoutePeriodSafely();
};
$('route-timetable-group').onchange =
  $('route-timetable-flight').onchange =
  $('route-timetable-kind').onchange =
  $('route-timetable-view').onchange =
    () => refreshRoutePeriodSafely(false);

$('plan-list').addEventListener('click', (event) => {
  if (showingRouteTimetable && event.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeRouteTimetable = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (showingRouteTimetable) {
    showSettingsPage(false);
    return;
  }
  return createBeforeRouteTimetable();
};
const refreshBeforeRouteTimetable = refreshAllSchedules;
refreshAllSchedules = function () {
  const visible = showingRouteTimetable;
  const result = refreshBeforeRouteTimetable();
  if (visible) {
    $('planner-content').hidden = true;
    document.querySelector('header.editing-header').hidden = true;
    renderRouteTimetable();
  }
  return result;
};

// Open a read-only snapshot without sharing editable application state.
function openDataReportWindow(page) {
  const popup = window.open(
    '',
    '_blank',
    'popup=yes,width=1280,height=900,resizable=yes,scrollbars=yes'
  );
  if (!popup) {
    toast('別ウィンドウを開けませんでした。ポップアップを許可してください。');
    return;
  }
  const doc = popup.document;
  doc.title = page.querySelector('h1').textContent;
  for (const style of document.querySelectorAll('style,link[rel="stylesheet"]'))
    doc.head.appendChild(style.cloneNode(true));
  const layout = doc.createElement('style');
  layout.textContent =
    'body{display:block!important;margin:0!important;padding:24px!important;overflow:auto!important;min-width:0!important}main{display:block!important;margin:0!important;padding:0!important;width:100%!important}';
  doc.head.appendChild(layout);
  const copy = page.cloneNode(true);
  copy.hidden = false;
  const originals = page.querySelectorAll('select,input,textarea');
  copy.querySelectorAll('select,input,textarea').forEach((control, index) => {
    const source = originals[index],
      value = doc.createElement('span');
    value.textContent =
      source.tagName === 'SELECT'
        ? Array.from(source.selectedOptions)
            .map((option) => option.textContent)
            .join('、')
        : source.type === 'checkbox'
          ? source.checked
            ? '✓'
            : ''
          : source.value;
    control.replaceWith(value);
  });
  copy.querySelectorAll('details').forEach((details) => {
    const summary = details.querySelector('summary');
    if (summary) details.replaceWith(summary.textContent);
  });
  copy.querySelectorAll('button').forEach((button) => {
    if (button.closest('.panel-title') || button.id.endsWith('-refresh')) button.remove();
    else button.replaceWith(button.textContent);
  });
  copy.querySelectorAll('a').forEach((link) => link.replaceWith(link.textContent));
  const note = doc.createElement('p');
  note.className = 'muted';
  note.textContent = '表示時点の集計結果です。条件の変更・再集計は元の画面で行ってください。';
  const main = doc.createElement('main');
  main.append(note, copy);
  doc.body.appendChild(main);
  popup.focus();
  return popup;
}
const routeSeparateButton = document.createElement('button');
routeSeparateButton.type = 'button';
routeSeparateButton.textContent = '別ウィンドウで表示';
routeSeparateButton.onclick = () => openDataReportWindow(routeTimetablePage);
routeTimetablePage.querySelector('.panel-title').appendChild(routeSeparateButton);
