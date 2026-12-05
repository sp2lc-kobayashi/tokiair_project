// @ts-nocheck
/**
 * 機材の就航開始日を管理する。
 * 就航前の日付へ割り当てた場合は、課題として表示する。
 */

const MACHINE_SERVICE_KEY = 'toki-machine-service-start-v1';
let machineServiceStarts = {},
  machineServiceWritable = true;
try {
  const value = JSON.parse(localStorage.getItem(MACHINE_SERVICE_KEY) || '{}');
  if (
    !value ||
    Array.isArray(value) ||
    typeof value !== 'object' ||
    Object.entries(value).some(([name, day]) => !name || name.length > 40 || !validDate(day))
  )
    throw Error('invalid');
  machineServiceStarts = value;
} catch (e) {
  machineServiceWritable = false;
  toast('機材稼働開始日を読み込めません。保存データを確認してください。');
}
Toki.machineServiceStart = (name) => machineServiceStarts[name] || '';
function serviceStartIssue(flights, machines, day) {
  return (
    flights
      .map((f) => {
        const m = machines.find((m) => m.id === f.aircraft || m.name === f.aircraft),
          start = Toki.machineServiceStart(m?.name);
        return start && day < start
          ? `${m.name} の稼働開始日は ${start} です。${day} の ${f.id || f.name} は設定できません。`
          : '';
      })
      .find(Boolean) || ''
  );
}
function renderMachineServiceDates() {
  for (const row of $('machines').querySelectorAll('.machine')) {
    const nameInput = row.querySelector('[data-field="name"]');
    if (!nameInput) continue;
    const m = state.machines[Number(nameInput.dataset.machine)];
    const label = document.createElement('label');
    label.textContent = '稼働開始日 ';
    const input = document.createElement('input');
    input.type = 'date';
    input.min = START;
    input.max = END;
    input.value = Toki.machineServiceStart(m.name);
    input.dataset.serviceMachine = m.name;
    input.setAttribute('aria-label', m.name + 'の稼働開始日');
    input.disabled = !machineServiceWritable;
    label.appendChild(input);
    row.appendChild(label);
  }
}
const renderBeforeServiceDates = render;
render = function () {
  renderBeforeServiceDates();
  renderMachineServiceDates();
};
$('machines').addEventListener('change', (e) => {
  const name = e.target.dataset.serviceMachine;
  if (!name) return;
  const day = e.target.value;
  if (!machineServiceWritable) return;
  if (day && !validDate(day)) {
    toast('稼働開始日を確認してください。');
    render();
    return;
  }
  const next = { ...machineServiceStarts };
  if (day) next[name] = day;
  else delete next[name];
  try {
    localStorage.setItem(MACHINE_SERVICE_KEY, JSON.stringify(next));
    machineServiceStarts = next;
    render();
    renderSidebar();
    toast(
      day
        ? name + ' は ' + day + ' 以降に使用できます。'
        : name + ' の稼働開始日制限を解除しました。'
    );
  } catch (error) {
    toast('稼働開始日を保存できませんでした。');
    render();
  }
});
const applyBeforeServiceDates = $('period-save').onclick;
$('period-save').onclick = function (...args) {
  try {
    const pending = typeof pendingDayCode === 'function' ? pendingDayCode() : null;
    if (!pending) {
      for (const range of periodFormRows())
        for (const day of periodDates(
          range.start,
          range.end,
          range.weekdays || selectedWeekdays()
        )) {
          const issue = serviceStartIssue(currentFlights(), state.machines, day);
          if (issue) throw Error(issue);
        }
    }
    return applyBeforeServiceDates.apply(this, args);
  } catch (error) {
    toast(error.message);
  }
};
const dayCodeBeforeServiceDates = applyDayCode;
applyDayCode = function (day, id) {
  const plan = planLibrary.items.find((p) => p.id === id);
  if (plan) {
    const data = plan.data;
    const issue = serviceStartIssue(
      data.flights || data.days?.[day] || [],
      data.machines || [],
      day
    );
    if (issue) throw Error(issue);
  }
  return dayCodeBeforeServiceDates(day, id);
};
const charterBeforeServiceDates = $('charter-apply').onclick;
$('charter-apply').onclick = function (...args) {
  const issue = serviceStartIssue(
    charterRecords.filter(charterRecordInScope),
    state.machines,
    date
  );
  if (issue) {
    toast(issue);
    return;
  }
  return charterBeforeServiceDates.apply(this, args);
};
const aogSaveBeforeServiceDates = saveAogToRegularDay;
saveAogToRegularDay = function (...args) {
  if (aogDraft) {
    const issue = serviceStartIssue(
      aogDraft.entries.filter((e) => !e.cancelled).map((e) => e.flight),
      aogDraft.source.machines,
      aogDraft.day
    );
    if (issue) throw Error(issue);
  }
  return aogSaveBeforeServiceDates.apply(this, args);
};
render();
