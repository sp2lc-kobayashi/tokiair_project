// @ts-nocheck
/**
 * 適用期間(ダイヤを適用する日付の範囲)の行を結合・表示し、追加範囲を描画する。
 */

function joinAdjacentSingleDays(ranges, fallback) {
  const result = structuredClone(ranges || []);
  for (const range of result) {
    const start = Date.parse(range.start),
      end = Date.parse(range.end);
    if ((range.weekdays || fallback)?.length !== 7 || end < start || end - start >= 6 * 86400000)
      continue;
    range.weekdays = [];
    for (let time = start; time <= end; time += 86400000)
      range.weekdays.push(new Date(time).getUTCDay());
  }
  for (const single of [...result]) {
    if (single.start !== single.end) continue;
    const time = Date.parse(single.start + 'T00:00:00Z'),
      weekday = new Date(time).getUTCDay();
    if (!(single.weekdays || fallback).includes(weekday)) continue;
    const previous = result.find(
      (range) => range !== single && Date.parse(range.end + 'T00:00:00Z') === time - 86400000
    );
    if (!previous) continue;
    const days = previous.weekdays || fallback;
    // Adding a weekday must never activate another date inside the old range.
    if (!days.includes(weekday) && time - Date.parse(previous.start + 'T00:00:00Z') >= 7 * 86400000)
      continue;
    previous.end = single.end;
    previous.weekdays = [...new Set([...days, weekday])];
    result.splice(result.indexOf(single), 1);
  }
  return result.sort(
    (left, right) => left.start.localeCompare(right.start) || left.end.localeCompare(right.end)
  );
}
function appliedPeriodRows(period) {
  const ranges = period.ranges?.length
    ? period.ranges
    : [{ start: period.start, end: period.end, weekdays: period.weekdays }];
  const ownerId = Toki.assignedPlanId ? selectedPlan()?.id : undefined;
  const recorded = new Set(period.dates);
  const rows = ranges.map((range) => {
    const actual = new Set();
    for (let time = Date.parse(range.start); time <= Date.parse(range.end); time += 86400000) {
      const date = new Date(time),
        day = date.toISOString().slice(0, 10);
      const owner = Toki.assignedPlanId?.(day);
      if (
        recorded.has(day) &&
        (owner === undefined || owner === ownerId) &&
        (range.weekdays || period.weekdays).includes(date.getUTCDay())
      )
        actual.add(date.getUTCDay());
    }
    return { ...range, weekdays: [1, 2, 3, 4, 5, 6, 0].filter((day) => actual.has(day)) };
  });
  return joinAdjacentSingleDays(
    rows.filter((row) => row.weekdays.length),
    period.weekdays
  );
}
function hasPendingApplication() {
  const applied = state.periods.find((p) => p.id === activePeriodId) || state.periods[0];
  if (!applied) return currentFlights().length > 0;
  const ranges = [
    { start: $('period-start').value, end: $('period-end').value, weekdays: selectedWeekdays() },
    ...extraPeriodRanges,
  ];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const normalized = (rs, fallback) =>
    rs
      .map((r) => ({ start: r.start, end: r.end, weekdays: [...(r.weekdays || fallback)].sort() }))
      .sort(
        (a, b) =>
          a.start.localeCompare(b.start) ||
          a.end.localeCompare(b.end) ||
          a.weekdays.join().localeCompare(b.weekdays.join())
      );
  if (
    !same(
      normalized(ranges, selectedWeekdays()),
      normalized(appliedPeriodRows(applied), applied.weekdays)
    )
  )
    return true;
  const appliedFlights =
    applied.flights || state.days[applied.dates.includes(date) ? date : applied.dates[0]] || [];
  if (!same(currentFlights(), appliedFlights)) return true;
  if (applied.machines && !same(state.machines, applied.machines)) return true;
  if (applied.turn !== undefined && state.turn !== applied.turn) return true;
  if (!same(state.constraints || [], applied.constraints || [])) return true;
  if (!same(state.acceptedIssueKeys || [], applied.acceptedIssueKeys || [])) return true;
  return false;
}
// Period templates are materialized into daily records for timeline checks and exports.
let activePeriodId = '';
let extraPeriodRanges = [];
let periodWeekdaysCustomized = false;
function renderExtraRanges() {
  $('period-remove-first').disabled = extraPeriodRanges.length === 0;
  const lower = state.season?.from || START,
    upper = state.season?.to || END;
  $('period-extra-ranges').innerHTML = extraPeriodRanges
    .map(
      (r, i) =>
        `<div class="extra-period-range"><span>適用期間 ${i + 2}</span><input type="date" data-range-index="${i}" data-range-key="start" value="${esc(r.start)}" min="${lower}" max="${upper}" aria-label="追加期間の開始日"><span>〜</span><input type="date" data-range-index="${i}" data-range-key="end" value="${esc(r.end)}" min="${lower}" max="${upper}" aria-label="追加期間の終了日"><button data-remove-range="${i}">削除</button><span class="range-weekday-controls"><span>運航曜日</span>${[1, 2, 3, 4, 5, 6, 0].map((day) => `<label><input type="checkbox" data-range-index="${i}" data-range-weekday="${day}" ${(r.weekdays || selectedWeekdays()).includes(day) ? 'checked' : ''}>${'日月火水木金土'[day]}</label>`).join('')}</span></div>`
    )
    .join('');
}
function loadExtraRanges(period, draftRanges = []) {
  const rows = period ? appliedPeriodRows(period) : structuredClone(draftRanges);
  extraPeriodRanges = rows.slice(1);
  renderExtraRanges();
  return rows[0];
}

let automaticPeriodUpdate = false,
  periodLoadedState = null,
  periodDraftChanged = false;
state.periods = Array.isArray(state.periods) ? state.periods : [];
function periodDates(start, end, weekdays) {
  if (!validDate(start) || !validDate(end) || start > end)
    throw Error('期間は2026年4月1日〜2036年3月31日内で、開始日から終了日の順に指定してください。');
  if (state.season && (start < state.season.from || end > state.season.to))
    throw Error(
      '検討区間は ' +
        state.season.from +
        '〜' +
        state.season.to +
        ' のシーズン内で指定してください。'
    );
  if (!weekdays.length) throw Error('運航曜日を1つ以上選んでください。');
  return Object.keys(state.days)
    .filter(
      (d) =>
        d >= start && d <= end && weekdays.includes(new Date(d + 'T12:00:00+09:00').getUTCDay())
    )
    .sort();
}
function selectedWeekdays() {
  return [...$('period-weekdays').querySelectorAll('input:checked')].map((el) => Number(el.value));
}
function refreshPeriods() {
  // An unassigned day is only a view; never display another plan's saved ranges here.
  if (Toki.dateViewUnset && !Toki.charterMode) {
    const season = typeof calendarSeason === 'function' ? calendarSeason() : state.season;
    const start = season?.from || date,
      end = season?.to || date;
    periodLoadedState = null;
    extraPeriodRanges = [];
    renderExtraRanges();
    for (const [id, value] of [
      ['period-start', start],
      ['period-end', end],
    ]) {
      $(id).min = start;
      $(id).max = end;
      $(id).value = value;
      $(id).dataset.previousDate = value;
    }
    for (const input of $('period-weekdays').querySelectorAll('input')) input.checked = true;
    $('period-select').innerHTML = '<option value="">検討区間を選択</option>';
    $('period-mode').textContent = 'ダイヤ未設定';
    $('period-stop').disabled = true;
    $('period-save').disabled = true;
    $('period-save').classList.remove('application-pending');
    $('period-revert').disabled = true;
    return;
  }
  const lower = state.season?.from || START,
    upper = state.season?.to || END;
  for (const id of ['period-start', 'period-end']) {
    $(id).min = lower;
    $(id).max = upper;
  }
  if (periodLoadedState !== state) {
    periodWeekdaysCustomized = false;
    periodDraftChanged = false;
    periodLoadedState = state;
    activePeriodId = state.editingPeriodId || '';
    const chosen =
      state.periods.find((p) => p.id === activePeriodId) ||
      state.periods.find((p) => p.dates.includes(date));
    const first = loadExtraRanges(chosen, state.copiedPeriodRanges);
    if (chosen || first) {
      activePeriodId = chosen?.id || '';
      $('period-name').value = chosen?.name || state.season?.name || '検討ダイヤ';
      $('period-start').value = first?.start || chosen.start;
      $('period-end').value = first?.end || chosen.end;
      for (const input of $('period-weekdays').querySelectorAll('input'))
        input.checked = (first?.weekdays || chosen.weekdays).includes(Number(input.value));
    } else if (state.season) {
      $('period-name').value = state.season.name;
      $('period-start').value = state.season.from;
      $('period-end').value = state.season.to;
    } else {
      $('period-name').value = '検討ダイヤ';
      const first = date.slice(0, 7) + '-01',
        last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0))
          .toISOString()
          .slice(0, 10);
      $('period-start').value = first < START ? START : first;
      $('period-end').value = last > END ? END : last;
    }
  }
  $('period-select').innerHTML =
    '<option value="">検討区間を選択</option>' +
    state.periods
      .map(
        (p) =>
          `<option value="${esc(p.id)}" ${activePeriodId === p.id ? 'selected' : ''}>${esc(p.name)}（${p.start}〜${p.end}）</option>`
      )
      .join('');
  const p = state.periods.find((p) => p.id === activePeriodId);
  $('period-mode').textContent = p
    ? `検討区間：${p.start} 〜 ${p.end} ／ ${p.ranges?.length || 1}期間・${p.dates.length}日`
    : '検討区間を設定';
  $('period-stop').disabled = !p;
  $('period-save').textContent = '適用';
  const pending = hasPendingApplication();
  $('period-save').disabled = !pending;
  $('period-revert').disabled = !pending || !p;
  $('period-save').classList.toggle('application-pending', pending);
  for (const field of ['period-start', 'period-end'])
    $(field).dataset.previousDate = $(field).value;
  if (pending) $('period-mode').textContent = '未適用の変更あり';
}
function syncPeriod() {
  const p = state.periods.find((p) => p.id === activePeriodId);
  if (!p) return;
  const template = structuredClone(currentFlights());
  for (const d of p.dates) state.days[d] = structuredClone(template);
  p.flights = template;
}
const originalCommit = commit;
commit = function () {
  periodDraftChanged = true;
  originalCommit();
  refreshPeriods();
};
const originalDateChange = $('date').onchange;
$('date').onchange = (e) => {
  activePeriodId = '';
  dragUndo = null;
  $('undo-drag').disabled = true;
  originalDateChange(e);
  activePeriodId =
    state.periods.find((p) => p.dates.includes(date))?.id || state.editingPeriodId || '';
  state.editingPeriodId = activePeriodId;
  periodLoadedState = null;
  refreshPeriods();
};
const originalStep = step;
step = function (n) {
  activePeriodId = '';
  dragUndo = null;
  $('undo-drag').disabled = true;
  originalStep(n);
  activePeriodId =
    state.periods.find((p) => p.dates.includes(date))?.id || state.editingPeriodId || '';
  state.editingPeriodId = activePeriodId;
  periodLoadedState = null;
  refreshPeriods();
};
$('period-save').onclick = () => {
  try {
    const ranges = [
        {
          start: $('period-start').value,
          end: $('period-end').value,
          weekdays: selectedWeekdays(),
        },
        ...structuredClone(extraPeriodRanges).map((r) => ({
          ...r,
          weekdays: r.weekdays || selectedWeekdays(),
        })),
      ],
      weekdays = [...new Set(ranges.flatMap((r) => r.weekdays))].sort(),
      dates = [...new Set(ranges.flatMap((r) => periodDates(r.start, r.end, r.weekdays)))].sort(),
      start = ranges.map((r) => r.start).sort()[0],
      end = ranges
        .map((r) => r.end)
        .sort()
        .at(-1),
      name =
        (typeof selectedPlan === 'function' ? selectedPlan()?.name : '') ||
        state.season?.name ||
        '適用期間';
    for (let i = 0; i < ranges.length; i++) {
      const error = periodOverlap(ranges, i);
      if (error) throw Error(error);
    }
    if (!name || name.length > 60) throw Error('期間名を1〜60文字で入力してください。');
    if (!dates.length) throw Error('指定した期間内に対象曜日がありません。');
    if (typeof assertUnlockedPlanDates === 'function')
      assertUnlockedPlanDates(dates, selectedPlan()?.id);
    const overlap = state.periods.filter(
      (p) => p.id !== activePeriodId && p.dates.some((d) => dates.includes(d))
    );
    const template = structuredClone(currentFlights());
    for (const p of overlap) p.dates = p.dates.filter((d) => !dates.includes(d));
    state.periods = state.periods.filter((p) => p.dates.length);
    let p = state.periods.find((p) => p.id === activePeriodId) || state.periods[0];
    if (!p) {
      p = {
        id: 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name,
        start,
        end,
        ranges,
        weekdays,
        dates,
        flights: template,
      };
      state.periods.push(p);
    } else Object.assign(p, { name, start, end, ranges, weekdays, dates, flights: template });
    p.machines = structuredClone(state.machines);
    p.turn = state.turn;
    p.constraints = structuredClone(state.constraints || []);
    p.acceptedIssueKeys = structuredClone(state.acceptedIssueKeys || []);
    delete p.displacedDates;
    delete state.displacedPeriods;
    delete state.copiedPeriodRanges;
    state.periods = [p];
    for (const d of dates) state.days[d] = structuredClone(template);
    if (Toki.assignAppliedDates) Toki.assignAppliedDates(dates);
    activePeriodId = p.id;
    state.editingPeriodId = p.id;
    periodDraftChanged = false;
    Toki.dateViewUnset = false;
    if (!dates.includes(date)) date = dates[0];
    if (!automaticPeriodUpdate) {
      dragUndo = null;
      $('undo-drag').disabled = true;
      save();
      render();
      refreshPeriods();
    }
    if (!automaticPeriodUpdate) toast(`表示中のダイヤを${dates.length}日分に適用しました。`);
  } catch (err) {
    toast(err.message);
    if (automaticPeriodUpdate) throw err;
  }
};
$('period-select').onchange = (e) => {
  activePeriodId = e.target.value;
  state.editingPeriodId = activePeriodId;
  periodDraftChanged = false;
  const p = state.periods.find((p) => p.id === activePeriodId);
  if (p) {
    const first = loadExtraRanges(p);
    date = p.dates[0];
    $('period-name').value = p.name;
    $('period-start').value = first?.start || p.start;
    $('period-end').value = first?.end || p.end;
    for (const input of $('period-weekdays').querySelectorAll('input'))
      input.checked = (first?.weekdays || p.weekdays).includes(Number(input.value));
    render();
  }
  dragUndo = null;
  $('undo-drag').disabled = true;
  save();
  refreshPeriods();
};
$('period-stop').onclick = () => {
  activePeriodId = '';
  refreshPeriods();
  toast('期間編集を終了しました。以後の変更は表示日のみに反映されます。');
};
// Import replaces period metadata too; avoid accidentally applying a prior selection.
const originalImport = $('file').onchange;
$('file').onchange = async (e) => {
  activePeriodId = '';
  await originalImport(e);
  state.periods = Array.isArray(state.periods) ? state.periods : [];
  refreshPeriods();
};
refreshPeriods();

function periodOverlap(ranges, index, previous) {
  const row = ranges[index];
  const includes = (range, day, weekday) =>
    range && range.start <= day && day <= range.end && range.weekdays.includes(weekday);
  for (const day of Object.keys(state.days)) {
    if (day < row.start || day > row.end) continue;
    const weekday = new Date(day).getUTCDay();
    if (!includes(row, day, weekday) || includes(previous, day, weekday)) continue;
    const other = ranges.findIndex((range, i) => i !== index && includes(range, day, weekday));
    if (other >= 0)
      return day + ' は適用期間 ' + (index + 1) + ' と ' + (other + 1) + ' で重複しています。';
  }
  return '';
}
function periodFormRows() {
  return [
    { start: $('period-start').value, end: $('period-end').value, weekdays: selectedWeekdays() },
    ...extraPeriodRanges,
  ];
}
function addedRangeWeekdays(key, previous, value, start, end) {
  if (!validDate(value)) return [];
  const chosen = Date.parse(value),
    prior = Date.parse(previous),
    step = 86400000;
  let from = chosen,
    to = chosen;
  if (key === 'end' && chosen > prior) from = Math.max(prior + step, Date.parse(start));
  if (key === 'start' && chosen < prior) to = Math.min(prior - step, Date.parse(end));
  const days = new Set([new Date(chosen).getUTCDay()]);
  for (let time = from; time <= to && days.size < 7; time += step)
    days.add(new Date(time).getUTCDay());
  return [...days];
}
// A date edit can temporarily overlap another row while its other endpoint is being edited.
// Keep existing weekdays, but avoid automatically adding weekdays that create a new overlap.
function addNonOverlappingRangeWeekdays(ranges, index, weekdays) {
  const row = ranges[index];
  const added = [];
  for (const weekday of weekdays) {
    if (row.weekdays.includes(weekday)) continue;
    const candidate = { ...row, weekdays: [...row.weekdays, weekday] };
    const next = ranges.map((range, i) => (i === index ? candidate : range));
    if (!periodOverlap(next, index, row)) {
      row.weekdays = candidate.weekdays;
      added.push(weekday);
    }
  }
  return added;
}
for (const id of ['period-name', 'period-start', 'period-end'])
  $(id).onchange = () => {
    if (id !== 'period-name' && validDate($(id).value)) {
      const weekdays = addedRangeWeekdays(
        id.slice(7),
        $(id).dataset.previousDate,
        $(id).value,
        $('period-start').value,
        $('period-end').value
      );
      const added = addNonOverlappingRangeWeekdays(periodFormRows(), 0, weekdays);
      for (const weekday of added)
        $('period-weekdays').querySelector('input[value="' + weekday + '"]').checked = true;
    }
    periodDraftChanged = true;
    refreshPeriods();
  };
$('period-weekdays').onchange = (e) => {
  if (e?.target?.checked) {
    const rows = periodFormRows(),
      before = {
        ...rows[0],
        weekdays: rows[0].weekdays.filter((day) => day !== Number(e.target.value)),
      };
    const error = periodOverlap(rows, 0, before);
    if (error) {
      e.target.checked = false;
      toast(error);
      return;
    }
  }
  periodWeekdaysCustomized = true;
  periodDraftChanged = true;
  refreshPeriods();
};

$('period-new').onclick = () => {
  const previous = state.periods.find((p) => p.id === activePeriodId),
    season = state.season;
  const lower = season?.from || START,
    upper = season?.to || END;
  const candidate = previous
    ? new Date(Date.parse(previous.end + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)
    : lower;
  const start = candidate <= upper ? candidate : lower;
  activePeriodId = '';
  state.editingPeriodId = '';
  periodDraftChanged = true;
  loadExtraRanges(null);
  $('period-name').value = '検討区間 ' + (state.periods.length + 1);
  $('period-start').value = start;
  $('period-end').value = upper;
  refreshPeriods();
  $('period-start').focus();
};

$('period-add-range').onclick = () => {
  const previous = extraPeriodRanges.at(-1) || { end: $('period-end').value },
    upper = state.season?.to || END;
  const next = new Date(Date.parse(previous.end + 'T00:00:00Z') + 86400000);
  const start =
    Number.isFinite(next.getTime()) && next.toISOString().slice(0, 10) <= upper
      ? next.toISOString().slice(0, 10)
      : $('period-start').value;
  extraPeriodRanges.push({
    start,
    end: upper,
    weekdays: [...(extraPeriodRanges.at(-1)?.weekdays || selectedWeekdays())],
  });
  periodDraftChanged = true;
  renderExtraRanges();
  refreshPeriods();
};
$('period-extra-ranges').onchange = (e) => {
  const i = Number(e.target.dataset.rangeIndex),
    key = e.target.dataset.rangeKey;
  if (!extraPeriodRanges[i]) return;
  const before = structuredClone(extraPeriodRanges[i]);
  if (e.target.hasAttribute('data-range-weekday')) {
    const day = Number(e.target.dataset.rangeWeekday),
      days = new Set(extraPeriodRanges[i].weekdays || selectedWeekdays());
    if (e.target.checked) days.add(day);
    else days.delete(day);
    extraPeriodRanges[i].weekdays = [...days].sort();
  } else if (['start', 'end'].includes(key)) {
    const row = extraPeriodRanges[i],
      day = e.target.value,
      previous = row[key];
    row[key] = day;
    if (validDate(day)) {
      const weekdays = addedRangeWeekdays(key, previous, day, row.start, row.end);
      row.weekdays ||= selectedWeekdays();
      const added = addNonOverlappingRangeWeekdays(periodFormRows(), i + 1, weekdays);
      for (const weekday of added)
        e.target
          .closest('.extra-period-range')
          .querySelector('[data-range-weekday="' + weekday + '"]').checked = true;
    }
  }
  const error = e.target.hasAttribute('data-range-weekday')
    ? periodOverlap(periodFormRows(), i + 1, before)
    : '';
  if (error) {
    extraPeriodRanges[i] = before;
    renderExtraRanges();
    toast(error);
    return;
  }
  periodDraftChanged = true;
  refreshPeriods();
};
$('period-extra-ranges').onclick = (e) => {
  const button = e.target.closest('[data-remove-range]');
  if (button) {
    extraPeriodRanges.splice(Number(button.dataset.removeRange), 1);
    periodDraftChanged = true;
    renderExtraRanges();
    refreshPeriods();
  }
};

$('period-remove-first').onclick = () => {
  if (!extraPeriodRanges.length) return;
  const first = extraPeriodRanges.shift();
  $('period-start').value = first.start;
  $('period-end').value = first.end;
  for (const input of $('period-weekdays').querySelectorAll('input'))
    input.checked = (first.weekdays || selectedWeekdays()).includes(Number(input.value));
  periodDraftChanged = true;
  renderExtraRanges();
  refreshPeriods();
};

$('period-revert').onclick = () => {
  const applied = state.periods.find((p) => p.id === activePeriodId) || state.periods[0];
  if (!applied) return;
  state.flights = structuredClone(applied.flights || state.days[applied.dates[0]] || []);
  if (applied.machines) state.machines = structuredClone(applied.machines);
  if (applied.turn !== undefined) state.turn = applied.turn;
  state.constraints = structuredClone(applied.constraints || []);
  state.acceptedIssueKeys = structuredClone(applied.acceptedIssueKeys || []);
  activePeriodId = applied.id;
  state.editingPeriodId = applied.id;
  periodLoadedState = null;
  periodDraftChanged = false;
  Toki.dateViewUnset = false;
  dragUndo = null;
  $('undo-drag').disabled = true;
  refreshPeriods();
  save();
  render();
  refreshPeriods();
  toast('最後に適用した内容に戻しました。');
};
