// @ts-nocheck
/**
 * 今日(JST)の日付へ移動する。
 * 今日が別のシーズンに属する場合も移動できる。
 */

const headerTodayButton = document.createElement('button');
headerTodayButton.id = 'header-today';
headerTodayButton.type = 'button';
headerTodayButton.textContent = '今日';
headerTodayButton.setAttribute('aria-label', '今日の日付へ移動');
$('editing-date-navigation').prepend(headerTodayButton);
headerTodayButton.onclick = () => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  if (!validDate(today)) {
    toast('今日は表示可能な日付の範囲外です。');
    return;
  }
  const year = Number(today.slice(0, 4));
  for (const y of [year, year - 1])
    for (const kind of ['S', 'W']) {
      if (y < 2026 || y > 2036) continue;
      const range = seasonRange(y, kind);
      if (today >= range.from && today <= range.to && range.available) {
        openSeason(y, kind);
        selectAppliedDate(today);
        return;
      }
    }
  selectAppliedDate(today);
};
