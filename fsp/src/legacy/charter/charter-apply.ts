// @ts-nocheck
/**
 * チャーターの下書きを、運航・カレンダーのスナップショットとは分けて保持する。
 * 適用と元に戻す操作を提供する。
 */

const CHARTER_APPLIED_KEY = 'toki-charter-applied-v1';
let appliedCharterRecords = [],
  charterAppliedWritable = true;
try {
  const raw = localStorage.getItem(CHARTER_APPLIED_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (
      !Array.isArray(parsed) ||
      parsed.some(
        (c) =>
          !c ||
          !validDate(c.day) ||
          typeof c.name !== 'string' ||
          !airports[c.from] ||
          !airports[c.to]
      )
    )
      throw Error('invalid');
    appliedCharterRecords = parsed;
  } else {
    appliedCharterRecords = structuredClone(charterRecords);
    localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(appliedCharterRecords));
  }
} catch (e) {
  charterAppliedWritable = false;
  toast('適用済みチャーターを読み込めません。既存データは上書きしません。');
}
// Older applied records predate charter-group IDs; reuse their draft record identity.
if (charterAppliedWritable) {
  const next = appliedCharterRecords.map((c) => {
    if (c.charterGroupId) return c;
    const matches = charterRecords.filter((d) =>
      typeof c.recordId === 'string'
        ? d.recordId === c.recordId
        : d.day === c.day && d.name === c.name && d.from === c.from && d.to === c.to
    );
    const match = matches.length === 1 ? matches[0] : null;
    return match?.charterGroupId ? { ...c, charterGroupId: match.charterGroupId } : c;
  });
  if (next.some((c, i) => c !== appliedCharterRecords[i])) {
    try {
      localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(next));
      appliedCharterRecords = next;
    } catch (e) {
      charterAppliedWritable = false;
      toast('適用済みチャーターのコード連携を保存できません。');
    }
  }
}
function charterDraftFlights(day) {
  return [
    ...charterRecords.filter(
      (c) =>
        c.day === day &&
        (!Toki.activeCharterGroupId || c.charterGroupId === Toki.activeCharterGroupId)
    ),
    ...appliedCharterRecords.filter(
      (c) =>
        c.day === day && Toki.activeCharterGroupId && c.charterGroupId !== Toki.activeCharterGroupId
    ),
  ].map((c) => ({ ...c, id: c.name, charter: true, color: c.color || '#8058a5' }));
}
Toki.charterFlights = (day) =>
  appliedCharterRecords
    .filter((c) => c.day === day)
    .map((c) => ({ ...c, id: c.name, charter: true, color: c.color || '#8058a5' }));
function charterRecordInScope(c) {
  return (
    c.day === date && (!Toki.activeCharterGroupId || c.charterGroupId === Toki.activeCharterGroupId)
  );
}
function charterApplySignature(records) {
  return JSON.stringify(
    records
      .map((c) => ({
        name: c.name,
        from: c.from,
        to: c.to,
        dep: c.dep,
        arr: c.arr,
        aircraft: c.aircraft,
        color: c.color || '#8058a5',
        blockUnset: !!c.blockUnset,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  );
}
function charterHasPendingApplication() {
  return (
    charterApplySignature(charterRecords.filter(charterRecordInScope)) !==
    charterApplySignature(appliedCharterRecords.filter(charterRecordInScope))
  );
}
const charterApplyActions = document.createElement('div');
charterApplyActions.id = 'charter-apply-actions';
charterApplyActions.className = 'actions';
charterApplyActions.innerHTML =
  '<span id="charter-apply-status" class="muted"></span><button id="charter-apply" class="primary">適用</button><button id="charter-revert-applied">適用済みダイヤに戻す</button>';
$('stats').insertAdjacentElement('beforebegin', charterApplyActions);
function renderCharterApplyActions() {
  charterApplyActions.hidden = !Toki.charterMode;
  if (!Toki.charterMode) return;
  const pending = charterHasPendingApplication(),
    locked = charterDayLocked(date);
  $('charter-apply').disabled = !pending || locked || !charterAppliedWritable;
  $('charter-apply').classList.toggle('application-pending', pending);
  $('charter-revert-applied').disabled = !pending || locked || !charterAppliedWritable;
  $('charter-apply-status').textContent = pending ? '未適用の変更あり' : '適用済み';
}
$('charter-apply').onclick = () => {
  if (!Toki.charterMode || charterDayLocked(date) || !charterAppliedWritable) return;
  const draft = charterRecords.filter(charterRecordInScope);
  try {
    if (draft.some((f) => f.name === 'BV' || f.blockUnset))
      throw Error('便名とブロックタイムを入力してください。');
    const regular = appliedPlansForDate(date).flatMap((p) => {
        const data = p.id === selectedPlan()?.id ? state : p.data;
        return data.days[date] || [];
      }),
      other = appliedCharterRecords.filter((c) => c.day === date && !charterRecordInScope(c));
    if (
      draft.some(
        (f) => regular.some((r) => r.id === f.name) || other.some((c) => c.name === f.name)
      )
    )
      throw Error('同じ日に便名が重複しています。');
    const next = [
      ...appliedCharterRecords.filter((c) => !charterRecordInScope(c)),
      ...structuredClone(draft),
    ];
    localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(next));
    appliedCharterRecords = next;
    render();
    renderSidebar();
    toast('チャーターを適用しました。');
  } catch (e) {
    toast(e.message || 'チャーターを適用できませんでした。');
  }
};
$('charter-revert-applied').onclick = () => {
  if (!Toki.charterMode || charterDayLocked(date) || !charterAppliedWritable) return;
  try {
    const next = [
      ...charterRecords.filter((c) => !charterRecordInScope(c)),
      ...structuredClone(appliedCharterRecords.filter(charterRecordInScope)),
    ];
    localStorage.setItem(CHARTERS_KEY, JSON.stringify(next));
    charterRecords = next;
    charterModeDraft = null;
    charterHistories.delete((Toki.activeCharterGroupId || '') + '|' + date);
    activeCharterHistory();
    render();
    renderSidebar();
    toast('適用済みダイヤに戻しました。');
  } catch (e) {
    toast('チャーターを戻せませんでした。');
  }
};
// Allocation changes made directly in the integrated view remain immediate.
const saveChartersBeforeApplied = saveCharters;
saveCharters = function (next) {
  if (Toki.charterMode) return saveChartersBeforeApplied(next);
  const old = appliedCharterRecords,
    ids = new Set(next.map((c) => c.recordId)),
    nextApplied = old
      .filter((c) => ids.has(c.recordId))
      .map((c) => {
        const draft = next.find((d) => d.recordId === c.recordId);
        return draft ? { ...c, aircraft: draft.aircraft } : c;
      });
  localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(nextApplied));
  appliedCharterRecords = nextApplied;
  try {
    return saveChartersBeforeApplied(next);
  } catch (e) {
    appliedCharterRecords = old;
    try {
      localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(old));
    } catch (ignore) {}
    throw e;
  }
};
const renderBeforeCharterApply = render;
render = function () {
  renderBeforeCharterApply();
  renderCharterApplyActions();
};
const sidebarBeforeCharterApply = renderSidebar;
renderSidebar = function () {
  sidebarBeforeCharterApply();
  renderCharterApplyActions();
};
render();

function syncAppliedCharterAllocations() {
  const next = appliedCharterRecords.map((c) => {
    const draft = charterRecords.find((d) => d.recordId === c.recordId);
    return draft ? { ...c, aircraft: draft.aircraft } : c;
  });
  localStorage.setItem(CHARTER_APPLIED_KEY, JSON.stringify(next));
  appliedCharterRecords = next;
}
