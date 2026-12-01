// @ts-nocheck
/**
 * 「定期便」ボタンに、設定ページやチャーターモードから通常画面へ戻る役割を追加する。
 */

const createPlanBeforePageSwitch = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (Toki.charterMode) {
    exitCharterMode();
    showSettingsPage(false);
    return;
  }
  if (showingSettings) {
    showSettingsPage(false);
    render();
    renderSidebar();
    return;
  }
  return createPlanBeforePageSwitch();
};
