// @ts-nocheck
/**
 * エンジン整備の「毎週・固定時刻」の希望を、日付ごとの機材変更として設定する。
 */

const engWeeklyButton = document.createElement('button');
engWeeklyButton.id = 'eng-weekly-open';
engWeeklyButton.type = 'button';
engWeeklyButton.textContent = 'ENG W/W';
$('aircraft-change-save').insertAdjacentElement('beforebegin', engWeeklyButton);
const engWeeklyDialog = document.createElement('dialog');
engWeeklyDialog.id = 'eng-weekly-dialog';
engWeeklyDialog.innerHTML =
  '<h2>ENG W/W</h2><p id="eng-weekly-plan"></p><p>火曜はJA01QQを使用しない、水曜はJA02QQを使用しない、木曜はJA03QQを使用しません。</p><div class="actions"><label>開始日 <input id="eng-weekly-from" type="date"></label><label>終了日 <input id="eng-weekly-to" type="date"></label></div><p class="muted">選択中のダイヤコードの適用日が対象です。時刻・経路を保ち、重複・折り返し・空港のつながりを確認します。条件を満たす案が見つからない日は、結果に表示します。</p><div class="actions"><button id="eng-weekly-apply" type="button">条件に合わせて適用</button><button id="eng-weekly-close" type="button">閉じる</button></div><div id="eng-weekly-result" role="status" aria-live="polite"></div>';
document.body.appendChild(engWeeklyDialog);
let engWeeklyPlanId = '',
  engWeeklyBusy = false;
const ENG_WEEKLY_RULES_KEY = 'toki-eng-weekly-rules-v1';
let engWeeklyRules = { '2': 'JA01QQ', '3': 'JA02QQ', '4': 'JA03QQ' };
try {
  const saved = JSON.parse(localStorage.getItem(ENG_WEEKLY_RULES_KEY) || 'null');
  for (const weekday of ['2', '3', '4'])
    if (typeof saved?.[weekday] === 'string' && saved[weekday].length <= 40)
      engWeeklyRules[weekday] = saved[weekday];
} catch (error) {}
const engWeeklyRuleFields = document.createElement('div');
engWeeklyRuleFields.className = 'eng-weekly-rules';
engWeeklyRuleFields.innerHTML = [
  ['2', '火曜'],
  ['3', '水曜'],
  ['4', '木曜'],
]
  .map(
    ([weekday, label]) =>
      '<label>' +
      label +
      'に使用しない機材 <select data-eng-weekday="' +
      weekday +
      '" aria-label="' +
      label +
      'に使用しない機材"></select></label>'
  )
  .join('');
$('eng-weekly-plan').nextElementSibling.replaceWith(engWeeklyRuleFields);
function renderEngWeeklyRules() {
  for (const select of engWeeklyRuleFields.querySelectorAll('select')) {
    const name = engWeeklyRules[select.dataset.engWeekday];
    const names = [...new Set(state.machines.map((machine) => machine.name))];
    select.innerHTML = names
      .map((value) => '<option value="' + esc(value) + '">' + esc(value) + '</option>')
      .join('');
    if (!names.includes(name))
      select.insertAdjacentHTML(
        'afterbegin',
        '<option value="' + esc(name) + '">' + esc(name) + '（機材設定なし）</option>'
      );
    select.value = name;
  }
}
engWeeklyRuleFields.onchange = () => {
  const rules = Object.fromEntries(
    [...engWeeklyRuleFields.querySelectorAll('select')].map((select) => [
      select.dataset.engWeekday,
      select.value,
    ])
  );
  try {
    localStorage.setItem(ENG_WEEKLY_RULES_KEY, JSON.stringify(rules));
    engWeeklyRules = rules;
  } catch (error) {
    renderEngWeeklyRules();
    toast('曜日ごとの機材設定を保存できませんでした。');
  }
};
engWeeklyButton.onclick = () => {
  const plan = selectedPlan();
  if (!plan) {
    toast('対象のダイヤを選択してください。');
    return;
  }
  engWeeklyPlanId = plan.id;
  const season = state.season;
  for (const id of ['eng-weekly-from', 'eng-weekly-to']) {
    $(id).min = season?.from || START;
    $(id).max = season?.to || END;
  }
  $('eng-weekly-from').value = season?.from || date;
  $('eng-weekly-to').value = season?.to || date;
  $('eng-weekly-plan').textContent = 'ダイヤコード ' + plan.name;
  renderEngWeeklyRules();
  $('eng-weekly-result').textContent = '';
  engWeeklyDialog.showModal();
};
$('eng-weekly-close').onclick = () => {
  if (!engWeeklyBusy) engWeeklyDialog.close();
};
engWeeklyDialog.addEventListener('cancel', (event) => {
  if (engWeeklyBusy) event.preventDefault();
});

function findEngWeeklyAssignment(regular, charters, machines, day, turn, constraints, avoid) {
  const events = Toki.fleetEvents || [],
    active = [...regular, ...charters].filter((f) => !f.cancelled),
    used = new Set(active.map((f) => f.aircraft).filter(Boolean));
  if (used.size >= 3) return null;
  if (!active.some((f) => f.aircraft === avoid)) return structuredClone(regular);
  if (charters.some((f) => !f.cancelled && f.aircraft === avoid)) return null;
  // Move the complete rotation to one unused aircraft; never distribute individual flights.
  for (const machine of operatingMachines(machines, day)) {
    if (
      machine.id === avoid ||
      used.has(machine.id) ||
      events.some((e) => e.blocks && e.aircraft === machine.name && e.start <= day && day <= e.end)
    )
      continue;
    const candidate = regular.map((f) =>
      f.aircraft === avoid ? { ...f, aircraft: machine.id } : { ...f }
    );
    if (
      !Toki.check(
        [...candidate, ...charters].filter((f) => !f.cancelled),
        machines,
        turn,
        events,
        day,
        constraints
      ).some((issue) => issue.type === 'error')
    )
      return candidate;
  }
  return null;
}
async function applyEngWeekly() {
  if (engWeeklyBusy) return;
  const plan = selectedPlan(),
    from = $('eng-weekly-from').value,
    to = $('eng-weekly-to').value;
  if (!plan || plan.id !== engWeeklyPlanId || !libraryWritable || Toki.charterMode)
    throw Error('対象のダイヤを確認してください。');
  if (
    !validDate(from) ||
    !validDate(to) ||
    from > to ||
    from < (state.season?.from || START) ||
    to > (state.season?.to || END)
  )
    throw Error('シーズン内の開始日・終了日を指定してください。');
  const rules = Object.fromEntries(
    [...engWeeklyRuleFields.querySelectorAll('select')].map((select) => [
      select.dataset.engWeekday,
      select.value,
    ])
  );
  const tails = ['2', '3', '4'].map((weekday) =>
    state.machines.find((machine) => machine.name === rules[weekday])
  );
  if (tails.some((machine) => !machine))
    throw Error('曜日ごとに使用しない機材を選択してください。');
  const days = Toki.dateKeys().filter(
    (day) =>
      day >= from &&
      day <= to &&
      [2, 3, 4].includes(new Date(day + 'T00:00:00Z').getUTCDay()) &&
      Toki.assignedPlanId(day) === plan.id &&
      Toki.isPlanApplied(state, day)
  );
  if (!days.length) throw Error('指定期間に、このコードが適用された火・水・木曜がありません。');
  const signature = () =>
    JSON.stringify([
      planLibrary,
      state,
      aircraftSubstitutions,
      Toki.fleetEvents,
      appliedCharterRecords,
      aogStore,
    ]);
  const before = signature(),
    next = structuredClone(aircraftSubstitutions),
    results = [];
  engWeeklyBusy = true;
  $('eng-weekly-apply').disabled = true;
  $('eng-weekly-close').disabled = true;
  for (const input of engWeeklyDialog.querySelectorAll('input,select')) input.disabled = true;
  try {
    for (const day of days) {
      $('eng-weekly-result').textContent = day + ' を確認中…';
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (aogStore.days[day]?.published) {
        results.push({ day, text: 'AOG確定済みのため対象外', applied: false });
        continue;
      }
      const weekday = new Date(day + 'T00:00:00Z').getUTCDay(),
        avoid = tails[weekday - 2].id;
      const period = (state.periods || []).find((item) => item.dates.includes(day));
      const machines = period?.machines || state.machines,
        turn = period?.turn ?? state.turn,
        constraints = period?.constraints || state.constraints || [];
      const regular = (state.days[day] || []).map((flight) =>
          Toki.aircraftForDate(structuredClone(flight), day, plan.id)
        ),
        charters = Toki.charterFlights?.(day) || [];
      const assignment = findEngWeeklyAssignment(
        regular,
        charters,
        machines,
        day,
        turn,
        constraints,
        avoid
      );
      if (!assignment) {
        results.push({
          day,
          text: 'Warning：1機分の全便を別の1機へまとめて変更できないため未変更',
          applied: false,
        });
        continue;
      }
      next[plan.id] ||= {};
      next[plan.id][day] ||= {};
      for (const flight of assignment) {
        const original = state.days[day].find((item) => item.id === flight.id);
        if (flight.aircraft === original.aircraft) delete next[plan.id][day][flight.id];
        else
          next[plan.id][day][flight.id] = {
            from: flight.from,
            to: flight.to,
            aircraft: flight.aircraft,
          };
      }
      results.push({ day, text: '適用・' + tails[weekday - 2].name + '使用なし', applied: true });
    }
    if (selectedPlan()?.id !== plan.id || signature() !== before)
      throw Error('処理中に設定が変わりました。もう一度実行してください。');
    localStorage.setItem(AIRCRAFT_CHANGE_KEY, JSON.stringify(next));
    aircraftSubstitutions = next;
    render();
    renderSidebar();
    $('eng-weekly-result').innerHTML =
      '<p>' +
      results.filter((result) => result.applied).length +
      '日適用 ／ ' +
      results.filter((result) => !result.applied).length +
      '日未適用</p><ul>' +
      results.map((result) => '<li>' + result.day + ' ' + esc(result.text) + '</li>').join('') +
      '</ul>';
    return results;
  } finally {
    engWeeklyBusy = false;
    $('eng-weekly-apply').disabled = false;
    $('eng-weekly-close').disabled = false;
    for (const input of engWeeklyDialog.querySelectorAll('input,select')) input.disabled = false;
  }
}
$('eng-weekly-apply').onclick = () =>
  applyEngWeekly().catch((error) => {
    $('eng-weekly-result').textContent = error.message;
  });
