// @ts-nocheck
/**
 * 統合スケジュールの表とタイムラインの境界を、ドラッグで変更できるようにする。
 * ダイヤのデータとは無関係である。
 */

let integratedSplitRatio = 0.7;
try {
  const n = Number(localStorage.getItem('toki-integrated-split-ratio'));
  if (n >= 0.15 && n <= 0.85) integratedSplitRatio = n;
} catch (e) {}
const integratedSplitHandle = document.createElement('div');
integratedSplitHandle.id = 'integrated-split-handle';
integratedSplitHandle.tabIndex = 0;
integratedSplitHandle.setAttribute('role', 'separator');
integratedSplitHandle.setAttribute('aria-label', '上下の表示割合を調整');
integratedSplitHandle.setAttribute('aria-orientation', 'horizontal');
integratedSplitHandle.setAttribute('aria-valuemin', '15');
integratedSplitHandle.setAttribute('aria-valuemax', '85');
integratedSplitHandle.title = 'ドラッグで上下の高さを調整（ダブルクリックで7：3）';
integratedSplitHandle.innerHTML = '<span></span>';
$('integrated-day-preview').insertAdjacentElement('beforebegin', integratedSplitHandle);
function applyIntegratedSplit(ratio, persist = false) {
  integratedSplitRatio = Math.min(0.85, Math.max(0.15, ratio));
  $('integrated-page').style.setProperty('--integrated-top-share', String(integratedSplitRatio));
  $('integrated-page').style.setProperty(
    '--integrated-bottom-share',
    String(1 - integratedSplitRatio)
  );
  integratedSplitHandle.setAttribute(
    'aria-valuenow',
    String(Math.round(integratedSplitRatio * 100))
  );
  integratedSplitHandle.setAttribute(
    'aria-valuetext',
    '上 ' +
      Math.round(integratedSplitRatio * 100) +
      '％ ／ 下 ' +
      Math.round((1 - integratedSplitRatio) * 100) +
      '％'
  );
  if (persist)
    try {
      localStorage.setItem('toki-integrated-split-ratio', String(integratedSplitRatio));
    } catch (e) {}
}
let integratedSplitDrag = null;
integratedSplitHandle.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  const top = $('integrated-grid').getBoundingClientRect(),
    bottom = $('integrated-day-preview').getBoundingClientRect(),
    handle = integratedSplitHandle.getBoundingClientRect();
  integratedSplitDrag = {
    pointer: e.pointerId,
    start: e.clientY,
    ratio: integratedSplitRatio,
    height: top.height + bottom.height,
  };
  integratedSplitHandle.setPointerCapture?.(e.pointerId);
  document.body.classList.add('integrated-split-dragging');
});
integratedSplitHandle.addEventListener('pointermove', (e) => {
  if (!integratedSplitDrag || e.pointerId !== integratedSplitDrag.pointer) return;
  e.preventDefault();
  applyIntegratedSplit(
    integratedSplitDrag.ratio +
      (e.clientY - integratedSplitDrag.start) / Math.max(1, integratedSplitDrag.height)
  );
});
function finishIntegratedSplit(e) {
  if (!integratedSplitDrag) return;
  if (e?.pointerId !== undefined && e.pointerId !== integratedSplitDrag.pointer) return;
  const pointer = integratedSplitDrag.pointer;
  integratedSplitDrag = null;
  document.body.classList.remove('integrated-split-dragging');
  if (integratedSplitHandle.hasPointerCapture?.(pointer))
    integratedSplitHandle.releasePointerCapture(pointer);
  applyIntegratedSplit(integratedSplitRatio, true);
}
integratedSplitHandle.addEventListener('pointerup', finishIntegratedSplit);
integratedSplitHandle.addEventListener('pointercancel', finishIntegratedSplit);
integratedSplitHandle.addEventListener('lostpointercapture', finishIntegratedSplit);
integratedSplitHandle.addEventListener('dblclick', () => applyIntegratedSplit(0.7, true));
integratedSplitHandle.addEventListener('keydown', (e) => {
  if (!['ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
  e.preventDefault();
  applyIntegratedSplit(
    e.key === 'Home' ? 0.7 : integratedSplitRatio + (e.key === 'ArrowDown' ? 0.05 : -0.05),
    true
  );
});
applyIntegratedSplit(integratedSplitRatio);
