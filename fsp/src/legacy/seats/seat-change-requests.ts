// @ts-nocheck
/**
 * 座席数の計画変更を、名前付きの審査フローで管理する。
 * 承認すると、有効な座席数の合計に反映される。
 */

const SEAT_REQUESTS_KEY = 'toki-seat-change-requests-v1';
let seatChangeStore = { version: 1, entries: {} },
  seatChangeWritable = true;
function readSeatChangeStore(raw = localStorage.getItem(SEAT_REQUESTS_KEY)) {
  if (!raw) return { version: 1, entries: {} };
  const data = JSON.parse(raw);
  if (
    !data ||
    data.version !== 1 ||
    !data.entries ||
    typeof data.entries !== 'object' ||
    Array.isArray(data.entries)
  )
    throw Error('座席数変更の保存データを確認してください。');
  for (const item of Object.values(data.entries)) {
    if (!item || !Array.isArray(item.history)) throw Error('座席数変更の履歴を確認してください。');
    for (const entry of [item.pending, item.approved].filter(Boolean))
      if (
        !Number.isInteger(entry.seats) ||
        entry.seats < 0 ||
        entry.seats > 100 ||
        typeof entry.reason !== 'string' ||
        !entry.reason.trim() ||
        typeof entry.applicant !== 'string' ||
        !entry.applicant.trim()
      )
        throw Error('座席数変更のリクエストデータを確認してください。');
  }
  for (const item of Object.values(data.entries))
    for (const entry of [item.pending, item.approved].filter(Boolean)) {
      if (
        entry.blocked === undefined &&
        Number.isInteger(entry.autoBaseAtSubmit) &&
        entry.autoBaseAtSubmit >= entry.seats
      )
        entry.blocked = entry.autoBaseAtSubmit - entry.seats;
      if (
        entry.blocked !== undefined &&
        (!Number.isInteger(entry.blocked) || entry.blocked < 0 || entry.blocked > 100)
      )
        throw Error('ブロック席数の保存データを確認してください。');
    }
  return data;
}
try {
  seatChangeStore = readSeatChangeStore();
} catch (e) {
  seatChangeWritable = false;
  toast(e.message + ' 既存データは上書きしません。');
}
function seatChangeKey(day, flight) {
  return JSON.stringify([day.planId, day.day, flight.id, flight.from, flight.to]);
}
function seatTime(value) {
  return value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '';
}
function effectiveSeatCount(entry, base) {
  return entry
    ? Number.isInteger(entry.blocked) && Number.isInteger(base)
      ? Math.max(0, base - entry.blocked)
      : entry.seats
    : base;
}
function seatBlockDescription(entry, base) {
  return (
    (Number.isInteger(entry.blocked) ? 'ブロック' + entry.blocked + '席 ／ ' : '') +
    '提供' +
    effectiveSeatCount(entry, base) +
    '席'
  );
}
function seatAuditText(item, base) {
  if (!item) return '';
  const lines = [];
  if (item.approved) {
    const a = item.approved;
    lines.push(
      '確認済み：' +
        seatBlockDescription(a, base) +
        ' ／ リクエスト者：' +
        a.applicant +
        ' ／ 理由：' +
        a.reason +
        ' ／ 確認者：' +
        a.acceptedBy +
        ' ／ ' +
        seatTime(a.acceptedAt)
    );
  }
  if (item.pending) {
    const p = item.pending;
    lines.push(
      '未確認：' +
        seatBlockDescription(p, base) +
        ' ／ リクエスト者：' +
        p.applicant +
        ' ／ 理由：' +
        p.reason +
        ' ／ ' +
        seatTime(p.submittedAt)
    );
  }
  return lines.join('\n');
}
function buildSeatRequestCell(day, flight, base) {
  const key = seatChangeKey(day, flight),
    item = seatChangeStore.entries[key],
    effective = effectiveSeatCount(item?.approved, base),
    status = item?.pending
      ? 'pending'
      : item?.approved && Number.isInteger(base) && Number.isInteger(effective) && effective < base
        ? 'accepted'
        : '',
    label = effective === null ? '未設定' : String(effective),
    audit = seatAuditText(item, base);
  return {
    text: item?.pending
      ? label + '→' + effectiveSeatCount(item.pending, base)
      : effective === null
        ? '未設定'
        : effective,
    effectiveSeats: effective,
    baseSeats: base,
    seatRequestKey: key,
    seatStatus: status,
    seatAudit: audit,
    detail:
      '自動計算：' +
      (base === null ? '未設定' : base + '席') +
      (audit ? '\n' + audit : '\n右クリックで座席ブロック'),
  };
}
const seatReviewDialog = document.createElement('dialog');
seatReviewDialog.id = 'seat-review-dialog';
seatReviewDialog.innerHTML =
  '<h2>座席ブロックのリクエスト</h2><p id="seat-review-heading"></p><div id="seat-review-status"></div><div class="seat-review-form"><label>ブロックする席数<input id="seat-review-seats" type="number" min="0" max="100" step="1"></label><label>リクエスト者<input id="seat-review-applicant" maxlength="60" placeholder="氏名"></label><label class="seat-review-reason">ブロック理由<textarea id="seat-review-reason" rows="2" maxlength="500"></textarea></label></div><p id="seat-review-result" class="muted"></p><div class="actions"><button id="seat-review-submit" class="primary">ブロックをリクエスト</button><button id="seat-review-auto">ブロックを0席にする</button><button id="seat-review-withdraw">リクエストを取り下げる</button></div><div id="seat-review-accept-area"><label>確認者<input id="seat-review-approver" maxlength="60" placeholder="確認する方の氏名"></label><button id="seat-review-accept">確認済みにする</button><span class="muted">確認後に座席数・合計へ反映</span></div><details class="seat-review-history"><summary>変更・確認履歴</summary><div id="seat-review-history"></div></details><div class="actions"><button id="seat-review-close">閉じる</button></div>';
document.body.appendChild(seatReviewDialog);
let seatReviewContext = null;
function currentSeatReviewCell() {
  if (!seatReviewContext) return null;
  const key = seatReviewContext.key;
  for (const row of integratedModel?.rows || [])
    for (const cell of row.cells) if (cell.seatRequestKey === key) return cell;
  return null;
}
function refreshSeatReviewDialog() {
  const context = seatReviewContext;
  if (!context) return;
  const cell = currentSeatReviewCell(),
    item = seatChangeStore.entries[context.key] || { history: [] },
    pending = item.pending;
  context.pendingId = pending?.id || '';
  $('seat-review-heading').textContent = context.heading;
  $('seat-review-status').textContent =
    '自動計算：' +
    (cell?.baseSeats === null ? '未設定' : cell?.baseSeats + '席') +
    ' ／ 現在の提供席数：' +
    (cell?.effectiveSeats === null ? '未設定' : cell?.effectiveSeats + '席') +
    '\n' +
    seatAuditText(item, cell?.baseSeats);
  $('seat-review-seats').value =
    pending?.blocked ??
    item.approved?.blocked ??
    (Number.isInteger(cell?.baseSeats) && Number.isInteger(cell?.effectiveSeats)
      ? Math.max(0, cell.baseSeats - cell.effectiveSeats)
      : 0);
  $('seat-review-seats').max = Number.isInteger(cell?.baseSeats) ? cell.baseSeats : 0;
  updateSeatBlockPreview();
  $('seat-review-applicant').value = pending?.applicant || '';
  $('seat-review-reason').value = pending?.reason || '';
  $('seat-review-approver').value = '';
  $('seat-review-accept-area').hidden = !pending;
  $('seat-review-withdraw').hidden = !pending;
  $('seat-review-auto').disabled = cell?.baseSeats === null || !seatChangeWritable;
  $('seat-review-submit').disabled = !seatChangeWritable || !Number.isInteger(cell?.baseSeats);
  $('seat-review-accept').disabled = !seatChangeWritable || !Number.isInteger(cell?.baseSeats);
  $('seat-review-history').innerHTML =
    [...item.history]
      .reverse()
      .map(
        (h) =>
          '<div><strong>' +
          esc(
            { submit: 'リクエスト', accept: '確認済み', withdraw: '取り下げ', reset: 'リセット' }[
              h.action
            ] || h.action
          ) +
          '</strong> ' +
          esc(
            seatTime(h.time) +
              ' ／ ' +
              h.actor +
              ' ／ ' +
              (Number.isInteger(h.blocked)
                ? 'ブロック' + h.blocked + '席（提供' + h.seats + '席）'
                : '提供' + h.seats + '席') +
              ' ／ ' +
              h.reason
          ) +
          '</div>'
      )
      .join('') || '<p class="muted">履歴なし</p>';
}
function openSeatReview(cell) {
  const value =
      integratedModel?.rows[Number(cell.dataset.seatRequestRow)]?.cells[
        Number(cell.dataset.seatRequestDay)
      ],
    row = integratedModel?.rows[Number(cell.dataset.seatRequestRow)],
    day = integratedModel?.days[Number(cell.dataset.seatRequestDay)];
  if (!value || value.seatRequestKey !== cell.dataset.seatRequestKey) return;
  seatReviewContext = {
    key: value.seatRequestKey,
    pendingId: '',
    heading: day.day + ' ／ ' + row.detail + ' ／ ' + row.label,
  };
  try {
    seatChangeStore = readSeatChangeStore();
  } catch (e) {
    toast(e.message);
  }
  refreshSeatReviewDialog();
  seatReviewDialog.showModal();
}
function persistSeatReviewChange(action) {
  if (!seatReviewContext || !seatChangeWritable) return false;
  const before = structuredClone(seatChangeStore);
  try {
    const latest = readSeatChangeStore(),
      key = seatReviewContext.key;
    if ((latest.entries[key]?.pending?.id || '') !== seatReviewContext.pendingId) {
      seatChangeStore = latest;
      renderIntegratedSchedule();
      refreshSeatReviewDialog();
      const stale = Error('リクエスト内容が更新されています。最新の内容を確認してください。');
      stale.keepLatest = true;
      throw stale;
    }
    seatChangeStore = latest;
    const item = seatChangeStore.entries[key] || { history: [] };
    action(item);
    seatChangeStore.entries[key] = item;
    localStorage.setItem(SEAT_REQUESTS_KEY, JSON.stringify(seatChangeStore));
    const grid = $('integrated-grid'),
      left = grid.scrollLeft,
      top = grid.scrollTop;
    renderIntegratedSchedule();
    markIntegratedFleetSelection();
    grid.scrollLeft = left;
    grid.scrollTop = top;
    refreshSeatReviewDialog();
    Toki.refreshSeasonCalendar?.();
    return true;
  } catch (e) {
    if (!e.keepLatest) seatChangeStore = before;
    toast(e.message || '座席数変更を保存できませんでした。');
    return false;
  }
}
function updateSeatBlockPreview() {
  const cell = currentSeatReviewCell(),
    raw = $('seat-review-seats').value.trim(),
    blocked = Number(raw);
  $('seat-review-result').textContent = !Number.isInteger(cell?.baseSeats)
    ? '機材・座席数が未設定です。先に機材を設定してください。'
    : raw && Number.isInteger(blocked) && blocked >= 0 && blocked <= cell.baseSeats
      ? '確認後の提供席数：' +
        cell.baseSeats +
        ' − ' +
        blocked +
        ' ＝ ' +
        (cell.baseSeats - blocked) +
        '席'
      : 'ブロック席数は0〜' + cell.baseSeats + '席で入力してください。';
}
$('seat-review-seats').oninput = updateSeatBlockPreview;
$('seat-review-submit').onclick = () => {
  const raw = $('seat-review-seats').value.trim(),
    blocked = Number(raw),
    applicant = $('seat-review-applicant').value.trim(),
    reason = $('seat-review-reason').value.trim(),
    cell = currentSeatReviewCell();
  if (!Number.isInteger(cell?.baseSeats)) {
    toast('先に機材・座席数を設定してください。');
    return;
  }
  if (!raw || !Number.isInteger(blocked) || blocked < 0 || blocked > cell.baseSeats) {
    toast('ブロック席数は0〜' + cell.baseSeats + 'の整数で入力してください。');
    return;
  }
  if (!applicant || !reason) {
    toast('リクエスト者とブロック理由を入力してください。');
    return;
  }
  const seats = cell.baseSeats - blocked;
  if (seats === cell.effectiveSeats) {
    toast('現在と異なるブロック席数を入力してください。');
    return;
  }
  persistSeatReviewChange((item) => {
    const request = {
      id: 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      seats,
      blocked,
      applicant,
      reason,
      submittedAt: new Date().toISOString(),
      baseAtSubmit: cell.effectiveSeats,
      autoBaseAtSubmit: cell.baseSeats,
    };
    item.pending = request;
    item.history.push({
      action: 'submit',
      time: request.submittedAt,
      actor: applicant,
      seats,
      blocked,
      reason,
      requestId: request.id,
    });
  });
};
$('seat-review-accept').onclick = () => {
  const pending = seatChangeStore.entries[seatReviewContext?.key]?.pending,
    cell = currentSeatReviewCell(),
    actor = $('seat-review-approver').value.trim();
  if (!pending) return;
  if (!actor) {
    toast('確認者の氏名を入力してください。');
    return;
  }
  if (actor.normalize('NFKC').toLowerCase() === pending.applicant.normalize('NFKC').toLowerCase()) {
    toast('リクエスト者とは別の確認者が確認してください。');
    return;
  }
  if (
    $('seat-review-seats').value.trim() !==
      String(
        pending.blocked ??
          Math.max(0, (pending.autoBaseAtSubmit ?? cell?.baseSeats ?? 0) - pending.seats)
      ) ||
    $('seat-review-reason').value.trim() !== pending.reason ||
    $('seat-review-applicant').value.trim() !== pending.applicant
  ) {
    toast('内容を変更した場合は、先に変更をリクエストしてください。');
    return;
  }
  if (
    cell?.effectiveSeats !== pending.baseAtSubmit ||
    cell?.baseSeats !== pending.autoBaseAtSubmit
  ) {
    toast('機材などの前提が変わっています。内容を確認して再リクエストしてください。');
    return;
  }
  persistSeatReviewChange((item) => {
    const time = new Date().toISOString();
    item.approved = { ...item.pending, acceptedBy: actor, acceptedAt: time };
    item.history.push({
      action: 'accept',
      time,
      actor,
      seats: item.pending.seats,
      blocked: item.pending.blocked,
      reason: item.pending.reason,
      requestId: item.pending.id,
    });
    delete item.pending;
  });
};
$('seat-review-withdraw').onclick = () => {
  const pending = seatChangeStore.entries[seatReviewContext?.key]?.pending;
  if (!pending) return;
  persistSeatReviewChange((item) => {
    item.history.push({
      action: 'withdraw',
      time: new Date().toISOString(),
      actor: $('seat-review-applicant').value.trim() || pending.applicant,
      seats: pending.seats,
      blocked: pending.blocked,
      reason: pending.reason,
      requestId: pending.id,
    });
    delete item.pending;
  });
};
$('seat-review-auto').onclick = () => {
  const cell = currentSeatReviewCell();
  if (cell?.baseSeats === null) return;
  $('seat-review-seats').value = 0;
  $('seat-review-reason').value = '座席ブロックを解除する';
  updateSeatBlockPreview();
  $('seat-review-applicant').focus();
};
$('seat-review-close').onclick = () => seatReviewDialog.close();
let selectedSeatRequestKey = '';
const seatBlockContextMenu = document.createElement('div');
seatBlockContextMenu.id = 'seat-block-context-menu';
seatBlockContextMenu.className = 'plan-context-menu';
seatBlockContextMenu.hidden = true;
seatBlockContextMenu.setAttribute('role', 'menu');
seatBlockContextMenu.innerHTML =
  '<button id="seat-block-context-open" type="button" role="menuitem">座席ブロック</button><button id="seat-block-context-cancel" type="button" role="menuitem">座席ブロックをキャンセル</button>';
document.body.appendChild(seatBlockContextMenu);
function markSelectedSeatCell() {
  for (const cell of $('integrated-grid').querySelectorAll('[data-seat-request-key]')) {
    const selected = cell.dataset.seatRequestKey === selectedSeatRequestKey;
    cell.classList.toggle('seat-cell-selected', selected);
    cell.setAttribute('aria-selected', String(selected));
  }
}
function selectSeatCell(cell) {
  selectedSeatRequestKey = cell.dataset.seatRequestKey;
  markSelectedSeatCell();
}
function closeSeatBlockContext() {
  seatBlockContextMenu.hidden = true;
}
function showSeatBlockContext(cell, x, y) {
  selectSeatCell(cell);
  const item = seatChangeStore.entries[selectedSeatRequestKey];
  $('seat-block-context-cancel').disabled =
    !seatChangeWritable || (!item?.approved && !item?.pending);
  seatBlockContextMenu.hidden = false;
  seatBlockContextMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - 200)) + 'px';
  seatBlockContextMenu.style.top =
    Math.max(8, Math.min(y, window.innerHeight - seatBlockContextMenu.offsetHeight - 8)) + 'px';
  $('seat-block-context-open').focus();
}
$('integrated-grid').addEventListener('click', (e) => {
  const cell = e.target.closest('[data-seat-request-key]');
  if (cell) {
    selectSeatCell(cell);
    closeSeatBlockContext();
  }
});
$('integrated-grid').addEventListener('contextmenu', (e) => {
  const cell = e.target.closest('[data-seat-request-key]');
  if (!cell) return;
  e.preventDefault();
  showSeatBlockContext(cell, e.clientX, e.clientY);
});
$('integrated-grid').addEventListener('keydown', (e) => {
  const cell = e.target.closest('[data-seat-request-key]');
  if (!cell) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    selectSeatCell(cell);
  } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
    e.preventDefault();
    const rect = cell.getBoundingClientRect();
    showSeatBlockContext(cell, rect.left, rect.bottom);
  }
});
$('seat-block-context-open').onclick = () => {
  closeSeatBlockContext();
  if (!showingIntegrated) return;
  const cell = [...$('integrated-grid').querySelectorAll('[data-seat-request-key]')].find(
    (c) => c.dataset.seatRequestKey === selectedSeatRequestKey
  );
  if (cell) openSeatReview(cell);
};
$('seat-block-context-cancel').onclick = () => {
  const key = selectedSeatRequestKey;
  closeSeatBlockContext();
  if (!showingIntegrated || !key || !seatChangeWritable) return;
  try {
    const latest = readSeatChangeStore(),
      item = latest.entries[key];
    if (!item?.approved && !item?.pending) return;
    item.history.push({
      action: 'reset',
      time: new Date().toISOString(),
      actor: '右クリックでキャンセル',
      reason: '座席ブロックを解除',
      seats: null,
    });
    delete item.approved;
    delete item.pending;
    localStorage.setItem(SEAT_REQUESTS_KEY, JSON.stringify(latest));
    seatChangeStore = latest;
    const grid = $('integrated-grid'),
      left = grid.scrollLeft,
      top = grid.scrollTop;
    renderIntegratedSchedule();
    grid.scrollLeft = left;
    grid.scrollTop = top;
    Toki.refreshSeasonCalendar?.();
    toast('座席ブロックを解除しました。');
  } catch (error) {
    toast(error.message || '座席ブロックを解除できませんでした。');
  }
};
document.addEventListener('pointerdown', (e) => {
  if (!seatBlockContextMenu.contains(e.target)) closeSeatBlockContext();
});
document.addEventListener('scroll', closeSeatBlockContext, true);
window.addEventListener('resize', closeSeatBlockContext);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeSeatBlockContext();
    selectedSeatRequestKey = '';
    markSelectedSeatCell();
  }
});
const renderBeforeSeatSelection = renderIntegratedSchedule;
renderIntegratedSchedule = function () {
  renderBeforeSeatSelection();
  markSelectedSeatCell();
};
