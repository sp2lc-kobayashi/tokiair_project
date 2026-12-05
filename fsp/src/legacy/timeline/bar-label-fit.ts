// @ts-nocheck
/**
 * 便バーのラベルを、バー内に収める。
 * 時刻に基づくバーの幅とドラッグ対象は変えない。
 */

(() => {
  const style = document.createElement('style');
  style.textContent =
    'main .flight.flight-label-compact{padding-left:2px;padding-right:2px}main .flight .flight-label-fitted{display:block;white-space:nowrap;text-align:left;width:max-content;max-width:none;pointer-events:none}main .flight.flight-label-overflow{overflow:visible}main .flight .flight-label-callout{position:relative;z-index:3;background:var(--flight-label-background);color:var(--flight-label-color);border-radius:3px;padding:0 3px;font-size:11px;line-height:13px;font-weight:700;box-shadow:0 1px 2px #14203338}main .flight-block-badge{display:none}main .flight.flight-block-below{overflow:visible}main .flight-block-below .flight-block-inline{display:none}main .flight-block-below .flight-block-badge{display:block;position:absolute;left:50%;top:calc(100% + 2px);transform:translateX(-50%);padding:0 4px;border-radius:4px;background:var(--flight-label-background);color:var(--flight-label-color);font-size:10px;font-weight:700;line-height:12px;white-space:nowrap;pointer-events:none}';
  document.head.appendChild(style);
  const observed = new Set();
  let pending = false;
  function fit() {
    pending = false;
    const tracks = new Set();
    for (const bar of observed) {
      if (!bar.isConnected) {
        resize.unobserve(bar);
        observed.delete(bar);
        continue;
      }
      if (!bar.clientWidth) continue;
      bar.classList.toggle('flight-label-compact', bar.clientWidth < 90);
      const css = getComputedStyle(bar),
        available = bar.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const blockLine = bar.querySelector('.flight-bar-block');
      bar.classList.remove('flight-block-below');
      if (blockLine && bar.querySelector('.flight-block-badge')) {
        blockLine.classList.add('flight-label-fitted');
        blockLine.classList.remove('flight-label-callout');
        bar.classList.toggle('flight-block-below', blockLine.offsetWidth > available);
      }
      let labelOverflows = false;
      const track = bar.closest('.track,.compare-track');
      if (track) tracks.add(track);
      bar.style.setProperty('--flight-label-background', css.backgroundColor);
      bar.style.setProperty('--flight-label-color', css.color);
      for (const line of bar.querySelectorAll('.flight-bar-line')) {
        line.classList.add('flight-label-fitted');
        line.classList.remove('flight-label-callout');
        const width = line.offsetWidth;
        const showCallout = width > available && line.textContent.trim() !== '';
        if (showCallout) {
          line.classList.add('flight-label-callout');
          labelOverflows = true;
        }
      }
      bar.classList.toggle('flight-label-overflow', labelOverflows);
    }
    for (const track of tracks) {
      const labels = [
        ...track.querySelectorAll('.flight-label-callout,.flight-block-below .flight-block-badge'),
      ].map((line) => line.getBoundingClientRect());
      for (const gap of track.querySelectorAll('.palette-gap,.flight-gap,.preview-flight-gap')) {
        gap.style.translate = '';
        const box = gap.getBoundingClientRect();
        const overlapping = labels.filter(
          (label) =>
            label.left < box.right &&
            label.right > box.left &&
            label.bottom > box.top &&
            label.top < box.bottom
        );
        if (!overlapping.length) continue;
        const bottom = Math.max(
          ...labels
            .filter(
              (label) => label.left < box.right && label.right > box.left && label.bottom > box.top
            )
            .map((label) => label.bottom)
        );
        gap.style.translate = `0 ${Math.ceil(bottom - box.top + 1)}px`;
      }
    }
  }
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(fit);
    }
  }
  const resize = new ResizeObserver(schedule);
  function scan() {
    for (const bar of document.querySelectorAll('main .flight'))
      if (!observed.has(bar)) {
        observed.add(bar);
        resize.observe(bar);
      }
    schedule();
  }
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  if (document.fonts) document.fonts.ready.then(schedule);
  scan();
})();
