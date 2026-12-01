// @ts-nocheck
/**
 * 適用期間の編集欄を折りたためるようにする。
 * ダイヤの診断結果は、折りたたんでも表示し続ける。
 */

const periodPanel = document.querySelector('.period-panel');
const periodFold = document.createElement('details');
periodFold.id = 'period-range-fold';
const periodFoldSummary = document.createElement('summary');
periodFoldSummary.textContent = '適用期間';
periodFold.appendChild(periodFoldSummary);
try {
  periodFold.open = localStorage.getItem('toki-period-range-fold-open') !== 'false';
} catch (e) {
  periodFold.open = true;
}
periodPanel.insertBefore(periodFold, periodPanel.firstChild);
for (const selector of ['.primary-period-range', '#period-extra-ranges', '#period-add-range']) {
  const element = periodPanel.querySelector(selector);
  if (element) periodFold.appendChild(element);
}
periodFold.addEventListener('toggle', () => {
  try {
    localStorage.setItem('toki-period-range-fold-open', String(periodFold.open));
  } catch (e) {}
});

const periodDiagnostics = document.createElement('div');
periodDiagnostics.id = 'period-diagnostics';
periodPanel.insertAdjacentElement('afterend', periodDiagnostics);
for (const id of ['period-mode', 'issue-count', 'issues']) {
  const element = $(id);
  if (element) periodDiagnostics.appendChild(element);
}

// Give every application range the same row layout.
const periodRangeGrid = document.createElement('div');
periodRangeGrid.id = 'period-range-grid';
const primaryPeriodRow = periodPanel.querySelector('.primary-period-range');
primaryPeriodRow.before(periodRangeGrid);
periodRangeGrid.append(primaryPeriodRow, $('period-extra-ranges'));
const primaryPeriodControls = primaryPeriodRow.querySelector('.period-inline-controls');
const primaryWeekdayControls = document.createElement('span');
primaryWeekdayControls.className = 'range-weekday-controls';
primaryWeekdayControls.append(primaryPeriodControls.firstElementChild, $('period-weekdays'));
primaryPeriodRow.append(primaryWeekdayControls);
primaryPeriodControls.className = 'actions period-apply-actions';
$('period-add-range').insertAdjacentElement('afterend', primaryPeriodControls);

const periodEditFields = document.createElement('fieldset');
periodEditFields.id = 'period-edit-fields';
periodEditFields.setAttribute('aria-label', '適用期間の編集');
periodEditFields.style.cssText = 'border:0;padding:0;margin:0;min-width:0';
periodEditFields.disabled = isCurrentPlanLocked();
periodEditFields.append(periodRangeGrid, $('period-add-range'), primaryPeriodControls);
periodFold.append(periodEditFields);

const mainOperationCalendar = document.createElement('details');
mainOperationCalendar.id = 'main-operation-calendar';
mainOperationCalendar.className = 'panel';
const mainCalendarSummary = document.createElement('summary');
mainCalendarSummary.textContent = '運航カレンダー';
mainOperationCalendar.append(mainCalendarSummary);
const operationCalendar = document.querySelector('.sidebar-calendar');
operationCalendar.querySelector('h2').remove();
$('calendar-range').hidden = true;
mainOperationCalendar.append(operationCalendar);
periodPanel.before(mainOperationCalendar);
try {
  mainOperationCalendar.open = localStorage.getItem('toki-main-calendar-open-v1') === 'true';
} catch (error) {}
mainOperationCalendar.addEventListener('toggle', () => {
  try {
    localStorage.setItem('toki-main-calendar-open-v1', String(mainOperationCalendar.open));
  } catch (error) {}
});
