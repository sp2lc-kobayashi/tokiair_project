// @ts-nocheck
/**
 * AOGの比較結果からフライトオーダーを作成する。
 * 作成するだけで、適用も送信もしない。
 */

function buildFlightOrder(draft, { reason = '', sender = '', notes = '' } = {}) {
  const month = Number(draft.day.slice(5, 7)),
    day = Number(draft.day.slice(8, 10)),
    dateLabel = month + '月' + day + '日',
    categories = [],
    sections = [],
    groups = new Map(),
    cancelled = [],
    delayed = [],
    early = [],
    added = [],
    routes = [],
    times = [],
    numbers = [];
  const machine = (id) => draft.source.machines.find((m) => m.id === id),
    type = (id) => machine(id)?.type || '機種未設定',
    name = (id) => machine(id)?.name || '未割当';
  const grouped = (kind, label, key, id) => {
    const groupKey = kind + '|' + key;
    if (!groups.has(groupKey)) groups.set(groupKey, { kind, label, key, ids: [] });
    groups.get(groupKey).ids.push(id);
  };
  for (const entry of draft.entries) {
    const f = entry.flight,
      original = entry.original;
    if (entry.cancelled) {
      if (original) cancelled.push(original.id);
      continue;
    }
    if (!original) {
      added.push(
        f.id +
          ' ' +
          f.from +
          '−' +
          f.to +
          ' ' +
          f.dep +
          '−' +
          f.arr +
          ' ／ ' +
          name(f.aircraft) +
          (f.ferry ? '（フェリー）' : '')
      );
      continue;
    }
    const departureDelta = minutes(f.dep) - minutes(original.dep),
      arrivalDelta = minutes(f.arr) - minutes(original.arr);
    if (departureDelta > 0) delayed.push(f.id + '（' + formatBlock(departureDelta) + '）');
    if (departureDelta < 0) early.push(f.id + '（' + formatBlock(-departureDelta) + '早発）');
    if (f.aircraft !== original.aircraft) {
      const fromType = type(original.aircraft),
        toType = type(f.aircraft);
      if (fromType !== toType && fromType !== '機種未設定' && toType !== '機種未設定')
        grouped('TYPE CHG', 'TYPE CHG', fromType + ' ➡ ' + toType, f.id);
      else
        grouped('ACFT CHG', '機材変更', name(original.aircraft) + ' ➡ ' + name(f.aircraft), f.id);
    }
    if (f.from !== original.from || f.to !== original.to)
      routes.push(
        f.id + '（' + original.from + '−' + original.to + ' ➡ ' + f.from + '−' + f.to + '）'
      );
    if (arrivalDelta !== departureDelta)
      times.push(
        f.id +
          '（出発 ' +
          original.dep +
          ' ➡ ' +
          f.dep +
          ' ／ 到着 ' +
          original.arr +
          ' ➡ ' +
          f.arr +
          '）'
      );
    if (f.id !== original.id) numbers.push(original.id + ' ➡ ' + f.id);
  }
  const add = (category, label, items) => {
    if (items.length) {
      categories.push(category);
      sections.push(label + ' ：' + items.join('/'));
    }
  };
  add('CNL', 'CNL', cancelled);
  add('DLA', 'DLA', delayed);
  add('EARLY', '早発', early);
  for (const kind of ['TYPE CHG', 'ACFT CHG']) {
    const rows = [...groups.values()].filter((g) => g.kind === kind);
    if (rows.length) {
      categories.push(kind);
      sections.push(...rows.map((g) => g.label + ' ：' + g.ids.join('/') + '（' + g.key + '）'));
    }
  }
  add('ADD', '追加便', added);
  add('ROUTE CHG', '経路変更', routes);
  add('TIME CHG', '時刻変更', times);
  add('FLT NO CHG', '便名変更', numbers);
  const heading =
    categories.length > 1
      ? categories.slice(0, -1).join(', ') + ' & ' + categories.at(-1)
      : categories[0] || '変更なし';
  const unavailable = draft.source.machines
      .filter((m) => aogAircraftUnavailable(draft, m.id))
      .map((m) => m.name),
    defaultReason = unavailable.length
      ? unavailable.join('・') + 'がAOGとなるため、機材繰りにより、次のとおり変更します。'
      : '機材繰りにより、次のとおり変更します。';
  const patterns = [...draft.source.machines, { id: '', name: '未割当', type: '' }]
    .map((m) => {
      const fs = aogEffective(draft)
        .filter((f) => f.aircraft === m.id)
        .sort((a, b) => minutes(a.dep) - minutes(b.dep));
      return fs.length
        ? '　' +
            m.name +
            (m.type ? '（' + m.type + '）' : '') +
            '：' +
            fs.map((f) => f.id).join('/')
        : '';
    })
    .filter(Boolean);
  const lines = [
    'FO 【' + heading + '】 ' + dateLabel,
    '',
    reason.trim() || draft.reason?.trim() || defaultReason,
    '',
    dateLabel,
    '',
    sections.join('\n\n') || '元ダイヤからの変更はありません。',
  ];
  if (patterns.length) lines.push('', '参考）機材パターン', '', ...patterns);
  if (notes.trim()) lines.push('', notes.trim());
  if (sender.trim()) lines.push('', sender.trim());
  return lines.join('\n');
}
const flightOrderButton = document.createElement('button');
flightOrderButton.id = 'aog-flight-order';
flightOrderButton.type = 'button';
flightOrderButton.textContent = 'Flight Order';
$('aog-withdraw').insertAdjacentElement('afterend', flightOrderButton);
const flightOrderDialog = document.createElement('dialog');
flightOrderDialog.id = 'flight-order-dialog';
flightOrderDialog.innerHTML =
  '<div class="panel-title"><h2>Flight Order</h2><button id="flight-order-close" aria-label="Flight Orderを閉じる">×</button></div><p id="flight-order-status" class="muted"></p><div class="flight-order-fields"><label>変更理由<textarea id="flight-order-reason" rows="2" maxlength="1500"></textarea></label><label>発信者名<input id="flight-order-sender" maxlength="80" placeholder="発信者名"></label><label>参考・追記<textarea id="flight-order-notes" rows="2" maxlength="3000" placeholder="例：BV101～BV104はFO DLA済"></textarea></label></div><div class="actions"><button id="flight-order-regenerate">文章を再作成</button><button id="flight-order-copy">全文をコピー</button><button id="flight-order-download">テキスト保存</button></div><label class="flight-order-output-label">本文（編集できます）<textarea id="flight-order-output" rows="20" spellcheck="false"></textarea></label><p id="flight-order-copy-status" role="status"></p>';
document.body.appendChild(flightOrderDialog);
let flightOrderSnapshot = null,
  flightOrderLastSender = '';
function regenerateFlightOrder() {
  if (!flightOrderSnapshot) return;
  flightOrderLastSender = $('flight-order-sender').value;
  $('flight-order-output').value = buildFlightOrder(flightOrderSnapshot, {
    reason: $('flight-order-reason').value,
    sender: flightOrderLastSender,
    notes: $('flight-order-notes').value,
  });
  $('flight-order-copy-status').textContent = '';
}
function openFlightOrder() {
  if (!aogDraft) return;
  flightOrderSnapshot = structuredClone(aogDraft);
  flightOrderSnapshot.reason = $('aog-reason').value;
  const published = aogStore.days[aogDraft.day]?.published,
    saved =
      published?.savedToRegular &&
      (!aogStore.days[aogDraft.day]?.publishedProposalId ||
        aogStore.days[aogDraft.day].publishedProposalId === aogDraft.proposalId) &&
      JSON.stringify(published.entries) === JSON.stringify(aogDraft.entries);
  $('flight-order-status').textContent =
    aogDraft.day +
    ' ／ ' +
    (aogDraft.proposalName ? aogDraft.proposalName + ' ／ ' : '') +
    (saved ? '保存済みのリダイヤ内容から作成' : '未保存の検討内容から作成');
  $('flight-order-reason').value = flightOrderSnapshot.reason || '';
  $('flight-order-sender').value = flightOrderLastSender;
  $('flight-order-notes').value = '';
  regenerateFlightOrder();
  flightOrderDialog.showModal();
}
flightOrderButton.onclick = openFlightOrder;
$('flight-order-close').onclick = () => flightOrderDialog.close();
$('flight-order-regenerate').onclick = regenerateFlightOrder;
$('flight-order-copy').onclick = async () => {
  const text = $('flight-order-output').value;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText)
      await navigator.clipboard.writeText(text);
    else {
      const output = $('flight-order-output');
      output.focus();
      output.select();
      if (typeof document.execCommand !== 'function' || !document.execCommand('copy'))
        throw Error();
    }
    $('flight-order-copy-status').textContent = '全文をコピーしました。';
  } catch (error) {
    $('flight-order-output').focus();
    $('flight-order-output').select();
    $('flight-order-copy-status').textContent = '本文を選択しました。Ctrl+Cでコピーしてください。';
  }
};
$('flight-order-download').onclick = () => {
  if (flightOrderSnapshot)
    download(
      'FlightOrder_' + flightOrderSnapshot.day + '.txt',
      '\ufeff' + $('flight-order-output').value,
      'text/plain;charset=utf-8'
    );
};
