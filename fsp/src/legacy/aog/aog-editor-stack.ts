// @ts-nocheck
/**
 * すべてのAOG案を、独立したエディタとして並べて表示する。
 * 日別編集のルールを再利用する。
 */

const aogEditorStack = document.createElement('div');
aogEditorStack.className = 'aog-editor-stack';
const aogFirstEditor = document.createElement('div');
aogFirstEditor.className = 'aog-stacked-editor';
const aogEditorStart = $('aog-unavailable');
aogEditorStart.before(aogEditorStack);
aogEditorStack.append(aogFirstEditor);
let aogEditorNode = aogEditorStart;
while (aogEditorNode) {
  const next = aogEditorNode.nextElementSibling;
  aogFirstEditor.append(aogEditorNode);
  aogEditorNode = next;
}
const aogEditorProperties = [
  'onclick',
  'onchange',
  'oninput',
  'oncontextmenu',
  'ondragstart',
  'ondragover',
  'ondrop',
  'ondragend',
  'onpointerdown',
  'onpointermove',
  'onpointerup',
  'onpointercancel',
];
const aogEditorHandlers = new Map();
for (const el of aogFirstEditor.querySelectorAll('[id]')) {
  el.dataset.aogControl = el.id;
  aogEditorHandlers.set(
    el.id,
    Object.fromEntries(
      aogEditorProperties.filter((p) => typeof el[p] === 'function').map((p) => [p, el[p]])
    )
  );
}
const aogEditorTemplate = aogFirstEditor.cloneNode(true),
  aogEditorSelections = new Map();
let aogStackDay = '',
  aogStackRendering = false;
function releaseAogAircraft() {
  if (!aogDraft || (aogDraft.unavailableAircraft || []).length === 0) return false;
  const ids = new Set(aogDraft.unavailableAircraft),
    next = structuredClone(aogDraft);
  next.unavailableAircraft = [];
  for (const entry of next.entries)
    if (ids.has(entry.flight.aircraft) && !aogAircraftUnavailable(next, entry.flight.aircraft))
      entry.cancelled = false;
  aogWrite(next.day, { draft: next });
  aogDraft = next;
  rememberAogHistory();
  toast('使用不可の指定を解除しました。運航へ反映するには、この案を「確定」してください。');
  return true;
}
function deleteAogProposal(id) {
  if (!aogDraft || id === 'A') return false;
  const record = activeAogProposals(),
    item = record.proposals.find((p) => p.id === id);
  if (!item) return false;
  if (record.publishedProposalId === id && record.published)
    throw Error('確定済みの案です。「検討中に戻す」を押してから削除してください。');
  if (!confirm('リダイヤ案' + id + 'を削除しますか？')) return false;
  record.proposals = record.proposals.filter((p) => p.id !== id);
  const next = structuredClone(
    record.proposals.find((p) => p.id === (aogDraft.proposalId === id ? 'A' : aogDraft.proposalId))
      .draft
  );
  record.activeProposalId = next.proposalId;
  record.draft = next;
  aogWrite(next.day, record);
  aogDraft = next;
  aogSelection.clear();
  aogEditorSelections.delete(id);
  aogHistory.delete(next.day + '|' + id);
  closeAogFlightMenu();
  finishAogDrag();
  renderAog();
  return true;
}
function activateAogStackEvent(event) {
  const panel = event?.target?.closest?.('[data-aog-proposal-editor]');
  if (!panel || !aogDraft) return true;
  if (panel.dataset.aogProposalEditor === aogDraft.proposalId) {
    aogEditingScope = panel;
    return true;
  }
  if (aogDrag || aogRange) {
    event.preventDefault?.();
    event.stopImmediatePropagation?.();
    return false;
  }
  const reason = $('aog-reason').value;
  if (reason !== aogDraft.reason) {
    const current = structuredClone(aogDraft);
    current.reason = reason;
    aogWrite(current.day, { draft: current });
    aogDraft = current;
  }
  const item = aogStore.days[aogDraft.day]?.proposals?.find(
    (p) => p.id === panel.dataset.aogProposalEditor
  );
  if (!item) return false;
  aogEditorSelections.set(aogDraft.proposalId, new Set(aogSelection));
  const target = structuredClone(item.draft);
  refreshAogEventAvailability(target);
  aogWrite(target.day, { draft: target });
  aogDraft = target;
  aogEditingScope = panel;
  aogSelection = new Set(aogEditorSelections.get(target.proposalId) || []);
  aogSelectionDay = target.day + '|' + target.proposalId;
  closeAogFlightMenu();
  updateAogConfirmationState();
  for (const editor of aogEditorStack.children)
    editor.classList.toggle('is-active', editor === panel);
  return true;
}
function wireAogEditor(panel, id, original = false) {
  panel.dataset.aogProposalEditor = id;
  for (const el of panel.querySelectorAll('[data-aog-control]')) {
    const control = el.dataset.aogControl;
    if (!original) el.id = control + '--' + id;
    for (const [property, handler] of Object.entries(aogEditorHandlers.get(control) || {}))
      el[property] = function (event) {
        if (
          !activateAogStackEvent({
            target: el,
            preventDefault: () => event?.preventDefault?.(),
            stopImmediatePropagation: () => event?.stopImmediatePropagation?.(),
          })
        )
          return;
        return handler.call(this, event);
      };
    for (const binding of aogElementListeners.filter((b) => b.id === control)) {
      if (original) el.removeEventListener(binding.type, binding.listener, binding.options);
      el.addEventListener(
        binding.type,
        function (event) {
          if (activateAogStackEvent(event)) return binding.listener.call(this, event);
        },
        binding.options
      );
    }
  }
  for (const type of [
    'pointerdown',
    'mousedown',
    'click',
    'change',
    'input',
    'keydown',
    'contextmenu',
    'dragstart',
    'dragover',
    'drop',
    'focusin',
  ])
    panel.addEventListener(type, activateAogStackEvent, true);
}
wireAogEditor(aogFirstEditor, 'A', true);
for (const type of [
  'pointerdown',
  'mousedown',
  'click',
  'change',
  'input',
  'keydown',
  'contextmenu',
  'dragstart',
  'dragover',
  'drop',
  'focusin',
])
  window.addEventListener(type, activateAogStackEvent, true);
const renderBeforeAogStack = renderAog;
renderAog = function () {
  if (!aogDraft || aogStackRendering) return;
  aogStackRendering = true;
  const active = aogDraft,
    activeId = active.proposalId || 'A';
  try {
    if (aogStackDay !== active.day) {
      aogStackDay = active.day;
      aogEditorSelections.clear();
      for (const panel of [...aogEditorStack.children].slice(1)) panel.remove();
    }
    aogEditorSelections.set(activeId, new Set(aogSelection));
    const record = activeAogProposals();
    for (const panel of [...aogEditorStack.children])
      if (
        panel !== aogFirstEditor &&
        !record.proposals.some((p) => p.id === panel.dataset.aogProposalEditor)
      )
        panel.remove();
    for (const [index, item] of record.proposals.entries()) {
      let panel =
        index === 0
          ? aogFirstEditor
          : [...aogEditorStack.children].find((p) => p.dataset.aogProposalEditor === item.id);
      if (!panel) {
        panel = aogEditorTemplate.cloneNode(true);
        wireAogEditor(panel, item.id);
        aogEditorStack.append(panel);
      }
      panel.dataset.aogProposalEditor = item.id;
      panel.classList.toggle('is-active', item.id === activeId);
      aogDraft = item.id === activeId ? active : structuredClone(item.draft);
      aogEditingScope = panel;
      aogSelection = new Set(aogEditorSelections.get(item.id) || []);
      aogSelectionDay = active.day + '|' + item.id;
      renderBeforeAogStack();
      panel.querySelector('.aog-timeline-heading h2').textContent = 'リダイヤ案' + item.id;
      const release = document.createElement('button');
      release.type = 'button';
      release.dataset.aogRelease = '';
      release.textContent = 'AOG解除';
      release.disabled = !(aogDraft.unavailableAircraft || []).length;
      release.title =
        'この案の使用不可指定を解除し、該当機材の欠航を解除します（整備・イベントによる制限は継続）';
      panel.querySelector('[data-aog-control="aog-unavailable"]').append(release);
      release.onclick = () => {
        if (activateAogStackEvent({ target: release })) aogAction(releaseAogAircraft);
      };
      if (item.id !== 'A') {
        let remove = panel.querySelector('[data-aog-delete-proposal]');
        if (!remove) {
          remove = document.createElement('button');
          remove.type = 'button';
          remove.dataset.aogDeleteProposal = item.id;
          remove.textContent = 'この案を削除';
          panel.querySelector('.aog-timeline-heading .actions').append(remove);
        }
        remove.disabled = !!record.published && record.publishedProposalId === item.id;
        remove.title = remove.disabled
          ? '確定済みの案は「検討中に戻す」後に削除できます。'
          : 'リダイヤ案' + item.id + 'を削除';
        remove.onclick = () => aogAction(() => deleteAogProposal(item.id));
      }
      panel
        .querySelectorAll('section.panel')[1]
        ?.querySelector('h2')
        ?.replaceChildren(document.createTextNode('リダイヤ案' + item.id + 'の便一覧'));
      aogEditorSelections.set(item.id, new Set(aogSelection));
    }
  } finally {
    aogDraft = active;
    aogEditingScope =
      [...aogEditorStack.children].find((p) => p.dataset.aogProposalEditor === activeId) ||
      aogFirstEditor;
    aogSelection = new Set(aogEditorSelections.get(activeId) || []);
    aogSelectionDay = active.day + '|' + activeId;
    aogStackRendering = false;
  }
  updateAogConfirmationState();
  renderAogProposals();
};
const createBeforeAogStack = createAogProposal;
createAogProposal = function (copy = false) {
  const result = createBeforeAogStack(copy);
  if (result) aogEditingScope.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  return result;
};
if (aogDraft) renderAog();
