// @ts-nocheck
/**
 * ダイヤコードのロック(編集禁止)の状態を管理し、ロック中の操作を制限する。
 */

let lockedSnapshot = null;
function isCurrentPlanLocked() {
  return !Toki.charterMode && !!selectedPlan()?.locked;
}
function renderPlanLock() {
  const plan = selectedPlan(),
    locked = !Toki.charterMode && !!plan?.locked,
    available = !!plan && !Toki.dateViewUnset && !Toki.charterMode;
  $('plan-lock-toggle').hidden = !available;
  $('plan-lock-toggle').disabled = !available;
  $('plan-lock-toggle').textContent = locked ? '🔒 ロック解除' : '🔓 ロック';
  $('plan-lock-toggle').setAttribute('aria-pressed', String(available && locked));
  if (!Toki.charterMode) updateHistoryButtons();
  $('active-plan-name').classList.toggle('locked-code', available && locked);
  $('planner-content').inert = false;
  const periodFields = $('period-edit-fields');
  if (periodFields) periodFields.disabled = locked;
  if (locked && lockedSnapshot?.id !== plan.id)
    lockedSnapshot = { id: plan.id, data: structuredClone(state) };
  else if (!locked) lockedSnapshot = null;
}
const renderBeforePlanLock = render;
render = function () {
  renderBeforePlanLock();
  renderPlanLock();
};
const sidebarBeforePlanLock = renderSidebar;
renderSidebar = function () {
  sidebarBeforePlanLock();
  renderPlanLock();
};
const commitBeforePlanLock = commit;
commit = function () {
  if (isCurrentPlanLocked()) {
    if (lockedSnapshot?.id === selectedPlan().id) state = structuredClone(lockedSnapshot.data);
    render();
    toast('ロック中です。編集するには上部のロックを解除してください。');
    return;
  }
  return commitBeforePlanLock();
};
$('plan-lock-toggle').onclick = () => {
  const plan = selectedPlan();
  if (!plan || Toki.dateViewUnset || Toki.charterMode) return;
  if (!plan.locked) capturePlan();
  const previous = !!plan.locked;
  plan.locked = !previous;
  if (!persistLibrary()) {
    plan.locked = previous;
    toast('ロック状態を保存できませんでした。');
    return;
  }
  render();
  renderSidebar();
  toast(plan.locked ? 'ダイヤをロックしました。' : 'ロックを解除しました。');
};
const deleteBeforePlanLock = deleteNamedPlan;
deleteNamedPlan = function (id) {
  if (planLibrary.items.find((p) => p.id === id)?.locked) {
    toast('ロック中のダイヤは削除できません。先にロックを解除してください。');
    return;
  }
  return deleteBeforePlanLock(id);
};
const renameBeforePlanLock = $('rename-plan-save').onclick;
$('rename-plan-save').onclick = () => {
  if (planLibrary.items.find((p) => p.id === renamingPlanId)?.locked) {
    toast('ロック中のダイヤコードは変更できません。');
    return;
  }
  renameBeforePlanLock();
};
renderPlanLock();

const restoreBeforePlanLock = restoreEdit;
restoreEdit = function (direction) {
  if (isCurrentPlanLocked()) {
    toast('ロック中のダイヤは変更できません。');
    return;
  }
  return restoreBeforePlanLock(direction);
};

// Guard mutations independently of browser inert support.
function blockLockedEdit() {
  if (!isCurrentPlanLocked()) return false;
  toast('ロック中です。編集するにはロックを解除してください。');
  return true;
}
for (const id of [
  'period-save',
  'period-revert',
  'period-add-range',
  'period-remove-first',
  'add',
  'reset',
  'auto',
  'accept-issues',
  'constraint-add',
]) {
  const el = $(id);
  if (!el) continue;
  const previous = el.onclick;
  if (previous)
    el.onclick = function (e) {
      if (blockLockedEdit()) return;
      return previous.call(this, e);
    };
}
for (const [id, events] of [
  ['flights', ['onchange', 'onclick']],
  ['timeline', ['onchange', 'ondragstart', 'ondragover', 'ondrop']],
  ['period-extra-ranges', ['onchange', 'onclick']],
  ['machines', ['onchange']],
  ['turn', ['onchange']],
  ['count', ['onchange']],
  ['constraint-rows', ['onchange', 'onclick']],
  ['bar-color-options', ['onclick']],
  ['bar-menu-delete', ['onclick']],
]) {
  const el = $(id);
  if (!el) continue;
  for (const event of events) {
    const previous = el[event];
    if (previous)
      el[event] = function (e) {
        if (
          !(id === 'flights' && event === 'onclick' && e.target.closest('[data-toggle-route]')) &&
          blockLockedEdit()
        ) {
          e?.preventDefault?.();
          render();
          return;
        }
        return previous.call(this, e);
      };
  }
}
const saveBeforeLockGuard = save;
save = function () {
  if (isCurrentPlanLocked() && lockedSnapshot?.id === selectedPlan().id) {
    state = structuredClone(lockedSnapshot.data);
    periodLoadedState = null;
  }
  return saveBeforeLockGuard();
};
const assignDatesBeforeLock = Toki.assignAppliedDates;
Toki.assignAppliedDates = function (dates) {
  if (blockLockedEdit()) return;
  return assignDatesBeforeLock?.(dates);
};
function isLockedViewingAction(event) {
  const target = event.target;
  if (
    target.closest(
      '#main-operation-calendar,#bar-menu-memo,.timeline-free-note,summary,[data-toggle-route],input[type="range"]'
    )
  )
    return true;
  if (target.closest('#bar-color-palette,#bar-context-menu')) return false;
  if (target.closest('#timeline')) {
    if (['dragstart', 'drop', 'dblclick'].includes(event.type)) return false;
    if (
      event.type === 'keydown' &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Backspace'].includes(event.key)
    )
      return false;
    if (target.closest('[data-focus]')) return true;
  }
  return !target.closest('button,input,select,textarea,[contenteditable="true"]');
}
for (const type of [
  'click',
  'dblclick',
  'pointerdown',
  'dragstart',
  'drop',
  'keydown',
  'input',
  'change',
])
  document.addEventListener(
    type,
    (e) => {
      if (
        !isCurrentPlanLocked() ||
        !e.target.closest(
          '#planner-content,#settings-page .settings-bottom,#bar-color-palette,#bar-context-menu'
        ) ||
        isLockedViewingAction(e)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true
  );

function assertUnlockedPlanDates(days, targetId = '') {
  const dates = new Set(days),
    conflicts = [];
  for (const plan of planLibrary.items) {
    if (!plan.locked) continue;
    const day = [...dates].find((day) => {
      const owner = Toki.assignedPlanId?.(day);
      return owner === undefined ? Toki.isPlanApplied(plan.data, day) : owner === plan.id;
    });
    if (plan.id === targetId || day)
      conflicts.push('「' + plan.name + '」' + (day ? '（' + day + '）' : ''));
  }
  if (conflicts.length)
    throw Error(
      'ロック中のダイヤ ' +
        conflicts.join('、') +
        ' は上書きできません。対象コードのロックを解除してください。'
    );
}

// Sidebar context actions toggle the target code without switching the open plan.
const contextPlanLockButton = document.createElement('button');
contextPlanLockButton.id = 'plan-menu-lock';
contextPlanLockButton.type = 'button';
contextPlanLockButton.setAttribute('role', 'menuitem');
$('plan-context-menu').append(contextPlanLockButton);
const showPlanMenuBeforeLock = showPlanMenu;
showPlanMenu = function (id, x, y) {
  const plan = planLibrary.items.find((p) => p.id === id);
  if (!plan) return;
  contextPlanLockButton.textContent = plan.locked ? '🔓 ロック解除' : '🔒 ロック';
  contextPlanLockButton.disabled = !libraryWritable;
  showPlanMenuBeforeLock(id, x, y);
  const menu = $('plan-context-menu');
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8)) + 'px';
};
contextPlanLockButton.onclick = () => {
  const plan = planLibrary.items.find((p) => p.id === contextPlanId);
  closePlanMenu();
  if (!plan) return;
  if (!libraryWritable) {
    toast('ロック状態を保存できません。');
    return;
  }
  const previous = !!plan.locked;
  if (plan.id === selectedPlan()?.id && !previous) capturePlan();
  plan.locked = !previous;
  if (!persistLibrary()) {
    plan.locked = previous;
    toast('ロック状態を保存できませんでした。');
    return;
  }
  render();
  renderSidebar();
  toast('「' + plan.name + '」のロックを' + (plan.locked ? '設定しました。' : '解除しました。'));
};
