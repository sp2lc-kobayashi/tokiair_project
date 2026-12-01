// @ts-nocheck
/**
 * 派生ビューを更新し、未確定のAOG案を新しいベースラインに合わせ直す。
 * 編集内容は破棄しない。
 */

function refreshAogBaseline(draft, source) {
  const next = structuredClone(draft),
    remaining = [...next.entries],
    identity = (f) => (f.charter ? 'charter:' + (f.recordId || f.id) : 'regular:' + f.id);
  next.entries = source.flights.map((flight, index) => {
    const position = remaining.findIndex(
      (e) => e.original && identity(e.original) === identity(flight)
    );
    const old = position < 0 ? null : remaining.splice(position, 1)[0];
    if (!old)
      return {
        key: 'refresh-' + index + '-' + identity(flight),
        original: structuredClone(flight),
        flight: structuredClone(flight),
        cancelled: false,
      };
    const revised = structuredClone(flight);
    for (const field of aogFields)
      if (old.flight[field] !== old.original[field]) revised[field] = old.flight[field];
    return { ...old, original: structuredClone(flight), flight: revised };
  });
  // Keep manually added flights and edited flights removed from the source as additions.
  next.entries.push(
    ...remaining
      .filter(
        (e) => !e.original || e.cancelled || aogFields.some((k) => e.original[k] !== e.flight[k])
      )
      .map((e) => ({ ...e, original: null }))
  );
  next.source = structuredClone(source);
  next.fingerprint = aogFingerprint(source);
  delete next.reviewedFingerprint;
  delete next.autoSummary;
  for (const entry of next.entries)
    if (aogAircraftUnavailable(next, entry.flight.aircraft)) {
      entry.cancelled = true;
      if (entry.original) entry.flight = structuredClone(entry.original);
    }
  return next;
}
function refreshAllSchedules() {
  if (!aogWritable || !libraryWritable) throw Error('保存データを読み込めないため更新できません。');
  if (aogDraft) {
    aogDraft.reason = $('aog-reason').value;
    saveAogDraft();
  }
  capturePlan();
  if (!persistLibrary()) throw Error('ダイヤ一覧を保存できません。更新を中止しました。');
  const next = structuredClone(aogStore),
    refreshed = [];
  for (const [day, record] of Object.entries(next.days)) {
    // Adopted operations and their comparison baseline remain a historical record.
    if (record.published) continue;
    syncAogProposalRecord(record, record.draft);
    const source = aogSource(day);
    for (const proposal of record.proposals)
      proposal.draft = refreshAogBaseline(proposal.draft, source);
    const active =
      record.proposals.find((p) => p.id === record.activeProposalId) || record.proposals[0];
    if (active) {
      record.draft = structuredClone(active.draft);
      syncAogProposalRecord(record, record.draft);
      refreshed.push(day);
    }
  }
  localStorage.setItem(AOG_KEY, JSON.stringify(next));
  aogStore = next;
  for (const key of [...aogHistory.keys()])
    if (refreshed.some((day) => key.startsWith(day + '|'))) aogHistory.delete(key);
  if (aogDraft && aogStore.days[aogDraft.day]?.draft) {
    aogDraft = structuredClone(aogStore.days[aogDraft.day].draft);
    aogSelection.clear();
    aogEditorSelections.clear();
    rememberAogHistory();
  }
  periodLoadedState = null;
  render();
  refreshPeriods();
  renderSidebar();
  renderCalendar();
  if (showingIntegrated) {
    renderIntegratedSchedule();
    showIntegratedDayPreview(date);
  }
  if (showingPalette) renderPalette();
  if (showingAog) {
    renderAog();
    $('planner-content').hidden = true;
    document.querySelector('header.editing-header').hidden = true;
  }
  toast('最新の設定に更新しました。AOGの編集中の変更・確定済みダイヤは保持しています。');
  return true;
}
