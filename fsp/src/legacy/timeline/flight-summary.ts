// @ts-nocheck
/**
 * 現在表示している便(未適用の編集を含む)の概要を表示する。
 */

function renderFlightSummaryDetails() {
  const flights = [
    ...(Toki.dateViewUnset && !Toki.charterMode ? [] : currentFlights()).map((f) =>
      typeof displayedRegularFlight === 'function' ? displayedRegularFlight(f) : f
    ),
    ...(Toki.charterMode ? [] : Toki.charterFlights?.(date) || []),
  ].filter((f) => !f.cancelled);
  const machines = operatingMachines(state.machines, date),
    context = { day: date, planId: selectedPlan()?.id || '' };
  let seats = 0,
    unknown = 0;
  for (const flight of flights) {
    const machine = state.machines.find((m) => m.id === flight.aircraft),
      setting =
        machine && ['ATR42', 'ATR72'].includes(machine.type)
          ? Number($(machine.type === 'ATR72' ? 'integrated-seats72' : 'integrated-seats42')?.value)
          : null;
    const base =
      Number.isInteger(flight.seats) && flight.seats >= 0
        ? flight.seats
        : Number.isInteger(setting) && setting > 0
          ? setting
          : null;
    const effective = buildSeatRequestCell(context, flight, base).effectiveSeats;
    if (Number.isFinite(effective)) seats += effective;
    else unknown++;
  }
  $('flight-seat-stat')?.remove();
  $('stats').children[0].insertAdjacentHTML(
    'afterend',
    '<div id="flight-seat-stat" class="stat"><small>提供座席数</small><strong>' +
      seats.toLocaleString() +
      ' 席</strong><small>' +
      (unknown ? '座席未設定 ' + unknown + '便' : '確認済みの座席ブロックを反映') +
      '</small></div>'
  );
  $('machine-flight-counts')?.remove();
  const counts = machines.map(
    (m) =>
      '<span>' +
      esc(m.name) +
      ' <b>' +
      flights.filter((f) => f.aircraft === m.id).length +
      '便</b></span>'
  );
  const unassigned = flights.filter((f) => !state.machines.some((m) => m.id === f.aircraft)).length;
  if (unassigned) counts.push('<span>未割当 <b>' + unassigned + '便</b></span>');
  $('stats').children[0].insertAdjacentHTML(
    'beforeend',
    '<div id="machine-flight-counts" class="machine-flight-counts">' + counts.join('') + '</div>'
  );
}
const renderBeforeFlightSummary = render;
render = function (...args) {
  const result = renderBeforeFlightSummary.apply(this, args);
  renderFlightSummaryDetails();
  return result;
};
renderFlightSummaryDetails();
