// @ts-nocheck
/**
 * Excelのセルからダイヤを取り込む。
 * 確認用の未適用の新規ダイヤとして作成し、既存のダイヤは変更しない。
 */

const imageImportDialog = document.createElement('dialog');
imageImportDialog.style.cssText =
  'width:96vw;max-width:96vw;box-sizing:border-box;max-height:94vh;overflow:auto';
imageImportDialog.innerHTML = `<h2 id="schedule-import-heading">Excelからダイヤを作成</h2><p>Excelのセル範囲をコピーして、下に貼り付けてください。画像ではなく、セルの文字・数値を読み込みます。</p><p>横並びのダイヤ表：空港の行、出発・到着時刻の行、便名の行を含めてコピーしてください。<br>一覧表：機材行・便名・出発空港・到着空港・出発・到着の6列（この順）でも取り込めます。</p><textarea id="schedule-cell-input" rows="8" style="width:100%;box-sizing:border-box;font-family:monospace" aria-label="Excelのセルを貼り付け" placeholder="機材行　便名　出発空港　到着空港　出発　到着"></textarea><button id="schedule-cell-read" type="button">貼り付けたセルを取り込む</button><p id="schedule-image-status" role="status"></p><div id="schedule-import-period" class="actions"><label>新しいダイヤコード <input id="schedule-image-code" maxlength="4" placeholder="A1"></label><label>年度・シーズン <select id="schedule-image-season" aria-label="取り込み先の年度・シーズン"></select></label><label>開始日 <input id="schedule-image-start" type="date"></label><label>終了日 <input id="schedule-image-end" type="date"></label></div><label id="schedule-import-palette-label" hidden>パレット名 <input id="schedule-import-palette-name" maxlength="60"></label><p>表の1段を1つの機材行として扱います。各行の機材、便名、空港、時刻を確認してください。<span id="schedule-import-period-note">期間内は毎日を初期設定とし、作成後に曜日を調整できます。</span></p><div id="schedule-image-machines" class="actions"></div><div style="overflow:auto"><table><thead><tr><th>表の段</th><th>便名</th><th>出発空港</th><th>到着空港</th><th>出発</th><th>到着</th><th></th></tr></thead><tbody id="schedule-image-rows"></tbody></table></div><button id="schedule-image-add">便を追加</button><p id="schedule-image-create-status" role="alert" tabindex="-1" style="color:#b91c35;font-weight:600"></p><button id="schedule-image-create">未適用のダイヤとして作成</button><div class="actions" style="margin-top:16px;justify-content:flex-end"><button id="schedule-image-close">閉じる</button></div>`;
document.body.appendChild(imageImportDialog);
let scheduleImageRows = [],
  scheduleImageBusy = false,
  scheduleImportPalette = false;
function scheduleImportMachines() {
  return scheduleImportPalette ? paletteDraft().machines : state.machines;
}
function renderScheduleImageRows() {
  const prior = new Map(
    [...$('schedule-image-machines').querySelectorAll('select')].map((s) => [
      s.dataset.row,
      s.value,
    ])
  );
  $('schedule-image-machines').innerHTML = [...new Set(scheduleImageRows.map((r) => r.row))]
    .sort((a, b) => a - b)
    .map(
      (row) =>
        `<label>表の${row}段目 <select data-row="${row}"><option value="">機材を選択</option>${scheduleImportMachines()
          .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`)
          .join('')}</select></label>`
    )
    .join('');
  for (const s of $('schedule-image-machines').querySelectorAll('select')) {
    const defaultName = 'JA' + String(Number(s.dataset.row)).padStart(2, '0') + 'QQ';
    s.value = prior.has(s.dataset.row)
      ? prior.get(s.dataset.row)
      : scheduleImportMachines().find((m) => m.name === defaultName)?.id ||
        scheduleImportMachines()[Number(s.dataset.row) - 1]?.id ||
        '';
  }
  $('schedule-image-rows').innerHTML = scheduleImageRows
    .map(
      (r, i) =>
        `<tr>${['row', 'id', 'from', 'to', 'dep', 'arr'].map((k) => `<td><input data-index="${i}" data-field="${k}" value="${esc(String(r[k]))}" style="width:${k === 'row' ? 55 : 100}px" ${k === 'row' ? 'type="number" min="1" max="10"' : ''}></td>`).join('')}<td><button data-remove="${i}">削除</button></td></tr>`
    )
    .join('');
}
function scheduleImageSeason() {
  const match = /^([SW])(20\d{2})$/.exec($('schedule-image-season').value);
  if (!match) throw Error('年度・シーズンを選択してください。');
  const season = seasonRange(Number(match[2]), match[1]);
  if (!season.available) throw Error('このシーズンは対象範囲外です。');
  return season;
}
function setScheduleImageSeasonDates() {
  const season = scheduleImageSeason();
  for (const id of ['schedule-image-start', 'schedule-image-end']) {
    $(id).min = season.from;
    $(id).max = season.to;
  }
  $('schedule-image-start').value = season.from;
  $('schedule-image-end').value = season.to;
}
$('schedule-image-season').innerHTML = Array.from({ length: 11 }, (_, i) => 2026 + i)
  .flatMap((year) => ['S', 'W'].map((kind) => seasonRange(year, kind)))
  .filter((s) => s.available)
  .map(
    (s) =>
      `<option value="${s.key}">${s.year}年 ${s.kind === 'S' ? '夏' : '冬'}ダイヤ（${s.kind}${String(s.year).slice(-2)}）</option>`
  )
  .join('');
$('schedule-image-season').onchange = setScheduleImageSeasonDates;
function openExcelScheduleImport(forPalette = false) {
  if (!forPalette && Toki.charterMode) {
    toast('定期便の画面で操作してください。');
    return;
  }
  if (scheduleImportPalette !== forPalette) {
    scheduleImageRows = [];
    $('schedule-cell-input').value = '';
    $('schedule-image-status').textContent = '';
    $('schedule-image-machines').replaceChildren();
  }
  scheduleImportPalette = forPalette;
  $('schedule-image-create-status').textContent = '';
  $('schedule-import-heading').textContent = forPalette
    ? 'Excelからパレットを作成'
    : 'Excelからダイヤを作成';
  $('schedule-import-period').hidden = forPalette;
  $('schedule-import-period-note').hidden = forPalette;
  $('schedule-import-palette-label').hidden = !forPalette;
  $('schedule-image-create').textContent = forPalette
    ? 'パレットを作成'
    : '未適用のダイヤとして作成';
  if (forPalette) {
    $('schedule-import-palette-name').value = 'Excel取込 ' + (paletteLibrary.items.length + 1);
  } else {
    const season = state.season?.key ? state.season : chosenEventSeason();
    if (season?.key) $('schedule-image-season').value = season.key;
    if (!$('schedule-image-season').value) $('schedule-image-season').selectedIndex = 0;
    setScheduleImageSeasonDates();
  }
  renderScheduleImageRows();
  imageImportDialog.showModal();
}
$('schedule-image-close').onclick = () => {
  if (!scheduleImageBusy) imageImportDialog.close();
};
imageImportDialog.addEventListener('cancel', (e) => {
  if (scheduleImageBusy) e.preventDefault();
});
$('schedule-image-rows').onchange = (e) => {
  const { index, field } = e.target.dataset;
  if (field) {
    scheduleImageRows[index][field] =
      field === 'row'
        ? Math.max(1, Math.min(10, Number(e.target.value) || 1))
        : e.target.value.trim().toUpperCase();
    if (field === 'row') renderScheduleImageRows();
  }
};

$('schedule-image-rows').onclick = (e) => {
  if (e.target.dataset.remove !== undefined) {
    scheduleImageRows.splice(Number(e.target.dataset.remove), 1);
    renderScheduleImageRows();
  }
};
$('schedule-image-add').onclick = () => {
  scheduleImageRows.push({ row: 1, id: '', from: '', to: '', dep: '', arr: '' });
  renderScheduleImageRows();
};
function parseScheduleCells(text) {
  const grid = text
      .replace(/\r/g, '')
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => line.split('\t').map((cell) => cell.trim().replace(/^"|"$/g, ''))),
    rows = [];
  const time = (value) => {
    const match = /^(\d{1,2}):(\d{2})(?::00)?$/.exec(value || '');
    return match ? match[1].padStart(2, '0') + ':' + match[2] : value || '';
  };
  const port = (value) => /^[A-Z]{3}$/.test(value || '');
  let group = 0;
  for (let i = 0; i < grid.length; i++) {
    const line = grid[i];
    if (
      line.length >= 6 &&
      line[1] &&
      /^\d{1,2}:\d{2}/.test(line[4]) &&
      /^#?\d+$/.test(line[0]) &&
      port(line[2].toUpperCase()) &&
      port(line[3].toUpperCase())
    ) {
      rows.push({
        row: Number(line[0].replace('#', '')),
        id: Toki.normalizeFlightNumber(line[1]),
        from: line[2].toUpperCase(),
        to: line[3].toUpperCase(),
        dep: time(line[4]),
        arr: time(line[5]),
      });
      continue;
    }
    const columns = line
      .map((value, column) => ({ value: value.toUpperCase(), column }))
      .filter((item) => port(item.value) && !['BT', 'UTC', 'JST'].includes(item.value));
    if (columns.length < 2) continue;
    if (columns.length % 2)
      throw Error(i + 1 + '行目の空港列が奇数です。出発・到着を両方含めてコピーしてください。');
    const times = grid[i + 1],
      numbers = grid[i + 2];
    if (!times || !numbers) throw Error('空港の下の時刻・便名の行も含めてコピーしてください。');
    group++;
    const marker = line.find((value) => /^#\d+$/.test(value));
    const row = marker ? Number(marker.slice(1)) : group;
    for (let j = 0; j < columns.length; j += 2) {
      const from = columns[j],
        to = columns[j + 1];
      rows.push({
        row,
        id: Toki.normalizeFlightNumber(numbers[from.column] || ''),
        from: from.value,
        to: to.value,
        dep: time(times[from.column]),
        arr: time(times[to.column]),
      });
    }
    i += 2;
  }
  if (!rows.length)
    throw Error(
      '便を読み取れませんでした。Excelのセルをコピーし、空港・時刻・便名の行を含めて貼り付けてください。'
    );
  return rows;
}
$('schedule-cell-read').onclick = () => {
  try {
    const rows = parseScheduleCells($('schedule-cell-input').value);
    scheduleImageRows = rows;
    renderScheduleImageRows();
    $('schedule-image-create-status').textContent = '';
    $('schedule-image-status').textContent =
      rows.length +
      '便を取り込みました。' +
      (scheduleImportPalette
        ? '機材を選び、内容を確認してください。'
        : '機材と期間を選び、内容を確認してください。');
  } catch (error) {
    $('schedule-image-status').textContent = error.message;
  }
};
function scheduleCellAirports(flights) {
  const known = { ...airports };
  for (const [index, flight] of flights.entries())
    for (const field of ['from', 'to']) {
      const code = flight[field];
      if (Object.hasOwn(known, code)) continue;
      const entry = japanAirportCatalog.find((item) => item.code === code && item.iata === code);
      if (!entry) throw Error(index + 1 + '行目：空港コード「' + code + '」を確認してください。');
      known[code] = airportDisplayName(entry);
    }
  return known;
}
function scheduleCellExistingDays(start, end) {
  const existing = [];
  for (
    let time = Date.parse(start + 'T00:00:00Z');
    time <= Date.parse(end + 'T00:00:00Z');
    time += 86400000
  ) {
    const day = new Date(time).toISOString().slice(0, 10),
      plans = appliedPlansForDate(day);
    if (plans.length)
      existing.push({ day, codes: [...new Set(plans.map((plan) => plan.name))].join('・') });
  }
  return existing;
}
function createPaletteFromExcel(flights, importAirports) {
  if (paletteLibrary.items.length >= 50) throw Error('パレットは50件までです。');
  const name = $('schedule-import-palette-name').value.trim();
  if (!name) throw Error('パレット名を入力してください。');
  const source = paletteDraft();
  const draft = {
    ...emptyPalette(name),
    machines: structuredClone(source.machines),
    turn: source.turn,
    constraints: structuredClone(source.constraints || []),
    flights,
  };
  const next = { ...paletteLibrary, active: draft.id, items: [...paletteLibrary.items, draft] };
  const writes = [[PALETTE_KEY, next]];
  if (Object.keys(importAirports).some((code) => !Object.hasOwn(airports, code)))
    writes.push(['toki-airports-v1', importAirports]);
  aogStoreTransaction(writes);
  Object.assign(airports, importAirports);
  paletteLibrary = next;
  resetPaletteHistory();
  renderPalette();
  imageImportDialog.close();
  toast('「' + name + '」を作成しました。');
}
$('schedule-image-create').onclick = () => {
  $('schedule-image-create-status').textContent = '';
  try {
    if (scheduleImageBusy) return;
    if (!scheduleImportPalette && !libraryWritable)
      throw Error('ダイヤ一覧を保存できないため作成できません。保存状態を確認してください。');
    if (Toki.charterMode) throw Error('定期便の画面で操作してください。');

    if (!scheduleImageRows.length)
      throw Error('先に「貼り付けたセルを取り込む」を押し、便の一覧を読み込んでください。');
    const assignments = new Map(
      [...$('schedule-image-machines').querySelectorAll('select')].map((s) => [
        Number(s.dataset.row),
        s.value,
      ])
    );
    const flights = scheduleImageRows.map((r) => {
      const aircraft = assignments.get(r.row);
      if (!aircraft)
        throw Error('表の' + r.row + '段目の機材が未選択です。機材を選択してください。');
      const f = {
        id: Toki.normalizeFlightNumber(r.id),
        from: r.from,
        to: r.to,
        dep: r.dep,
        arr: r.arr,
        aircraft,
        color: defaultRouteColor(r.from, r.to),
      };
      if (minutes(f.arr) <= minutes(f.dep))
        throw Error('到着時刻が出発時刻より後になるよう確認してください。');
      return f;
    });
    if (!flights.length)
      throw Error('取り込む便がありません。少なくとも1つの段に機材を割り当ててください。');
    const importAirports = scheduleCellAirports(flights);
    const ids = new Set();
    for (let i = 0; i < flights.length; i++) {
      const f = flights[i];
      if (
        !f.id ||
        f.id.length > 24 ||
        f.from === f.to ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.dep) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.arr)
      )
        throw Error(i + 1 + '行目の便名・空港・時刻を確認してください。');
      if (ids.has(f.id))
        throw Error(
          f.id + ' が重複しています。このシステムでは同じダイヤ内の便名を区別してください。'
        );
      ids.add(f.id);
    }
    if (scheduleImportPalette) {
      createPaletteFromExcel(flights, importAirports);
      return;
    }
    const start = $('schedule-image-start').value,
      end = $('schedule-image-end').value,
      season = scheduleImageSeason();
    if (
      !validDate(start) ||
      !validDate(end) ||
      start > end ||
      start < season.from ||
      end > season.to
    )
      throw Error('適用期間を選択したシーズン内で指定してください。');
    const machines = structuredClone(state.machines),
      test = structuredClone(state);
    test.flights = flights;
    test.days = { [start]: flights };
    test.periods = [];
    validate(test, importAirports);
    const code = $('schedule-image-code').value.trim().toUpperCase();
    if (!/^[A-Z][0-9]{0,3}$/.test(code))
      throw Error('新しいダイヤコードをA、A1のように入力してください。');
    if (usedSeasonLetters(season.key).has(code))
      throw Error(
        '選択したシーズンの「' + code + '」は使用済みです。別のコードを指定してください。'
      );
    if (planLibrary.items.length >= 100) throw Error('ダイヤは最大100件です。');
    const existing = scheduleCellExistingDays(start, end);
    if (existing.length) {
      const details = existing
          .slice(0, 8)
          .map((item) => item.day + '：' + item.codes)
          .join('\n'),
        more = existing.length > 8 ? '\nほか ' + (existing.length - 8) + '日' : '';
      if (
        !confirm(
          '指定期間に適用済みのダイヤが ' +
            existing.length +
            '日あります。\n' +
            details +
            more +
            '\n\nこの案を後で「適用」すると、対象日のダイヤが上書きされます。\n上書き予定の未適用ダイヤを作成しますか？\n（この時点では既存ダイヤは変更しません）'
        )
      )
        return;
    }
    if (Object.keys(importAirports).some((code) => !Object.hasOwn(airports, code))) {
      try {
        localStorage.setItem('toki-airports-v1', JSON.stringify(importAirports));
      } catch (error) {
        throw Error('取り込みに必要な空港情報を保存できませんでした。');
      }
      Object.assign(airports, importAirports);
    }
    $('season-year').value = String(season.year);
    pendingSeasonKind = season.kind;
    if (!createSeasonPlan(code))
      throw Error('ダイヤを作成できませんでした。コードと保存状態を確認してください。');
    state.machines = machines;
    state.flights = flights;
    date = start;
    state.days[start] = structuredClone(flights);
    periodDraftChanged = true;
    commit();
    $('period-start').value = start;
    $('period-end').value = end;
    extraPeriodRanges = [];
    renderExtraRanges();
    for (const input of $('period-weekdays').querySelectorAll('input')) input.checked = true;
    periodDraftChanged = true;
    refreshPeriods();
    imageImportDialog.close();
    toast(
      'Excelから未適用のダイヤを作成しました。期間・曜日・警告を確認し「適用」を押してください。'
    );
  } catch (error) {
    $('schedule-image-status').textContent = error.message;
    const feedback = $('schedule-image-create-status');
    feedback.textContent = error.message;
    feedback.scrollIntoView({ block: 'center' });
    feedback.focus({ preventScroll: true });
  }
};
