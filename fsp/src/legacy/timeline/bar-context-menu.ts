// @ts-nocheck
/**
 * 便バーの右クリックメニューを提供する。
 * バーごとのメモと、便名の既定値への登録もここから行う。
 */

let barMenuIds = [],
  barMenuDate = '',
  barMenuPlan = '',
  barMenuFlightId = '';
const barDefaultButton = document.createElement('button');
barDefaultButton.id = 'bar-menu-register';
barDefaultButton.textContent = '便名登録に追加';
barDefaultButton.setAttribute('role', 'menuitem');
$('bar-context-menu').prepend(barDefaultButton);
barDefaultButton.onclick = () => {
  const flight =
    date === barMenuDate && currentBarPlan() === barMenuPlan
      ? currentFlights().find((f) => f.id === barMenuFlightId)
      : null;
  closeBarMenu();
  if (flight) registerBarFlightDefault(flight);
};
function closeBarMenu() {
  $('bar-context-menu').hidden = true;
  barMenuIds = [];
}
$('timeline').oncontextmenu = (e) => {
  const bar = e.target.closest('[data-focus]');
  if (!bar) return;
  e.preventDefault();
  if (typeof closePlanMenu === 'function') closePlanMenu();
  ensureBarSelection();
  const id = bar.dataset.focus;
  if (!selectedBarIds.has(id)) selectedBarIds = new Set([id]);
  selectedBarId = id;
  barMenuFlightId = id;
  markSelectedBar();
  barMenuIds = [...selectedBarIds];
  barMenuDate = date;
  barMenuPlan = currentBarPlan();
  $('bar-menu-delete').textContent =
    barMenuIds.length > 1 ? `選択した${barMenuIds.length}便を削除` : 'この便を削除';
  barMemoButton.hidden = !!Toki.charterMode;
  const menu = $('bar-context-menu');
  menu.hidden = false;
  menu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - 210)) + 'px';
  menu.style.top =
    Math.max(8, Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8)) + 'px';
  (barMemoButton.hidden ? $('bar-menu-delete') : barMemoButton).focus({ preventScroll: true });
};
$('bar-menu-delete').onclick = () => {
  if (date !== barMenuDate || currentBarPlan() !== barMenuPlan) {
    closeBarMenu();
    return;
  }
  const ids = new Set(barMenuIds),
    old = currentFlights();
  closeBarMenu();
  try {
    state.flights = old.filter((f) => !ids.has(f.id));
    selectedBarIds.clear();
    selectedBarId = '';
    commit();
  } catch (err) {
    state.flights = old;
    render();
    toast(err.message);
  }
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#bar-context-menu')) closeBarMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeBarMenu();
});
document.addEventListener('scroll', closeBarMenu, true);
window.addEventListener('resize', closeBarMenu);

const barMemoButton = document.createElement('button');
barMemoButton.id = 'bar-menu-memo';
barMemoButton.type = 'button';
barMemoButton.textContent = 'メモ';
barMemoButton.setAttribute('role', 'menuitem');
$('bar-context-menu').prepend(barMemoButton);
const barMemoDialog = document.createElement('dialog');
barMemoDialog.className = 'create-plan-dialog';
barMemoDialog.innerHTML = `<h2 id="bar-memo-title"></h2><label>メモ<textarea id="bar-memo-text" rows="5" maxlength="500" style="width:100%;box-sizing:border-box"></textarea></label><div class="actions"><button type="button" id="bar-memo-close">閉じる</button><button type="button" id="bar-memo-save">保存</button></div>`;
barMemoDialog.setAttribute('aria-labelledby', 'bar-memo-title');
document.body.append(barMemoDialog);
let barMemoTarget = null;
barMemoButton.onclick = () => {
  const target = { day: barMenuDate, plan: barMenuPlan, id: barMenuFlightId };
  const flight =
    date === target.day && currentBarPlan() === target.plan && !Toki.charterMode
      ? currentFlights().find((f) => f.id === target.id && !f.charter)
      : null;
  closeBarMenu();
  if (!flight) return;
  barMemoTarget = target;
  $('bar-memo-title').textContent = flight.id + ' のメモ';
  $('bar-memo-text').value = typeof flight.memo === 'string' ? flight.memo : '';
  $('bar-memo-text').readOnly = isCurrentPlanLocked();
  $('bar-memo-save').hidden = isCurrentPlanLocked();
  barMemoDialog.showModal();
};
$('bar-memo-close').onclick = () => barMemoDialog.close();
$('bar-memo-save').onclick = () => {
  const target = barMemoTarget;
  if (
    !target ||
    Toki.charterMode ||
    isCurrentPlanLocked() ||
    date !== target.day ||
    currentBarPlan() !== target.plan
  )
    return;
  const flight = currentFlights().find((f) => f.id === target.id && !f.charter);
  if (!flight) return;
  const memo = $('bar-memo-text').value.trim();
  if ((flight.memo || '') !== memo) {
    if (memo) flight.memo = memo;
    else delete flight.memo;
    commit();
  }
  barMemoDialog.close();
};
