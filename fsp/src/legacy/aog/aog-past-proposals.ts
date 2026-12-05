// @ts-nocheck
/**
 * 過去の復旧パターンを現在の日へコピーする。
 * 現在の日のベースラインは保つ。
 */

function pastAogProposalRows() {
  const rows = [];
  for (const [day, stored] of Object.entries(aogStore.days)) {
    if (!validDate(day)) continue;
    const record = structuredClone(stored);
    syncAogProposalRecord(record, null);
    for (const proposal of record.proposals || []) {
      const draft = proposal.draft;
      if (!draft) continue;
      const adopted = record.publishedProposalId === proposal.id,
        unchanged =
          adopted &&
          JSON.stringify(record.published?.entries) === JSON.stringify(draft.entries) &&
          record.published?.reason === draft.reason;
      rows.push({
        day,
        id: proposal.id,
        name: proposal.name,
        code: draft.source.code || '—',
        status: unchanged ? '採用済み' : adopted ? '採用後の編集あり' : '検討中',
        flights: aogEffective(draft).length,
        cancelled: draft.entries.filter((e) => e.cancelled).length,
        reason: draft.reason || '',
        search: [
          day,
          day.replaceAll('-', '/'),
          proposal.name,
          draft.source.code,
          draft.reason,
          ...draft.entries.map((e) => e.flight.id),
        ]
          .join(' ')
          .toLowerCase(),
      });
    }
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id));
}
function copyPastAogProposal(sourceDay, sourceId) {
  if (!aogDraft) return false;
  const sourceRecord = structuredClone(aogStore.days[sourceDay] || {});
  syncAogProposalRecord(sourceRecord, null);
  const item = sourceRecord.proposals?.find((p) => p.id === sourceId);
  if (!item) throw Error('リダイヤ案が見つかりません。');
  const record = activeAogProposals(),
    id = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).find(
      (letter) => !record.proposals.some((p) => p.id === letter)
    );
  if (!id) throw Error('プランは1日26件までです。');
  record.proposals.find((p) => p.id === aogDraft.proposalId).draft.reason = $('aog-reason').value;
  const source = item.draft,
    draft = structuredClone(aogDraft),
    used = new Set(),
    matched = new Set();
  delete draft.savedToRegular;
  delete draft.savedFingerprint;
  delete draft.reviewedFingerprint;
  delete draft.autoSummary;
  draft.proposalId = id;
  draft.proposalName = 'リダイヤ案' + id;
  draft.reason = source.reason || '';
  const machineMap = new Map(
    source.source.machines.map((m) => [
      m.id,
      draft.source.machines.find((target) => target.name === m.name)?.id || '',
    ])
  );
  draft.unavailableAircraft = [
    ...new Set([
      ...(draft.unavailableAircraft || []),
      ...(source.unavailableAircraft || []).map((id) => machineMap.get(id)).filter(Boolean),
    ]),
  ];
  const apply = (target, past) => {
    const f = structuredClone(target);
    for (const key of ['id', 'from', 'to', 'dep', 'arr', 'color', 'blockUnset']) {
      if (past.flight[key] !== undefined) f[key] = past.flight[key];
      else if (key === 'blockUnset') delete f[key];
    }
    f.aircraft = machineMap.get(past.flight.aircraft) || '';
    if (f.day !== undefined) f.day = draft.day;
    return f;
  };
  draft.entries = draft.entries
    .filter((e) => e.original)
    .map((e) => {
      const original = structuredClone(e.original),
        past = source.entries.find((p) =>
          p.original
            ? p.original.id === original.id && !!p.original.charter === !!original.charter
            : p.flight.id === original.id && !!p.flight.charter === !!original.charter
        );
      if (past) matched.add(past.key);
      const flight = past ? apply(original, past) : structuredClone(original),
        blocked = flight.aircraft && aogAircraftUnavailable(draft, flight.aircraft),
        cancelled = !!past?.cancelled || !!blocked;
      if (blocked) {
        flight.dep = original.dep;
        flight.arr = original.arr;
      }
      if (used.has(flight.id))
        throw Error('コピー後の便名が重複します。元の案の便名を確認してください。');
      used.add(flight.id);
      return { ...e, original, flight, cancelled };
    });
  for (const past of source.entries.filter((e) => !e.original && !matched.has(e.key))) {
    const f = apply(past.flight, past);
    if (used.has(f.id)) throw Error('追加便の便名が対象日の便と重複します。');
    if (f.charter) {
      f.charter = false;
      delete f.recordId;
      delete f.charterGroupId;
    }
    used.add(f.id);
    draft.entries.push({
      key: 'copy-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      original: null,
      flight: f,
      cancelled: past.cancelled || !!(f.aircraft && aogAircraftUnavailable(draft, f.aircraft)),
    });
  }
  draft.copySource = {
    day: sourceDay,
    id: sourceId,
    name: item.name,
    matched: matched.size,
    skipped: source.entries.filter((e) => e.original && !matched.has(e.key)).length,
  };
  record.proposals.push({ id, name: draft.proposalName, draft });
  record.activeProposalId = id;
  record.draft = draft;
  aogWrite(draft.day, record);
  aogDraft = draft;
  aogSelection.clear();
  rememberAogHistory();
  renderAog();
  toast(
    sourceDay +
      ' ' +
      item.name +
      'を' +
      draft.day +
      'の' +
      draft.proposalName +
      'へコピーしました。' +
      (draft.copySource.skipped
        ? ' 対象日にない' + draft.copySource.skipped + '便は除外しました。'
        : '')
  );
  return true;
}
const pastAogButton = document.createElement('button');
pastAogButton.id = 'aog-past-proposals';
pastAogButton.type = 'button';
pastAogButton.textContent = '過去のリダイヤ案';
$('aog-reset-original').insertAdjacentElement('afterend', pastAogButton);
const pastAogDialog = document.createElement('dialog');
pastAogDialog.id = 'aog-past-dialog';
pastAogDialog.innerHTML =
  '<div class="panel-title"><h2>過去のリダイヤ案</h2><button id="aog-past-close" type="button" aria-label="閉じる">×</button></div><div class="aog-past-filters"><label><input id="aog-past-current-day" type="checkbox">対象日の案だけ表示</label><input id="aog-past-search" type="search" aria-label="過去のリダイヤ案を検索" placeholder="日付・プラン・コード・便名・メモで検索"><span id="aog-past-count"></span></div><p id="aog-past-target"></p><p class="muted">対象日は変えず、新しいプランへコピーします。同じ便名に時刻・機材・欠航を引き継ぎ、追加便もコピーします。対象日にない定期便・チャーターは追加しません。運航への反映には「確定」が必要です。</p><div class="scroll"><table><thead><tr><th>対象日</th><th>プラン</th><th>元コード</th><th>状態</th><th>運航</th><th>CNL</th><th>理由・メモ</th><th></th></tr></thead><tbody id="aog-past-rows"></tbody></table></div>';
document.body.appendChild(pastAogDialog);
function renderPastAogProposals() {
  const query = $('aog-past-search').value.trim().toLowerCase(),
    dayOnly = $('aog-past-current-day').checked,
    rows = pastAogProposalRows().filter(
      (r) => (!dayOnly || r.day === aogDraft.day) && (!query || r.search.includes(query))
    );
  $('aog-past-count').textContent = rows.length + '案';
  $('aog-past-rows').innerHTML =
    rows
      .map(
        (r) =>
          `<tr><td>${r.day.replaceAll('-', '/')}</td><td>${esc(r.name)}</td><td>${esc(r.code)}</td><td>${esc(r.status)}</td><td>${r.flights}便</td><td>${r.cancelled}便</td><td class="aog-past-memo">${esc(r.reason || '—')}</td><td><button type="button" data-past-aog-day="${r.day}" data-past-aog-plan="${r.id}">この日にコピー</button></td></tr>`
      )
      .join('') || '<tr><td colspan="8">条件に一致するリダイヤ案がありません。</td></tr>';
}
function openPastAogProposals() {
  if (!aogDraft) return;
  aogDraft.reason = $('aog-reason').value;
  saveAogDraft();
  $('aog-past-target').textContent =
    'コピー先：' + aogDraft.day.replaceAll('-', '/') + '（現在の対象日）';
  $('aog-past-current-day').checked = false;
  $('aog-past-search').value = '';
  renderPastAogProposals();
  pastAogDialog.showModal();
}
pastAogButton.onclick = () => aogAction(openPastAogProposals);
$('aog-past-close').onclick = () => pastAogDialog.close();
$('aog-past-current-day').onchange = renderPastAogProposals;
$('aog-past-search').oninput = renderPastAogProposals;
$('aog-past-rows').onclick = (e) => {
  const button = e.target.closest('[data-past-aog-day]');
  if (!button) return;
  aogAction(() => {
    const day = button.dataset.pastAogDay,
      id = button.dataset.pastAogPlan;
    if (!pastAogProposalRows().some((r) => r.day === day && r.id === id))
      throw Error('リダイヤ案が見つかりません。');
    if (copyPastAogProposal(day, id)) pastAogDialog.close();
  });
};

const renderBeforeCopiedAogProposal = renderAog;
renderAog = function () {
  renderBeforeCopiedAogProposal();
  const origin = aogDraft?.copySource;
  if (origin)
    $('aog-status').textContent +=
      ' ／ コピー元 ' +
      origin.day +
      ' ' +
      origin.name +
      (origin.skipped ? ' ／ 対象日にない' + origin.skipped + '便は除外' : '');
};
