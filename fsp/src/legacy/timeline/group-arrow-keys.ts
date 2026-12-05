// @ts-nocheck
/**
 * 便グループの矢印キー操作を、個別バーのハンドラより先に処理する。
 * 再描画でフォーカスが外れた場合にも対応する。
 */

function handleGroupArrow(e) {
  if (typeof activateAogStackEvent === 'function' && !activateAogStackEvent(e)) return;
  if (
    e.defaultPrevented ||
    !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  const target = e.target;
  if (
    target?.closest?.(
      'input,textarea,select,[contenteditable="true"],dialog,[role="menu"],#plan-sidebar'
    )
  )
    return;
  if (target?.closest?.('button') && !target.closest('.flight')) return;
  if (document.querySelector('dialog[open]')) return;
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
  const direction = e.key === 'ArrowUp' ? -1 : 1;
  const delta = e.key === 'ArrowRight' ? 5 : -5;
  let move = null,
    container = null;
  if (showingAog && !aogPage.hidden) {
    if (target?.closest?.('[data-aog-comparison=original]')) return;
    markAogSelection();
    const keys = [...aogSelection];
    if (!(vertical ? aogDragEntries(keys) : aogMovableEntries(keys)).length) return;
    move = vertical
      ? () => moveAogAircraftRows(keys, direction)
      : () => moveAogFlights(keys, delta);
    container = $('aog-timeline');
  } else if (showingPalette && !palettePage.hidden) {
    const existing = new Set(paletteDraft().flights.map((f) => f.id));
    paletteSelection = new Set([...paletteSelection].filter((id) => existing.has(id)));
    if (!paletteSelection.size) return;
    move = vertical
      ? () => movePaletteAircraftRows(direction)
      : () => movePaletteFlights([...paletteSelection], delta);
    container = $('palette-timeline');
  } else if (!showingSettings && !showingIntegrated && !$('planner-content').hidden) {
    ensureBarSelection();
    if (!selectedBarIds.size) return;
    if (Toki.charterMode ? charterDayLocked(date) : isCurrentPlanLocked()) return;
    const anchor = selectedBarIds.has(selectedBarId) ? selectedBarId : [...selectedBarIds][0];
    move = vertical
      ? () => moveRegularAircraftRows(direction)
      : () => moveSelectedBars(anchor, delta, false);
    container = $('timeline');
  }
  if (!move) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  try {
    move();
    container.focus({ preventScroll: true });
  } catch (error) {
    toast(error.message);
  }
}
document.addEventListener('keydown', handleGroupArrow, true);

function aircraftRowMoves(flights, machines, direction) {
  const rows = [...machines.map((machine) => machine.id), ''];
  return flights.map((flight) => {
    const index = rows.indexOf(flight.aircraft),
      destination = index + direction;
    if (index < 0 || destination < 0 || destination >= rows.length)
      throw Error('選択したすべての便を移動できる機材の行がありません。');
    return { flight, aircraft: rows[destination] };
  });
}
function moveRegularAircraftRows(direction) {
  const flights = currentFlights().filter((flight) => selectedBarIds.has(flight.id));
  const moves = aircraftRowMoves(flights, operatingMachines(state.machines, date), direction),
    before = flights.map((flight) => flight.aircraft);
  try {
    for (const move of moves) move.flight.aircraft = move.aircraft;
    commit();
    markSelectedBar();
  } catch (error) {
    flights.forEach((flight, index) => (flight.aircraft = before[index]));
    render();
    throw error;
  }
}
function movePaletteAircraftRows(direction) {
  const draft = paletteDraft(),
    flights = draft.flights.filter((flight) => paletteSelection.has(flight.id));
  const moves = aircraftRowMoves(flights, draft.machines, direction),
    before = flights.map((flight) => flight.aircraft);
  try {
    for (const move of moves) move.flight.aircraft = move.aircraft;
    storePalette();
    rememberPalette();
    renderPalette();
  } catch (error) {
    flights.forEach((flight, index) => (flight.aircraft = before[index]));
    renderPalette();
    throw error;
  }
}
function moveAogAircraftRows(keys, direction) {
  const entries = aogDragEntries(keys),
    moves = aircraftRowMoves(
      entries.map((entry) => entry.flight),
      operatingMachines(aogDraft.source.machines, aogDraft.day),
      direction
    );
  aogAction(() => {
    for (const [index, entry] of entries.entries()) {
      entry.flight.aircraft = moves[index].aircraft;
      entry.cancelled = aogAircraftUnavailable(aogDraft, entry.flight.aircraft);
      if (entry.cancelled && entry.original) {
        entry.flight.dep = entry.original.dep;
        entry.flight.arr = entry.original.arr;
      }
    }
    saveAogDraft();
  });
}

function handleGroupDelete(event) {
  if (
    event.defaultPrevented ||
    event.key !== 'Delete' ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  const target = event.target;
  if (
    target?.closest?.(
      'input,textarea,select,[contenteditable="true"],dialog,[role="menu"],#plan-sidebar'
    ) ||
    document.querySelector('dialog[open]')
  )
    return;
  if (target?.closest?.('button') && !target.closest('.flight')) return;
  if (typeof activateAogStackEvent === 'function' && !activateAogStackEvent(event)) return;
  let remove;
  if (showingAog && !aogPage.hidden) {
    if (target?.closest?.('[data-aog-comparison=original]')) return;
    markAogSelection();
    if (!aogSelection.size) return;
    remove = () =>
      aogAction(() => {
        aogDraft.entries = aogDraft.entries.filter(
          (entry) => !aogSelection.has(entry.key) || entry.original
        );
        for (const entry of aogDraft.entries)
          if (aogSelection.has(entry.key)) {
            entry.cancelled = true;
            entry.cancellationOrigin = 'manual';
            delete entry.autoCancellation;
          }
        saveAogDraft();
        aogSelection.clear();
      });
  } else if (showingPalette && !palettePage.hidden) {
    if (!paletteDraft().flights.some((flight) => paletteSelection.has(flight.id))) return;
    remove = () => {
      paletteDraft().flights = paletteDraft().flights.filter(
        (flight) => !paletteSelection.has(flight.id)
      );
      paletteSelection.clear();
      commitPalette();
    };
  } else if (!showingSettings && !showingIntegrated && !$('planner-content').hidden) {
    if (Toki.dateViewUnset && !Toki.charterMode) return;
    if (Toki.charterMode ? charterDayLocked(date) : isCurrentPlanLocked()) return;
    ensureBarSelection();
    if (!selectedBarIds.size) return;
    remove = () => {
      barMenuIds = [...selectedBarIds];
      barMenuDate = date;
      barMenuPlan = currentBarPlan();
      $('bar-menu-delete').onclick();
    };
  }
  if (!remove) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    remove();
  } catch (error) {
    toast(error.message);
  }
}
document.addEventListener('keydown', handleGroupDelete, true);
