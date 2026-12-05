// @ts-nocheck
/**
 * 適用期間を、日付の持ち主に追従させる。
 * 別のコードへ付け替えた日付も反映する。
 */

function reconcileAppliedPeriods(library) {
  const changed = [];
  for (const plan of library.items) {
    if (plan.locked) continue;
    const data = plan.data,
      previous = JSON.stringify([data.periods, data.displacedPeriods]);
    const periods = [...(data.displacedPeriods || []), ...(data.periods || [])];
    const seen = new Set(),
      claimed = new Set(),
      active = [],
      displaced = [];
    for (const period of periods.toReversed()) {
      if (seen.has(period.id)) continue;
      seen.add(period.id);
      const candidates = [...new Set([...(period.dates || []), ...(period.displacedDates || [])])]
        .filter(
          (day) =>
            validDate(day) &&
            Array.isArray(data.days?.[day]) &&
            data.days[day].length > 0 &&
            period.weekdays?.includes(new Date(day + 'T00:00:00Z').getUTCDay())
        )
        .sort();
      const dates = candidates.filter(
        (day) =>
          !claimed.has(day) &&
          (library.assignments?.[day] === undefined || library.assignments[day] === plan.id)
      );
      for (const day of dates) claimed.add(day);
      const excluded = candidates.filter(
        (day) => library.assignments?.[day] && library.assignments[day] !== plan.id
      );
      const next = { ...period, dates };
      if (excluded.length) next.displacedDates = excluded;
      else delete next.displacedDates;
      if (!dates.length) {
        if (excluded.length) displaced.unshift(next);
        continue;
      }
      // Retain an existing range when its dates did not change.
      if (
        JSON.stringify(dates) !== JSON.stringify(period.dates) ||
        period.displacedDates?.length ||
        dates[0] < period.start ||
        dates.at(-1) > period.end
      ) {
        const ranges = [];
        for (const day of dates) {
          const last = ranges.at(-1),
            previousDay = last?.end;
          const adjacent =
            previousDay &&
            Date.parse(day + 'T00:00:00Z') - Date.parse(previousDay + 'T00:00:00Z') === 86400000;
          const weekday = new Date(day).getUTCDay();
          if (adjacent) {
            last.end = day;
            if (!last.weekdays.includes(weekday)) last.weekdays.push(weekday);
          } else ranges.push({ start: day, end: day, weekdays: [weekday] });
        }
        next.start = dates[0];
        next.end = dates.at(-1);
        next.ranges = ranges;
      }
      if (next.ranges?.length) {
        next.ranges = next.ranges.filter((range) =>
          dates.some(
            (day) =>
              day >= range.start &&
              day <= range.end &&
              (range.weekdays || next.weekdays).includes(new Date(day).getUTCDay())
          )
        );
      }
      active.unshift(next);
    }
    data.periods = active;
    if (displaced.length) data.displacedPeriods = displaced;
    else delete data.displacedPeriods;
    if (data.editingPeriodId && !active.some((period) => period.id === data.editingPeriodId))
      delete data.editingPeriodId;
    if (previous !== JSON.stringify([data.periods, data.displacedPeriods])) changed.push(plan.id);
  }
  return changed;
}
const persistBeforeAppliedPeriods = persistLibrary;
persistLibrary = function () {
  if (!libraryWritable) return persistBeforeAppliedPeriods();
  const next = structuredClone(planLibrary),
    current = selectedPlan();
  if (current) next.items.find((plan) => plan.id === current.id).data = compactPlan(state);
  const changed = reconcileAppliedPeriods(next);
  if (!changed.length) return persistBeforeAppliedPeriods();
  try {
    for (const plan of next.items) validateStoredPlan(plan);
    const writes = [[LIBRARY_KEY, next]],
      activeData = next.items.find((plan) => plan.id === current?.id)?.data;
    const stateChanged = changed.includes(current?.id);
    const nextState = stateChanged
      ? {
          ...state,
          periods: structuredClone(activeData.periods),
          displacedPeriods: structuredClone(activeData.displacedPeriods),
          editingPeriodId: activeData.editingPeriodId,
        }
      : null;
    if (nextState) {
      validate(expandDates(structuredClone(nextState)));
      writes.push(['toki-dec2026-v1', compactRootState(nextState)]);
    }
    const backupKey = 'toki-before-period-reconcile-backup-v2';
    if (!localStorage.getItem(backupKey))
      writes.unshift([
        backupKey,
        {
          libraryRaw: localStorage.getItem(LIBRARY_KEY),
          stateRaw: localStorage.getItem('toki-dec2026-v1'),
        },
      ]);
    aogStoreTransaction(writes);
    for (const id of changed) {
      const plan = planLibrary.items.find((item) => item.id === id);
      plan.data = next.items.find((item) => item.id === id).data;
    }
    if (nextState) {
      state.periods = nextState.periods;
      state.displacedPeriods = nextState.displacedPeriods;
      state.editingPeriodId = nextState.editingPeriodId;
      periodLoadedState = null;
    }
    librarySaved = true;
    return true;
  } catch (error) {
    return libraryFailure(error);
  }
};
// Reconcile after a user save. Startup must not rewrite the complete library.
