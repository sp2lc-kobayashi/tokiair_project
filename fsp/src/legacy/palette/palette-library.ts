// @ts-nocheck
/**
 * ダイヤパレット(適用済みダイヤを書き換えない、作業用の独立したダイヤ)を扱う。
 * 保存・編集・履歴を管理する。
 */

let paletteIgnoreClickUntil = 0;
// Independent scratch schedules: never write to the applied plan library.
let showingPalette = false,
  paletteSelection = new Set(),
  paletteDrag = null,
  paletteHistory = [],
  paletteHistoryIndex = -1;
const PALETTE_KEY = 'toki-schedule-palette-v1';
function emptyPalette(name = 'パレット1') {
  return {
    id: 'Q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    turn: state.turn,
    machines: structuredClone(state.machines),
    constraints: structuredClone(state.constraints || []),
    flights: [],
  };
}
let paletteLibrary = { active: '', items: [] };
try {
  const saved = JSON.parse(localStorage.getItem(PALETTE_KEY) || 'null');
  if (
    saved &&
    Array.isArray(saved.items) &&
    saved.items.length &&
    saved.items.every(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        Array.isArray(p.flights) &&
        Array.isArray(p.machines)
    )
  )
    paletteLibrary = saved;
} catch (e) {}
if (!paletteLibrary.items.length) {
  const draft = emptyPalette();
  paletteLibrary = { active: draft.id, items: [draft] };
}
for (const draft of paletteLibrary.items) delete draft.day;
function paletteDraft() {
  return (
    paletteLibrary.items.find((p) => p.id === paletteLibrary.active) || paletteLibrary.items[0]
  );
}
function storePalette() {
  localStorage.setItem(PALETTE_KEY, JSON.stringify(paletteLibrary));
}
const palettePage = document.createElement('div');
palettePage.id = 'palette-page';
palettePage.hidden = true;
palettePage.innerHTML = `<div class="panel-title"><h1>ダイヤパレット</h1><div class="actions"><button id="palette-new">＋ 新規</button><button id="palette-copy">複製</button><button id="palette-delete">削除</button></div></div><div class="actions palette-controls"><select id="palette-drafts" aria-label="作成したパレット"></select><input id="palette-name" maxlength="60" aria-label="パレット名"><label hidden>最低便間 <input id="palette-turn" type="number" min="0" max="240" style="width:55px"> 分</label></div><div class="actions palette-import"><label>年度 <select id="palette-source-year" aria-label="読み込むダイヤの年度">${Array.from(
  { length: 11 },
  (_, i) => 2026 + i
)
  .map((y) => `<option value="${y}">${y}年度</option>`)
  .join(
    ''
  )}</select></label><label>シーズン <select id="palette-source-season" aria-label="読み込むダイヤのシーズン"><option value="S">夏ダイヤ</option><option value="W">冬ダイヤ</option></select></label><label>ダイヤコード <select id="palette-source" aria-label="読み込むダイヤコード"></select></label><button id="palette-load">読込</button><span class="muted">変更はこのブラウザーに自動保存されます</span></div><section class="panel"><div class="panel-title"><span class="planner-page-label palette-page-label">ダイヤパレット</span><input id="palette-memo" class="timeline-memo" type="text" maxlength="500" placeholder="タイトル" aria-label="パレットのメモ"><div class="edit-history-controls palette-history" role="group" aria-label="パレットの編集履歴"><button id="palette-undo" title="戻る" aria-label="戻る">↶</button><button id="palette-redo" title="進む" aria-label="進む">↷</button></div><span id="palette-summary"></span></div><div class="scroll"><div id="palette-timeline" class="timeline"></div></div></section><div id="palette-checks" class="palette-checks"></div><details class="panel" open><summary style="cursor:pointer;font-weight:700">運航便の編集</summary><div class="actions" style="margin:8px 0"><button id="palette-add" class="primary">＋ 便を追加</button></div><div class="scroll"><table><thead><tr><th>便名</th><th>出発空港</th><th>到着空港</th><th>出発</th><th>ブロックタイム</th><th>到着</th><th>機番</th><th>色</th><th></th></tr></thead><tbody id="palette-flights"></tbody></table></div></details>`;
document.querySelector('main').appendChild(palettePage);
const paletteButton = document.createElement('button');
paletteButton.id = 'palette-open';
paletteButton.className = 'season-create';
paletteButton.textContent = 'ダイヤパレット';
document.querySelector('.sidebar-planning-menu').appendChild(paletteButton);
document
  .querySelector('.sidebar-planning-menu')
  .appendChild(document.querySelector('.sidebar-settings-footer'));
function rememberPalette() {
  const json = JSON.stringify(paletteDraft());
  if (paletteHistory[paletteHistoryIndex] !== json) {
    paletteHistory.splice(paletteHistoryIndex + 1);
    paletteHistory.push(json);
    if (paletteHistory.length > 50) paletteHistory.shift();
    paletteHistoryIndex = paletteHistory.length - 1;
  }
}
function resetPaletteHistory() {
  paletteHistory = [];
  paletteHistoryIndex = -1;
  rememberPalette();
  paletteSelection.clear();
}
function commitPalette() {
  try {
    storePalette();
    rememberPalette();
    renderPalette();
  } catch (e) {
    toast('パレットを保存できませんでした。');
  }
}
function paletteOriginalFlights(plan) {
  const data = plan.id === selectedPlan()?.id ? state : plan.data;
  return {
    data,
    flights:
      data.flights ||
      data.periods?.[0]?.flights ||
      Object.values(data.days || {}).find((fs) => fs.length) ||
      [],
  };
}
function paletteUniqueId(value, used) {
  let id = value,
    n = 1;
  while (used.has(id)) {
    id = value + '-' + n++;
  }
  used.add(id);
  return id;
}
function importPalettePlan(plan) {
  if (!plan) return false;
  const { data, flights } = paletteOriginalFlights(plan);
  const draft = {
    ...emptyPalette(plan.name),
    flights: structuredClone(flights),
    machines: structuredClone(data.machines),
    turn: data.turn,
    constraints: structuredClone(data.constraints || []),
  };
  return addPaletteDraft(draft);
}
function renderPalette() {
  const p = paletteDraft(),
    fs = p.flights,
    machineOptions = (id) =>
      '<option value="">未割当</option>' +
      p.machines
        .map(
          (m, index) =>
            `<option value="${esc(m.id)}" ${m.id === id ? 'selected' : ''}>#${index + 1}</option>`
        )
        .join('');
  $('palette-drafts').innerHTML = paletteLibrary.items
    .map(
      (d) =>
        `<option value="${esc(d.id)}" ${d.id === p.id ? 'selected' : ''}>${esc(d.name)}</option>`
    )
    .join('');
  $('palette-name').value = p.name;
  $('palette-memo').value = typeof p.memo === 'string' ? p.memo : '';
  $('palette-turn').value = p.turn;
  refreshPaletteSources();
  const issues = Toki.check(fs, p.machines, p.turn, [], '', p.constraints || []),
    missing = fs.filter((f) => f.blockUnset),
    all = [
      ...missing.map((f) => ({ type: 'warning', text: f.id + '：ブロックタイム未入力' })),
      ...issues,
    ];
  $('palette-checks').innerHTML = all.length
    ? all
        .map(
          (i) =>
            `<div class="issue ${esc(i.type)}"><strong class="issue-severity">${Toki.issueLabel(i.type)}</strong> ${esc(i.text)}</div>`
        )
        .join('')
    : '<div class="good">設定した条件内で不整合はありません。</div>';
  $('palette-summary').textContent =
    fs.length +
    '便 ／ ' +
    formatBlock(
      fs.filter((f) => !f.blockUnset).reduce((n, f) => n + minutes(f.arr) - minutes(f.dep), 0)
    ) +
    ' ／ チェック ' +
    all.length +
    '件';
  const start = Math.min(360, ...fs.map((f) => minutes(f.dep))),
    end = Math.max(1320, ...fs.map((f) => minutes(f.arr))),
    span = end - start;
  $('palette-timeline').innerHTML =
    `<div class="axis"><span>機材</span><div class="hours">${Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => `<span>${clock(start + i * 60)}</span>`).join('')}</div></div>` +
    [...p.machines, { id: '', name: '未割当' }]
      .map((m) => {
        const rows = fs
            .filter((f) => f.aircraft === m.id)
            .sort((a, b) => minutes(a.dep) - minutes(b.dep)),
          ends = [],
          layers = new Map();
        const bars = rows
          .map((f) => {
            let layer = ends.findIndex((e) => e <= minutes(f.dep));
            if (layer < 0) layer = ends.length;
            ends[layer] = minutes(f.arr);
            layers.set(f.id, layer);
            const width = Math.max(0.5, ((minutes(f.arr) - minutes(f.dep)) / span) * 100);
            return `<button type="button" draggable="true" data-palette-flight="${esc(f.id)}" class="flight ${paletteSelection.has(f.id) ? 'palette-selected' : ''}" style="left:${((minutes(f.dep) - start) / span) * 100}%;width:${width}%;top:${8 + layer * 78}px;background:${barColor(f)};color:${barText(barColor(f))}" title="${esc(f.id + ' ' + f.from + '–' + f.to + ' ' + f.dep + '–' + f.arr)}"><span class="flight-bar-line">${esc(f.from + ' - ' + f.to)}</span><span class="flight-bar-line">${f.dep} - ${f.blockUnset ? '' : f.arr}</span><span class="flight-bar-line flight-bar-block"><b>${esc(f.id)}</b> <span class="flight-block-inline">${f.blockUnset ? '' : formatBlock(minutes(f.arr) - minutes(f.dep))}</span></span>${f.blockUnset ? '' : `<span class="flight-block-badge" aria-label="ブロックタイム">${formatBlock(minutes(f.arr) - minutes(f.dep))}</span>`}</button>`;
          })
          .join('');
        const gaps = m.id
          ? rows
              .slice(0, -1)
              .map((f, i) => {
                const next = rows[i + 1],
                  gap = minutes(next.dep) - minutes(f.arr);
                if (f.blockUnset || gap < 0) return '';
                const center = ((minutes(f.arr) + gap / 2 - start) / span) * 100;
                return `<span class="palette-gap" style="left:${center}%;top:${27 + (layers.get(f.id) || 0) * 78}px" title="${esc(f.id + ' - ' + next.id)}">${gap}</span>`;
              })
              .join('')
          : '';
        return `<div class="lane" style="min-height:${Math.max(100, ends.length * 78 + 14)}px"><div class="lane-label">${m.id ? paletteMachineInline(m, rows, p.machines.indexOf(m)) : `<strong>${esc(m.name)}</strong><span class="muted">${rows.length}便</span>`}</div><div class="track" data-palette-machine="${esc(m.id)}" data-palette-start="${start}" data-palette-span="${span}">${bars}${gaps}</div></div>`;
      })
      .join('');
  $('palette-flights').innerHTML = fs
    .map(
      (f, i) =>
        `<tr data-palette-index="${i}"><td><input data-palette-key="id" value="${esc(f.id)}" maxlength="24" aria-label="便名"></td><td class="route-swap-cell"><div class="route-swap-field"><select data-palette-key="from">${airportOptions(f.from)}</select><button type="button" class="route-swap-button" data-route-swap="palette" aria-label="出発空港と到着空港を入れ替え" title="出発空港と到着空港を入れ替え">⇄</button></div></td><td><select data-palette-key="to">${airportOptions(f.to)}</select></td><td><input type="time" data-palette-key="dep" value="${f.dep}"></td><td><input data-palette-key="block" value="${f.blockUnset ? '' : formatBlock(minutes(f.arr) - minutes(f.dep))}" placeholder=""></td><td>${f.blockUnset ? '' : f.arr}</td><td><select data-palette-key="aircraft">${machineOptions(f.aircraft)}</select></td><td><select data-palette-key="color" aria-label="バー色">${barPalette.map(([color, label]) => `<option value="${color}" ${barColor(f) === color ? 'selected' : ''}>${label}</option>`).join('')}</select><i class="palette-swatch" style="background:${barColor(f)}"></i></td><td><button data-palette-delete="${i}">削除</button></td></tr>`
    )
    .join('');
  $('palette-undo').disabled = paletteHistoryIndex <= 0;
  $('palette-redo').disabled = paletteHistoryIndex >= paletteHistory.length - 1;
  renderSavedPalettes();
}
function showPalettePage() {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  showingPalette = true;
  document.body.classList.add('palette-mode');
  $('planner-content').hidden = true;
  $('settings-page').hidden = true;
  $('integrated-page').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  palettePage.hidden = false;
  paletteButton.classList.add('palette-active');
  resetPaletteHistory();
  renderPalette();
}
const settingsBeforePalette = showSettingsPage;
showSettingsPage = function (show) {
  showingPalette = false;
  document.body.classList.remove('palette-mode');
  palettePage.hidden = true;
  paletteButton.classList.remove('palette-active');
  settingsBeforePalette(show);
};
paletteButton.onclick = showPalettePage;
$('plan-list').addEventListener('click', (e) => {
  if (showingPalette && e.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforePalette = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (showingPalette) {
    showSettingsPage(false);
    return;
  }
  return createBeforePalette();
};
const paletteCreateDialog = document.createElement('dialog');
paletteCreateDialog.className = 'create-plan-dialog';
paletteCreateDialog.setAttribute('aria-labelledby', 'palette-create-title');
paletteCreateDialog.innerHTML = `<div class="panel-title"><h2 id="palette-create-title">パレットの新規作成</h2><button type="button" id="palette-create-close" aria-label="閉じる">×</button></div><div class="actions" id="palette-create-methods"><button type="button" id="palette-create-empty">空のパレット</button><button type="button" id="palette-create-from-plan">ダイヤコード</button><button type="button" id="palette-create-from-excel">Excel</button></div>`;
const paletteSourceControls = palettePage.querySelector('.palette-import');
paletteSourceControls.querySelector('.muted').remove();
paletteSourceControls.hidden = true;
paletteCreateDialog.append(paletteSourceControls);
document.body.append(paletteCreateDialog);
$('palette-copy').textContent = '表示中をコピー';
$('palette-create-from-excel').before($('palette-copy'));
$('palette-load').textContent = 'パレットを作成';
$('palette-new').onclick = () => {
  paletteSourceControls.hidden = true;
  paletteCreateDialog.showModal();
};
$('palette-create-close').onclick = () => paletteCreateDialog.close();
$('palette-create-empty').onclick = () => {
  if (addPaletteDraft(emptyPalette('パレット' + (paletteLibrary.items.length + 1))))
    paletteCreateDialog.close();
};
$('palette-create-from-plan').onclick = () => {
  refreshPaletteSources();
  paletteSourceControls.hidden = false;
  $('palette-source-year').focus();
};
$('palette-create-from-excel').onclick = () => {
  paletteCreateDialog.close();
  openExcelScheduleImport(true);
};

function addPaletteDraft(draft) {
  if (paletteLibrary.items.length >= 50) {
    toast('パレットは50件までです。');
    return false;
  }
  const next = { ...paletteLibrary, active: draft.id, items: [...paletteLibrary.items, draft] };
  try {
    localStorage.setItem(PALETTE_KEY, JSON.stringify(next));
  } catch (error) {
    toast('パレットを作成できませんでした。');
    return false;
  }
  paletteLibrary = next;
  resetPaletteHistory();
  renderPalette();
  toast('「' + draft.name + '」を作成しました。');
  return true;
}
function copyPalette(source) {
  const copy = structuredClone(source),
    suffix = ' コピー';
  copy.id = emptyPalette().id;
  copy.name = source.name.slice(0, 60 - suffix.length) + suffix;
  return addPaletteDraft(copy);
}
$('palette-copy').onclick = () => {
  if (copyPalette(paletteDraft())) paletteCreateDialog.close();
};
$('palette-delete').onclick = () => {
  if (!confirm('このパレットを削除しますか？')) return;
  paletteLibrary.items = paletteLibrary.items.filter((p) => p.id !== paletteDraft().id);
  if (!paletteLibrary.items.length) paletteLibrary.items.push(emptyPalette());
  paletteLibrary.active = paletteLibrary.items[0].id;
  resetPaletteHistory();
  commitPalette();
};
$('palette-drafts').onchange = (e) => {
  paletteLibrary.active = e.target.value;
  resetPaletteHistory();
  commitPalette();
};
$('palette-name').onchange = (e) => {
  const name = e.target.value.trim();
  if (!name) {
    renderPalette();
    return;
  }
  paletteDraft().name = name;
  commitPalette();
};
$('palette-turn').onchange = (e) => {
  const n = Number(e.target.value);
  if (!Number.isInteger(n) || n < 0 || n > 240) {
    renderPalette();
    return;
  }
  paletteDraft().turn = n;
  commitPalette();
};
$('palette-load').onclick = () => {
  if (importPalettePlan(planLibrary.items.find((p) => p.id === $('palette-source').value)))
    paletteCreateDialog.close();
};
$('palette-add').onclick = () => {
  const p = paletteDraft();
  const used = new Set(p.flights.map((f) => f.id));
  p.flights.push({
    id: paletteUniqueId('BV', used),
    from: airports.KIJ ? 'KIJ' : Object.keys(airports)[0],
    to: airports.NGO ? 'NGO' : Object.keys(airports)[1],
    dep: '12:00',
    arr: '13:20',
    aircraft: p.machines[0]?.id || '',
    blockUnset: true,
  });
  commitPalette();
};
$('palette-flights').onchange = (e) => {
  const field = e.target.dataset.paletteKey,
    row = e.target.closest('[data-palette-index]');
  if (!field || !row) return;
  const p = paletteDraft(),
    f = p.flights[Number(row.dataset.paletteIndex)],
    old = structuredClone(f);
  try {
    const value = e.target.value;
    if (field === 'id') {
      const id = Toki.normalizeFlightNumber(value);
      if (!id || p.flights.some((g) => g !== f && g.id === id))
        throw Error('便名を重複しない名前で入力してください。');
      f.id = id;
      const applied = Toki.applyFlightDefaults(f);
      paletteSelection.delete(old.id);
      if (!applied && f.blockUnset)
        toast(id + ' は便名登録にありません。空港とブロックタイムを入力してください。');
    } else if (field === 'block') {
      if (!value.trim()) f.blockUnset = true;
      else {
        f.arr = arrival(f.dep, parseBlock(value));
        f.blockUnset = false;
      }
    } else if (field === 'dep') {
      f.arr = arrival(value, minutes(f.arr) - minutes(f.dep));
      f.dep = value;
    } else {
      f[field] = value;
      if (field === 'color') f.manualColor = true;
    }
    commitPalette();
  } catch (error) {
    Object.assign(f, old);
    renderPalette();
    toast(error.message);
  }
};
$('palette-flights').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.target.dataset.paletteKey !== 'id') return;
  e.preventDefault();
  $('palette-flights').onchange(e);
};
$('palette-flights').onclick = (e) => {
  const b = e.target.closest('[data-palette-delete]');
  if (!b) return;
  const p = paletteDraft(),
    index = Number(b.dataset.paletteDelete);
  paletteSelection.delete(p.flights[index].id);
  p.flights.splice(index, 1);
  commitPalette();
};
function movePaletteFlights(ids, delta, machine) {
  const fs = paletteDraft().flights.filter((f) => ids.includes(f.id));
  if (fs.some((f) => minutes(f.dep) + delta < 0 || minutes(f.arr) + delta >= 1440))
    throw Error('同じ日の00:00〜23:59に収めてください。');
  for (const f of fs) {
    f.dep = clock(minutes(f.dep) + delta);
    f.arr = clock(minutes(f.arr) + delta);
    if (machine !== undefined) f.aircraft = machine;
  }
  commitPalette();
}
$('palette-timeline').onclick = (e) => {
  if (Date.now() < paletteIgnoreClickUntil) return;
  const bar = e.target.closest('[data-palette-flight]');
  if (!bar) return;
  const id = bar.dataset.paletteFlight;
  if (e.shiftKey) paletteSelection = new Set(paletteDraft().flights.map((f) => f.id));
  else if (e.ctrlKey || e.metaKey) {
    if (paletteSelection.has(id)) paletteSelection.delete(id);
    else paletteSelection.add(id);
  } else paletteSelection = new Set([id]);
  for (const b of $('palette-timeline').querySelectorAll('[data-palette-flight]'))
    b.classList.toggle('palette-selected', paletteSelection.has(b.dataset.paletteFlight));
  bar.focus();
};
$('palette-timeline').ondragstart = (e) => {
  const bar = e.target.closest('[data-palette-flight]');
  if (!bar) return;
  const id = bar.dataset.paletteFlight;
  if (!paletteSelection.has(id)) paletteSelection = new Set([id]);
  paletteDrag = { id, ids: [...paletteSelection], x: e.clientX };
  e.dataTransfer.setData('text/plain', 'パレット');
  e.dataTransfer.effectAllowed = 'move';
};
$('palette-timeline').ondragover = (e) => {
  if (paletteDrag && e.target.closest('[data-palette-machine]')) e.preventDefault();
};
$('palette-timeline').ondrop = (e) => {
  const track = e.target.closest('[data-palette-machine]'),
    drag = paletteDrag;
  if (!track || !drag) return;
  e.preventDefault();
  paletteDrag = null;
  paletteIgnoreClickUntil = Date.now() + 400;
  try {
    const delta =
      Math.round(
        (((e.clientX - drag.x) / track.getBoundingClientRect().width) *
          Number(track.dataset.paletteSpan)) /
          5
      ) * 5;
    movePaletteFlights(drag.ids, delta, track.dataset.paletteMachine);
  } catch (error) {
    toast(error.message);
  }
};
$('palette-timeline').ondragend = () => {
  paletteDrag = null;
};
$('palette-timeline').onkeydown = (e) => {
  if (e.defaultPrevented) return;
  if (e.target.closest('input,select,textarea')) return;
  if (!['ArrowLeft', 'ArrowRight', 'Delete'].includes(e.key) || !paletteSelection.size) return;
  e.preventDefault();
  if (e.key === 'Delete') {
    paletteDraft().flights = paletteDraft().flights.filter((f) => !paletteSelection.has(f.id));
    paletteSelection.clear();
    commitPalette();
    return;
  }
  try {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const focus = paletteSelection.has(e.target.dataset.paletteFlight)
      ? e.target.dataset.paletteFlight
      : [...paletteSelection][0];
    movePaletteFlights([...paletteSelection], e.key === 'ArrowRight' ? 5 : -5);
    [...$('palette-timeline').querySelectorAll('[data-palette-flight]')]
      .find((b) => b.dataset.paletteFlight === focus)
      ?.focus();
  } catch (error) {
    toast(error.message);
  }
};
function restorePalette(n) {
  const index = paletteHistoryIndex + n;
  if (index < 0 || index >= paletteHistory.length) return;
  paletteHistoryIndex = index;
  const snapshot = JSON.parse(paletteHistory[index]);
  paletteLibrary.items[paletteLibrary.items.findIndex((p) => p.id === snapshot.id)] = snapshot;
  paletteSelection.clear();
  storePalette();
  renderPalette();
}
$('palette-undo').onclick = () => restorePalette(-1);
$('palette-redo').onclick = () => restorePalette(1);

// Keep keyboard undo inside the scratch page, including when sidebar buttons have focus.
document.addEventListener(
  'keydown',
  (e) => {
    if (
      !showingPalette ||
      !(e.ctrlKey || e.metaKey) ||
      e.altKey ||
      e.target.closest('input,textarea,select,[contenteditable="true"]')
    )
      return;
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      e.stopImmediatePropagation();
      restorePalette(key === 'y' || e.shiftKey ? 1 : -1);
    }
  },
  true
);

let paletteSourceInitialized = false;
function refreshPaletteSources() {
  if (!paletteSourceInitialized) {
    const key =
      selectedPlan()?.seasonKey || selectedPlan()?.data?.season?.key || calendarSeason().key;
    if (/^[SW]20\d{2}$/.test(key)) {
      $('palette-source-year').value = key.slice(1);
      $('palette-source-season').value = key[0];
    }
    paletteSourceInitialized = true;
  }
  const key = $('palette-source-season').value + $('palette-source-year').value,
    plans = planLibrary.items.filter((p) => (p.seasonKey || p.data?.season?.key) === key),
    prior = $('palette-source').value;
  $('palette-source').innerHTML = plans.length
    ? plans.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')
    : '<option value="">作成済みコードなし</option>';
  $('palette-source').disabled = !plans.length;
  if (plans.some((p) => p.id === prior)) $('palette-source').value = prior;
  else
    $('palette-source').value =
      plans.find((p) => p.id === selectedPlan()?.id)?.id || plans[0]?.id || '';
  $('palette-load').disabled = !plans.length;
}
$('palette-source-year').onchange = refreshPaletteSources;
$('palette-source-season').onchange = refreshPaletteSources;

const paletteBarMenu = document.createElement('div');
paletteBarMenu.id = 'palette-bar-menu';
paletteBarMenu.className = 'plan-context-menu';
paletteBarMenu.setAttribute('role', 'menu');
paletteBarMenu.hidden = true;
paletteBarMenu.innerHTML =
  '<button id="palette-bar-register" role="menuitem">便名登録に追加</button><button id="palette-bar-delete" role="menuitem" class="danger-action">この便を削除</button>';
document.body.appendChild(paletteBarMenu);
let paletteBarMenuIds = [],
  paletteBarMenuDraft = '',
  paletteBarFlightId = '';
$('palette-bar-register').onclick = () => {
  const flight =
    paletteDraft().id === paletteBarMenuDraft
      ? paletteDraft().flights.find((f) => f.id === paletteBarFlightId)
      : null;
  closePaletteBarMenu();
  if (flight) registerBarFlightDefault(flight);
};
function closePaletteBarMenu() {
  paletteBarMenu.hidden = true;
  paletteBarMenuIds = [];
  paletteBarMenuDraft = '';
}
$('palette-timeline').oncontextmenu = (e) => {
  const bar = e.target.closest('[data-palette-flight]');
  if (!bar) return;
  e.preventDefault();
  if (!paletteSelection.has(bar.dataset.paletteFlight))
    paletteSelection = new Set([bar.dataset.paletteFlight]);
  for (const b of $('palette-timeline').querySelectorAll('[data-palette-flight]'))
    b.classList.toggle('palette-selected', paletteSelection.has(b.dataset.paletteFlight));
  paletteBarFlightId = bar.dataset.paletteFlight;
  paletteBarMenuIds = [...paletteSelection];
  paletteBarMenuDraft = paletteDraft().id;
  $('palette-bar-delete').textContent =
    paletteBarMenuIds.length > 1
      ? '選択した' + paletteBarMenuIds.length + '便を削除'
      : 'この便を削除';
  paletteBarMenu.hidden = false;
  paletteBarMenu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - 210)) + 'px';
  paletteBarMenu.style.top =
    Math.max(8, Math.min(e.clientY, window.innerHeight - paletteBarMenu.offsetHeight - 8)) + 'px';
  $('palette-bar-delete').focus({ preventScroll: true });
};
$('palette-bar-delete').onclick = () => {
  if (!showingPalette || paletteDraft().id !== paletteBarMenuDraft) {
    closePaletteBarMenu();
    return;
  }
  const ids = new Set(paletteBarMenuIds);
  closePaletteBarMenu();
  paletteDraft().flights = paletteDraft().flights.filter((f) => !ids.has(f.id));
  paletteSelection.clear();
  commitPalette();
};
document.addEventListener('pointerdown', (e) => {
  if (!paletteBarMenu.contains(e.target)) closePaletteBarMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closePaletteBarMenu();
});
document.addEventListener('scroll', closePaletteBarMenu, true);
window.addEventListener('resize', closePaletteBarMenu);

// Never expose the regular page's date-specific event diagnostics in the palette.
const renderBeforePaletteIsolation = render;
render = function () {
  renderBeforePaletteIsolation();
  if (showingPalette) {
    $('planner-content').hidden = true;
    document.querySelector('header.editing-header').hidden = true;
  }
};

$('palette-memo').onchange = () => {
  paletteDraft().memo = $('palette-memo').value;
  commitPalette();
};

const PALETTE_SAVED_KEY = 'toki-palette-saved-v1';
let paletteSavedRecords = [],
  paletteSavedWritable = true;
try {
  const raw = localStorage.getItem(PALETTE_SAVED_KEY);
  if (raw) {
    const saved = JSON.parse(raw);
    if (
      !Array.isArray(saved) ||
      saved.some(
        (r) =>
          !r ||
          typeof r.id !== 'string' ||
          !r.data ||
          typeof r.data.name !== 'string' ||
          !Array.isArray(r.data.flights) ||
          !Array.isArray(r.data.machines)
      )
    )
      throw Error('invalid');
    paletteSavedRecords = saved;
  }
} catch (e) {
  paletteSavedWritable = false;
  toast('保存済みパレットの一覧を読み込めません。既存データは上書きしません。');
}
const savedPaletteSection = document.createElement('section');
savedPaletteSection.id = 'palette-saved-section';
savedPaletteSection.className = 'panel';
savedPaletteSection.innerHTML =
  '<div class="panel-title"><h2>過去に保存したダイヤ</h2></div><div id="palette-saved-list"></div>';
palettePage.appendChild(savedPaletteSection);
function persistSavedPalettes(next) {
  if (!paletteSavedWritable) {
    toast('保存済み一覧を確認するまで変更できません。');
    return false;
  }
  try {
    localStorage.setItem(PALETTE_SAVED_KEY, JSON.stringify(next));
    paletteSavedRecords = next;
    return true;
  } catch (e) {
    toast('ダイヤを保存できませんでした。');
    return false;
  }
}
function renderSavedPalettes() {
  savedPaletteSection.hidden = !paletteSavedRecords.length;
  $('palette-saved-list').innerHTML = paletteSavedRecords.length
    ? [...paletteSavedRecords]
        .sort((a, b) => b.updated.localeCompare(a.updated))
        .map((r) => {
          const fs = r.data.flights,
            block = fs
              .filter((f) => !f.blockUnset)
              .reduce((n, f) => n + Math.max(0, minutes(f.arr) - minutes(f.dep)), 0),
            when = new Date(r.updated);
          return `<div class="saved-palette-row"><div><strong>${esc(r.data.name)}</strong><span>${fs.length}便 ／ ${formatBlock(block)} ／ ${Number.isNaN(when.getTime()) ? '' : esc(when.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))}</span>${r.data.memo ? `<span class="saved-palette-memo">${esc(r.data.memo)}</span>` : ''}</div><button data-load-saved-palette="${esc(r.id)}">読込</button><button data-delete-saved-palette="${esc(r.id)}">削除</button></div>`;
        })
        .join('')
    : '<p class="muted">保存したダイヤはありません。</p>';
}
$('palette-saved-list').onclick = (e) => {
  const load = e.target.closest('[data-load-saved-palette]'),
    del = e.target.closest('[data-delete-saved-palette]');
  if (load) {
    const record = paletteSavedRecords.find((r) => r.id === load.dataset.loadSavedPalette);
    if (!record) return;
    const current = paletteDraft(),
      stored = paletteSavedRecords.find((r) => r.id === current.id);
    if (
      (current.flights.length || current.memo) &&
      (!stored || JSON.stringify(stored.data) !== JSON.stringify(current)) &&
      !confirm('編集中の内容を保存したダイヤに切り替えますか？')
    )
      return;
    const index = paletteLibrary.items.findIndex((d) => d.id === record.id);
    if (index < 0 && paletteLibrary.items.length >= 50) {
      toast('編集中のパレットが50件あります。不要なパレットを削除してください。');
      return;
    }
    const restored = structuredClone(record.data);
    if (index < 0) paletteLibrary.items.push(restored);
    else paletteLibrary.items[index] = restored;
    paletteLibrary.active = restored.id;
    resetPaletteHistory();
    commitPalette();
    $('palette-timeline').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  if (del) {
    const id = del.dataset.deleteSavedPalette;
    if (!confirm('保存したダイヤを削除しますか？')) return;
    if (persistSavedPalettes(paletteSavedRecords.filter((r) => r.id !== id))) renderSavedPalettes();
  }
};

// Keep keyboard focus after a rectangle selection, matching the other editors.
$('palette-timeline').tabIndex = 0;
let paletteRangeSelection = null;
const paletteRangeBox = document.createElement('div');
paletteRangeBox.id = 'palette-range-selection-box';
paletteRangeBox.hidden = true;
document.body.appendChild(paletteRangeBox);
function markPaletteSelection() {
  for (const bar of $('palette-timeline').querySelectorAll('[data-palette-flight]'))
    bar.classList.toggle('palette-selected', paletteSelection.has(bar.dataset.paletteFlight));
}
function finishPaletteRange(cancel = false) {
  const range = paletteRangeSelection;
  if (!range) return;
  paletteRangeSelection = null;
  if (cancel && range.draft === paletteDraft().id) paletteSelection = new Set(range.before);
  paletteRangeBox.hidden = true;
  document.body.classList.remove('selecting-bars');
  if ($('palette-timeline').hasPointerCapture?.(range.pointer))
    $('palette-timeline').releasePointerCapture(range.pointer);
  markPaletteSelection();
}
$('palette-timeline').onpointerdown = (e) => {
  if (
    e.button !== 0 ||
    e.target.closest('[data-palette-flight],button,input,select,textarea') ||
    !e.target.closest('[data-palette-machine]')
  )
    return;
  paletteRangeSelection = {
    draft: paletteDraft().id,
    pointer: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    before: [...paletteSelection],
    add: e.ctrlKey || e.metaKey || e.shiftKey,
    moved: false,
  };
  $('palette-timeline').setPointerCapture?.(e.pointerId);
  e.preventDefault();
};
$('palette-timeline').onpointermove = (e) => {
  const range = paletteRangeSelection;
  if (!range || range.pointer !== e.pointerId) return;
  if (range.draft !== paletteDraft().id) {
    finishPaletteRange(true);
    return;
  }
  if (!range.moved && Math.hypot(e.clientX - range.x, e.clientY - range.y) < 4) return;
  range.moved = true;
  e.preventDefault();
  const box = {
    left: Math.min(range.x, e.clientX),
    right: Math.max(range.x, e.clientX),
    top: Math.min(range.y, e.clientY),
    bottom: Math.max(range.y, e.clientY),
  };
  paletteRangeBox.hidden = false;
  Object.assign(paletteRangeBox.style, {
    left: box.left + 'px',
    top: box.top + 'px',
    width: box.right - box.left + 'px',
    height: box.bottom - box.top + 'px',
  });
  document.body.classList.add('selecting-bars');
  const hits = [...$('palette-timeline').querySelectorAll('[data-palette-flight]')].filter(
    (bar) => {
      const rect = bar.getBoundingClientRect();
      return (
        rect.right >= box.left &&
        rect.left <= box.right &&
        rect.bottom >= box.top &&
        rect.top <= box.bottom
      );
    }
  );
  paletteSelection = new Set([
    ...(range.add ? range.before : []),
    ...hits.map((bar) => bar.dataset.paletteFlight),
  ]);
  markPaletteSelection();
};
$('palette-timeline').onpointerup = (e) => {
  if (!paletteRangeSelection || paletteRangeSelection.pointer !== e.pointerId) return;
  if (!paletteRangeSelection.moved && !paletteRangeSelection.add) paletteSelection.clear();
  finishPaletteRange();
  paletteIgnoreClickUntil = Date.now() + 350;
  const bar = [...$('palette-timeline').querySelectorAll('[data-palette-flight]')].find((el) =>
    paletteSelection.has(el.dataset.paletteFlight)
  );
  (bar || $('palette-timeline')).focus({ preventScroll: true });
};
$('palette-timeline').onpointercancel = () => finishPaletteRange(true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') finishPaletteRange(true);
});
window.addEventListener('blur', () => finishPaletteRange(true));
