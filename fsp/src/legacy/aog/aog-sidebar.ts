// @ts-nocheck
/**
 * サイドバーの保存済み日付の印を、AOGの下書きを除いて表示する。
 * 印は割り当て済みの定期ダイヤに従う。
 */

function savedAogSidebarDays() {
  const days = new Map();
  for (const plan of planLibrary.items) {
    const data = plan.id === selectedPlan()?.id ? state : plan.data;
    for (const [day, saved] of Object.entries(data.aogSavedDays || {})) {
      if (!saved) continue;
      const owner = Toki.assignedPlanId?.(day);
      if (owner !== undefined && owner !== plan.id) continue;
      days.set(day, { planId: plan.id, code: plan.name });
    }
  }
  return days;
}
function decorateAogSidebar() {
  const saved = savedAogSidebarDays();
  $('charter-code-list')
    .querySelectorAll('.plan-aog-badge,.calendar-aog-mark')
    .forEach((mark) => mark.remove());
  for (const cell of $('calendar-grid').querySelectorAll('[data-calendar-date]')) {
    cell.querySelectorAll('.calendar-aog-mark').forEach((mark) => mark.remove());
    cell.classList.remove('aog-saved-day');
    const baseTitle = cell.dataset.aogBaseTitle ?? cell.title,
      baseLabel = cell.dataset.aogBaseLabel ?? cell.getAttribute('aria-label') ?? baseTitle;
    cell.dataset.aogBaseTitle = baseTitle;
    cell.dataset.aogBaseLabel = baseLabel;
    const item = !cell.disabled && saved.get(cell.dataset.calendarDate),
      suffix = item ? ' ／ AOG保存済み（' + item.code + '）' : '';
    cell.title = baseTitle + suffix;
    cell.setAttribute('aria-label', baseLabel + suffix);
    if (!item) continue;
    cell.classList.add('aog-saved-day');
    let labels = cell.querySelector('.cal-applied-name');
    if (!labels) {
      labels = document.createElement('span');
      labels.className = 'cal-applied-name';
      cell.appendChild(labels);
    }
    const badge = document.createElement('span');
    badge.className = 'calendar-aog-mark';
    badge.textContent = 'AOG';
    badge.setAttribute('aria-label', 'AOG保存済み');
    cell.insertBefore(badge, labels);
  }
  for (const card of $('plan-list').querySelectorAll('[data-plan-id]')) {
    card.querySelectorAll('.plan-aog-badge').forEach((mark) => mark.remove());
    if (card.dataset.aogBaseTitle !== undefined) card.title = card.dataset.aogBaseTitle;
  }
}
const calendarBeforeAogSidebar = renderCalendar;
renderCalendar = function () {
  calendarBeforeAogSidebar();
  decorateAogSidebar();
};
Toki.refreshSeasonCalendar = renderCalendar;
const plansBeforeAogSidebar = renderPlanList;
renderPlanList = function () {
  plansBeforeAogSidebar();
  decorateAogSidebar();
};
decorateAogSidebar();
