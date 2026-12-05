// @ts-nocheck
/**
 * 確定済みAOG便の時刻を、変更不可の元の時刻と比較して表示する共通ラベルを提供する。
 */

function flightTimingStatus(f, day, owner) {
  if (f.blockUnset) return '';
  const charter = !!(f.charter || f.readOnlyCharter),
    same = (other) =>
      f.recordId && other.recordId
        ? f.recordId === other.recordId
        : other.id === f.id && !!other.charter === charter;
  const published = aogStore.days[day]?.published,
    plan = planLibrary.items.find((p) => p.id === owner),
    data = plan?.id === selectedPlan()?.id ? state : plan?.data;
  let original;
  if (
    (data?.aogSavedDays?.[day] || f.aogReportFlight) &&
    published?.savedToRegular &&
    published.source.planId === owner
  ) {
    const entry = published.entries.find((e) => same(e.flight));
    if (entry) {
      if (!entry.original) return '';
      original = entry.original;
    }
  }
  if (!original) {
    if (charter) {
      const record = appliedCharterRecords.find(
        (c) =>
          c.day === day &&
          (f.recordId
            ? c.recordId === f.recordId
            : c.name === f.id && c.charterGroupId === f.charterGroupId)
      );
      original = record;
    } else original = data?.days?.[day]?.find((other) => other.id === f.id);
  }
  original ||= f;
  const delta = minutes(f.dep) - minutes(original.dep);
  return delta > 0
    ? formatBlock(delta) + 'DLA'
    : delta < 0
      ? formatBlock(-delta) + '早発'
      : f.arr === original.arr
        ? 'ORG'
        : '';
}
function renderFlightTimingLabel(f, day, owner, left, top) {
  const status = flightTimingStatus(f, day, owner);
  if (!status) return '';
  return `<span class="flight-timing-label ${status === 'ORG' ? 'is-original' : 'is-changed'}" data-timing-flight="${esc(f.id)}" style="left:${left}%;top:${top}px" title="${esc(f.id + '：' + (status === 'ORG' ? '元ダイヤと同時刻' : status))}">${esc(status)}</span>`;
}
render();
