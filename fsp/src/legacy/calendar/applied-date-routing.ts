// @ts-nocheck
/**
 * カレンダーの表示と日付を開く操作の両方で、同じ「適用済み日付」の記録を使う。
 */

function appliedPlansForDate(day) {
  const current = selectedPlan();
  return planLibrary.items.filter((plan) => {
    const data = plan.id === current?.id ? state : plan.data,
      season = data.season;
    const sameSeason = season ? day >= season.from && day <= season.to : plan.id === current?.id;
    const owner = Toki.assignedPlanId?.(day);
    return (
      sameSeason && (owner === undefined || owner === plan.id) && Toki.isPlanApplied(data, day)
    );
  });
}
const selectDateBeforeRouting = $('date').onchange;
function selectAppliedDate(day, preferredName) {
  if (!validDate(day)) {
    selectDateBeforeRouting({ target: { value: day } });
    return;
  }
  const matches = appliedPlansForDate(day),
    current = selectedPlan();
  const target =
    (preferredName && matches.find((p) => p.name === preferredName)) ||
    matches.find((p) => p.id === current?.id) ||
    matches[0];
  if (target && target.id !== current?.id) openPlan(target.id);
  Toki.dateViewUnset = !target;
  selectDateBeforeRouting({ target: { value: day } });
  renderSidebar();
  // Remember the viewed date without adding navigation to edit history.
  capturePlan();
  persistLibrary();
}
$('date').onchange = (e) => selectAppliedDate(e.target.value);
step = function (n) {
  const day = new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  if (validDate(day)) selectAppliedDate(day);
};
$('calendar-grid').onclick = (e) => {
  const button = e.target.closest('[data-calendar-date]');
  if (!button || button.disabled) return;
  const badge = e.target.closest('[data-calendar-plan-name]');
  selectAppliedDate(button.dataset.calendarDate, badge?.dataset.calendarPlanName);
};
