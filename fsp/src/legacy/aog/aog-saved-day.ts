// @ts-nocheck
/**
 * AOG保存済みの日に対する編集の適用を、共通期間ではなくその日だけに作用させる。
 */

const pendingBeforeSavedDay = hasPendingApplication;
hasPendingApplication = function () {
  if (!Toki.charterMode && state.aogSavedDays?.[date])
    return JSON.stringify(currentFlights()) !== JSON.stringify(state.days[date] || []);
  return pendingBeforeSavedDay();
};
const applyBeforeSavedDay = $('period-save').onclick;
$('period-save').onclick = () => {
  if (Toki.charterMode || !state.aogSavedDays?.[date]) return applyBeforeSavedDay();
  if (isCurrentPlanLocked()) {
    toast('ロックを解除してから適用してください。');
    return;
  }
  const before = structuredClone(state.days[date] || []);
  try {
    const flights = structuredClone(currentFlights());
    validate(state);
    state.days[date] = flights;
    save();
    render();
    refreshPeriods();
    renderSidebar();
    toast('当日のダイヤに適用しました。');
  } catch (error) {
    state.days[date] = before;
    render();
    toast(error.message);
  }
};
const revertBeforeSavedDay = $('period-revert').onclick;
$('period-revert').onclick = () => {
  if (Toki.charterMode || !state.aogSavedDays?.[date]) return revertBeforeSavedDay();
  if (isCurrentPlanLocked()) {
    toast('ロックを解除してから戻してください。');
    return;
  }
  activateAogDayView(state, date);
  state.flights = structuredClone(state.days[date] || []);
  state.aogDayDrafts[date] = state.flights;
  save();
  render();
  refreshPeriods();
  renderSidebar();
};
function refreshAogSavedViews(owner, day) {
  if (selectedPlan()?.id !== owner) openPlan(owner);
  date = day;
  Toki.dateViewUnset = false;
  charterModeDraft = null;
  editHistories.delete(owner);
  for (const key of charterHistories.keys())
    if (key.endsWith('|' + day)) charterHistories.delete(key);
  periodLoadedState = null;
  render();
  refreshPeriods();
  renderSidebar();
  renderCalendar();
  if (showingIntegrated) renderIntegratedSchedule();
  if (showingAog) {
    $('planner-content').hidden = true;
    document.querySelector('header.editing-header').hidden = true;
  }
}
