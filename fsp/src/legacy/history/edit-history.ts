// @ts-nocheck
/**
 * ダイヤコードごとに独立した編集履歴(取り消し・やり直し)を持つ。
 * 編集時には日付も復元するが、日付を選択しただけでは取り消し単位を作らない。
 */

const editHistories = new Map();
let restoringEdit = false;
function editSnapshot() {
  const periodForm =
    periodDraftChanged && periodLoadedState === state
      ? JSON.stringify({ name: $('period-name').value, ranges: periodFormRows() })
      : null;
  return {
    data: JSON.stringify(compactPlan(state)),
    date,
    assignments: JSON.stringify(planLibrary.assignments || {}),
    periodForm,
  };
}
function activeHistory() {
  const id = selectedPlan()?.id;
  if (!id) return null;
  if (!editHistories.has(id)) editHistories.set(id, { entries: [editSnapshot()], index: 0 });
  return editHistories.get(id);
}
function updateHistoryButtons() {
  const h = activeHistory(),
    locked = !!selectedPlan()?.locked;
  $('edit-undo').disabled = locked || !h || h.index === 0;
  $('edit-redo').disabled = locked || !h || h.index === h.entries.length - 1;
}
function rememberEdit(includePeriodForm = false) {
  const h = activeHistory();
  if (!h) return;
  const next = editSnapshot();
  if (
    h.entries[h.index].data !== next.data ||
    Toki.assignmentChanged ||
    (includePeriodForm && h.entries[h.index].periodForm !== next.periodForm)
  ) {
    h.entries.splice(h.index + 1);
    h.entries.push(next);
    if (h.entries.length > 40) h.entries.shift();
    h.index = h.entries.length - 1;
  }
  Toki.assignmentChanged = false;
  updateHistoryButtons();
}
const saveBeforeHistory = save;
save = function () {
  saveBeforeHistory();
  if (!restoringEdit) rememberEdit();
  else updateHistoryButtons();
};
function restoreEdit(direction) {
  const h = activeHistory();
  if (!h) return;
  const index = h.index + direction;
  if (index < 0 || index >= h.entries.length) return;
  const entry = h.entries[index],
    source = h.entries[h.index],
    next = validate(expandDates(JSON.parse(entry.data)));
  restoringEdit = true;
  try {
    const ownersBefore = JSON.parse(source.assignments || '{}'),
      ownersAfter = JSON.parse(entry.assignments || '{}');
    planLibrary.assignments = planLibrary.assignments || {};
    for (const day of new Set([...Object.keys(ownersBefore), ...Object.keys(ownersAfter)]))
      if (
        ownersBefore[day] !== ownersAfter[day] &&
        planLibrary.assignments[day] === ownersBefore[day]
      ) {
        if (ownersAfter[day] === undefined) delete planLibrary.assignments[day];
        else planLibrary.assignments[day] = ownersAfter[day];
      }
    state = next;
    date = validDate(entry.date) ? entry.date : START;
    h.index = index;
    activePeriodId = state.editingPeriodId || '';
    periodLoadedState = null;
    dragUndo = null;
    $('undo-drag').disabled = true;
    refreshPeriods();
    if (entry.periodForm) {
      const { name, ranges } = JSON.parse(entry.periodForm),
        [first, ...rest] = ranges;
      $('period-name').value = name;
      $('period-start').value = first.start;
      $('period-end').value = first.end;
      for (const input of $('period-weekdays').querySelectorAll('input'))
        input.checked = first.weekdays.includes(Number(input.value));
      extraPeriodRanges = rest;
      periodDraftChanged = true;
      renderExtraRanges();
    }
    save();
    render();
    refreshPeriods();
    updateHistoryButtons();
  } finally {
    restoringEdit = false;
  }
}
// Period fields are edited in the form until Apply, so they do not go through save().
const periodHistoryPanel = $('period-start').closest('.period-panel');
for (const type of ['change', 'click']) {
  const isPeriodEdit = (event) =>
    type === 'change'
      ? !!event.target.closest(
          '#period-name,#period-start,#period-end,#period-weekdays,#period-extra-ranges'
        )
      : !!event.target.closest('#period-add-range,#period-remove-first,[data-remove-range]');
  const canRecord = (event) =>
    isPeriodEdit(event) && !Toki.charterMode && !Toki.dateViewUnset && !selectedPlan()?.locked;
  periodHistoryPanel.addEventListener(
    type,
    (event) => {
      if (canRecord(event)) activeHistory();
    },
    true
  );
  periodHistoryPanel.addEventListener(type, (event) => {
    if (canRecord(event)) rememberEdit(true);
  });
}
$('edit-undo').onclick = () => restoreEdit(-1);
$('edit-redo').onclick = () => restoreEdit(1);
document.addEventListener('keydown', (e) => {
  if (
    document.querySelector('header.editing-header').hidden ||
    !(e.ctrlKey || e.metaKey) ||
    e.altKey ||
    e.target.closest('input,textarea,select,[contenteditable="true"],dialog')
  )
    return;
  if (e.key.toLowerCase() === 'z') {
    e.preventDefault();
    restoreEdit(e.shiftKey ? 1 : -1);
  } else if (e.key.toLowerCase() === 'y') {
    e.preventDefault();
    restoreEdit(1);
  }
});
updateHistoryButtons();
