// @ts-nocheck
/**
 * ダイヤコードの適用先を、日付単位で変更する。
 * コードのシーズン全体を再適用する必要はない。
 */

const dayCodeDialog = document.createElement('dialog');
dayCodeDialog.id = 'day-code-dialog';
dayCodeDialog.className = 'create-plan-dialog';
dayCodeDialog.innerHTML =
  '<h2>この日のダイヤコードを変更</h2><p id="day-code-description"></p><label for="day-code-choice">ダイヤコード</label><select id="day-code-choice"></select><p id="day-code-detail" class="muted"></p><p id="day-code-error" role="alert" style="color:#b42332" hidden></p><div class="actions"><button id="day-code-apply" type="button">この日だけ変更</button><button id="day-code-close" type="button">閉じる</button></div>';
document.body.appendChild(dayCodeDialog);
let dayCodeDay = '';
function describeDayCodeChoice() {
  const plan = planLibrary.items.find((item) => item.id === $('day-code-choice').value);
  const data = plan?.id === selectedPlan()?.id ? compactPlan(state) : plan?.data;
  $('day-code-detail').textContent = plan
    ? plan.name + ' ／ ' + (data?.flights || []).length + '便' + (plan.locked ? ' ／ ロック中' : '')
    : '';
  $('day-code-apply').disabled = !plan;
}
function openDayCodeChooser(day) {
  if (!validDate(day) || Toki.charterMode) return;
  const daily = integratedDaily(day);
  const plans = planLibrary.items
    .filter((plan) => {
      const season = plan.data?.season;
      return season && season.from <= day && day <= season.to;
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  dayCodeDay = day;
  $('day-code-description').textContent = day + ' ／ 現在 ' + (daily.code || '未設定');
  $('day-code-choice').innerHTML = plans
    .map((plan) => `<option value="${esc(plan.id)}">${esc(plan.name)}</option>`)
    .join('');
  $('day-code-choice').value = plans.some((plan) => plan.id === daily.planId)
    ? daily.planId
    : plans[0]?.id || '';
  $('day-code-error').hidden = true;
  if (pendingDayCode()) $('day-code-choice').value = pendingDayCode();
  describeDayCodeChoice();
  dayCodeDialog.showModal();
}
function checkDayCodePeriods(plan) {
  const expanded = expandDates(structuredClone(plan.data));
  try {
    return validate(expanded);
  } catch (error) {
    if (error.message !== '期間の対象日が正しくありません。') throw error;
    // Keep daily flight records intact; repair the date index on the transaction copy.
    const repaired = recoverPlanPeriods({ ...plan, data: expanded });
    const selected = repaired.periods.find((p) => p.dates.includes(plan.date));
    if (selected) repaired.editingPeriodId = selected.id;
    plan.data = compactPlan(repaired);
    return repaired;
  }
}
function applyDayCode(day, id) {
  if (!validDate(day) || !libraryWritable)
    throw Error('対象日または保存データを確認してください。');
  const target = planLibrary.items.find((plan) => plan.id === id),
    current = integratedDaily(day);
  if (!target) throw Error('ダイヤコードを選択してください。');
  assertUnlockedPlanDates([day], id);
  if (aogStore.days[day]?.published)
    throw Error('この日はAOG確定済みです。AOG画面で「検討中に戻す」を押してから変更してください。');
  const next = structuredClone(planLibrary),
    selected = selectedPlan();
  if (selected) next.items.find((plan) => plan.id === selected.id).data = compactPlan(state);
  for (const item of next.items) checkDayCodePeriods(item);
  const plan = next.items.find((item) => item.id === id),
    data = expandDates(structuredClone(plan.data)),
    season = data.season;
  if (!season || day < season.from || day > season.to)
    throw Error('同じシーズンのダイヤコードを選択してください。');
  const flights = structuredClone(data.flights || []);
  if (!flights.length) throw Error('このダイヤコードには便がありません。');
  const weekdays = [new Date(day).getUTCDay()];
  data.days[day] = flights;
  data.periods = (data.periods || [])
    .map((period) => ({ ...period, dates: period.dates.filter((value) => value !== day) }))
    .filter((period) => period.dates.length);
  const period = {
    id: 'Pday' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: plan.name,
    start: day,
    end: day,
    dates: [day],
    weekdays,
    ranges: [{ start: day, end: day, weekdays: [...weekdays] }],
    flights: structuredClone(flights),
    machines: structuredClone(data.machines),
    turn: data.turn,
    constraints: structuredClone(data.constraints || []),
  };
  const preceding = data.periods.find(
    (p) =>
      JSON.stringify(p.flights) === JSON.stringify(flights) &&
      p.ranges?.some((r) => Date.parse(day) - Date.parse(r.end) === 86400000)
  );
  let editingId = period.id;
  if (preceding) {
    const ranges = joinAdjacentSingleDays(
      [...preceding.ranges, ...period.ranges],
      preceding.weekdays
    );
    if (
      ranges.some(
        (r) => r.start < day && r.end === day && r.weekdays.includes(new Date(day).getUTCDay())
      )
    ) {
      preceding.ranges = ranges;
      preceding.dates.push(day);
      preceding.dates.sort();
      preceding.end = preceding.dates.at(-1);
      preceding.weekdays = [...new Set([...preceding.weekdays, new Date(day).getUTCDay()])];
      editingId = preceding.id;
    }
  }
  if (editingId === period.id) {
    const template =
      data.periods.find(
        (p) =>
          p.id === data.editingPeriodId && JSON.stringify(p.flights) === JSON.stringify(flights)
      ) || data.periods.find((p) => JSON.stringify(p.flights) === JSON.stringify(flights));
    if (template) {
      const ranges = template.ranges || [
        { start: template.start, end: template.end, weekdays: template.weekdays },
      ];
      template.ranges = joinAdjacentSingleDays([...ranges, ...period.ranges], template.weekdays);
      template.dates.push(day);
      template.dates.sort();
      template.start = template.dates[0];
      template.end = template.dates.at(-1);
      template.weekdays = [...new Set([...template.weekdays, ...weekdays])];
      editingId = template.id;
    } else data.periods.push(period);
  }
  data.editingPeriodId = editingId;
  if (data.aogDayDrafts) delete data.aogDayDrafts[day];
  if (data.aogSavedDays) delete data.aogSavedDays[day];
  plan.date = day;
  plan.data = compactPlan(data);
  let validated = checkDayCodePeriods(plan);
  plan.updated = new Date().toISOString();
  next.assignments = { ...next.assignments, [day]: id };
  next.activeId = id;
  if (typeof reconcileAppliedPeriods === 'function') {
    reconcileAppliedPeriods({
      items: next.items.filter(
        (item) =>
          item.id === id ||
          item.id === current.planId ||
          item.id === selected?.id ||
          item.id === planLibrary.assignments?.[day]
      ),
      assignments: next.assignments,
    });
    for (const item of next.items.filter((item) => item.id === current.planId && item.id !== id))
      checkDayCodePeriods(item);
    validated = checkDayCodePeriods(plan);
  }
  validateLibrary(next, false);
  const substitutions = structuredClone(aircraftSubstitutions);
  if (substitutions[id]) delete substitutions[id][day];
  aogStoreTransaction([
    [LIBRARY_KEY, next],
    ['toki-dec2026-v1', compactPlan(validated)],
    [AIRCRAFT_CHANGE_KEY, substitutions],
  ]);
  planLibrary = next;
  state = validated;
  aircraftSubstitutions = substitutions;
  date = day;
  Toki.dateViewUnset = false;
  activePeriodId = validated.editingPeriodId || editingId;
  periodLoadedState = null;
  dragUndo = null;
  editHistories.delete(id);
  pendingSeasonKind = season.kind;
  $('season-year').value = String(season.year);
  $('undo-drag').disabled = true;
  render();
  refreshPeriods();
  renderSidebar();
  renderCalendar();
  dayCodeDialog.close();
  toast(day + 'だけを「' + plan.name + '」に変更しました。');
  return true;
}
$('day-code-choice').onchange = describeDayCodeChoice;
$('day-code-close').onclick = () => dayCodeDialog.close();
const pendingDayCodes = new Map();
function dayCodeDraftKey() {
  return selectedPlan()?.id + '@' + date;
}
function pendingDayCode() {
  return !Toki.charterMode && pendingDayCodes.get(dayCodeDraftKey());
}
const pendingBeforeDayCode = hasPendingApplication;
hasPendingApplication = function () {
  return Boolean(pendingDayCode()) || pendingBeforeDayCode();
};
$('day-code-apply').onclick = () => {
  const id = $('day-code-choice').value;
  if (!planLibrary.items.some((plan) => plan.id === id) || dayCodeDay !== date) return;
  const day = date,
    owner = Toki.assignedPlanId?.(day) ?? integratedDaily(day).planId;
  try {
    assertUnlockedPlanDates([day], id);
  } catch (error) {
    $('day-code-error').textContent = error.message;
    $('day-code-error').hidden = false;
    return;
  }
  const previousKey = dayCodeDraftKey();
  if (selectedPlan()?.id !== id) openPlan(id);
  if (selectedPlan()?.id !== id) return;
  pendingDayCodes.delete(previousKey);
  date = day;
  Toki.dateViewUnset = false;
  if (id !== owner) pendingDayCodes.set(dayCodeDraftKey(), id);
  dayCodeDialog.close();
  selectDateBeforeRouting({ target: { value: day } });
  refreshPeriods();
  renderSidebar();
};
const saveBeforeDayCode = $('period-save').onclick;
$('period-save').onclick = function (event) {
  const id = pendingDayCode();
  if (!id) return saveBeforeDayCode.call(this, event);
  const key = dayCodeDraftKey();
  try {
    applyDayCode(date, id);
    pendingDayCodes.delete(key);
    refreshPeriods();
    renderSidebar();
  } catch (error) {
    toast('変更を適用できません：' + error.message);
  }
};
const revertBeforeDayCode = $('period-revert').onclick;
$('period-revert').onclick = function (event) {
  if (!pendingDayCode()) return revertBeforeDayCode.call(this, event);
  pendingDayCodes.delete(dayCodeDraftKey());
  selectAppliedDate(date);
  refreshPeriods();
  renderSidebar();
};
$('active-plan-name').onclick = () => openDayCodeChooser(date);
$('active-plan-name').onkeydown = (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openDayCodeChooser(date);
  }
};
const sidebarBeforeDayCode = renderSidebar;
renderSidebar = function () {
  sidebarBeforeDayCode();
  const badge = $('active-plan-name');
  const draft = planLibrary.items.find((plan) => plan.id === pendingDayCode());
  if (draft) {
    const code = badge.querySelector('.header-plan-code');
    code.textContent = draft.name;
    code.style.background = Toki.planColor(draft.name);
    $('period-revert').disabled = false;
  }
  badge.setAttribute('role', 'button');
  badge.tabIndex = Toki.charterMode ? -1 : 0;
  badge.title = Toki.charterMode ? '' : 'この日のダイヤコードを変更';
};
renderSidebar();
