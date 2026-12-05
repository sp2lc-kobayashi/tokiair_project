// @ts-nocheck
/**
 * 路線の出発・到着を、1回の編集として入れ替える。
 * 途中で出発地と到着地が同一空港になる状態を経由しない。
 */

function swapFlightRoute(scope, index) {
  let flight, finish;
  if (scope === 'regular') {
    if (!Toki.charterMode && isCurrentPlanLocked())
      throw Error('ロック中のダイヤは変更できません。');
    flight = currentFlights()[index];
    if (!flight || (Toki.charterMode && (!flight.charter || flight.readOnlyCharter)))
      throw Error('この便は表示のみです。');
    if (Toki.charterMode && charterDayLocked(date))
      throw Error('この日のチャーターはロック中です。');
    finish = () => {
      validate(state);
      commit();
    };
  } else if (scope === 'palette') {
    flight = paletteDraft().flights[index];
    finish = () => {
      storePalette();
      rememberPalette();
      renderPalette();
    };
  } else if (scope === 'aog') {
    const entry = aogDraft?.entries[index];
    if (!entry || entry.cancelled) throw Error('欠航便の経路は変更できません。');
    flight = entry.flight;
    finish = () => {
      saveAogDraft();
      renderAog();
    };
  } else return;
  if (!flight) return;
  const from = flight.from,
    to = flight.to;
  try {
    flight.from = to;
    flight.to = from;
    finish();
  } catch (error) {
    flight.from = from;
    flight.to = to;
    throw error;
  }
}
function swapRouteForm(fromId, toId) {
  const from = $(fromId),
    to = $(toId);
  if (!from || !to || from.disabled || to.disabled) return;
  if (fromId === 'charter-from' && charterDayLocked($('charter-day').value))
    throw Error('この日のチャーターはロック中です。');
  const start = from.value,
    end = to.value;
  if (!airports[start] || !airports[end]) throw Error('出発・到着空港を選択してください。');
  if (fromId === 'new-flight-from') {
    const next = { from: end, to: start };
    localStorage.setItem('toki-new-flight-airports-v1', JSON.stringify(next));
    Toki.newFlightAirports = next;
    renderNewFlightAirports();
    return;
  }
  from.value = end;
  to.value = start;
  if (fromId === 'default-from') setDefaultColor(defaultRouteColor(end, start));
}
for (const [fromId, toId] of [
  ['new-flight-from', 'new-flight-to'],
  ['charter-from', 'charter-to'],
  ['default-from', 'default-to'],
  ['aog-add-from', 'aog-add-to'],
]) {
  const select = $(fromId);
  if (!select || !$(toId)) continue;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'route-swap-button route-swap-form';
  button.textContent = '⇄';
  button.setAttribute('aria-label', '出発空港と到着空港を入れ替え');
  button.title = '出発空港と到着空港を入れ替え';
  button.dataset.routeSwapFrom = fromId;
  button.dataset.routeSwapTo = toId;
  (select.closest('label') || select).insertAdjacentElement('afterend', button);
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('.route-swap-button');
  if (!button || button.disabled) return;
  try {
    if (button.dataset.routeSwapFrom)
      swapRouteForm(button.dataset.routeSwapFrom, button.dataset.routeSwapTo);
    else {
      const scope = button.dataset.routeSwap,
        row = button.closest('tr'),
        index = Number(
          scope === 'regular'
            ? row?.dataset.index
            : scope === 'palette'
              ? row?.dataset.paletteIndex
              : row?.dataset.aogIndex
        );
      if (Number.isInteger(index)) swapFlightRoute(scope, index);
    }
  } catch (error) {
    toast(error.message);
  }
});
