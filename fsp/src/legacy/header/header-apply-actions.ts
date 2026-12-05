// @ts-nocheck
/**
 * 定期便とチャーターで共通の「適用」「元に戻す」操作を、ヘッダーに配置する。
 */

const headerApplyActions = document.createElement('div');
headerApplyActions.id = 'header-apply-actions';
headerApplyActions.className = 'actions';
$('charter-lock-toggle').insertAdjacentElement('afterend', headerApplyActions);
for (const id of ['period-save', 'period-revert', 'charter-apply', 'charter-revert-applied'])
  headerApplyActions.appendChild($(id));
const headerHistoryActions = $('edit-undo').closest('.edit-history-controls');
headerApplyActions.append(headerHistoryActions);
headerApplyActions.parentElement.append($('season-totals'));
$('date').parentElement.id = 'editing-date-navigation';
$('edit-undo').textContent = '↶ 戻る';
$('edit-redo').textContent = '↷ 進む';
$('period-revert').textContent = '適用済みダイヤに戻す';
function renderHeaderApplyActions() {
  const charter = !!Toki.charterMode;
  $('period-save').hidden = charter;
  $('period-revert').hidden = charter;
  $('charter-apply').hidden = !charter;
  $('charter-revert-applied').hidden = !charter;
}
const renderBeforeHeaderApply = render;
render = function () {
  renderBeforeHeaderApply();
  renderHeaderApplyActions();
};
const sidebarBeforeHeaderApply = renderSidebar;
renderSidebar = function () {
  sidebarBeforeHeaderApply();
  renderHeaderApplyActions();
};
renderHeaderApplyActions();
