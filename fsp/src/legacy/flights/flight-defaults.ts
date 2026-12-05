// @ts-nocheck
/**
 * 便名ごとの既定値を管理する。既定値はシーズンをまたいで共有される。
 */

let flightDefaults = {};
try {
  flightDefaults = JSON.parse(localStorage.getItem('toki-flight-defaults-v1') || '{}');
} catch (e) {}
Toki.normalizeFlightNumber = (value) => {
  const code = String(value).normalize('NFKC').trim().toUpperCase();
  return /^\d+$/.test(code) ? 'BV' + code : code;
};
Toki.registeredFlightColor = (flight) => {
  const id = Toki.normalizeFlightNumber(flight.name || flight.id);
  const preset = flightDefaults[id];
  if (
    preset?.from === flight.from &&
    preset?.to === flight.to &&
    /^#[0-9a-f]{6}$/i.test(preset.color)
  )
    return preset.color;
};
Toki.applyFlightDefaults = (flight) => {
  const key = Toki.normalizeFlightNumber(flight.id),
    preset =
      flightDefaults[key] ||
      Object.entries(flightDefaults).find(([id]) => Toki.normalizeFlightNumber(id) === key)?.[1];
  if (!preset) return false;
  const arr = arrival(flight.dep, preset.block);
  flight.from = preset.from;
  flight.to = preset.to;
  flight.arr = arr;
  delete flight.blockUnset;
  delete flight.manualColor;
  flight.color = preset.color || defaultRouteColor(flight.from, flight.to);
  return true;
};

function showFlightDefaults() {
  $('default-from').innerHTML = airportOptions('KIJ');
  $('default-to').innerHTML = airportOptions('NGO');
  setDefaultColor('#e4c13b');
  renderFlightDefaults();
  showSettingsPage(true);
}
function renderFlightDefaults() {
  $('flight-defaults-list').innerHTML = Object.entries(flightDefaults)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(
      ([id, p]) =>
        `<tr><td><strong>${esc(id)}</strong></td><td>${esc(airports[p.from])} → ${esc(airports[p.to])}</td><td>${formatBlock(p.block)}</td><td><i style="display:inline-block;width:16px;height:16px;border-radius:3px;background:${p.color || defaultRouteColor(p.from, p.to)}" aria-label="バー色"></i></td><td><button data-default-edit="${esc(id)}">編集</button> <button data-default-delete="${esc(id)}">削除</button></td></tr>`
    )
    .join('');
}
$('flight-defaults-open').onclick = showFlightDefaults;
$('flight-defaults-close').onclick = () => showSettingsPage(false);
$('default-save').onclick = () => {
  try {
    const number = $('default-number').value.trim();
    if (!/^\d{1,6}$/.test(number)) throw Error('便名は数字1〜6桁で入力してください。');
    const from = $('default-from').value,
      to = $('default-to').value,
      block = parseBlock($('default-block').value.trim());
    if (!airports[from] || !airports[to] || from === to)
      throw Error('出発・到着空港を確認してください。');
    arrival('00:00', block);
    const next = {
      ...flightDefaults,
      ['BV' + number]: { from, to, block, color: $('default-color').value },
    };
    localStorage.setItem('toki-flight-defaults-v1', JSON.stringify(next));
    flightDefaults = next;
    renderFlightDefaults();
    toast('BV' + number + ' の初期値を保存しました。');
  } catch (e) {
    toast(e.message);
  }
};
$('flight-defaults-list').onclick = (e) => {
  const edit = e.target.closest('[data-default-edit]'),
    remove = e.target.closest('[data-default-delete]');
  if (edit) {
    const id = edit.dataset.defaultEdit,
      p = flightDefaults[id];
    $('default-number').value = id.slice(2);
    $('default-from').value = p.from;
    $('default-to').value = p.to;
    $('default-block').value = formatBlock(p.block);
    setDefaultColor(p.color || defaultRouteColor(p.from, p.to));
  }
  if (remove) {
    const next = { ...flightDefaults };
    delete next[remove.dataset.defaultDelete];
    try {
      localStorage.setItem('toki-flight-defaults-v1', JSON.stringify(next));
      flightDefaults = next;
      renderFlightDefaults();
    } catch (e) {
      toast('保存できませんでした。');
    }
  }
};

function defaultRouteColor(from, to) {
  return (
    { UKB: '#739b35', NGO: '#e4c13b', OKD: '#5373af' }[from === 'KIJ' ? to : from] || '#5373af'
  );
}
for (const id of ['default-from', 'default-to'])
  $(id).onchange = () => {
    setDefaultColor(defaultRouteColor($('default-from').value, $('default-to').value));
  };

function setDefaultColor(color) {
  $('default-color').value = color;
  $('default-color-palette').innerHTML = barPalette
    .map(
      ([value, name]) =>
        `<button type="button" class="default-color-swatch ${value === color ? 'selected' : ''}" data-default-color="${value}" style="background:${value}" title="${name}" aria-label="${name}" aria-pressed="${value === color}"></button>`
    )
    .join('');
}
$('default-color-palette').onclick = (e) => {
  const button = e.target.closest('[data-default-color]');
  if (button) setDefaultColor(button.dataset.defaultColor);
};

// Register a single context-clicked flight without changing its schedule.
const barDefaultDialog = document.createElement('dialog');
barDefaultDialog.id = 'bar-default-dialog';
barDefaultDialog.style.cssText =
  'width:min(460px,90vw);padding:24px;border:1px solid #ccd8e8;border-radius:12px';
barDefaultDialog.innerHTML =
  '<h3>便名登録に追加</h3><p id="bar-default-description"></p><p id="bar-default-error" style="color:#c72236" role="alert"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button id="bar-default-save">登録</button><button id="bar-default-close">閉じる</button></div>';
document.body.appendChild(barDefaultDialog);
let barDefaultCandidate = null;
function registerBarFlightDefault(flight) {
  barDefaultCandidate = null;
  $('bar-default-error').textContent = '';
  $('bar-default-save').disabled = true;
  try {
    if (!flight) throw Error('対象の便が見つかりません。');
    const id = Toki.normalizeFlightNumber(flight.id),
      from = flight.from,
      to = flight.to;
    if (!/^BV\d{1,6}$/.test(id))
      throw Error('便名をBVと数字1〜6桁で設定してから登録してください。');
    if (!airports[from] || !airports[to] || from === to)
      throw Error('出発・到着空港を設定してから登録してください。');
    const time = (value) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
        throw Error('出発・到着時刻を確認してください。');
      return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    };
    const block = time(flight.arr) - time(flight.dep);
    if (flight.blockUnset || block <= 0)
      throw Error('ブロックタイムを設定してから登録してください。');
    const color = /^#[0-9a-f]{6}$/i.test(flight.color || '')
      ? flight.color
      : defaultRouteColor(from, to);
    barDefaultCandidate = { id, preset: { from, to, block, color } };
    const exists = Object.keys(flightDefaults).some(
      (key) => Toki.normalizeFlightNumber(key) === id
    );
    $('bar-default-description').textContent =
      id +
      ' ／ ' +
      from +
      ' → ' +
      to +
      ' ／ BT ' +
      formatBlock(block) +
      (exists ? '。登録済みの便名の内容を更新します。' : ' を設定の便名登録に追加します。');
    $('bar-default-save').textContent = exists ? '更新' : '登録';
    $('bar-default-save').disabled = false;
  } catch (error) {
    $('bar-default-description').textContent = '';
    $('bar-default-error').textContent = error.message;
  }
  barDefaultDialog.showModal();
}
$('bar-default-close').onclick = () => barDefaultDialog.close();
$('bar-default-save').onclick = () => {
  if (!barDefaultCandidate) return;
  try {
    const { id, preset } = barDefaultCandidate,
      next = { ...flightDefaults };
    for (const key of Object.keys(next))
      if (Toki.normalizeFlightNumber(key) === id) delete next[key];
    next[id] = preset;
    localStorage.setItem('toki-flight-defaults-v1', JSON.stringify(next));
    flightDefaults = next;
    renderFlightDefaults();
    barDefaultDialog.close();
    toast(id + ' を便名登録に保存しました。');
  } catch (error) {
    $('bar-default-error').textContent = '登録できませんでした：' + error.message;
  }
};
