// @ts-nocheck
/**
 * 3つのデータページで、常に表示される日付範囲と、任意のプリセットを共有する。
 */

for (const prefix of ['aircraft-data', 'airport-data', 'flight-data']) {
  const page = $(prefix + '-page'),
    select = $(prefix + '-period'),
    label = select.closest('label');
  select.insertAdjacentHTML('beforeend', '<option value="custom">日付で指定中</option>');
  label.firstChild.textContent = '年度・シーズンで設定 ';
  const panel = document.createElement('section');
  panel.className = 'panel data-date-panel';
  panel.innerHTML =
    '<strong>表示期間</strong><div class="actions data-date-inputs"><label>開始日<input id="' +
    prefix +
    '-from" type="date" min="' +
    START +
    '" max="' +
    END +
    '"></label><span>〜</span><label>終了日<input id="' +
    prefix +
    '-to" type="date" min="' +
    START +
    '" max="' +
    END +
    '"></label></div>';
  const error = document.createElement('p');
  error.className = 'data-date-error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const originalControls = label.parentElement;
  originalControls.before(panel);
  panel.append(label);
  panel.after(error);
  function sync() {
    if (select.value !== 'custom') {
      const range = aircraftDataRange(select.value);
      $(prefix + '-from').value = range.from;
      $(prefix + '-to').value = range.to;
    }
  }
  const previous = select.onchange;
  function refresh() {
    try {
      dataReportRange(prefix);
      page.classList.remove('data-range-invalid');
      error.hidden = true;
      previous?.call(select, new Event('change'));
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
      page.classList.add('data-range-invalid');
    }
  }
  select.onchange = () => {
    sync();
    refresh();
  };
  $(prefix + '-from').onchange = $(prefix + '-to').onchange = () => {
    select.value = 'custom';
    refresh();
  };
  const button = prefix === 'flight-data' ? flightDataButton : $(prefix + '-open'),
    open = button.onclick;
  button.onclick = (...args) => {
    page.classList.remove('data-range-invalid');
    error.hidden = true;
    open?.apply(button, args);
    sync();
  };
  sync();
}
