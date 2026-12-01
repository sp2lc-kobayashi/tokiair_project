// @ts-nocheck
/**
 * ENG W/Wの対象を日付ごとに管理する。
 * 機材を変更しても、元のコードは保つ。
 */

const ENG_DATES_KEY = 'toki-eng-weekly-dates-v1';
let engBatchBusy = false;
function engDates() {
  const saved = JSON.parse(localStorage.getItem(ENG_DATES_KEY) || '{}');
  if (!saved || typeof saved !== 'object' || Array.isArray(saved))
    throw Error('ENG W/Wの保存内容を確認してください。');
  return saved;
}
function engTargetForDay(day) {
  const entries = engDates();
  if (Object.hasOwn(entries, day)) return entries[day];
  return engWeeklyRules[String(new Date(day + 'T00:00:00Z').getUTCDay())] || '';
}
function engTargetSelect(daily) {
  const target = engTargetForDay(daily.day),
    names = [...new Set(operatingMachines(daily.machines, daily.day).map((m) => m.name))];
  if (target && !names.includes(target)) names.push(target);
  return (
    '<select data-eng-target-day="' +
    daily.day +
    '" aria-label="' +
    daily.day +
    ' ENG W/W機材" ' +
    (engBatchBusy ? 'disabled' : '') +
    '><option value="">—</option>' +
    names
      .map(
        (name) =>
          '<option value="' +
          esc(name) +
          '" ' +
          (name === target ? 'selected' : '') +
          '>' +
          esc(name) +
          '</option>'
      )
      .join('') +
    '</select>'
  );
}
$('integrated-grid').addEventListener(
  'change',
  (event) => {
    const select = event.target.closest('[data-eng-target-day]');
    if (!select) return;
    event.stopImmediatePropagation();
    try {
      if (engBatchBusy) throw Error('一括処理の完了をお待ちください。');
      const records = engDates();
      records[select.dataset.engTargetDay] = select.value;
      localStorage.setItem(ENG_DATES_KEY, JSON.stringify(records));
      renderIntegratedSchedule();
    } catch (error) {
      toast(error.message);
      renderIntegratedSchedule();
    }
  },
  true
);
for (const type of ['click', 'pointerdown', 'dragstart'])
  $('integrated-grid').addEventListener(
    type,
    (event) => {
      if (event.target.closest('[data-eng-target-day]')) event.stopImmediatePropagation();
    },
    true
  );
const engBatchButton = document.createElement('button');
engBatchButton.id = 'eng-batch-open';
engBatchButton.type = 'button';
engBatchButton.textContent = '機材一括変更';
const engBatchDialog = document.createElement('dialog');
engBatchDialog.id = 'eng-batch-dialog';
engBatchDialog.className = 'create-plan-dialog';
engBatchDialog.style.cssText = 'width:min(760px,94vw);max-height:85vh;overflow:auto';
engBatchDialog.innerHTML =
  '<div class="panel-title"><h2>ENG W/W 一括機材変更</h2><button id="eng-batch-close" aria-label="閉じる">×</button></div><div class="actions"><label>開始日<input id="eng-batch-from" type="date"></label><label>終了日<input id="eng-batch-to" type="date"></label></div><p>ENG W/Wの対象機が担当する全便を、別の空き機材1機にまとめて変更します。一部の便のみの変更はしません。3機以上運航する日や変更できない日は、変更せずWarningでお知らせします。定期便の時刻・経路・ダイヤコードはそのままです。</p><button id="eng-batch-apply" type="button">一括で機材変更</button><div id="eng-batch-results" role="status" aria-live="polite"></div>';
document.body.append(engBatchDialog);
engBatchButton.onclick = () => {
  $('eng-batch-from').value = $('integrated-from').value;
  $('eng-batch-to').value = $('integrated-to').value;
  $('eng-batch-results').textContent = '';
  engBatchDialog.showModal();
};
$('integrated-grid').addEventListener(
  'click',
  (event) => {
    if (!event.target.closest('[data-eng-batch-open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    engBatchButton.onclick();
  },
  true
);
$('eng-batch-close').onclick = () => {
  if (!engBatchBusy) engBatchDialog.close();
};
engBatchDialog.addEventListener('cancel', (event) => {
  if (engBatchBusy) event.preventDefault();
});
function engDailyProposal(daily, target) {
  const flights = daily.flights.filter((f) => !f.cancelled),
    machines = operatingMachines(daily.machines, daily.day),
    used = new Set(flights.map((f) => f.aircraft).filter(Boolean));
  if (used.size >= 3) return { warning: '3機以上で運航するため未変更（' + used.size + '機使用）' };
  const avoid = machines.find((m) => m.name === target);
  if (!avoid) return { warning: target + 'は当日の稼働機材にありません' };
  if (!flights.length || !used.has(avoid.id)) return { unchanged: true };
  if (daily.charters.some((f) => !f.cancelled && f.aircraft === avoid.id))
    return { warning: target + 'にチャーター便があるため未変更' };
  const candidates = machines.filter(
    (m) =>
      m.id !== avoid.id &&
      !used.has(m.id) &&
      !daily.events.some((e) => e.blocks && e.aircraft === m.name)
  );
  const source = planLibrary.items.find((p) => p.id === daily.planId),
    data = source?.id === selectedPlan()?.id ? state : source?.data,
    period = data?.periods?.find((p) => p.dates.includes(daily.day));
  for (const machine of candidates) {
    const regular = daily.regular.map((f) =>
      f.aircraft === avoid.id ? { ...f, aircraft: machine.id } : f
    );
    const errors = Toki.check(
      [...regular, ...daily.charters].filter((f) => !f.cancelled),
      machines,
      period?.turn ?? data?.turn ?? 30,
      Toki.fleetEvents || [],
      daily.day,
      period?.constraints || data?.constraints || []
    ).filter((issue) => issue.type === 'error');
    if (!errors.length) return { regular, replacement: machine.name };
  }
  return { warning: '1機分の全便を別の1機へまとめて変更できないため未変更' };
}
async function runEngBatch() {
  if (engBatchBusy) return;
  const from = $('eng-batch-from').value,
    to = $('eng-batch-to').value;
  if (!validDate(from) || !validDate(to) || from > to)
    throw Error('開始日・終了日を確認してください。');
  if (!libraryWritable) throw Error('保存できない状態のため処理を中止しました。');
  const signature = () =>
    JSON.stringify([
      planLibrary,
      state,
      aircraftSubstitutions,
      Toki.fleetEvents,
      appliedCharterRecords,
      aogStore,
      localStorage.getItem(ENG_DATES_KEY),
      engWeeklyRules,
    ]);
  const before = signature(),
    next = structuredClone(aircraftSubstitutions),
    results = [];
  let changed = 0,
    unchanged = 0;
  engBatchBusy = true;
  for (const el of engBatchDialog.querySelectorAll('button,input')) el.disabled = true;
  try {
    for (const day of Toki.dateKeys().filter((d) => d >= from && d <= to)) {
      const target = engTargetForDay(day);
      if (!target) continue;
      const daily = integratedDaily(day);
      if (!daily.planId || !daily.regular.length) continue;
      if (aogStore.days[day]?.published) {
        results.push({ day, warning: 'AOG確定済みのため未変更' });
        continue;
      }
      const proposal = engDailyProposal(daily, target);
      if (proposal.warning) {
        results.push({ day, warning: proposal.warning });
        continue;
      }
      if (proposal.unchanged) {
        unchanged++;
        continue;
      }
      const plan = planLibrary.items.find((p) => p.id === daily.planId),
        data = plan.id === selectedPlan()?.id ? state : plan.data;
      next[plan.id] ||= {};
      next[plan.id][day] ||= {};
      for (const f of proposal.regular) {
        const original = data.days[day]?.find((item) => item.id === f.id);
        if (!original) throw Error(day + ' の元の便を確認できません。');
        if (f.aircraft === original.aircraft) delete next[plan.id][day][f.id];
        else next[plan.id][day][f.id] = { from: f.from, to: f.to, aircraft: f.aircraft };
      }
      changed++;
      results.push({ day, text: target + 'を避けて' + proposal.replacement + 'へ機材変更' });
      if (changed % 10 === 0) {
        $('eng-batch-results').textContent = day + 'まで確認中…';
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (before !== signature())
      throw Error('処理中に設定が変わりました。もう一度実行してください。');
    localStorage.setItem(AIRCRAFT_CHANGE_KEY, JSON.stringify(next));
    aircraftSubstitutions = next;
    render();
    renderSidebar();
    renderIntegratedSchedule();
    $('eng-batch-results').innerHTML =
      '<p>' +
      changed +
      '日変更 ／ ' +
      unchanged +
      '日変更不要 ／ <strong style="color:#bf283d">Warning ' +
      results.filter((r) => r.warning).length +
      '日</strong></p><ul>' +
      results
        .map(
          (r) =>
            '<li style="' +
            (r.warning ? 'color:#bf283d' : '') +
            '">' +
            r.day +
            ' ' +
            esc(r.warning ? 'Warning：' + r.warning : r.text) +
            '</li>'
        )
        .join('') +
      '</ul>';
    return { changed, unchanged, results };
  } finally {
    engBatchBusy = false;
    for (const el of engBatchDialog.querySelectorAll('button,input')) el.disabled = false;
    renderIntegratedSchedule();
  }
}
$('eng-batch-apply').onclick = () =>
  runEngBatch().catch((error) => {
    $('eng-batch-results').textContent = error.message;
  });
