// @ts-nocheck
/**
 * 便数データのページを追加し、集計して描画する。
 */

const flightDataButton = document.createElement('button');
flightDataButton.id = 'flight-data-open';
flightDataButton.type = 'button';
flightDataButton.textContent = '便数データ';
flightDataButton.setAttribute('aria-pressed', 'false');
// Flight-count reports remain available internally; sidebar entry is retired.

const flightDataPage = document.createElement('div');
flightDataPage.id = 'flight-data-page';
flightDataPage.hidden = true;
flightDataPage.innerHTML = `<div class="panel-title"><h1>便数データ</h1></div>
 <div class="panel aircraft-data-controls"><label>集計期間<select id="flight-data-period"></select></label></div>
 <p id="flight-data-range" class="muted"></p>
 <section class="panel"><table><thead><tr><th scope="col">月</th><th scope="col">定期便</th><th scope="col">チャーター</th><th scope="col">合計便数</th><th scope="col">提供座席数</th></tr></thead><tbody id="flight-data-months"></tbody><tfoot id="flight-data-total"></tfoot></table></section>`;
document.querySelector('main').append(flightDataPage);
$('flight-data-period').innerHTML = $('aircraft-data-period').innerHTML;

function buildFlightData(range, getDaily = integratedDaily) {
  const months = new Map();
  let month = range.from.slice(0, 7);
  while (month <= range.to.slice(0, 7)) {
    months.set(month, { regular: 0, charter: 0, seats: 0, unknown: 0, codes: new Map() });
    const [year, index] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7);
  }
  const charterCodes = new Map(charterGroups.items.map((group) => [group.id, group.code]));
  const capacities = {
    ATR72: Number($('integrated-seats72').value),
    ATR42: Number($('integrated-seats42').value),
  };
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const row = months.get(day.slice(0, 7)),
      daily = getDaily(day);
    for (const flight of daily.flights) {
      if (flight.cancelled) continue;
      row[flight.charter ? 'charter' : 'regular']++;
      const machine = daily.machines.find((m) => m.id === flight.aircraft);
      const configured = capacities[machine?.type];
      const capacity = Number.isFinite(flight.seats)
        ? flight.seats
        : Number.isInteger(configured) && configured > 0 && configured <= 100
          ? configured
          : null;
      const seats = buildSeatRequestCell(daily, flight, capacity).effectiveSeats;
      const kind = flight.charter ? 'charter' : 'regular';
      const code =
        (flight.charter ? charterCodes.get(flight.charterGroupId) : daily.code) || 'コード未設定';
      const key = kind + ':' + code;
      if (!row.codes.has(key)) row.codes.set(key, { kind, code, flights: 0, seats: 0, unknown: 0 });
      const detail = row.codes.get(key);
      detail.flights++;
      for (const target of [row, detail]) {
        if (Number.isFinite(seats)) target.seats += seats;
        else target.unknown++;
      }
    }
  }
  return months;
}

function renderFlightData() {
  const range = dataReportRange('flight-data');
  const months = buildFlightData(range);
  $('flight-data-range').textContent = `${range.from} 〜 ${range.to} ／ 適用済みの運航便を集計`;
  const number = (value) => value.toLocaleString('ja-JP');
  const seatText = (row, count) => {
    const seats = count > 0 && row.unknown === count ? '未設定' : number(row.seats) + '席';
    return seats + (row.unknown ? '（座席数未設定 ' + number(row.unknown) + '便）' : '');
  };
  const rowHtml = (label, row) => {
    const count = row.regular + row.charter;
    const summary = `<tr><th scope="row">${label}</th><td>${number(row.regular)}便</td><td>${number(row.charter)}便</td><td>${number(count)}便</td><td>${seatText(row, count)}</td></tr>`;
    if (!row.codes.size) return summary;
    const details = [...row.codes.values()].sort(
      (a, b) =>
        Number(a.kind === 'charter') - Number(b.kind === 'charter') ||
        a.code.localeCompare(b.code, 'ja', { numeric: true })
    );
    return (
      summary +
      `<tr><td colspan="5"><details><summary>${label}のコード別内訳</summary><table><thead><tr><th>便の種類</th><th>コード</th><th>便数</th><th>提供座席数</th></tr></thead><tbody>${details
        .map(
          (item) =>
            `<tr><td>${item.kind === 'charter' ? 'チャーター' : '定期便'}</td><th scope="row">${esc(item.code)}</th><td>${number(item.flights)}便</td><td>${seatText(item, item.flights)}</td></tr>`
        )
        .join('')}</tbody></table></details></td></tr>`
    );
  };
  const total = { regular: 0, charter: 0, seats: 0, unknown: 0, codes: new Map() };
  $('flight-data-months').innerHTML = [...months]
    .map(([month, row]) => {
      for (const field of ['regular', 'charter', 'seats', 'unknown']) total[field] += row[field];
      for (const [key, item] of row.codes) {
        if (!total.codes.has(key)) {
          total.codes.set(key, { ...item });
          continue;
        }
        const combined = total.codes.get(key);
        for (const field of ['flights', 'seats', 'unknown']) combined[field] += item[field];
      }
      return rowHtml(month.replace('-', '年') + '月', row);
    })
    .join('');
  $('flight-data-total').innerHTML = rowHtml('期間合計', total);
}

const settingsBeforeFlightData = showSettingsPage;
showSettingsPage = function (show) {
  flightDataPage.hidden = true;
  flightDataButton.setAttribute('aria-pressed', 'false');
  return settingsBeforeFlightData(show);
};
flightDataButton.onclick = () => {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  $('flight-data-period').value ||= calendarSeason().key;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  flightDataPage.hidden = false;
  flightDataButton.setAttribute('aria-pressed', 'true');
  renderFlightData();
  window.scrollTo({ top: 0 });
};
$('flight-data-period').onchange = renderFlightData;
$('plan-list').addEventListener('click', (event) => {
  if (!flightDataPage.hidden && event.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeFlightData = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (!flightDataPage.hidden) {
    showSettingsPage(false);
    return;
  }
  return createBeforeFlightData();
};
