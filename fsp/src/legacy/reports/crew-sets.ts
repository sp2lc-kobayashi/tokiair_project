// @ts-nocheck
/**
 * 乗員セットのページを追加する。
 * ダイヤごとの乗員セットを管理する。
 */

const crewSetsKey = 'toki-crew-sets-v1';
let crewSetsByPlan = {};
try {
  const saved = JSON.parse(localStorage.getItem(crewSetsKey) || '{}');
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) crewSetsByPlan = saved;
} catch (error) {
  /* Open the page even if the old grouping cannot be read. */
}

const crewSetsButton = document.createElement('button');
crewSetsButton.type = 'button';
crewSetsButton.textContent = '乗員セット';
document.querySelector('.sidebar-action-output .sidebar-action-buttons').append(crewSetsButton);
const crewSetsPage = document.createElement('div');
crewSetsPage.id = 'crew-sets-page';
crewSetsPage.hidden = true;
crewSetsPage.innerHTML = `<div class="panel-title"><h1>乗員セット</h1></div>
 <div class="panel actions crew-set-controls"><label>表示シーズン <select id="crew-sets-season"></select></label></div>
 <p class="muted">各ダイヤでセットを選び、担当する便をクリックしてください。もう一度押すと、その便をセットから外せます。</p>
 <div id="crew-season-overview"></div>`;
document.querySelector('main').append(crewSetsPage);
const activeCrewSets = new Map();
const crewSetColors = ['#1d4ed8', '#a21caf', '#047857', '#a24a06', '#be123c', '#0e7490'];
function crewSetGroups(plan) {
  const saved = crewSetsByPlan[plan?.id];
  return Array.isArray(saved)
    ? saved.filter((group) => group && typeof group.id === 'string' && Array.isArray(group.flights))
    : [];
}
function saveCrewSetGroups(plan, groups) {
  const next = { ...crewSetsByPlan, [plan.id]: groups };
  try {
    localStorage.setItem(crewSetsKey, JSON.stringify(next));
  } catch (error) {
    toast('乗員セットを保存できませんでした。');
    return false;
  }
  crewSetsByPlan = next;
  return true;
}
function placeCrewConnectionLabels(connections, notes, bounds) {
  const occupied = [];
  // Short links have fewer usable positions, so place their labels first.
  for (const { path, chip, color, length } of connections.sort((a, b) => a.length - b.length)) {
    notes.append(chip);
    const width = chip.offsetWidth,
      height = chip.offsetHeight;
    const middle = path.getPointAtLength(length / 2);
    const fits = (point) => {
      const left = point.x - width / 2,
        top = point.y - height / 2;
      return (
        left >= 0 &&
        left + width <= bounds.width &&
        top >= 0 &&
        top + height <= bounds.height &&
        !occupied.some(
          (box) =>
            left < box.right + 4 &&
            left + width > box.left - 4 &&
            top < box.bottom + 3 &&
            top + height > box.top - 3
        )
      );
    };
    let position = fits(middle) ? middle : null;
    for (let distance = 6; !position && distance <= length / 2 + 6; distance += 6) {
      for (const sign of [-1, 1]) {
        const point = path.getPointAtLength(
          Math.max(0, Math.min(length, length / 2 + sign * distance))
        );
        if (fits(point)) {
          position = point;
          break;
        }
      }
    }
    if (!position) {
      // Keep the label next to the link when the link itself has no free space.
      for (
        let distance = 12;
        !position && distance <= Math.max(bounds.width, bounds.height) + 12;
        distance += 12
      ) {
        for (let offset = -distance; offset <= distance && !position; offset += 12) {
          position = [
            { x: middle.x + offset, y: middle.y - distance },
            { x: middle.x + offset, y: middle.y + distance },
            { x: middle.x - distance, y: middle.y + offset },
            { x: middle.x + distance, y: middle.y + offset },
          ].find(fits);
        }
      }
      if (position) {
        const leader = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        leader.setAttribute('d', `M ${middle.x} ${middle.y} L ${position.x} ${position.y}`);
        leader.setAttribute('stroke', color);
        leader.setAttribute('stroke-dasharray', '2 3');
        path.after(leader);
      }
    }
    position ||= middle;
    chip.style.left = position.x + 'px';
    chip.style.top = position.y + 'px';
    occupied.push({
      left: position.x - width / 2,
      right: position.x + width / 2,
      top: position.y - height / 2,
      bottom: position.y + height / 2,
    });
  }
}
function drawCrewSetLines(groups, container) {
  const chart = container.querySelector('.compare-chart');
  const svg = chart?.querySelector('svg.crew-set-lines');
  if (!svg) return;
  svg.replaceChildren();
  chart.querySelector('.crew-chart-notes')?.remove();
  const notes = document.createElement('div');
  notes.className = 'crew-chart-notes';
  chart.append(notes);
  const bounds = chart.getBoundingClientRect(),
    connections = [];
  const bars = new Map(
    [...chart.querySelectorAll('[data-crew-flight]')].map((bar) => [bar.dataset.crewFlight, bar])
  );
  for (const [index, group] of groups.entries()) {
    const ordered = group.flights
      .map((id) => bars.get(id))
      .filter(Boolean)
      .sort((a, b) => a.dataset.crewDep.localeCompare(b.dataset.crewDep));
    const color = crewSetColors[index % crewSetColors.length];
    for (let i = 1; i < ordered.length; i++) {
      const from = ordered[i - 1].getBoundingClientRect(),
        to = ordered[i].getBoundingClientRect();
      const x1 = from.right - bounds.left,
        x2 = to.left - bounds.left,
        y1 = (from.top + from.bottom) / 2 - bounds.top,
        y2 = (to.top + to.bottom) / 2 - bounds.top;
      const mid = (x1 + x2) / 2;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`);
      path.setAttribute('stroke', color);
      svg.append(path);
      const prior = ordered[i - 1],
        next = ordered[i];
      const gap = prior.dataset.crewArr
        ? minutes(next.dataset.crewDep) - minutes(prior.dataset.crewArr)
        : null;
      const duration = gap === null ? '未確定' : gap < 0 ? Math.abs(gap) + '分重複' : gap + '分';
      const chip = document.createElement('span');
      chip.className = 'crew-chart-note crew-connection-time';
      chip.textContent = duration;
      chip.style.setProperty('--crew-color', color);
      chip.setAttribute(
        'aria-label',
        prior.dataset.crewFlight + ' から ' + next.dataset.crewFlight + ' まで ' + duration
      );
      connections.push({ path, chip, color, length: path.getTotalLength() });
    }
  }
  placeCrewConnectionLabels(connections, notes, bounds);
}
function crewSetDutyLabel(flights) {
  if (!flights.length) return '';
  if (flights.some((f) => f.blockUnset)) return ' · 勤務 未確定';
  const firstDeparture = Math.min(...flights.map((f) => minutes(f.dep)));
  const lastArrival = Math.max(...flights.map((f) => minutes(f.arr)));
  return ' · 勤務 ' + formatBlock(lastArrival - firstDeparture + 90);
}
function renderCrewSetCard(card, plan) {
  const groups = crewSetGroups(plan),
    { data, flights } = paletteOriginalFlights(plan);
  const active = groups.find((group) => group.id === activeCrewSets.get(plan.id)) || groups[0];
  activeCrewSets.set(plan.id, active?.id || '');
  const owners = new Map();
  groups.forEach((group, index) => group.flights.forEach((id) => owners.set(id, index)));
  const assigned = flights.filter((f) => owners.has(f.id));
  const used = new Set(assigned.map((f) => owners.get(f.id))).size;
  card.querySelector('.crew-set-count').textContent =
    `乗員 ${used}セット ／ 未割当 ${flights.length - assigned.length}便`;
  card.querySelector('[data-crew-add]').disabled = !flights.length;
  card.querySelector('.crew-set-groups').innerHTML = groups
    .map((group, index) => {
      const setFlights = assigned.filter((f) => owners.get(f.id) === index);
      const duty = crewSetDutyLabel(setFlights);
      return `<div class="crew-set-chip" style="--crew-color:${crewSetColors[index % crewSetColors.length]}"><button type="button" data-crew-select="${esc(group.id)}" aria-pressed="${group === active}">セット${index + 1} · ${setFlights.length}便${duty}</button><button type="button" data-crew-delete="${esc(group.id)}" aria-label="セット${index + 1}を削除">×</button></div>`;
    })
    .join('');
  renderCrewSetTimeline(
    card.querySelector('.crew-overview-timeline'),
    flights,
    data.machines,
    groups,
    owners
  );
}
function renderCrewSetTimeline(container, flights, machines, groups, owners) {
  if (!flights.length) {
    container.innerHTML = '<p class="muted">このダイヤコードには便がありません。</p>';
    return;
  }
  const start = Math.floor(Math.min(360, ...flights.map((f) => minutes(f.dep))) / 60) * 60;
  const end = Math.ceil(Math.max(1320, ...flights.map((f) => minutes(f.arr))) / 60) * 60;
  const scroll = container.querySelector('.compare-scroll')?.scrollLeft || 0;
  container.innerHTML = scheduleListTimeline({ flights, machines }, start, end, true);
  const chart = container.querySelector('.compare-chart');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'crew-set-lines');
  svg.setAttribute('aria-hidden', 'true');
  chart.prepend(svg);
  const byId = new Map(flights.map((f) => [f.id, f]));
  for (const bar of chart.querySelectorAll('[data-crew-flight]')) {
    const flight = byId.get(bar.dataset.crewFlight);
    bar.dataset.crewArr = flight.blockUnset ? '' : flight.arr;
    const index = owners.get(bar.dataset.crewFlight);
    bar.setAttribute('aria-pressed', String(index !== undefined));
    if (index === undefined) continue;
    bar.style.setProperty('--crew-color', crewSetColors[index % crewSetColors.length]);
    const badge = document.createElement('span');
    badge.className = 'crew-set-number';
    badge.textContent = String(index + 1);
    badge.title = 'セット' + (index + 1);
    bar.append(badge);
  }
  chart.parentElement.scrollLeft = scroll;
  requestAnimationFrame(() => drawCrewSetLines(groups, container));
}
const crewPlanSeason = (plan) => plan.seasonKey || plan.data?.season?.key || '';
function crewSeasonPlans() {
  const season = $('crew-sets-season').value;
  return planLibrary.items
    .filter((plan) => crewPlanSeason(plan) === season)
    .sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }));
}
function renderCrewSeasonOverview() {
  const list = $('crew-season-overview');
  list.replaceChildren();
  for (const plan of crewSeasonPlans()) {
    const card = document.createElement('section');
    card.className = 'panel';
    card.dataset.crewPlan = plan.id;
    card.innerHTML = `<div class="panel-title"><h2>ダイヤコード ${esc(plan.name)}</h2><strong class="crew-set-count" aria-live="polite"></strong><button type="button" data-crew-add>＋ セットを追加</button></div><div class="crew-set-groups"></div><div class="crew-overview-timeline"></div>`;
    list.append(card);
    renderCrewSetCard(card, plan);
  }
  if (!list.children.length)
    list.innerHTML = '<p class="panel">このシーズンにはダイヤコードがありません。</p>';
}
$('crew-sets-season').onchange = renderCrewSeasonOverview;
$('crew-season-overview').onclick = (event) => {
  const button = event.target.closest('button'),
    card = button?.closest('[data-crew-plan]');
  if (!card) return;
  const plan = planLibrary.items.find((item) => item.id === card.dataset.crewPlan);
  if (!plan) return;
  const groups = structuredClone(crewSetGroups(plan));
  if (button.hasAttribute('data-crew-add')) {
    const group = {
      id: 'crew-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      flights: [],
    };
    if (!saveCrewSetGroups(plan, [...groups, group])) return;
    activeCrewSets.set(plan.id, group.id);
  } else if (button.dataset.crewSelect) {
    activeCrewSets.set(plan.id, button.dataset.crewSelect);
  } else if (button.dataset.crewDelete) {
    if (
      !saveCrewSetGroups(
        plan,
        groups.filter((group) => group.id !== button.dataset.crewDelete)
      )
    )
      return;
  } else if (button.dataset.crewFlight) {
    const id = button.dataset.crewFlight;
    const group = groups.find((item) => item.id === activeCrewSets.get(plan.id));
    if (!group) {
      toast('先にこのダイヤの「＋ セットを追加」を押してください。');
      return;
    }
    const existing = groups.find((item) => item.flights.includes(id));
    if (existing && existing !== group) {
      toast('別のセットに割り当て済みです。そのセットから外してから選択してください。');
      return;
    }
    group.flights = existing
      ? group.flights.filter((flight) => flight !== id)
      : [...group.flights, id];
    if (!saveCrewSetGroups(plan, groups)) return;
  } else return;
  renderCrewSetCard(card, plan);
  if (button.dataset.crewFlight) {
    [...card.querySelectorAll('[data-crew-flight]')]
      .find((bar) => bar.dataset.crewFlight === button.dataset.crewFlight)
      ?.focus({ preventScroll: true });
  } else if (!button.isConnected) {
    (
      card.querySelector('[data-crew-select][aria-pressed="true"]') ||
      card.querySelector('[data-crew-add]')
    ).focus({ preventScroll: true });
  }
};
window.addEventListener('resize', () => {
  if (crewSetsPage.hidden) return;
  for (const card of $('crew-season-overview').querySelectorAll('[data-crew-plan]'))
    drawCrewSetLines(
      crewSetGroups({ id: card.dataset.crewPlan }),
      card.querySelector('.crew-overview-timeline')
    );
});

const settingsBeforeCrewSets = showSettingsPage;
showSettingsPage = function (show) {
  crewSetsPage.hidden = true;
  return settingsBeforeCrewSets(show);
};
crewSetsButton.onclick = () => {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  const select = $('crew-sets-season'),
    season = calendarSeason();
  select.innerHTML = $('aircraft-data-period').innerHTML;
  for (const option of [...select.options]) if (!/^[SW]/.test(option.value)) option.remove();
  select.value = season.key || season.kind + season.year;
  $('planner-content').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  crewSetsPage.hidden = false;
  renderCrewSeasonOverview();
  window.scrollTo({ top: 0 });
};
$('plan-list').addEventListener('click', (event) => {
  if (!crewSetsPage.hidden && event.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeCrewSets = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (!crewSetsPage.hidden) {
    showSettingsPage(false);
    return;
  }
  return createBeforeCrewSets();
};
