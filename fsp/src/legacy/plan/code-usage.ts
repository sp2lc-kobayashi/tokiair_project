// @ts-nocheck
/**
 * ダイヤコードの使用状況を表示する。
 * 適用済みの日付の持ち主とチャーター記録に基づき、現在の選択には左右されない。
 */

function regularCodeUsage(plan) {
  const data = plan.id === selectedPlan()?.id ? state : plan.data,
    days = new Set([...Object.keys(data.days || {}), ...Object.keys(data.aogSavedDays || {})]);
  let count = 0;
  for (const day of days) {
    if (!validDate(day) || !Toki.isPlanApplied(data, day)) continue;
    const owner = Toki.assignedPlanId?.(day);
    if (owner === plan.id) {
      count++;
      continue;
    }
    if (owner === undefined) {
      const first = planLibrary.items.find((p) =>
        Toki.isPlanApplied(p.id === selectedPlan()?.id ? state : p.data, day)
      );
      if (first?.id === plan.id) count++;
    }
  }
  return count;
}
function charterCodeUsage(group) {
  const records = appliedCharterRecords.filter((c) => c.charterGroupId === group.id);
  return { days: new Set(records.map((c) => c.day)).size, flights: records.length };
}
function markCodeUsage(card, days, flights) {
  const used = days > 0,
    status = used ? '適用中' : '未適用';
  card.classList.toggle('code-in-use', used);
  card.classList.toggle('code-unused', !used);
  card.dataset.codeUsage = used ? 'applied' : 'unapplied';
  card.querySelectorAll('.code-usage-dot').forEach((el) => el.remove());
  const dot = document.createElement('span');
  dot.className = 'code-usage-dot';
  dot.setAttribute('aria-hidden', 'true');
  card.appendChild(dot);
  const base = card.dataset.usageBaseTitle ?? card.title;
  card.dataset.usageBaseTitle = base;
  card.title =
    base +
    ' ／ ' +
    status +
    (used ? '：' + days + '日' + (flights === undefined ? '' : '・' + flights + '便') : '');
  card.setAttribute(
    'aria-label',
    (card.querySelector('strong')?.textContent || card.textContent).trim() +
      ' ／ ' +
      status +
      (used ? ' ' + days + '日' : '')
  );
}
function decorateCodeUsage() {
  for (const card of $('plan-list').querySelectorAll('[data-plan-id]')) {
    const plan = planLibrary.items.find((p) => p.id === card.dataset.planId);
    if (plan) markCodeUsage(card, regularCodeUsage(plan));
  }
  for (const card of $('charter-code-list').querySelectorAll('[data-charter-group]')) {
    const group = charterGroups.items.find((g) => g.id === card.dataset.charterGroup);
    if (group) {
      const usage = charterCodeUsage(group);
      markCodeUsage(card, usage.days, usage.flights);
    }
  }
}
const codeUsageLegend = document.createElement('div');
codeUsageLegend.id = 'code-usage-legend';
codeUsageLegend.innerHTML =
  '<span><i class="usage-legend-used"></i>適用中</span><span><i class="usage-legend-unused"></i>未適用</span>';
$('plan-list').insertAdjacentElement('beforebegin', codeUsageLegend);
const plansBeforeCodeUsage = renderPlanList;
renderPlanList = function () {
  plansBeforeCodeUsage();
  decorateCodeUsage();
};
const chartersBeforeCodeUsage = renderCharterCodes;
renderCharterCodes = function () {
  chartersBeforeCodeUsage();
  decorateCodeUsage();
};
decorateCodeUsage();
