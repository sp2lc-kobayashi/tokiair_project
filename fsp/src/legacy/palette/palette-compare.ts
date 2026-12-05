// @ts-nocheck
/**
 * ダイヤパレットの比較表示を提供する。
 * 適用済みダイヤとは独立しており、各カードが曜日パターンを持つ。
 */

const paletteCompare = document.createElement('section');
paletteCompare.id = 'palette-comparison';
paletteCompare.className = 'panel';
paletteCompare.innerHTML =
  '<div class="panel-title"><h2>ダイヤを比較</h2><label>配置 <select id="palette-compare-layout"><option value="stack">縦に並べる</option><option value="columns">横に並べる</option></select></label></div><p class="muted">「↑」「↓」または「⋮⋮」のドラッグで順番を変更できます。「編集」で上の編集画面に切り替えます。各案の便・時刻・機材は独立して設定できます。運航カレンダーには反映しません。</p><div id="palette-compare-picker"></div><div id="palette-compare-cards"></div>';
savedPaletteSection.before(paletteCompare);
const paletteEditorHeading = document.createElement('h2');
paletteEditorHeading.id = 'palette-editor-heading';
$('palette-drafts').closest('.palette-controls').before(paletteEditorHeading);
let paletteCompareIds = new Set(paletteLibrary.items.slice(0, 4).map((p) => p.id));
let paletteCardOrder = [],
  paletteDraggedCard = '';
const paletteComparePreferencesKey = 'toki-palette-comparison-view-v1';
try {
  const preferences = JSON.parse(localStorage.getItem(paletteComparePreferencesKey) || 'null');
  if (Array.isArray(preferences?.order))
    paletteCardOrder = [...new Set(preferences.order.filter((id) => typeof id === 'string'))];
  if (Array.isArray(preferences?.visible)) paletteCompareIds = new Set(preferences.visible);
  if (preferences?.layout === 'columns') $('palette-compare-layout').value = 'columns';
} catch (error) {
  /* Default to the original comparison layout. */
}
function savePaletteComparisonView() {
  try {
    localStorage.setItem(
      paletteComparePreferencesKey,
      JSON.stringify({
        order: paletteCardOrder,
        visible: [...paletteCompareIds],
        layout: $('palette-compare-layout').value,
      })
    );
  } catch (error) {
    toast('比較欄の配置を保存できませんでした。');
  }
}

const paletteWeekLabels = ['日', '月', '火', '水', '木', '金', '土'];
const paletteEditorDays = document.createElement('div');
paletteEditorDays.className = 'compare-weekdays';
paletteEditorDays.setAttribute('role', 'group');
paletteEditorDays.setAttribute('aria-label', '運航曜日');
paletteEditorDays.innerHTML =
  '<span>運航曜日</span>' +
  [1, 2, 3, 4, 5, 6, 0]
    .map((day) => `<label><input type="checkbox" value="${day}">${paletteWeekLabels[day]}</label>`)
    .join('');
$('palette-timeline').closest('.scroll').before(paletteEditorDays);
paletteEditorDays.onchange = () => {
  paletteDraft().weekdays = [...paletteEditorDays.querySelectorAll('input:checked')].map((input) =>
    Number(input.value)
  );
  commitPalette();
};
function paletteWeekdays(p) {
  return Array.isArray(p.weekdays)
    ? p.weekdays.filter((n) => Number.isInteger(n) && n >= 0 && n < 7)
    : [];
}
function paletteCompareGaps(placements, start, span) {
  return placements
    .slice(1)
    .map(({ f: next, layer }, index) => {
      const { f: prior, layer: priorLayer } = placements[index];
      const arrival = minutes(prior.arr),
        departure = minutes(next.dep);
      const gap = departure - arrival;
      if (!prior.aircraft || prior.blockUnset || gap <= 0 || layer !== priorLayer) return '';
      const left = (((arrival + departure) / 2 - start) / span) * 100;
      return `<span class="palette-gap" style="left:${left}%;top:${26 + layer * 62}px" aria-label="便間 ${gap}分">${gap}</span>`;
    })
    .join('');
}

function renderPaletteComparison() {
  const active = paletteDraft();
  paletteCompareIds = new Set(
    [...paletteCompareIds].filter((id) => paletteLibrary.items.some((p) => p.id === id))
  );
  paletteCompareIds.add(active.id);
  $('palette-editor-heading').textContent = '編集中：' + active.name;
  for (const input of paletteEditorDays.querySelectorAll('input'))
    input.checked = paletteWeekdays(active).includes(Number(input.value));
  $('palette-compare-picker').innerHTML = paletteLibrary.items
    .map(
      (p) =>
        `<label><input type="checkbox" data-compare-id="${esc(p.id)}" ${paletteCompareIds.has(p.id) ? 'checked' : ''} ${p.id === active.id ? 'disabled' : ''}>${esc(p.name)}</label>`
    )
    .join('');
  const visible = paletteLibrary.items.filter((p) => paletteCompareIds.has(p.id));
  const visibleById = new Map(visible.map((p) => [p.id, p]));
  paletteCardOrder = paletteCardOrder.filter((id) => visibleById.has(id));
  paletteCardOrder.push(...visible.map((p) => p.id).filter((id) => !paletteCardOrder.includes(id)));
  const plans = paletteCardOrder.map((id) => visibleById.get(id)),
    fs = plans.flatMap((p) => p.flights),
    start = Math.floor(Math.min(360, ...fs.map((f) => minutes(f.dep))) / 60) * 60,
    end = Math.ceil(Math.max(1320, ...fs.map((f) => minutes(f.arr))) / 60) * 60,
    span = end - start;
  const names = [...new Set(plans.flatMap((p) => p.machines.map((m) => m.name)))];
  if (fs.some((f) => !f.aircraft)) names.push('未割当');
  // Match aircraft rows and overlapping-flight heights across every card.
  const rowsFor = (p, name) =>
    p.flights
      .filter((f) => (p.machines.find((m) => m.id === f.aircraft)?.name || '未割当') === name)
      .sort((a, b) => minutes(a.dep) - minutes(b.dep));
  const layered = (rows) => {
    const ends = [];
    return rows.map((f) => {
      let layer = ends.findIndex((n) => n <= minutes(f.dep));
      if (layer < 0) layer = ends.length;
      ends[layer] = minutes(f.arr);
      return { f, layer };
    });
  };
  const heights = new Map(
    names.map((name) => [
      name,
      Math.max(
        74,
        ...plans.map((p) =>
          Math.max(0, ...layered(rowsFor(p, name)).map((r) => (r.layer + 1) * 62 + 10))
        )
      ),
    ])
  );
  $('palette-compare-cards').classList.toggle(
    'compare-columns',
    $('palette-compare-layout').value === 'columns'
  );
  $('palette-compare-cards').innerHTML = plans
    .map(
      (p, index) =>
        `<article class="palette-compare-card ${p.id === active.id ? 'is-editing' : ''}" data-compare-card="${esc(p.id)}"><div class="compare-card-heading"><span class="palette-card-handle" draggable="true" title="ドラッグして配置を変更" aria-label="ドラッグして配置を変更">⋮⋮</span><strong>${esc(p.name)}</strong><span>${p.flights.length}便 ／ BT ${formatBlock(p.flights.filter((f) => !f.blockUnset).reduce((sum, f) => sum + minutes(f.arr) - minutes(f.dep), 0))}</span><button type="button" aria-label="前へ移動" title="前へ移動" data-compare-move="-1" ${index === 0 ? 'disabled' : ''}>↑</button><button type="button" aria-label="後ろへ移動" title="後ろへ移動" data-compare-move="1" ${index === plans.length - 1 ? 'disabled' : ''}>↓</button><button data-compare-edit="${esc(p.id)}">${p.id === active.id ? '編集中' : '編集'}</button><button type="button" data-palette-export="${esc(p.id)}">Excel出力</button><button type="button" data-palette-paste="${esc(p.id)}">定期便に貼付</button><button data-palette-copy="${esc(p.id)}">コピー</button><button data-palette-rename="${esc(p.id)}">名前を変更</button><button class="palette-delete-action" data-palette-remove="${esc(p.id)}">削除</button></div><div class="compare-weekdays"><span>運航曜日</span>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<span class="compare-weekday ${paletteWeekdays(p).includes(d) ? 'is-operating' : ''}" aria-label="${paletteWeekLabels[d]}曜日 ${paletteWeekdays(p).includes(d) ? '運航' : '設定なし'}">${paletteWeekdays(p).includes(d) ? '✓ ' : ''}${paletteWeekLabels[d]}</span>`).join('')}</div><div class="compare-scroll"><div class="compare-chart"><div class="compare-axis"><span>機材</span><div>${Array.from({ length: span / 60 + 1 }, (_, i) => `<span style="left:${((i * 60) / span) * 100}%">${clock(start + i * 60)}</span>`).join('')}</div></div>${names
          .map(
            (name, index) =>
              `<div class="compare-lane" style="height:${heights.get(name)}px"><div class="compare-machine" title="${esc(name)}">${name === '未割当' ? esc(name) : '#' + (index + 1)}<small>${rowsFor(p, name).length}便</small><small>総BT ${formatBlock(rowsFor(p, name).reduce((total, f) => total + (f.blockUnset ? 0 : Math.max(0, minutes(f.arr) - minutes(f.dep))), 0))}</small></div><div class="compare-track" style="background-size:${(60 / span) * 100}% 100%">${layered(
                rowsFor(p, name)
              )
                .map(
                  ({ f, layer }) =>
                    `<div class="flight" style="left:${((minutes(f.dep) - start) / span) * 100}%;width:${Math.max(0.5, ((minutes(f.arr) - minutes(f.dep)) / span) * 100)}%;top:${8 + layer * 62}px;background:${barColor(f)};color:${barText(barColor(f))}" title="${esc(f.id + ' ' + f.from + '–' + f.to + ' ' + f.dep + '–' + f.arr)}"><span class="flight-bar-line">${esc(f.from + ' - ' + f.to)}</span><span class="flight-bar-line">${esc(f.dep + ' - ' + f.arr)}</span><span class="flight-bar-line">${esc(f.id)}</span></div>`
                )
                .join('')}${paletteCompareGaps(layered(rowsFor(p, name)), start, span)}</div></div>`
          )
          .join('')}</div></div></article>`
    )
    .join('');
}
const renderBeforePaletteComparison = renderPalette;
renderPalette = function () {
  renderBeforePaletteComparison();
  renderPaletteComparison();
};
$('palette-compare-picker').onchange = (e) => {
  const id = e.target.dataset.compareId;
  if (!id) return;
  e.target.checked ? paletteCompareIds.add(id) : paletteCompareIds.delete(id);
  renderPaletteComparison();
  savePaletteComparisonView();
};
$('palette-compare-layout').onchange = () => {
  renderPaletteComparison();
  savePaletteComparisonView();
};
$('palette-compare-cards').onclick = (e) => {
  const edit = e.target.closest('[data-compare-edit]');
  if (edit) {
    paletteLibrary.active = edit.dataset.compareEdit;
    resetPaletteHistory();
    commitPalette();
    paletteEditorHeading.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
};
// Keep horizontally arranged charts at the same visible time when scrolling.
$('palette-compare-cards').addEventListener(
  'scroll',
  (e) => {
    if (!e.target.classList.contains('compare-scroll')) return;
    for (const el of $('palette-compare-cards').querySelectorAll('.compare-scroll'))
      if (el !== e.target && Math.abs(el.scrollLeft - e.target.scrollLeft) > 1)
        el.scrollLeft = e.target.scrollLeft;
  },
  true
);

// Direct card actions share a named confirmation dialog with the toolbar.
const paletteManageDialog = document.createElement('dialog');
paletteManageDialog.id = 'palette-manage-dialog';
paletteManageDialog.className = 'create-plan-dialog';
paletteManageDialog.innerHTML =
  '<h2 id="palette-manage-title"></h2><p id="palette-manage-info"></p><label id="palette-rename-label">パレット名<input id="palette-rename-value" maxlength="60"></label><label id="palette-remove-saved-label"><input id="palette-remove-saved" type="checkbox">保存したダイヤからも削除する</label><p id="palette-manage-error" role="alert"></p><div class="actions"><button id="palette-manage-cancel">キャンセル</button><button id="palette-manage-confirm"></button></div>';
document.body.appendChild(paletteManageDialog);
let paletteManageTarget = null;
function openPaletteManage(id, mode) {
  const draft = paletteLibrary.items.find((p) => p.id === id);
  if (!draft) return;
  paletteManageTarget = { id, mode };
  const remove = mode === 'delete',
    saved = paletteSavedRecords.some((r) => r.id === id);
  $('palette-manage-title').textContent = remove ? 'パレットを削除' : 'パレット名を変更';
  $('palette-manage-info').textContent = remove
    ? '「' +
      draft.name +
      '」（' +
      draft.flights.length +
      '便）を削除します。' +
      (paletteLibrary.items.length === 1 ? ' 削除後は空のパレットを表示します。' : '')
    : '「' + draft.name + '」の新しい名前を入力してください。';
  $('palette-rename-label').hidden = remove;
  $('palette-rename-value').value = draft.name;
  $('palette-remove-saved-label').hidden = !remove || !saved;
  $('palette-remove-saved').checked = false;
  $('palette-manage-confirm').textContent = remove ? '削除する' : '名前を変更';
  $('palette-manage-confirm').classList.toggle('palette-delete-action', remove);
  $('palette-manage-error').textContent = '';
  paletteManageDialog.showModal();
  if (remove) $('palette-manage-cancel').focus();
  else {
    $('palette-rename-value').focus();
    $('palette-rename-value').select();
  }
}
$('palette-manage-cancel').onclick = () => paletteManageDialog.close();
$('palette-manage-confirm').onclick = () => {
  const target = paletteManageTarget;
  if (!target) return;
  const draft = paletteLibrary.items.find((p) => p.id === target.id);
  if (!draft) {
    paletteManageDialog.close();
    return;
  }
  try {
    const next = structuredClone(paletteLibrary);
    let savedNext = paletteSavedRecords,
      writeSaved = false;
    if (target.mode === 'delete') {
      next.items = next.items.filter((p) => p.id !== target.id);
      if (!next.items.length) next.items.push(emptyPalette('新しいパレット'));
      if (next.active === target.id) next.active = next.items[0].id;
      if ($('palette-remove-saved').checked) {
        savedNext = paletteSavedRecords.filter((r) => r.id !== target.id);
        writeSaved = true;
      }
    } else {
      const name = $('palette-rename-value').value.trim();
      if (!name) throw Error('パレット名を入力してください。');
      next.items.find((p) => p.id === target.id).name = name;
      // Rename the saved title, without replacing its saved flights with draft edits.
      if (paletteSavedRecords.some((r) => r.id === target.id)) {
        savedNext = structuredClone(paletteSavedRecords);
        savedNext.find((r) => r.id === target.id).data.name = name;
        writeSaved = true;
      }
    }
    if (writeSaved && !paletteSavedWritable)
      throw Error('保存済み一覧を確認できないため変更できません。');
    const writes = [[PALETTE_KEY, next]];
    if (writeSaved) writes.push([PALETTE_SAVED_KEY, savedNext]);
    aogStoreTransaction(writes);
    const changedActive = paletteLibrary.active !== next.active;
    paletteLibrary = next;
    paletteSavedRecords = savedNext;
    if (changedActive) resetPaletteHistory();
    else if (target.mode !== 'delete' && target.id === paletteLibrary.active) rememberPalette();
    paletteCompareIds.delete(target.mode === 'delete' ? target.id : '');
    paletteManageDialog.close();
    renderPalette();
    toast(
      target.mode === 'delete'
        ? '「' + draft.name + '」を削除しました。'
        : 'パレット名を変更しました。'
    );
  } catch (error) {
    $('palette-manage-error').textContent = error.message || '変更を保存できませんでした。';
  }
};
$('palette-rename-value').onkeydown = (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('palette-manage-confirm').click();
  }
};
palettePage.addEventListener('click', (e) => {
  const remove = e.target.closest('[data-palette-remove]'),
    rename = e.target.closest('[data-palette-rename]');
  if (remove) openPaletteManage(remove.dataset.paletteRemove, 'delete');
  if (rename) openPaletteManage(rename.dataset.paletteRename, 'rename');
});
$('palette-delete').onclick = () => openPaletteManage(paletteDraft().id, 'delete');

const paletteCards = $('palette-compare-cards');
function clearPaletteDropHint() {
  for (const card of paletteCards.querySelectorAll('[data-palette-drop]'))
    delete card.dataset.paletteDrop;
}
function paletteDropSide(event, card) {
  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width,
    y = (event.clientY - box.top) / box.height;
  const distances = [x, 1 - x, y, 1 - y];
  return ['left', 'right', 'top', 'bottom'][distances.indexOf(Math.min(...distances))];
}
paletteCards.addEventListener('dragstart', (event) => {
  const handle = event.target.closest('.palette-card-handle');
  if (!handle) return;
  paletteDraggedCard = handle.closest('[data-compare-card]').dataset.compareCard;
  event.dataTransfer.setData('text/plain', paletteDraggedCard);
  event.dataTransfer.effectAllowed = 'move';
});
paletteCards.addEventListener('dragover', (event) => {
  clearPaletteDropHint();
  const card = event.target.closest('[data-compare-card]');
  if (!paletteDraggedCard || !card || card.dataset.compareCard === paletteDraggedCard) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  card.dataset.paletteDrop = paletteDropSide(event, card);
});
paletteCards.addEventListener('dragleave', (event) => {
  const card = event.target.closest('[data-compare-card]');
  if (card && !card.contains(event.relatedTarget)) delete card.dataset.paletteDrop;
});
paletteCards.addEventListener('drop', (event) => {
  const card = event.target.closest('[data-compare-card]');
  if (!paletteDraggedCard || !card || card.dataset.compareCard === paletteDraggedCard) return;
  event.preventDefault();
  const side = paletteDropSide(event, card);
  const order = paletteCardOrder.filter((id) => id !== paletteDraggedCard);
  const targetIndex = order.indexOf(card.dataset.compareCard);
  order.splice(targetIndex + Number(side === 'right' || side === 'bottom'), 0, paletteDraggedCard);
  paletteCardOrder = order;
  $('palette-compare-layout').value = side === 'left' || side === 'right' ? 'columns' : 'stack';
  paletteDraggedCard = '';
  renderPaletteComparison();
  savePaletteComparisonView();
});
paletteCards.addEventListener('dragend', () => {
  paletteDraggedCard = '';
  clearPaletteDropHint();
});

paletteCards.addEventListener('click', (event) => {
  const button = event.target.closest('[data-palette-copy]');
  if (!button) return;
  const source = paletteLibrary.items.find((p) => p.id === button.dataset.paletteCopy);
  if (source && copyPalette(source))
    paletteEditorHeading.scrollIntoView({ block: 'start', behavior: 'smooth' });
});

paletteCards.addEventListener('click', (event) => {
  const button = event.target.closest('[data-palette-export]');
  if (!button) return;
  const draft = paletteLibrary.items.find((p) => p.id === button.dataset.paletteExport);
  if (draft) exportPaletteExcel(draft);
});

paletteCards.addEventListener('click', (event) => {
  const button = event.target.closest('[data-compare-move]');
  if (!button || button.disabled) return;
  const id = button.closest('[data-compare-card]').dataset.compareCard;
  const index = paletteCardOrder.indexOf(id),
    destination = index + Number(button.dataset.compareMove);
  if (index < 0 || destination < 0 || destination >= paletteCardOrder.length) return;
  [paletteCardOrder[index], paletteCardOrder[destination]] = [
    paletteCardOrder[destination],
    paletteCardOrder[index],
  ];
  renderPaletteComparison();
  savePaletteComparisonView();
  const card = paletteCards.children[destination];
  const movedButton = card.querySelector(
    `[data-compare-move="${button.dataset.compareMove}"]:enabled`
  );
  (movedButton || card.querySelector('[data-compare-move]:enabled'))?.focus();
});

const palettePasteDialog = document.createElement('dialog');
palettePasteDialog.className = 'create-plan-dialog';
palettePasteDialog.setAttribute('aria-labelledby', 'palette-paste-title');
palettePasteDialog.innerHTML = `<h2 id="palette-paste-title">定期便ダイヤに貼り付け</h2>
 <p id="palette-paste-source"></p><label>貼り付け先 <select id="palette-paste-plan"></select></label>
 <p>選んだコードの編集案の便を置き換えます。機材は上から同じ順番の行に割り当てます。定期便画面で「適用」を押すと運航カレンダーに反映されます。</p>
 <p id="palette-paste-error" role="alert"></p><div class="actions"><button type="button" id="palette-paste-close">閉じる</button><button type="button" id="palette-paste-confirm">貼り付けて編集</button></div>`;
document.body.append(palettePasteDialog);
let palettePasteSourceId = '';
paletteCards.addEventListener('click', (event) => {
  const button = event.target.closest('[data-palette-paste]');
  if (!button) return;
  const source = paletteLibrary.items.find((p) => p.id === button.dataset.palettePaste);
  if (!source) return;
  if (!source.flights.length) {
    toast('貼り付ける便がありません。');
    return;
  }
  palettePasteSourceId = source.id;
  $('palette-paste-source').textContent =
    'コピー元：' + source.name + '（' + source.flights.length + '便）';
  const seasonKey = (plan) => plan.seasonKey || plan.data?.season?.key;
  const plans = planLibrary.items
    .filter(seasonKey)
    .sort(
      (a, b) =>
        seasonKey(a).localeCompare(seasonKey(b)) ||
        a.name.localeCompare(b.name, 'ja', { numeric: true })
    );
  const select = $('palette-paste-plan');
  select.replaceChildren(new Option('ダイヤコードを選択', ''));
  for (const plan of plans) {
    const key = seasonKey(plan);
    const option = new Option(
      `${key[0]}${key.slice(-2)} ／ ${plan.name}${plan.locked ? '（ロック中）' : ''}`,
      plan.id
    );
    option.disabled = !!plan.locked;
    select.append(option);
  }
  $('palette-paste-confirm').disabled = true;
  $('palette-paste-error').textContent = plans.some((plan) => !plan.locked)
    ? ''
    : '貼り付け可能な定期便コードがありません。';
  palettePasteDialog.showModal();
});
$('palette-paste-plan').onchange = () => {
  $('palette-paste-confirm').disabled = !$('palette-paste-plan').value;
};
$('palette-paste-close').onclick = () => palettePasteDialog.close();
$('palette-paste-confirm').onclick = () => {
  const source = paletteLibrary.items.find((p) => p.id === palettePasteSourceId);
  const target = planLibrary.items.find((p) => p.id === $('palette-paste-plan').value);
  const feedback = $('palette-paste-error');
  feedback.textContent = '';
  try {
    if (!source?.flights.length || !target)
      throw Error('コピー元と貼り付け先を選び直してください。');
    if (target.locked) throw Error('貼り付け先のダイヤコードはロック中です。');
    if (!libraryWritable) throw Error('ダイヤ一覧を保存できません。');
    const targetData = target.id === selectedPlan()?.id ? state : target.data;
    const aircraftMap = new Map(
      source.machines.map((machine, index) => [machine.id, targetData.machines[index]?.id])
    );
    const flights = source.flights.map((flight) => {
      const aircraft = flight.aircraft ? aircraftMap.get(flight.aircraft) : '';
      if (aircraft === undefined)
        throw Error(
          flight.id + ' の機材行が貼り付け先にありません。貼り付け先の機材数を確認してください。'
        );
      return { ...structuredClone(flight), aircraft };
    });
    validate({ ...targetData, days: {}, periods: [], flights });
    openPlan(target.id);
    if (selectedPlan()?.id !== target.id) throw Error('貼り付け先を開けませんでした。');
    activeHistory();
    const nextState = structuredClone(state);
    if (nextState.aogSavedDays?.[date])
      throw Error(
        'AOG確定日の個別編集を開いています。定期便の通常日を開いてから貼り付けてください。'
      );
    nextState.flights = flights;
    const nextLibrary = {
      ...planLibrary,
      items: planLibrary.items.map((plan) =>
        plan.id === target.id
          ? { ...plan, date, updated: new Date().toISOString(), data: compactPlan(nextState) }
          : plan
      ),
    };
    aogStoreTransaction([
      [LIBRARY_KEY, nextLibrary],
      ['toki-dec2026-v1', compactRootState(nextState)],
    ]);
    planLibrary = nextLibrary;
    state = nextState;
    Toki.dateViewUnset = false;
    rememberEdit();
    palettePasteDialog.close();
    showSettingsPage(false);
    render();
    refreshPeriods();
    renderSidebar();
    toast(target.name + ' の編集案に ' + flights.length + '便を貼り付けました。');
  } catch (error) {
    feedback.textContent = error.message;
  }
};
