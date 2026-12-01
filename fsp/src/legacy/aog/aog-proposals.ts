// @ts-nocheck
/**
 * 複数のAOG案を、変更不可の同一ベースラインと、採用済みの日別ダイヤの上で独立して管理する。
 */

function activeAogProposals() {
  const record = structuredClone(aogStore.days[aogDraft.day] || {});
  syncAogProposalRecord(record, structuredClone(aogDraft));
  return record;
}
function switchAogProposal(id) {
  if (!aogDraft) return false;
  const record = activeAogProposals(),
    item = record.proposals.find((p) => p.id === id);
  if (!item) return false;
  const current = record.proposals.find((p) => p.id === aogDraft.proposalId);
  if (current) {
    current.draft.reason = $('aog-reason').value;
  }
  const target = structuredClone(item.draft);
  refreshAogEventAvailability(target);
  record.activeProposalId = id;
  record.draft = target;
  aogWrite(aogDraft.day, record);
  aogDraft = target;
  aogSelection.clear();
  closeAogFlightMenu();
  finishAogDrag();
  rememberAogHistory();
  renderAog();
  return true;
}
function createAogProposal(copy = false) {
  if (!aogDraft) return false;
  const record = activeAogProposals(),
    id = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).find(
      (letter) => !record.proposals.some((p) => p.id === letter)
    );
  if (!id) throw Error('プランは1日26件までです。');
  const current = record.proposals.find((p) => p.id === aogDraft.proposalId);
  current.draft.reason = $('aog-reason').value;
  const draft = structuredClone(current.draft);
  draft.proposalId = id;
  draft.proposalName = 'リダイヤ案' + id;
  delete draft.savedToRegular;
  delete draft.savedFingerprint;
  delete draft.reviewedFingerprint;
  if (!copy)
    draft.entries = draft.entries
      .filter((e) => e.original)
      .map((e) => ({
        ...e,
        flight: structuredClone(e.original),
        cancelled: aogAircraftUnavailable(draft, e.original.aircraft),
      }));
  record.proposals.push({ id, name: draft.proposalName, draft });
  record.activeProposalId = id;
  record.draft = draft;
  aogWrite(draft.day, record);
  aogDraft = draft;
  aogSelection.clear();
  rememberAogHistory();
  renderAog();
  return true;
}
const aogProposalControls = document.createElement('div');
aogProposalControls.className = 'aog-proposal-controls';
aogProposalControls.hidden = true;
aogProposalControls.innerHTML =
  '<label>リダイヤプラン <select id="aog-proposal" aria-label="編集中のリダイヤプラン"></select></label><button id="aog-proposal-new" type="button" title="元ダイヤから新しいリダイヤプランを作成します">リダイヤ案を追加</button><button id="aog-proposal-copy" type="button">現在のプランを複製</button><span id="aog-adopted-proposal" role="status"></span>';
$('aog-unavailable').insertAdjacentElement('beforebegin', aogProposalControls);
$('aog-reset-original').insertAdjacentElement('beforebegin', $('aog-proposal-new'));
function renderAogProposals() {
  if (!aogDraft) return;
  const record = activeAogProposals();
  $('aog-proposal').innerHTML = record.proposals
    .map(
      (p) =>
        `<option value="${p.id}">${esc(p.name)}${record.publishedProposalId === p.id ? '（採用済み）' : ''}</option>`
    )
    .join('');
  $('aog-proposal').value = aogDraft.proposalId;
  const adopted = record.proposals.find((p) => p.id === record.publishedProposalId);
  $('aog-adopted-proposal').textContent = adopted
    ? '採用済み：' + adopted.name
    : '採用プラン未選択';
  $('aog-proposal-new').disabled = $('aog-proposal-copy').disabled =
    record.proposals.length >= 26 || !aogWritable;
}
const renderBeforeAogProposals = renderAog;
renderAog = function () {
  renderBeforeAogProposals();
  renderAogProposals();
};
$('aog-proposal').onchange = () => aogAction(() => switchAogProposal($('aog-proposal').value));
$('aog-proposal-new').onclick = () => aogAction(() => createAogProposal(false));
$('aog-proposal-copy').onclick = () => aogAction(() => createAogProposal(true));
const aogAdoptDialog = document.createElement('dialog');
aogAdoptDialog.id = 'aog-adopt-dialog';
aogAdoptDialog.innerHTML =
  '<h2>採用するリダイヤプランを選択</h2><p id="aog-adopt-day"></p><label>採用プラン <select id="aog-adopt-choice" aria-label="確定するプラン"><option value="">選択してください</option></select></label><p id="aog-adopt-detail"></p><div class="actions"><button id="aog-adopt-confirm" type="button" disabled>選んだプランで確定</button><button id="aog-adopt-cancel" type="button">キャンセル</button></div>';
document.body.appendChild(aogAdoptDialog);
let aogAdoptDay = '';
function openAogAdoptDialog() {
  if (!aogDraft) return;
  aogDraft.reason = $('aog-reason').value;
  saveAogDraft();
  const record = activeAogProposals();
  aogAdoptDay = aogDraft.day;
  $('aog-adopt-day').textContent = aogDraft.day + ' の運航ダイヤへ反映します。';
  $('aog-adopt-choice').innerHTML =
    '<option value="">選択してください</option>' +
    record.proposals.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  $('aog-adopt-choice').value = '';
  $('aog-adopt-detail').textContent = 'プランを明示的に選択してください。';
  $('aog-adopt-confirm').disabled = true;
  aogAdoptDialog.showModal();
}
$('aog-save').onclick = () => aogAction(openAogAdoptDialog);
$('aog-adopt-choice').onchange = () => {
  const record = activeAogProposals(),
    item = record.proposals.find((p) => p.id === $('aog-adopt-choice').value);
  $('aog-adopt-confirm').disabled = !item;
  if (item) {
    const d = item.draft;
    $('aog-adopt-detail').textContent =
      item.name +
      ' ／ 運航 ' +
      aogEffective(d).length +
      '便 ／ CNL ' +
      d.entries.filter((e) => e.cancelled).length +
      '便 ／ 変更 ' +
      aogChanges(d).length +
      '便';
  } else $('aog-adopt-detail').textContent = 'プランを明示的に選択してください。';
};
$('aog-adopt-confirm').onclick = () =>
  aogAction(() => {
    const id = $('aog-adopt-choice').value;
    if (
      aogDraft.day !== aogAdoptDay ||
      !id ||
      !activeAogProposals().proposals.some((p) => p.id === id)
    )
      throw Error('採用するプランを選択してください。');
    if (!switchAogProposal(id)) return;
    if (saveAogFromButton()) {
      aogAdoptDialog.close();
      toast(aogDraft.day + ' の' + aogDraft.proposalName + 'を確定しました。');
    }
  });
$('aog-adopt-cancel').onclick = () => aogAdoptDialog.close();
