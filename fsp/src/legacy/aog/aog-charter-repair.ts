// @ts-nocheck
/**
 * 新しいAOGがあるのに古いチャーター運航を保存していた、過去の確定記録を修復する。
 */

function repairConfirmedAogCharters() {
  if (!aogWritable || !charterAppliedWritable || !charterGroupsWritable) return false;
  let repaired = false;
  for (const [day, record] of Object.entries(aogStore.days)) {
    const saved = record.published;
    if (!saved?.savedToRegular || !saved.savedFingerprint) continue;
    const owner = saved.source.planId,
      plan = planLibrary.items.find((p) => p.id === owner),
      data = plan?.id === selectedPlan()?.id ? state : plan?.data;
    if (!data?.aogSavedDays?.[day] || plan.locked) continue;
    const current = aogSource(day);
    // Do not replace any operations subsequently edited outside this confirmation.
    if (aogComparableFingerprint(saved.savedFingerprint) !== aogComparableFingerprint(current))
      continue;
    const desired = saved.entries
      .filter((e) => !e.cancelled && e.flight.charter)
      .map((e) => {
        const c = structuredClone(e.flight);
        c.name = c.id;
        delete c.id;
        delete c.charter;
        c.day = day;
        return c;
      });
    if (desired.some((c) => !aogCharterGroupExists(c))) continue;
    const existing = appliedCharterRecords.filter((c) => c.day === day);
    if (charterApplySignature(desired) === charterApplySignature(existing)) continue;
    const ids = new Set(existing.map((c) => c.recordId)),
      nextApplied = [...appliedCharterRecords.filter((c) => c.day !== day), ...desired],
      nextDrafts =
        charterApplySignature(charterRecords.filter((c) => c.day === day)) ===
        charterApplySignature(existing)
          ? [
              ...charterRecords.filter((c) => c.day !== day || !ids.has(c.recordId)),
              ...structuredClone(desired),
            ]
          : structuredClone(charterRecords);
    const after = desired.map((c) => ({
        ...c,
        id: c.name,
        charter: true,
        color: c.color || '#8058a5',
      })),
      fingerprint = aogFingerprint({
        ...current,
        charters: after,
        flights: [...current.regular, ...after],
      }),
      nextStore = structuredClone(aogStore);
    nextStore.days[day].published.savedFingerprint = fingerprint;
    if (nextStore.days[day].draft?.savedFingerprint === saved.savedFingerprint)
      nextStore.days[day].draft.savedFingerprint = fingerprint;
    for (const proposal of nextStore.days[day].proposals || [])
      if (proposal.draft.savedFingerprint === saved.savedFingerprint)
        proposal.draft.savedFingerprint = fingerprint;
    try {
      const backupKey = 'toki-aog-charter-repair-backup-v1',
        backup = JSON.parse(localStorage.getItem(backupKey) || '{}');
      backup[day] ||= {
        applied: structuredClone(existing),
        draft: structuredClone(charterRecords.filter((c) => c.day === day)),
        aog: structuredClone(record),
      };
      aogStoreTransaction([
        [backupKey, backup],
        [CHARTER_APPLIED_KEY, nextApplied],
        [CHARTERS_KEY, nextDrafts],
        [AOG_KEY, nextStore],
      ]);
      appliedCharterRecords = nextApplied;
      charterRecords = nextDrafts;
      aogStore = nextStore;
      if (aogDraft?.day === day && aogDraft.savedFingerprint === saved.savedFingerprint)
        aogDraft.savedFingerprint = fingerprint;
      charterModeDraft = null;
      repaired = true;
    } catch (error) {
      toast('AOGの時刻連携を補正できませんでした：' + error.message);
    }
  }
  return repaired;
}
if (repairConfirmedAogCharters()) {
  render();
  renderSidebar();
  if (showingIntegrated) renderIntegratedSchedule();
}
