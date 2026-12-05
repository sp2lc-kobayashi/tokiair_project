// @ts-nocheck
/**
 * シーズンの別パターンを切り替える。
 * 入れ替えるのは、そのシーズンの定期ダイヤコードのライブラリだけである。
 */

const SEASON_PATTERNS_KEY = 'toki-season-patterns-v1';
function readSeasonPatterns() {
  const value = JSON.parse(
    localStorage.getItem(SEASON_PATTERNS_KEY) || '{"version":1,"active":{},"seasons":{}}'
  );
  if (value.version !== 1 || !value.active || !value.seasons)
    throw Error('シーズンの別パターンを読み込めません。');
  return value;
}
function patternSeasonKey(plan) {
  return plan.data?.season?.key || plan.seasonKey || '';
}
function seasonPatternNumber(key) {
  try {
    return readSeasonPatterns().active[key] ?? 1;
  } catch (error) {
    return 1;
  }
}
function seasonPatternNumbers(store, key) {
  const active = store.active[key] ?? 1;
  return [
    ...new Set([
      ...(active > 0 ? [active] : []),
      ...Object.keys(store.seasons[key] || {}).map(Number),
    ]),
  ].sort((a, b) => a - b);
}
function seasonPatternLabel(key, number) {
  const fallback = key[0] + key.slice(-2) + (number > 1 ? '_' + number : '');
  try {
    return readSeasonPatterns().names?.[key]?.[number] || fallback;
  } catch (error) {
    return fallback;
  }
}
function captureSeasonPattern(key) {
  const current = selectedPlan(),
    items = planLibrary.items
      .filter((p) => patternSeasonKey(p) === key)
      .map((p) => ({
        ...structuredClone(p),
        data: compactPlan(p.id === current?.id ? state : p.data),
      })),
    ids = new Set(items.map((p) => p.id));
  const range = seasonRange(Number(key.slice(1)), key[0]);
  return {
    items,
    assignments: Object.fromEntries(
      Object.entries(planLibrary.assignments || {}).filter(
        ([day]) => day >= range.from && day <= range.to
      )
    ),
    preferredId: ids.has(current?.id) ? current.id : items[0]?.id || '',
    date: ids.has(current?.id) ? date : range.from,
  };
}
function cloneSeasonPattern(snapshot) {
  const clone = structuredClone(snapshot),
    map = new Map();
  for (const plan of clone.items) {
    const old = plan.id;
    plan.id = planId();
    map.set(old, plan.id);
    plan.locked = false;
    plan.updated = new Date().toISOString();
  }
  clone.assignments = Object.fromEntries(
    Object.entries(clone.assignments).map(([day, id]) => [day, map.get(id) || null])
  );
  clone.preferredId = map.get(clone.preferredId) || clone.items[0]?.id || '';
  return { snapshot: clone, map };
}
function switchSeasonPattern(key, number, create = false) {
  if (!libraryWritable) throw Error('保存できない状態のためパターンを変更できません。');
  const store = readSeasonPatterns(),
    active = store.active[key] ?? 1,
    snapshot = captureSeasonPattern(key);
  if (!snapshot.items.length)
    throw Error('このシーズンでダイヤコードを作成してから、別パターンを追加してください。');
  store.seasons[key] ||= {};
  store.seasons[key][active] = snapshot;
  let target,
    map = null;
  if (create) {
    number = Math.max(1, ...Object.keys(store.seasons[key]).map(Number)) + 1;
    const cloned = cloneSeasonPattern(snapshot);
    target = cloned.snapshot;
    map = cloned.map;
    store.seasons[key][number] = target;
  } else target = store.seasons[key][number];
  if (!target) throw Error('選択したパターンが見つかりません。');
  const nextLibrary = structuredClone(planLibrary),
    outside = nextLibrary.items
      .filter((p) => patternSeasonKey(p) !== key)
      .map((p) => (p.id === selectedPlan()?.id ? { ...p, data: compactPlan(state) } : p));
  nextLibrary.items = [...outside, ...structuredClone(target.items)];
  nextLibrary.assignments ||= {};
  const range = seasonRange(Number(key.slice(1)), key[0]);
  for (const day of Object.keys(nextLibrary.assignments))
    if (day >= range.from && day <= range.to) delete nextLibrary.assignments[day];
  Object.assign(nextLibrary.assignments, target.assignments);
  const selected = target.items.find((p) => p.id === target.preferredId) || target.items[0];
  nextLibrary.activeId = selected.id;
  const nextState = expandDates(structuredClone(selected.data));
  store.active[key] = number;
  const subs = structuredClone(aircraftSubstitutions),
    crews = structuredClone(crewSetsByPlan),
    memos = structuredClone(timelineMemos);
  if (map)
    for (const [oldId, newId] of map) {
      if (subs[oldId]) subs[newId] = structuredClone(subs[oldId]);
      if (crews[oldId]) crews[newId] = structuredClone(crews[oldId]);
      if (memos['regular:' + oldId] !== undefined)
        memos['regular:' + newId] = memos['regular:' + oldId];
    }
  aogStoreTransaction([
    [SEASON_PATTERNS_KEY, store],
    [LIBRARY_KEY, nextLibrary],
    ['toki-dec2026-v1', compactRootState(nextState)],
    [AIRCRAFT_CHANGE_KEY, subs],
    [crewSetsKey, crews],
    ['toki-timeline-memos-v1', memos],
  ]);
  planLibrary = nextLibrary;
  state = nextState;
  aircraftSubstitutions = subs;
  crewSetsByPlan = crews;
  timelineMemos = memos;
  date = target.date;
  lockedSnapshot = null;
  periodLoadedState = null;
  Toki.planListSeasonKey = key;
  $('season-year').value = key.slice(1);
  pendingSeasonKind = key[0];
  openPlan(selected.id);
  render();
  renderSidebar();
  return number;
}
const seasonPatternsDialog = document.createElement('dialog');
seasonPatternsDialog.className = 'create-plan-dialog';
seasonPatternsDialog.innerHTML =
  '<div class="panel-title"><h2 id="season-pattern-title"></h2><button id="season-pattern-close" aria-label="閉じる">×</button></div><div id="season-pattern-list" class="actions" style="gap:8px;justify-content:flex-start"></div><p style="margin-top:16px">現在のパターンの全ダイヤコードをコピーして、別の案を作成できます。元のパターンは残ります。</p><button id="season-pattern-add" type="button">＋ 別パターンを作成</button><p id="season-pattern-error" role="alert" style="color:#b3261e;margin-top:12px"></p>';
document.body.append(seasonPatternsDialog);
let seasonPatternDialogKey = '';
function showSeasonPatterns(key) {
  seasonPatternDialogKey = key;
  const store = readSeasonPatterns(),
    active = store.active[key] ?? 1,
    numbers = seasonPatternNumbers(store, key);
  $('season-pattern-title').textContent = key[0] + key.slice(-2) + ' のパターン';
  $('season-pattern-list').innerHTML = numbers
    .map(
      (n) =>
        '<div class="season-pattern-option"><button type="button" data-season-pattern="' +
        n +
        '" ' +
        (n === active ? 'class="primary" aria-pressed="true"' : 'aria-pressed="false"') +
        '>' +
        esc(seasonPatternLabel(key, n)) +
        (n === active ? '（表示中）' : '') +
        '</button><button type="button" data-rename-season-pattern="' +
        n +
        '">名前変更</button>' +
        '<button type="button" data-delete-season-pattern="' +
        n +
        '">削除</button>' +
        '</div>'
    )
    .join('');
  $('season-pattern-error').textContent = '';
  if (!seasonPatternsDialog.open) seasonPatternsDialog.showModal();
}
$('season-pattern-close').onclick = () => seasonPatternsDialog.close();
$('season-pattern-list').onclick = (event) => {
  const remove = event.target.closest('[data-delete-season-pattern]');
  if (remove) {
    openSeasonPatternDelete(seasonPatternDialogKey, Number(remove.dataset.deleteSeasonPattern));
    return;
  }
  const rename = event.target.closest('[data-rename-season-pattern]');
  if (rename) {
    openSeasonPatternRename(seasonPatternDialogKey, Number(rename.dataset.renameSeasonPattern));
    return;
  }
  const button = event.target.closest('[data-season-pattern]');
  if (!button) return;
  try {
    switchSeasonPattern(seasonPatternDialogKey, Number(button.dataset.seasonPattern));
    seasonPatternsDialog.close();
  } catch (error) {
    $('season-pattern-error').textContent = error.message;
  }
};
$('season-pattern-add').onclick = () => {
  try {
    const n = switchSeasonPattern(seasonPatternDialogKey, null, true);
    seasonPatternsDialog.close();
    toast(seasonPatternLabel(seasonPatternDialogKey, n) + 'を作成しました。');
  } catch (error) {
    $('season-pattern-error').textContent = error.message;
  }
};
const seasonButtonsBeforePatterns = updateSeasonButtons;
updateSeasonButtons = function () {
  seasonButtonsBeforePatterns();
  for (const kind of ['S', 'W']) {
    const key = kind + $('season-year').value,
      n = seasonPatternNumber(key),
      span = $('season-' + kind).querySelector('strong span');
    if (span) {
      span.textContent = seasonPatternLabel(key, n);
      span.title = span.textContent;
    }
  }
  if (pendingSeasonKind) {
    const key = pendingSeasonKind + $('season-year').value;
    $('editing-season').textContent = seasonPatternLabel(key, seasonPatternNumber(key));
    $('editing-season').title = $('editing-season').textContent;
  }
};
for (const kind of ['S', 'W'])
  $('season-' + kind).onclick = () => {
    try {
      const year = Number($('season-year').value);
      openSeason(year, kind);
      showSeasonPatterns(kind + year);
    } catch (error) {
      toast(error.message);
    }
  };
updateSeasonButtons();

const seasonPatternRenameDialog = document.createElement('dialog');
seasonPatternRenameDialog.className = 'create-plan-dialog';
seasonPatternRenameDialog.innerHTML =
  '<h2>パターン名を変更</h2><label>名前<input id="season-pattern-name" maxlength="40"></label><p id="season-pattern-name-error" role="alert" style="color:#b3261e"></p><div class="actions"><button id="season-pattern-name-cancel" type="button">キャンセル</button><button id="season-pattern-name-save" type="button">変更</button></div>';
document.body.append(seasonPatternRenameDialog);
let renamingSeasonPattern = null;
function openSeasonPatternRename(key, number) {
  renamingSeasonPattern = { key, number };
  $('season-pattern-name').value = seasonPatternLabel(key, number);
  $('season-pattern-name-error').textContent = '';
  seasonPatternRenameDialog.showModal();
  $('season-pattern-name').focus();
  $('season-pattern-name').select();
}
$('season-pattern-name-cancel').onclick = () => seasonPatternRenameDialog.close();
$('season-pattern-name-save').onclick = () => {
  try {
    const target = renamingSeasonPattern;
    if (!target) return;
    const name = $('season-pattern-name').value.trim();
    if (!name || name.length > 40) throw Error('名前は1〜40文字で入力してください。');
    const store = readSeasonPatterns(),
      numbers = new Set(seasonPatternNumbers(store, target.key));
    if (
      [...numbers].some(
        (n) =>
          n !== target.number &&
          seasonPatternLabel(target.key, n).toLocaleLowerCase() === name.toLocaleLowerCase()
      )
    )
      throw Error('同じシーズンに同名のパターンがあります。');
    store.names ||= {};
    store.names[target.key] ||= {};
    store.names[target.key][target.number] = name;
    localStorage.setItem(SEASON_PATTERNS_KEY, JSON.stringify(store));
    seasonPatternRenameDialog.close();
    updateSeasonButtons();
    showSeasonPatterns(target.key);
    toast('パターン名を変更しました。');
  } catch (error) {
    $('season-pattern-name-error').textContent = error.message;
  }
};
$('season-pattern-name').onkeydown = (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    $('season-pattern-name-save').onclick();
  }
};

const seasonPatternDeleteDialog = document.createElement('dialog');
seasonPatternDeleteDialog.className = 'create-plan-dialog';
seasonPatternDeleteDialog.innerHTML =
  '<h2>別パターンを削除</h2><p id="season-pattern-delete-message"></p><p>このパターンのダイヤコード・機材変更・乗員セットを削除します。表示中の場合は残っているパターンに切り替わります。最後のパターンを削除すると未設定になります。</p><p id="season-pattern-delete-error" role="alert" style="color:#b3261e"></p><div class="actions"><button id="season-pattern-delete-cancel" type="button">キャンセル</button><button id="season-pattern-delete-confirm" type="button">削除</button></div>';
document.body.append(seasonPatternDeleteDialog);
let deletingSeasonPattern = null;
function openSeasonPatternDelete(key, number) {
  deletingSeasonPattern = { key, number };
  $('season-pattern-delete-message').textContent =
    '「' + seasonPatternLabel(key, number) + '」を削除しますか？';
  $('season-pattern-delete-error').textContent = '';
  seasonPatternDeleteDialog.showModal();
}
function deleteSeasonPattern(key, number) {
  if (!libraryWritable) throw Error('保存できない状態です。');
  let store = readSeasonPatterns();
  const active = store.active[key] ?? 1,
    record = active === number ? captureSeasonPattern(key) : store.seasons[key]?.[number];
  if (!record) throw Error('対象のパターンが見つかりません。');
  if (record.items.some((p) => p.locked))
    throw Error('ロック中のダイヤコードがあります。解除してから削除してください。');
  const remaining = seasonPatternNumbers(store, key).filter((n) => n !== number),
    empty = active === number && !remaining.length;
  if (active === number && remaining.length) {
    switchSeasonPattern(key, remaining[0]);
    store = readSeasonPatterns();
  }
  const ids = new Set(record.items.map((p) => p.id)),
    library = structuredClone(planLibrary),
    subs = structuredClone(aircraftSubstitutions),
    crews = structuredClone(crewSetsByPlan),
    memos = structuredClone(timelineMemos);
  if (!empty && library.items.some((p) => ids.has(p.id)))
    throw Error('対象のパターンを閉じてから削除してください。');
  if (store.seasons[key]) delete store.seasons[key][number];
  if (store.names?.[key]) delete store.names[key][number];
  library.deletedPlanIds = [...new Set([...(library.deletedPlanIds || []), ...ids])];
  for (const [day, id] of Object.entries(library.assignments || {}))
    if (ids.has(id)) library.assignments[day] = null;
  for (const id of ids) {
    delete subs[id];
    delete crews[id];
    delete memos['regular:' + id];
  }
  let blankState = null;
  if (empty) {
    const current = selectedPlan();
    for (const p of library.items)
      if (p.id === current?.id && !ids.has(p.id)) p.data = compactPlan(state);
    library.items = library.items.filter((p) => !ids.has(p.id));
    library.activeId = '';
    store.active[key] = 0;
    blankState = fresh();
    blankState.days = {};
    blankState.flights = [];
    blankState.periods = [];
    blankState.season = seasonRange(Number(key.slice(1)), key[0]);
    expandDates(blankState);
  }
  const writes = [
    [SEASON_PATTERNS_KEY, store],
    [LIBRARY_KEY, library],
    [AIRCRAFT_CHANGE_KEY, subs],
    [crewSetsKey, crews],
    ['toki-timeline-memos-v1', memos],
  ];
  if (blankState) writes.push(['toki-dec2026-v1', compactRootState(blankState)]);
  aogStoreTransaction(writes);
  planLibrary = library;
  aircraftSubstitutions = subs;
  crewSetsByPlan = crews;
  timelineMemos = memos;
  for (const id of ids) editHistories.delete(id);
  if (blankState) {
    state = blankState;
    date = blankState.season.from;
    lockedSnapshot = null;
    periodLoadedState = null;
    activePeriodId = '';
    Toki.dateViewUnset = true;
    Toki.planListSeasonKey = key;
    $('season-year').value = key.slice(1);
    pendingSeasonKind = key[0];
    refreshPeriods();
  }
  render();
  renderSidebar();
}
$('season-pattern-delete-cancel').onclick = () => seasonPatternDeleteDialog.close();
$('season-pattern-delete-confirm').onclick = () => {
  try {
    if (!deletingSeasonPattern) return;
    const { key, number } = deletingSeasonPattern;
    deleteSeasonPattern(key, number);
    seasonPatternDeleteDialog.close();
    showSeasonPatterns(key);
    toast('別パターンを削除しました。');
  } catch (error) {
    $('season-pattern-delete-error').textContent = error.message;
  }
};

const createSeasonPlanBeforeEmptyPattern = createSeasonPlan;
createSeasonPlan = function (name) {
  const result = createSeasonPlanBeforeEmptyPattern(name);
  if (result) {
    const key = state.season?.key,
      store = readSeasonPatterns();
    if (key && store.active[key] === 0) {
      store.active[key] = 1;
      localStorage.setItem(SEASON_PATTERNS_KEY, JSON.stringify(store));
      updateSeasonButtons();
    }
  }
  return result;
};
