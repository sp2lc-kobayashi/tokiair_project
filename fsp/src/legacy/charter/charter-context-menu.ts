// @ts-nocheck
/**
 * チャーターコードの右クリックメニュー(名称変更・複製・削除)を提供する。
 * 名称変更ではグループIDを保ち、複製は未適用の下書きとして作る。
 */

const charterContextMenu = document.createElement('div');
charterContextMenu.id = 'charter-code-context-menu';
charterContextMenu.className = 'plan-context-menu';
charterContextMenu.hidden = true;
charterContextMenu.setAttribute('role', 'menu');
charterContextMenu.innerHTML =
  '<button id="charter-context-rename" role="menuitem">チャーターコードを変更</button><button id="charter-context-copy" role="menuitem">コピーを作成</button><button id="charter-context-delete" role="menuitem" class="danger-action">削除</button>';
document.body.appendChild(charterContextMenu);
let charterContextId = '';
function closeCharterContext() {
  charterContextMenu.hidden = true;
  charterContextId = '';
}
function mutateCharterCodes(action) {
  if (!charterGroupsWritable || !charterAppliedWritable)
    throw Error('保存済みデータの確認が必要なため変更できません。');
  const before = {
    groups: structuredClone(charterGroups),
    draft: structuredClone(charterRecords),
    applied: structuredClone(appliedCharterRecords),
    active: Toki.activeCharterGroupId,
  };
  try {
    const result = action();
    persistCharterGroups();
    localStorage.setItem(CHARTERS_KEY, JSON.stringify(charterRecords));
    localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(appliedCharterRecords));
    charterModeDraft = null;
    render();
    renderSidebar();
    return result;
  } catch (e) {
    charterGroups = before.groups;
    charterRecords = before.draft;
    appliedCharterRecords = before.applied;
    Toki.activeCharterGroupId = before.active;
    try {
      persistCharterGroups();
      localStorage.setItem(CHARTERS_KEY, JSON.stringify(charterRecords));
      localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(appliedCharterRecords));
    } catch (ignore) {}
    throw e;
  }
}
function renameCharterCode(id, code) {
  const group = charterGroups.items.find((g) => g.id === id);
  if (!group) throw Error('チャーターコードが見つかりません。');
  if (group.locked) throw Error('ロックを解除してからコードを変更してください。');
  if (
    !/^C[A-Z][1-9][0-9]{0,2}$/.test(code) ||
    charterGroups.items.some(
      (g) =>
        g.id !== id &&
        g.code === code &&
        charterCodeUsed(g, group.seasonKey, charterGroupDays(group))
    )
  )
    throw Error('未使用のチャーターコードを選択してください。');
  return mutateCharterCodes(() => {
    group.code = code;
  });
}
function copyCharterCode(id) {
  const source = charterGroups.items.find((g) => g.id === id);
  if (!source) throw Error('チャーターコードが見つかりません。');
  return mutateCharterCodes(() => {
    const group = {
      ...structuredClone(source),
      id: 'G' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      code: nextCharterCode(source.seasonKey, charterGroupDays(source), source.code[1] || 'A'),
      locked: false,
    };
    if (!/^C[A-Z][1-9][0-9]{0,2}$/.test(group.code)) throw Error('空きコードがありません。');
    charterGroups.items.push(group);
    const sourceDraft = charterRecords.filter((c) => c.charterGroupId === id),
      records = sourceDraft.length
        ? sourceDraft
        : appliedCharterRecords.filter((c) => c.charterGroupId === id);
    charterRecords.push(
      ...records.map((c) => ({
        ...structuredClone(c),
        charterGroupId: group.id,
        recordId: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
      }))
    );
    return group.id;
  });
}
function deleteCharterCode(id) {
  const group = charterGroups.items.find((g) => g.id === id);
  if (!group) return false;
  if (group.locked) throw Error('ロックを解除してから削除してください。');
  const applied = appliedCharterRecords.filter((c) => c.charterGroupId === id).length;
  if (
    !confirm(
      group.code +
        'を削除しますか？' +
        (applied ? ' 適用済みの' + applied + '便も取り消します。' : '')
    )
  )
    return false;
  mutateCharterCodes(() => {
    charterGroups.items = charterGroups.items.filter((g) => g.id !== id);
    charterRecords = charterRecords.filter((c) => c.charterGroupId !== id);
    appliedCharterRecords = appliedCharterRecords.filter((c) => c.charterGroupId !== id);
    if (Toki.activeCharterGroupId === id) {
      Toki.activeCharterGroupId =
        charterGroups.items.find((g) => g.seasonKey === group.seasonKey)?.id || '';
      charterGroups.active = Toki.activeCharterGroupId;
    }
  });
  for (const key of charterHistories.keys())
    if (key.startsWith(id + '|')) charterHistories.delete(key);
  return true;
}
const renameCharterDialog = document.createElement('dialog');
renameCharterDialog.id = 'rename-charter-code-dialog';
renameCharterDialog.innerHTML =
  '<h2>チャーターコードを変更</h2><label>チャーターコード <span class="charter-code-prefix">C</span><select id="rename-charter-letter" aria-label="チャーターコードの英字">' +
  charterLetterOptions() +
  '</select><select id="rename-charter-number"></select></label><div class="actions" style="margin-top:14px"><button id="rename-charter-save" class="primary">変更</button><button id="rename-charter-cancel">キャンセル</button></div>';
document.body.appendChild(renameCharterDialog);
let renamingCharterId = '';
$('charter-code-list').addEventListener('contextmenu', (e) => {
  const card = e.target.closest('[data-charter-group]');
  if (!card) return;
  e.preventDefault();
  const group = charterGroups.items.find((g) => g.id === card.dataset.charterGroup);
  if (!group) return;
  closePlanMenu?.();
  charterContextId = group.id;
  $('charter-context-rename').disabled = !!group.locked;
  $('charter-context-delete').disabled = !!group.locked;
  charterContextMenu.hidden = false;
  charterContextMenu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - 230)) + 'px';
  charterContextMenu.style.top =
    Math.max(8, Math.min(e.clientY, window.innerHeight - charterContextMenu.offsetHeight - 8)) +
    'px';
  $('charter-context-copy').focus();
});
function refreshRenameCharterNumbers() {
  const group = charterGroups.items.find((g) => g.id === renamingCharterId);
  if (!group) return;
  const prefix = 'C' + $('rename-charter-letter').value,
    used = new Set(
      charterGroups.items
        .filter((g) => g.id !== group.id && charterCodeUsed(g, group.seasonKey))
        .map((g) => g.code)
    );
  const prior = $('rename-charter-number').value;
  $('rename-charter-number').innerHTML = Array.from({ length: 999 }, (_, i) => {
    const n = i + 1;
    return (
      '<option value="' +
      n +
      '" ' +
      (used.has(prefix + n) ? 'disabled' : '') +
      '>' +
      n +
      (used.has(prefix + n) ? '（使用済み）' : '') +
      '</option>'
    );
  }).join('');
  $('rename-charter-number').value =
    prior && !used.has(prefix + prior)
      ? prior
      : [...$('rename-charter-number').querySelectorAll('option')].find((o) => !o.disabled)
          ?.value || '';
}
$('rename-charter-letter').onchange = refreshRenameCharterNumbers;
$('charter-context-rename').onclick = () => {
  const group = charterGroups.items.find((g) => g.id === charterContextId);
  closeCharterContext();
  if (!group || group.locked) return;
  renamingCharterId = group.id;
  $('rename-charter-letter').value = group.code[1];
  $('rename-charter-number').value = group.code.slice(2);
  refreshRenameCharterNumbers();
  renameCharterDialog.showModal();
};
$('rename-charter-save').onclick = () => {
  try {
    renameCharterCode(
      renamingCharterId,
      'C' + $('rename-charter-letter').value + $('rename-charter-number').value
    );
    renameCharterDialog.close();
  } catch (e) {
    toast(e.message);
  }
};
$('rename-charter-cancel').onclick = () => renameCharterDialog.close();
$('charter-context-copy').onclick = () => {
  const id = charterContextId;
  closeCharterContext();
  try {
    const copy = copyCharterCode(id);
    openCharterGroup(copy);
    toast('コピーを作成しました。運航へ反映するには「適用」を押してください。');
  } catch (e) {
    toast(e.message);
  }
};
$('charter-context-delete').onclick = () => {
  const id = charterContextId;
  closeCharterContext();
  try {
    deleteCharterCode(id);
  } catch (e) {
    toast(e.message);
  }
};
document.addEventListener('pointerdown', (e) => {
  if (!charterContextMenu.contains(e.target)) closeCharterContext();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeCharterContext();
});
document.addEventListener('scroll', closeCharterContext, true);
window.addEventListener('resize', closeCharterContext);
