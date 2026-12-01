// @ts-nocheck
/**
 * 確定済みAOGの運航を、レポート用の重ね合わせとして扱う。
 * エディタの内容は上書きしない。
 */

const regularDailyBeforeAogOverlay = integratedDaily;
Toki.regularDailyForAog = regularDailyBeforeAogOverlay;
integratedDaily = function (day) {
  const base = regularDailyBeforeAogOverlay(day),
    published = aogStore.days[day]?.published;
  if (
    !published?.savedToRegular ||
    !published.reportOnly ||
    published.source.planId !== base.planId
  )
    return base;
  const flights = structuredClone(aogEffective(published)).map((f) => ({
    ...f,
    aogReportFlight: true,
  }));
  return {
    ...base,
    machines: structuredClone(published.source.machines),
    flights,
    regular: flights.filter((f) => !f.charter),
    charters: flights.filter((f) => f.charter),
  };
};
function separateLegacyAogEditors() {
  const entries = Object.entries(aogStore.days).filter(
    ([day, r]) => r.published?.savedToRegular && !r.published.reportOnly && r.regularBackup
  );
  if (!entries.length) return;
  const previous = {
    planLibrary,
    state,
    aircraftSubstitutions,
    appliedCharterRecords,
    charterRecords,
    aogStore,
  };
  const library = structuredClone(planLibrary),
    data = structuredClone(state),
    subs = structuredClone(aircraftSubstitutions),
    store = structuredClone(aogStore);
  let applied = structuredClone(appliedCharterRecords),
    drafts = structuredClone(charterRecords);
  for (const [day, record] of entries) {
    const backup = record.regularBackup,
      plan = library.items.find((p) => p.id === backup.planId);
    if (!plan) continue;
    const target = plan.id === selectedPlan()?.id ? data : expandDates(structuredClone(plan.data));
    if (target.aogSavedDays?.[day]) {
      target.days[day] = structuredClone(backup.flights);
      delete target.aogSavedDays[day];
      if (target.aogDayDrafts) delete target.aogDayDrafts[day];
      if (target.aogViewingDay === day) {
        target.flights = target.aogTemplateFlights || [];
        delete target.aogTemplateFlights;
        delete target.aogViewingDay;
      }
      subs[plan.id] ||= {};
      if (backup.aircraft) subs[plan.id][day] = structuredClone(backup.aircraft);
      else delete subs[plan.id][day];
      applied = [
        ...applied.filter((c) => c.day !== day),
        ...structuredClone(backup.appliedCharters || []).filter(aogCharterGroupExists),
      ];
      drafts = [
        ...drafts.filter((c) => c.day !== day),
        ...structuredClone(backup.draftCharters || []).filter(aogCharterGroupExists),
      ];
      plan.data = compactPlan(target);
    }
    store.days[day].published.reportOnly = true;
  }
  try {
    planLibrary = library;
    state = data;
    aircraftSubstitutions = subs;
    appliedCharterRecords = applied;
    charterRecords = drafts;
    aogStore = store;
    for (const [day] of entries) {
      const r = store.days[day];
      if (!r.published.reportOnly) continue;
      const fingerprint = aogFingerprint(aogSource(day));
      for (const d of [r.published, r.draft, ...(r.proposals || []).map((p) => p.draft)].filter(
        Boolean
      )) {
        if (d.savedToRegular) {
          d.reportOnly = true;
          d.savedFingerprint = fingerprint;
          delete d.reviewedFingerprint;
        }
      }
    }
    aogStoreTransaction([
      [LIBRARY_KEY, library],
      ['toki-dec2026-v1', data],
      [AIRCRAFT_CHANGE_KEY, subs],
      [CHARTER_APPLIED_KEY, applied],
      [CHARTERS_KEY, drafts],
      [AOG_KEY, store],
    ]);
  } catch (error) {
    ({
      planLibrary,
      state,
      aircraftSubstitutions,
      appliedCharterRecords,
      charterRecords,
      aogStore,
    } = previous);
    throw error;
  }
}
const legacyRestoreAogRegularDay = restoreAogRegularDay;
restoreAogRegularDay = function (draft = aogDraft, removeRecord = false) {
  const record = aogStore.days[draft.day];
  if (!record?.published?.reportOnly) return legacyRestoreAogRegularDay(draft, removeRecord);
  const next = structuredClone(aogStore),
    entry = next.days[draft.day];
  if (removeRecord) delete next.days[draft.day];
  else {
    entry.published = null;
    delete entry.publishedProposalId;
    for (const d of [entry.draft, ...(entry.proposals || []).map((p) => p.draft)].filter(Boolean)) {
      delete d.savedToRegular;
      delete d.savedFingerprint;
      delete d.reportOnly;
    }
    if (aogDraft?.day === draft.day) {
      delete aogDraft.savedToRegular;
      delete aogDraft.savedFingerprint;
      delete aogDraft.reportOnly;
    }
  }
  localStorage.setItem(AOG_KEY, JSON.stringify(next));
  aogStore = next;
  if (!removeRecord) rememberAogHistory();
  renderSidebar();
  if (showingIntegrated) renderIntegratedSchedule();
};
saveAogToRegularDay = function () {
  separateLegacyAogEditors();
  removeDeletedAogCharters(aogDraft);
  aogValidate(aogDraft);
  if (!aogWritable) throw Error('AOGデータを保存できません。');
  if (aogStale(aogDraft))
    throw Error('元ダイヤが更新されています。内容を確認してから確定してください。');
  if (aogIssues(aogDraft).some((i) => i.type === 'error'))
    throw Error('チェックのエラーを解消してから確定してください。');
  const issue = serviceStartIssue(aogEffective(aogDraft), aogDraft.source.machines, aogDraft.day);
  if (issue) throw Error(issue);
  const draft = structuredClone(aogDraft),
    next = structuredClone(aogStore),
    day = draft.day;
  draft.savedToRegular = true;
  draft.reportOnly = true;
  draft.savedFingerprint = aogFingerprint(aogSource(day));
  delete draft.reviewedFingerprint;
  next.days[day] = {
    ...next.days[day],
    draft,
    published: { ...structuredClone(draft), publishedAt: new Date().toISOString() },
  };
  syncAogProposalRecord(next.days[day], draft);
  next.days[day].publishedProposalId = draft.proposalId;
  localStorage.setItem(AOG_KEY, JSON.stringify(next));
  aogStore = next;
  aogDraft = draft;
  rememberAogHistory();
  renderSidebar();
  if (showingIntegrated) renderIntegratedSchedule();
};
const sidebarDaysBeforeAogIsolation = savedAogSidebarDays;
savedAogSidebarDays = function () {
  const days = sidebarDaysBeforeAogIsolation();
  for (const [day, record] of Object.entries(aogStore.days)) {
    const published = record.published;
    if (!published?.reportOnly || !published.savedToRegular) continue;
    const owner = Toki.assignedPlanId?.(day),
      plan = planLibrary.items.find((p) => p.id === published.source.planId);
    if (plan && (owner === undefined || owner === plan.id))
      days.set(day, { planId: plan.id, code: plan.name });
  }
  return days;
};
try {
  separateLegacyAogEditors();
} catch (error) {
  toast('AOGと元ダイヤの分離を保存できませんでした：' + error.message);
}
render();
refreshPeriods();
