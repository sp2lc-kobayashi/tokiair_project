// @ts-nocheck
/**
 * ダイヤコードの新規作成メニューと、別のコードから派生して作成するダイアログを提供する。
 */

let contextPlanId = '';
const derivePlanButton = document.createElement('button');
derivePlanButton.id = 'derive-plan';
derivePlanButton.type = 'button';
derivePlanButton.textContent = '新規作成';
$('active-plan-name').insertAdjacentElement('afterend', derivePlanButton);
const newScheduleMenu = document.createElement('dialog');
newScheduleMenu.className = 'create-plan-dialog';
newScheduleMenu.id = 'new-schedule-menu';
newScheduleMenu.innerHTML =
  '<div class="panel-title"><h2>ダイヤの新規作成</h2><button type="button" data-close-create-menu aria-label="閉じる" title="閉じる">×</button></div><div class="actions" style="flex-wrap:nowrap;justify-content:flex-start;white-space:nowrap;overflow-x:auto;padding:4px"><button type="button" data-create-mode="blank">空のダイヤ</button><button type="button" data-create-mode="copy">表示中をコピー</button><button type="button" data-create-mode="excel">Excel</button><button type="button" data-create-mode="palette">パレット</button><button type="button" data-create-mode="pattern">ダイヤコード</button></div>';
newScheduleMenu.setAttribute('aria-label', 'ダイヤの新規作成');
document.body.appendChild(newScheduleMenu);
derivePlanButton.onclick = () => {
  newScheduleMenu.querySelector('[data-create-mode="copy"]').disabled = !selectedPlan();
  newScheduleMenu.showModal();
};
newScheduleMenu.onclick = (event) => {
  if (event.target.closest('[data-close-create-menu]')) {
    newScheduleMenu.close();
    return;
  }
  const mode = event.target.dataset.createMode;
  if (!mode) return;
  newScheduleMenu.close();
  if (mode === 'excel') openExcelScheduleImport();
  else openDerivedPlan(mode);
};
const derivePlanDialog = document.createElement('dialog');
derivePlanDialog.id = 'derive-plan-dialog';
derivePlanDialog.className = 'create-plan-dialog';
derivePlanDialog.innerHTML =
  '<h2>ダイヤの新規作成</h2><p id="derive-plan-source"></p><div id="derive-palette-field" hidden><label for="derive-palette">コピー元のパレット</label><select id="derive-palette"></select></div><label for="derive-plan-season">作成先の年度・シーズン</label><select id="derive-plan-season"></select><label for="derive-plan-code">新しいダイヤコード</label><input id="derive-plan-code" maxlength="4" placeholder="A1" style="text-transform:uppercase"><p>作成先で適用期間・曜日を設定し、「適用」を押すと反映されます。</p><p id="derive-plan-error" role="alert" style="color:#b91c1c"></p><div class="actions"><button id="derive-plan-confirm" type="button">作成して編集</button><button id="derive-plan-cancel" type="button">閉じる</button></div>';
document.body.appendChild(derivePlanDialog);
let derivePlanSourceId = '',
  derivePlanMode = 'copy';
function derivedDestinationSeason() {
  const match = /^([SW])(20\d{2})$/.exec($('derive-plan-season').value);
  if (!match) throw Error('作成先の年度・シーズンを選択してください。');
  const season = seasonRange(Number(match[2]), match[1]);
  if (!season.available) throw Error('作成先の期間を選択できません。');
  return season;
}
function suggestDerivedCode() {
  const sourceName =
    derivePlanMode === 'copy'
      ? selectedPlan()?.name
      : derivePlanMode === 'pattern'
        ? selectedDerivedPatternSource()?.plan.name
        : null;
  const season = derivedDestinationSeason(),
    used = usedSeasonLetters(season.key);
  const letter = /^[A-Z]/.exec(sourceName || 'A')?.[0] || 'A';
  let number = 1;
  while (number <= 999 && used.has(letter + number)) number++;
  $('derive-plan-code').value = !used.has(sourceName || letter)
    ? sourceName || letter
    : number <= 999
      ? letter + number
      : '';
  $('derive-plan-error').textContent = '';
}
$('derive-plan-season').onchange = suggestDerivedCode;
function openDerivedPlan(mode) {
  const source = selectedPlan();
  if (Toki.charterMode || (mode === 'copy' && !source)) return;
  derivePlanMode = mode;
  derivePlanSourceId = source?.id || '';
  $('derive-palette-field').hidden = mode !== 'palette';
  if (typeof renderDerivedPatternSources === 'function') renderDerivedPatternSources(mode);
  if (mode === 'palette')
    $('derive-palette').replaceChildren(
      ...paletteLibrary.items.map((p) => new Option(p.name, p.id))
    );
  const seasons = Array.from({ length: 11 }, (_, i) => 2026 + i)
    .flatMap((year) => ['S', 'W'].map((kind) => seasonRange(year, kind)))
    .filter((season) => season.available);
  $('derive-plan-season').innerHTML = seasons
    .map(
      (season) =>
        `<option value="${season.key}">${season.name}（${season.kind}${String(season.year).slice(-2)}）</option>`
    )
    .join('');
  const sourceKey = source?.seasonKey || state.season?.key || '';
  $('derive-plan-season').value = seasons.some((season) => season.key === sourceKey)
    ? sourceKey
    : chosenEventSeason()?.key || seasons[0].key;
  suggestDerivedCode();
  $('derive-plan-source').textContent =
    mode === 'copy'
      ? source.name +
        ' ／ ' +
        date +
        ' のダイヤと適用期間をコピーします。別のシーズンには、シーズン開始日を基準に日付を移します。'
      : mode === 'palette'
        ? 'パレットの便と機材設定をコピーします。'
        : mode === 'pattern'
          ? '別パターンのダイヤコードから便・機材・適用期間をコピーします。'
          : '便を入れていないダイヤコードを作成します。';
  derivePlanDialog.showModal();
  $('derive-plan-code').focus();
}
function copyDisplayedPeriodRanges(destination) {
  const sourceSeason = state.season?.from ? state.season : calendarSeason();
  const offset = Date.parse(destination.from) - Date.parse(sourceSeason.from);
  const shift = (day) => new Date(Date.parse(day) + offset).toISOString().slice(0, 10);
  return periodFormRows().flatMap((range) => {
    if (!validDate(range.start) || !validDate(range.end) || range.start > range.end) return [];
    const start = shift(range.start),
      end = shift(range.end);
    if (end < destination.from || start > destination.to) return [];
    return [
      {
        start: start < destination.from ? destination.from : start,
        end: end > destination.to ? destination.to : end,
        weekdays: [...range.weekdays],
      },
    ];
  });
}
function createDerivedPlan(name) {
  const source = selectedPlan();
  if (
    Toki.charterMode ||
    (derivePlanMode === 'copy' && (!source || source.id !== derivePlanSourceId))
  )
    throw Error('コピー元のダイヤを選び直してください。');
  if (!libraryWritable) throw Error('ダイヤ一覧を保存できません。');
  name = name.trim().toUpperCase();
  if (!/^[A-Z][0-9]{0,3}$/.test(name))
    throw Error('A1、A2のように英字1文字と数字3桁以内で入力してください。');
  if (planLibrary.items.length >= 100) throw Error('ダイヤは最大100件です。');
  const destination = derivedDestinationSeason(),
    seasonKey = destination.key;
  if (
    planLibrary.items.some(
      (plan) => (plan.seasonKey || plan.data?.season?.key || '') === seasonKey && plan.name === name
    )
  )
    throw Error('このシーズンでは「' + name + '」は使用済みです。');
  const patternSource = derivePlanMode === 'pattern' ? selectedDerivedPatternSource() : null;
  if (derivePlanMode === 'pattern' && !patternSource)
    throw Error('コピー元のパターンとダイヤコードを選択してください。');
  const data =
    derivePlanMode === 'copy'
      ? compactPlan(state)
      : patternSource
        ? structuredClone(patternSource.plan.data)
        : fresh();
  data.flights =
    derivePlanMode === 'copy'
      ? structuredClone(
          currentFlights().filter((flight) => !flight.charter && !flight.readOnlyCharter)
        )
      : patternSource
        ? derivedPatternFlights(patternSource.plan.data)
        : [];
  if (derivePlanMode === 'palette') {
    const palette = paletteLibrary.items.find((p) => p.id === $('derive-palette').value);
    if (!palette) throw Error('コピー元のパレットを選択してください。');
    data.flights = structuredClone(palette.flights);
    data.machines = structuredClone(palette.machines);
    for (const machine of data.machines) if (!machine.end) delete machine.end;
    data.turn = palette.turn;
    data.constraints = structuredClone(palette.constraints || []);
  }
  delete data.copiedPeriodRanges;
  if (derivePlanMode === 'copy' && !Toki.dateViewUnset) {
    const ranges = copyDisplayedPeriodRanges(destination);
    if (ranges.length) data.copiedPeriodRanges = ranges;
  }
  if (patternSource) {
    const ranges = derivedPatternRanges(patternSource.plan.data, destination);
    if (ranges.length) data.copiedPeriodRanges = ranges;
  }
  data.days = {};
  data.periods = [];
  data.season = structuredClone(destination);
  delete data.displacedPeriods;
  delete data.editingPeriodId;
  delete data.officialSource;
  for (const key of ['aogViewingDay', 'aogTemplateFlights', 'aogDayDrafts', 'aogSavedDays'])
    delete data[key];
  if (derivePlanMode === 'palette') validate(data);
  const destinationDate =
    date >= destination.from && date <= destination.to ? date : destination.from;
  const copy = {
    id: planId(),
    name,
    seasonKey,
    date: destinationDate,
    updated: new Date().toISOString(),
    data,
  };
  capturePlan();
  planLibrary.items.push(copy);
  if (!persistLibrary()) {
    planLibrary.items = planLibrary.items.filter((plan) => plan.id !== copy.id);
    throw Error('新しいダイヤを保存できませんでした。');
  }
  $('season-year').value = String(destination.year);
  pendingSeasonKind = destination.kind;
  openPlan(copy.id);
  useSeasonRange(destination);
  derivePlanDialog.close();
  toast(destination.name + 'に「' + name + '」を未適用で作成しました。');
  return copy.id;
}
$('derive-plan-confirm').onclick = () => {
  try {
    createDerivedPlan($('derive-plan-code').value);
  } catch (error) {
    $('derive-plan-error').textContent = error.message;
  }
};
$('derive-plan-cancel').onclick = () => derivePlanDialog.close();
$('derive-plan-code').onkeydown = (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    $('derive-plan-confirm').onclick();
  }
};
const renderBeforeDerivedPlan = render;
render = function () {
  renderBeforeDerivedPlan();
  derivePlanButton.hidden = !!Toki.charterMode;
};
function closePlanMenu() {
  $('plan-context-menu').hidden = true;
  contextPlanId = '';
}
function showPlanMenu(id, x, y) {
  if (!planLibrary.items.some((p) => p.id === id)) return;
  contextPlanId = id;
  const menu = $('plan-context-menu');
  menu.hidden = false;
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - 210)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - 130)) + 'px';
  $('plan-menu-copy').focus({ preventScroll: true });
}
function copyNamedPlan(id) {
  if (planLibrary.items.length >= 100) {
    toast('ダイヤは最大100件です。');
    return;
  }
  capturePlan();
  const source = planLibrary.items.find((p) => p.id === id);
  if (!source) return;
  const seasonKey = source.seasonKey || source.data?.season?.key || '';
  const used = new Set(
    planLibrary.items
      .filter((p) => (p.seasonKey || p.data?.season?.key || '') === seasonKey)
      .map((p) => p.name)
  );
  const match = source.name.match(/^([A-Z])([0-9]{0,3})$/),
    base = match ? match[1] : 'A';
  let n = match && match[2] ? Number(match[2]) + 1 : 1;
  while (n <= 999 && used.has(base + n)) n++;
  if (n > 999) {
    toast('この英字のコピー用番号はすべて使用済みです。');
    return;
  }
  const name = base + n;
  const copy = {
    id: planId(),
    name,
    seasonKey,
    date: source.date,
    updated: new Date().toISOString(),
    data: structuredClone(source.data),
  };
  planLibrary.items.push(copy);
  openPlan(copy.id);
  toast(
    librarySaved
      ? '「' + name + '」を作成しました。'
      : 'コピーは作成しましたが、自動保存に失敗しました。ファイルにも保存してください。'
  );
}
const deletePlanDialog = document.createElement('dialog');
deletePlanDialog.innerHTML =
  '<h2>ダイヤコードを削除</h2><p id="delete-plan-message"></p><p>このコードの便・適用期間・機材設定を削除します。</p><p id="delete-plan-error" role="alert" style="color:#b91c1c"></p><div class="actions"><button id="delete-plan-confirm" type="button">削除する</button><button id="delete-plan-cancel" type="button">キャンセル</button></div>';
document.body.appendChild(deletePlanDialog);
let deletingPlanId = '';
$('delete-plan-cancel').onclick = () => deletePlanDialog.close();
$('delete-plan-confirm').onclick = () => {
  try {
    if (performNamedPlanDeletion(deletingPlanId)) deletePlanDialog.close();
  } catch (error) {
    $('delete-plan-error').textContent = error.message;
  }
};
function deleteNamedPlan(id) {
  const target = planLibrary.items.find((p) => p.id === id);
  if (!target) return;
  deletingPlanId = id;
  $('delete-plan-message').textContent = '「' + target.name + '」を削除しますか？';
  $('delete-plan-error').textContent = '';
  deletePlanDialog.showModal();
}
function performNamedPlanDeletion(id) {
  const target = planLibrary.items.find((p) => p.id === id);
  if (!target) return;
  if (target.locked) throw Error('ロックを解除してから削除してください。');
  capturePlan();
  const before = [...planLibrary.items],
    beforeId = planLibrary.activeId,
    beforeAssignments = structuredClone(planLibrary.assignments || {}),
    beforeDeleted = planLibrary.deletedPlanIds;
  planLibrary.deletedPlanIds = [...new Set([...(planLibrary.deletedPlanIds || []), id])];
  planLibrary.items = planLibrary.items.filter((p) => p.id !== id);
  planLibrary.assignments = Object.fromEntries(
    Object.entries(beforeAssignments).filter(([, owner]) => owner !== id)
  );
  const removedActive = beforeId === id;
  if (removedActive) planLibrary.activeId = '';
  if (!persistLibrary()) {
    planLibrary.items = before;
    planLibrary.activeId = beforeId;
    planLibrary.assignments = beforeAssignments;
    if (beforeDeleted === undefined) delete planLibrary.deletedPlanIds;
    else planLibrary.deletedPlanIds = beforeDeleted;
    renderSidebar();
    throw Error('削除できませんでした。' + (libraryError || '保存状態を確認してください。'));
  }
  if (removedActive) {
    const deletedSeason = target.data.season;
    state = fresh();
    for (const d of Object.keys(state.days)) state.days[d] = [];
    state.flights = [];
    state.periods = [];
    state.machines = structuredClone(target.data.machines);
    if (deletedSeason) state.season = structuredClone(deletedSeason);
    Toki.dateViewUnset = true;
    periodLoadedState = null;
    periodDraftChanged = false;
    extraPeriodRanges = [];
    renderExtraRanges();
    if (!validDate(date) || (state.season && (date < state.season.from || date > state.season.to)))
      date = state.season?.from || START;
    activePeriodId = '';
    dragUndo = null;
    $('undo-drag').disabled = true;
    // Update legacy storage as well, so a removed plan cannot reappear as a draft.
    saveBeforeLibrary();
  }
  editHistories.delete(id);
  for (const [key, owner] of pendingDayCodes)
    if (owner === id || key.startsWith(id + '|')) pendingDayCodes.delete(key);
  render();
  refreshPeriods();
  renderSidebar();
  toast('「' + target.name + '」を削除しました。');
  return true;
}
$('plan-list').oncontextmenu = (e) => {
  const button = e.target.closest('[data-plan-id]');
  if (!button) return;
  e.preventDefault();
  showPlanMenu(button.dataset.planId, e.clientX, e.clientY);
};
$('plan-list').onkeydown = (e) => {
  if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
  const button = e.target.closest('[data-plan-id]');
  if (!button) return;
  e.preventDefault();
  const r = button.getBoundingClientRect();
  showPlanMenu(button.dataset.planId, r.right, r.top);
};
$('plan-menu-copy').onclick = () => {
  const id = contextPlanId;
  closePlanMenu();
  copyNamedPlan(id);
};
$('plan-menu-delete').onclick = () => {
  const id = contextPlanId;
  closePlanMenu();
  deleteNamedPlan(id);
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#plan-context-menu')) closePlanMenu();
});
document.addEventListener('keydown', (e) => {
  if ($('plan-context-menu').hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    const id = contextPlanId;
    closePlanMenu();
    $('plan-list').querySelector(`[data-plan-id="${id}"]`)?.focus();
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const buttons = [...$('plan-context-menu').querySelectorAll('button:not(:disabled)')].filter(
        (b) => !b.hidden
      ),
      index = buttons.indexOf(document.activeElement),
      step = e.key === 'ArrowDown' ? 1 : -1;
    buttons[(index + step + buttons.length) % buttons.length]?.focus({ preventScroll: true });
  }
});
window.addEventListener('resize', closePlanMenu);
// Outside clicks and Escape close the fixed menu; delayed scroll events must not dismiss it.

let renamingPlanId = '';
$('plan-menu-rename').onclick = () => {
  const plan = planLibrary.items.find((p) => p.id === contextPlanId);
  closePlanMenu();
  if (!plan) return;
  renamingPlanId = plan.id;
  const key = plan.seasonKey || plan.data?.season?.key || '',
    used = new Set(
      planLibrary.items
        .filter((p) => p.id !== plan.id && (p.seasonKey || p.data?.season?.key || '') === key)
        .map((p) => p.name)
    );
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
  $('rename-plan-options').innerHTML = letters
    .map(
      (l) =>
        `<option value="${l}" ${used.has(l) ? 'disabled' : ''}>${l}${used.has(l) ? '（使用済み）' : ''}</option>`
    )
    .join('');
  $('rename-plan-code').value =
    /^[A-Z][0-9]{0,3}$/.test(plan.name) && !used.has(plan.name)
      ? plan.name
      : letters.find((l) => !used.has(l)) || '';
  $('rename-plan-dialog').showModal();
};
$('rename-plan-cancel').onclick = () => $('rename-plan-dialog').close();
$('rename-plan-save').onclick = () => {
  const plan = planLibrary.items.find((p) => p.id === renamingPlanId),
    name = $('rename-plan-code').value.trim().toUpperCase();
  if (!plan || !/^[A-Z][0-9]{0,3}$/.test(name)) return;
  const key = plan.seasonKey || plan.data?.season?.key || '';
  if (
    planLibrary.items.some(
      (p) =>
        p.id !== plan.id && (p.seasonKey || p.data?.season?.key || '') === key && p.name === name
    )
  ) {
    toast('このコードは使用済みです。');
    return;
  }
  capturePlan();
  const previous = plan.name;
  plan.name = name;
  if (!persistLibrary()) {
    plan.name = previous;
    toast('保存できませんでした。');
    return;
  }
  $('rename-plan-dialog').close();
  render();
  renderSidebar();
  toast('ダイヤコードを「' + name + '」に変更しました。');
};
