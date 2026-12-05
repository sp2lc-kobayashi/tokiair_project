// @ts-nocheck
/**
 * 利用者の要望により、変更のない72席の確認記録をリセットする。
 * ほかのブロックと履歴は残す。
 */

(function resetNoop72SeatConfirmations() {
  if (!seatChangeWritable || localStorage.getItem('toki-reset-green72-v2')) return;
  const before = structuredClone(seatChangeStore),
    next = structuredClone(seatChangeStore);
  let count = 0;
  for (const item of Object.values(next.entries)) {
    const a = item.approved;
    if (!a || a.seats !== 72) continue;
    item.history.push({
      action: 'reset',
      time: new Date().toISOString(),
      actor: 'リセット',
      seats: 72,
      blocked: 0,
      reason: '変更のない72席表示を通常表示に戻す',
      requestId: a.id,
    });
    delete item.approved;
    count++;
  }
  if (!count) {
    localStorage.setItem('toki-reset-green72-v2', '1');
    return;
  }
  try {
    if (!localStorage.getItem('toki-before-green72-seat-reset-v2'))
      localStorage.setItem('toki-before-green72-seat-reset-v2', JSON.stringify(before));
    localStorage.setItem(SEAT_REQUESTS_KEY, JSON.stringify(next));
    seatChangeStore = next;
    localStorage.setItem('toki-reset-green72-v2', '1');
    if (showingIntegrated) renderIntegratedSchedule();
  } catch (e) {
    toast('72席の表示をリセットできませんでした。');
  }
})();
