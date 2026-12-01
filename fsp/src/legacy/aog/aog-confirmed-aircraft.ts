// @ts-nocheck
/**
 * 確定済みAOGによる機材の使用可否を、選択中の日に合わせて表示する。
 * 下書きの変更は他の画面に見せない。
 */

function decorateConfirmedAogAircraft() {
  const published = aogStore.days[date]?.published;
  const owner = savedAogSidebarDays().get(date)?.planId;
  const confirmed =
    !published?.reportOnly &&
    published?.savedToRegular &&
    owner === selectedPlan()?.id &&
    published.source?.planId === owner;
  const unavailable = new Set(
    confirmed
      ? published.source.machines
          .filter((m) => aogAircraftUnavailable(published, m.id))
          .map((m) => m.name)
      : []
  );
  const blocked = (id) => unavailable.has(state.machines.find((m) => m.id === id)?.name);
  for (const track of $('timeline').querySelectorAll('.track[data-aircraft]')) {
    const lane = track.closest('.lane'),
      isBlocked = blocked(track.dataset.aircraft);
    lane.classList.toggle('confirmed-aog-unavailable', isBlocked);
    lane.querySelectorAll('.confirmed-aog-label').forEach((el) => el.remove());
    if (isBlocked) {
      const label = document.createElement('span');
      label.className = 'confirmed-aog-label';
      label.textContent = '使用不可';
      lane.querySelector('.lane-label').appendChild(label);
    }
  }
  for (const input of $('machines').querySelectorAll('[data-field="name"]'))
    input.classList.toggle(
      'confirmed-aog-aircraft',
      unavailable.has(state.machines[Number(input.dataset.machine)]?.name)
    );
  for (const select of $('flights').querySelectorAll('select[data-key="aircraft"]')) {
    select.classList.toggle('confirmed-aog-aircraft', blocked(select.value));
    for (const option of select.querySelectorAll('option'))
      option.classList.toggle('confirmed-aog-aircraft', blocked(option.value));
  }
}
const renderBeforeConfirmedAogAircraft = render;
render = function () {
  renderBeforeConfirmedAogAircraft();
  decorateConfirmedAogAircraft();
};
decorateConfirmedAogAircraft();
