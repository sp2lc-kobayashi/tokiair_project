// @ts-nocheck
/**
 * ダイヤ一覧のページを追加する。
 * 期間と並び順を管理し、一覧を描画する。
 */

const scheduleListButton = document.createElement('button');
scheduleListButton.id = 'schedule-list-open';
scheduleListButton.type = 'button';
scheduleListButton.textContent = 'ダイヤ一覧';
scheduleListButton.setAttribute('aria-pressed', 'false');
document.querySelector('.sidebar-action-output .sidebar-action-buttons').append(scheduleListButton);

const scheduleListPage = document.createElement('div');
scheduleListPage.id = 'schedule-list-page';
scheduleListPage.hidden = true;
scheduleListPage.innerHTML = `<div class="panel-title"><h1>ダイヤ一覧</h1></div>
 <div class="panel aircraft-data-controls"><label>表示期間<select id="schedule-list-period"></select></label></div>
 <p class="muted" id="schedule-list-range"></p>
 <div id="schedule-list-rows"></div>`;
document.querySelector('main').append(scheduleListPage);
$('schedule-list-period').innerHTML = $('aircraft-data-period').innerHTML;

function scheduleListRanges(range, getDaily = integratedDaily) {
  const groups = new Map();
  for (const day of Toki.dateKeys()) {
    if (day < range.from || day > range.to) continue;
    const daily = getDaily(day);
    const plan = planLibrary.items.find((item) => item.id === daily.planId);
    const data = plan && plan.id === selectedPlan()?.id ? state : plan?.data;
    const originalFlights = new Map((data?.days?.[day] || []).map((f) => [f.id, f]));
    const flights = daily.regular
      .filter((f) => !f.cancelled)
      .map((f) => {
        const original = originalFlights.get(f.id);
        const sameRoute = original && original.from === f.from && original.to === f.to;
        return {
          ...f,
          aircraft: f.originalAircraft ?? (sameRoute ? original.aircraft : f.aircraft),
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id, 'ja', { numeric: true }));
    const machines = operatingMachines(daily.machines, day);
    for (const machine of daily.machines) {
      if (
        flights.some((f) => f.aircraft === machine.id) &&
        !machines.some((m) => m.id === machine.id)
      )
        machines.push(machine);
    }
    const signature = JSON.stringify(
      flights.map((f) => [f.id, f.from, f.to, f.dep, f.blockUnset ? '' : f.arr, barColor(f)])
    );
    const key = flights.length ? signature : 'empty';
    if (!groups.has(key))
      groups.set(key, {
        key,
        flights,
        machines,
        periods: [],
        codes: new Set(),
        titles: new Set(),
        days: 0,
      });
    const row = groups.get(key),
      code = daily.code || '未設定';
    row.codes.add(code);
    row.days++;
    const memo = daily.planId && timelineMemos['regular:' + daily.planId];
    if (typeof memo === 'string' && memo.trim()) row.titles.add(memo.trim());
    const previous = row.periods.at(-1);
    if (previous?.code === code && Date.parse(day) - Date.parse(previous.end) === 86400000)
      previous.end = day;
    else row.periods.push({ code, start: day, end: day });
  }
  return [...groups.values()];
}

function scheduleListTimeline(row, start, end, crewSelectable = false) {
  const span = end - start;
  const axis = `<div class="compare-axis"><span>機材</span><div>${Array.from({ length: span / 60 + 1 }, (_, i) => `<span style="left:${((i * 60) / span) * 100}%">${clock(start + i * 60)}</span>`).join('')}</div></div>`;
  const known = new Set(row.machines.map((m) => m.id));
  const machines = [...row.machines];
  if (row.flights.some((f) => !known.has(f.aircraft))) machines.push({ id: '', name: '未割当' });
  const lanes = machines
    .map((machine, index) => {
      const label = crewSelectable && machine.id ? '#' + (index + 1) : machine.name;
      const flights = row.flights
        .filter((f) => (machine.id ? f.aircraft === machine.id : !known.has(f.aircraft)))
        .sort((a, b) => a.dep.localeCompare(b.dep));
      if (crewSelectable && !flights.length) return '';
      const block = crewSelectable
        ? flights.reduce(
            (total, f) => total + (f.blockUnset ? 0 : Math.max(0, minutes(f.arr) - minutes(f.dep))),
            0
          )
        : 0;
      const ends = [];
      const bars = flights
        .map((f) => {
          const dep = minutes(f.dep),
            arr = minutes(f.arr),
            color = barColor(f);
          let layer = ends.findIndex((time) => time <= dep);
          if (layer < 0) layer = ends.length;
          ends[layer] = Math.max(dep + 1, arr);
          const tag = crewSelectable === true ? 'button' : 'div';
          const control = crewSelectable
            ? `data-crew-flight="${esc(f.id)}" data-crew-dep="${esc(f.dep)}"`
            : '';
          return `<${tag} ${tag === 'button' ? 'type="button"' : ''} ${control} class="flight" style="left:${((dep - start) / span) * 100}%;width:${Math.max(0.5, ((arr - dep) / span) * 100)}%;top:${8 + layer * 62}px;background:${color};color:${barText(color)}" title="${esc(f.id + ' ' + f.from + '–' + f.to + ' ' + f.dep + '–' + f.arr)}"><span class="flight-bar-line">${esc(f.from + ' - ' + f.to)}</span><span class="flight-bar-line">${esc(f.dep + ' - ' + (f.blockUnset ? '' : f.arr))}</span><span class="flight-bar-line">${esc(f.id)}</span></${tag}>`;
        })
        .join('');
      return `<div class="compare-lane" style="height:${Math.max(74, ends.length * 62 + 10)}px"><div class="compare-machine">${esc(label)}<small>${flights.length}便${crewSelectable ? ' ／ BT ' + formatBlock(block) : ''}</small></div><div class="compare-track" style="background-size:${(60 / span) * 100}% 100%">${bars}</div></div>`;
    })
    .join('');
  return `<div class="compare-scroll"><div class="compare-chart">${axis}${lanes}</div></div>`;
}

const scheduleListOrderKey = 'toki-schedule-list-order-v1:';
const scheduleListRows = $('schedule-list-rows');
let displayedScheduleKeys = [];

function updateScheduleMoveButtons() {
  const cards = [...scheduleListRows.children];
  cards.forEach((card, index) => {
    card.querySelector('[data-schedule-move="up"]').disabled = index === 0;
    card.querySelector('[data-schedule-move="down"]').disabled = index === cards.length - 1;
  });
}

function scheduleListCalendar(periods, showCodes) {
  const months = new Map();
  for (const period of periods) {
    for (let time = Date.parse(period.start); time <= Date.parse(period.end); time += 86400000) {
      const day = new Date(time).toISOString().slice(0, 10),
        month = day.slice(0, 7);
      if (!months.has(month)) months.set(month, new Map());
      months.get(month).set(Number(day.slice(-2)), period.code);
    }
  }
  return `<div class="schedule-date-calendars">${[...months]
    .map(([month, days]) => {
      const [year, index] = month.split('-').map(Number);
      const offset = (new Date(Date.UTC(year, index - 1, 1)).getUTCDay() + 6) % 7;
      const length = new Date(Date.UTC(year, index, 0)).getUTCDate();
      const cells = Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => {
        const day = i - offset + 1;
        if (day < 1 || day > length) return '<td></td>';
        const code = days.get(day);
        if (!code) return `<td>${day}</td>`;
        return `<td><strong class="schedule-applied-date" title="${esc(code)}">${day}${showCodes ? `<small>${esc(code)}</small>` : ''}</strong></td>`;
      });
      const rows = Array.from(
        { length: cells.length / 7 },
        (_, i) => `<tr>${cells.slice(i * 7, i * 7 + 7).join('')}</tr>`
      ).join('');
      return `<table><caption>${year}年${index}月</caption><thead><tr>${[...'月火水木金土日'].map((d) => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
    })
    .join('')}</div>`;
}

function renderScheduleList() {
  const period = $('schedule-list-period').value;
  const range = aircraftDataRange(period);
  $('schedule-list-range').textContent = `${range.from} 〜 ${range.to}`;
  const rows = scheduleListRanges(range);
  try {
    const saved = JSON.parse(localStorage.getItem(scheduleListOrderKey + period) || '[]');
    if (Array.isArray(saved)) {
      const positions = new Map(saved.map((key, index) => [key, index]));
      rows.sort(
        (a, b) => (positions.get(a.key) ?? saved.length) - (positions.get(b.key) ?? saved.length)
      );
    }
  } catch (error) {
    /* Use date order when no saved order can be read. */
  }
  displayedScheduleKeys = rows.map((row) => row.key);
  let start = 360,
    end = 1320;
  for (const row of rows)
    for (const flight of row.flights) {
      start = Math.min(start, Math.floor(minutes(flight.dep) / 60) * 60);
      end = Math.max(end, Math.ceil(minutes(flight.arr) / 60) * 60);
    }
  $('schedule-list-rows').innerHTML = rows
    .map((row) => {
      const codes = [...row.codes].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
      const codeLabel = codes.every((code) => code === '未設定')
        ? '未設定'
        : `ダイヤコード ${esc(codes.join('・'))}`;
      const title = [codeLabel, ...[...row.titles].map(esc)].join(' ／ ');
      return `<section class="panel"><div class="panel-title"><h2>${title}</h2><span class="muted">${row.days}日間 ／ ${row.flights.length}便</span><div class="actions"><button type="button" data-schedule-move="up" aria-label="${title}を上へ移動" title="上へ移動">↑</button><button type="button" data-schedule-move="down" aria-label="${title}を下へ移動" title="下へ移動">↓</button></div></div><details><summary>${row.codes.has('未設定') ? '対象日' : '適用日'}（${row.days}日）</summary>${scheduleListCalendar(row.periods, codes.length > 1)}</details>${row.flights.length ? scheduleListTimeline(row, start, end) : '<p class="muted">定期便なし</p>'}</section>`;
    })
    .join('');
  updateScheduleMoveButtons();
}

scheduleListRows.addEventListener('click', (event) => {
  const button = event.target.closest('[data-schedule-move]');
  if (!button || button.disabled) return;
  const card = button.closest('section'),
    up = button.dataset.scheduleMove === 'up';
  const neighbor = up ? card.previousElementSibling : card.nextElementSibling;
  if (!neighbor) return;
  const index = [...scheduleListRows.children].indexOf(card),
    target = index + (up ? -1 : 1);
  [displayedScheduleKeys[index], displayedScheduleKeys[target]] = [
    displayedScheduleKeys[target],
    displayedScheduleKeys[index],
  ];
  if (up) neighbor.before(card);
  else neighbor.after(card);
  updateScheduleMoveButtons();
  (button.disabled ? card.querySelector('[data-schedule-move]:enabled') : button)?.focus();
  try {
    localStorage.setItem(
      scheduleListOrderKey + $('schedule-list-period').value,
      JSON.stringify(displayedScheduleKeys)
    );
  } catch (error) {
    toast('ダイヤ一覧の並び順を保存できませんでした。');
  }
});

const settingsBeforeScheduleList = showSettingsPage;
showSettingsPage = function (show) {
  scheduleListPage.hidden = true;
  scheduleListButton.setAttribute('aria-pressed', 'false');
  return settingsBeforeScheduleList(show);
};
scheduleListButton.onclick = () => {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  const season = calendarSeason();
  $('schedule-list-period').value = season.key || season.kind + season.year;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  scheduleListPage.hidden = false;
  scheduleListButton.setAttribute('aria-pressed', 'true');
  renderScheduleList();
  window.scrollTo({ top: 0 });
};
$('schedule-list-period').onchange = renderScheduleList;
$('plan-list').addEventListener('click', (event) => {
  if (!scheduleListPage.hidden && event.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeScheduleList = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (!scheduleListPage.hidden) {
    showSettingsPage(false);
    return;
  }
  return createBeforeScheduleList();
};
