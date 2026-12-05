// @ts-nocheck
/**
 * パレットの作業用機材を、レーンのラベル上で直接編集できるようにする。
 * IDで管理するため、便の割り当ては保たれる。
 */

const paletteFleetButton = document.createElement('button');
paletteFleetButton.id = 'palette-fleet-open';
paletteFleetButton.textContent = '＋ 機材を追加';
$('palette-summary').insertAdjacentElement('beforebegin', paletteFleetButton);
function paletteMachineInline(machine, flights, index) {
  const number = '#' + (index + 1);
  const block = flights
    .filter((f) => !f.blockUnset)
    .reduce((total, f) => total + Math.max(0, minutes(f.arr) - minutes(f.dep)), 0);
  return `<div class="palette-inline-name"><strong>${number}</strong><button type="button" data-inline-machine-delete="${esc(machine.id)}" title="この機材を削除" aria-label="${number}を削除">×</button></div><div class="muted">${flights.length}便</div><div class="muted">総BT ${formatBlock(block)}</div>`;
}
$('palette-timeline').addEventListener('click', (e) => {
  const button = e.target.closest('[data-inline-machine-delete]');
  if (!button) return;
  const draft = paletteDraft(),
    id = button.dataset.inlineMachineDelete,
    machine = draft.machines.find((m) => m.id === id);
  if (!machine) return;
  const used = draft.flights.some((f) => f.aircraft === id);
  if (
    used &&
    !confirm(
      '#' + (draft.machines.indexOf(machine) + 1) + 'を削除し、割当済みの便を未割当に移しますか？'
    )
  )
    return;
  draft.machines = draft.machines.filter((m) => m.id !== id);
  for (const flight of draft.flights) if (flight.aircraft === id) flight.aircraft = '';
  commitPalette();
});
$('palette-fleet-open').onclick = () => {
  const draft = paletteDraft();
  if (draft.machines.length >= 20) return;
  const ids = new Set(draft.machines.map((m) => m.id)),
    names = new Set(draft.machines.map((m) => m.name));
  let n = 1;
  while (ids.has('M' + n) || names.has('機材' + n)) n++;
  draft.machines.push({
    id: 'M' + n,
    name: '機材' + n,
    type: '',
    start: airports.KIJ ? 'KIJ' : Object.keys(airports)[0],
    end: '',
  });
  commitPalette();
};
const renderBeforeInlineFleet = renderPalette;
renderPalette = function () {
  renderBeforeInlineFleet();
  $('palette-fleet-open').disabled = paletteDraft().machines.length >= 20;
};
