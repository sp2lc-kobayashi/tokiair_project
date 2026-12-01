// @ts-nocheck
/**
 * すべての定期ダイヤコードをExcelへ出力する。
 * 編集中の下書きと適用状態は変更しない。
 */

function buildAllCodesExcel(selection = {}) {
  if (
    (selection.from || selection.to) &&
    (!validDate(selection.from) || !validDate(selection.to) || selection.from > selection.to)
  )
    throw Error('開始日・終了日を確認してください。');
  const current = selectedPlan(),
    plans = planLibrary.items
      .map((p) => ({ ...p, data: compactPlan(p.id === current?.id ? state : p.data) }))
      .filter((plan) => {
        const s = codeExportSeason(plan);
        return (
          (!selection.year || s.year === Number(selection.year)) &&
          (!selection.kind || s.kind === selection.kind) &&
          codeExportPlanInRange(plan, selection)
        );
      })
      .map((plan) =>
        selection.from ? { ...plan, data: codeExportClipData(plan.data, selection) } : plan
      )
      .sort(
        (a, b) =>
          (a.data.season?.year || 0) - (b.data.season?.year || 0) ||
          (a.data.season?.kind || '').localeCompare(b.data.season?.kind || '') ||
          a.name.localeCompare(b.name, 'ja', { numeric: true })
      );
  if (!plans.length) throw Error('選択した年度・シーズンに作成済みのダイヤコードがありません。');
  const exportedEvents = (Toki.fleetEvents || [])
    .filter((event) => codeExportEventMatches(event, selection))
    .sort(
      (a, b) =>
        a.start.localeCompare(b.start) ||
        a.end.localeCompare(b.end) ||
        a.title.localeCompare(b.title, 'ja')
    );
  const tables = {
    コード一覧: [
      [
        'シーズン',
        'コード',
        'タイトル',
        'ロック',
        '編集便数',
        '適用日数',
        '折返し 分',
        '更新日時',
        'コードID',
      ],
    ],
    便一覧: [
      [
        'シーズン',
        'コード',
        '便名',
        '機番',
        '機種',
        '出発空港',
        '到着空港',
        '出発 JST',
        '到着 JST',
        'BT',
        'BT 分',
        '色',
        'メモ',
      ],
    ],
    適用期間: [['シーズン', 'コード', '期間名', '期間番号', '開始日', '終了日', '運航曜日']],
    適用日: [['シーズン', 'コード', '日付', '曜日', '適用状態']],
    日別便: [
      [
        'シーズン',
        'コード',
        '日付',
        '適用状態',
        '便名',
        '元の機番',
        '当日の機番',
        '機種',
        '出発空港',
        '到着空港',
        '出発 JST',
        '到着 JST',
        'BT',
        'BT 分',
        '機材変更',
        'メモ',
      ],
    ],
    機材: [['シーズン', 'コード', '機番', '機種', '開始空港', '稼働開始日', '機材ID']],
    制約: [['シーズン', 'コード', '種類', '空港', '開始', '終了', '内容']],
    'ENG W_W': [['日付', '曜日', '対象機材']],
    日別メモ: [['日付', '機番', 'メモ', '要確認', '横位置 ％', '縦位置']],
    乗員セット: [['シーズン', 'コード', 'セット', '担当便']],
    Accept履歴: [['シーズン', 'コード', '区分', '内容']],
    詳細データ: [['シーズン', 'コード', '項目', '分割番号', '保存内容 JSON']],
  };
  const sheets = [],
    names = new Set(Object.keys(tables)),
    nameFor = (value) => {
      const base =
        value
          .replace(/[\\/?*\[\]:]/g, '_')
          .replace(/^'+|'+$/g, '')
          .slice(0, 31) || 'ダイヤ';
      let name = base,
        n = 1;
      while (names.has(name.toLowerCase()) || names.has(name)) {
        const suffix = '_' + n++;
        name = base.slice(0, 31 - suffix.length) + suffix;
      }
      names.add(name.toLowerCase());
      return name;
    };
  const weekday = (day) => '日月火水木金土'[new Date(day + 'T00:00:00Z').getUTCDay()],
    notesDays = new Set();
  for (const plan of plans) {
    const data = plan.data,
      season = data.season,
      seasonName = season?.key || (season ? season.kind + season.year : '未設定'),
      prefix = [seasonName, plan.name],
      flights = structuredClone(
        data.flights ??
          data.periods?.[0]?.flights ??
          Object.values(data.days).find((fs) => fs.length) ??
          []
      ),
      machines = data.machines || [];
    const title =
      typeof timelineMemos === 'undefined' ? '' : timelineMemos['regular:' + plan.id] || '';
    const appliedDays = [...new Set((data.periods || []).flatMap((p) => p.dates || []))]
      .filter(
        (day) =>
          Toki.isPlanApplied(data, day) &&
          (Toki.assignedPlanId?.(day) === undefined || Toki.assignedPlanId(day) === plan.id)
      )
      .sort();
    tables['コード一覧'].push([
      ...prefix,
      title,
      plan.locked ? 'ロック' : '解除',
      flights.length,
      appliedDays.length,
      data.turn,
      plan.updated || '',
      plan.id,
    ]);
    for (const f of flights) {
      const m = machines.find((m) => m.id === f.aircraft),
        block = f.blockUnset ? null : Math.max(0, minutes(f.arr) - minutes(f.dep));
      tables['便一覧'].push([
        ...prefix,
        f.id,
        m?.name || '未割当',
        m?.type || '',
        f.from,
        f.to,
        f.dep,
        f.blockUnset ? '未設定' : f.arr,
        block === null ? '未設定' : formatBlock(block),
        block,
        barColor(f),
        f.memo || '',
      ]);
    }
    for (const period of data.periods || [])
      for (const [index, range] of (period.ranges?.length ? period.ranges : [period]).entries())
        tables['適用期間'].push([
          ...prefix,
          period.name || '',
          index + 1,
          range.start,
          range.end,
          (range.weekdays || period.weekdays || []).map((n) => '日月火水木金土'[n]).join('・'),
        ]);
    if (!(data.periods || []).length)
      for (const [index, range] of (data.copiedPeriodRanges || []).entries())
        tables['適用期間'].push([
          ...prefix,
          '未適用',
          index + 1,
          range.start,
          range.end,
          (range.weekdays || []).map((n) => '日月火水木金土'[n]).join('・'),
        ]);
    const days = new Set(appliedDays);
    for (const [day, fs] of Object.entries(data.days || {})) if (fs.length) days.add(day);
    for (const day of [...days].sort()) {
      notesDays.add(day);
      const applied = appliedDays.includes(day),
        status = applied ? '適用済み' : '保存データ（現在は未適用）',
        period = (data.periods || []).find((p) => p.dates?.includes(day)),
        fleet = period?.machines || machines;
      tables['適用日'].push([...prefix, day, weekday(day), status]);
      for (const original of data.days[day] || []) {
        const f = Toki.aircraftForDate(original, day, plan.id),
          before = fleet.find((m) => m.id === original.aircraft),
          m = fleet.find((m) => m.id === f.aircraft),
          block = f.blockUnset ? null : Math.max(0, minutes(f.arr) - minutes(f.dep));
        tables['日別便'].push([
          ...prefix,
          day,
          status,
          f.id,
          before?.name || '未割当',
          m?.name || '未割当',
          m?.type || '',
          f.from,
          f.to,
          f.dep,
          f.blockUnset ? '未設定' : f.arr,
          block === null ? '未設定' : formatBlock(block),
          block,
          f.aircraft !== original.aircraft ? '変更あり' : '',
          f.memo || '',
        ]);
      }
    }
    for (const m of machines)
      tables['機材'].push([
        ...prefix,
        m.name,
        m.type || '',
        m.start || '',
        Toki.machineServiceStart?.(m.name) || '',
        m.id,
      ]);
    for (const c of data.constraints || [])
      tables['制約'].push([...prefix, c.kind, c.airport, c.start, c.end, c.name || '']);
    for (const [index, group] of (typeof crewSetsByPlan === 'undefined'
      ? []
      : crewSetsByPlan[plan.id] || []
    ).entries())
      tables['乗員セット'].push([...prefix, index + 1, group.flights.join(' → ')]);
    for (const key of data.acceptedIssueKeys || []) {
      try {
        const parts = JSON.parse(key);
        tables['Accept履歴'].push([...prefix, parts[0], parts[1]]);
      } catch (error) {
        tables['Accept履歴'].push([...prefix, '', key]);
      }
    }
    // Retain all fields, including incomplete drafts and historical metadata, as exact JSON chunks.
    for (const [key, value] of Object.entries(data)) {
      const json = JSON.stringify(value);
      if (json === undefined) continue;
      for (let at = 0; at < json.length; at += 30000)
        tables['詳細データ'].push([...prefix, key, at / 30000 + 1, json.slice(at, at + 30000)]);
    }
    const timeline = paletteTimelineExcelSheet({
      name: seasonName + ' ' + plan.name,
      memo: title,
      machines,
      flights,
    });
    timeline[0] = nameFor(seasonName + '_' + plan.name);
    sheets.push(timeline);
  }
  for (const day of Object.keys(JSON.parse(localStorage.getItem(FREE_NOTE_KEY) || '{}')))
    if (
      (!selection.from || (day >= selection.from && day <= selection.to)) &&
      ((!selection.year && !selection.kind) ||
        plans.some((p) => {
          const season = codeExportSeason(p);
          if (!season.year || !season.kind) return false;
          const range = seasonRange(season.year, season.kind);
          return day >= range.from && day <= range.to;
        }))
    )
      notesDays.add(day);
  for (const day of [...notesDays].sort())
    if (typeof engTargetForDay === 'function')
      tables['ENG W_W'].push([day, weekday(day), engTargetForDay(day)]);
  for (const day of [...notesDays].sort())
    for (const note of Toki.timelineNotesForDay?.(day) || []) {
      const name =
        note.aircraftName ||
        plans.flatMap((p) => p.data.machines || []).find((m) => m.id === note.aircraft)?.name ||
        note.aircraft;
      tables['日別メモ'].push([day, name, note.text, note.issue ? '要確認' : '', note.x, note.y]);
    }
  const output = [];
  for (const [name, rows] of Object.entries(tables)) {
    const header = rows[0],
      widths = header.map((h) =>
        h.includes('JSON')
          ? 100
          : h.includes('メモ') || h === '内容' || h === '担当便'
            ? 45
            : h.includes('日')
              ? 16
              : 18
      );
    for (let at = 1; at < rows.length || at === 1; at += 50000) {
      const chunk = [header, ...rows.slice(at, at + 50000)];
      output.push([name + (at > 1 ? '_' + Math.floor(at / 50000 + 1) : ''), chunk, widths]);
    }
  }
  return [
    ...allCodesCalendarSheets(plans, nameFor, selection, exportedEvents),
    ...sheets,
    ...output,
  ];
}
const allCodesExcelButton = document.createElement('button');
allCodesExcelButton.id = 'all-codes-excel';
allCodesExcelButton.type = 'button';
allCodesExcelButton.textContent = 'EXCEL出力';
document.querySelector('.sidebar-full-backup .sidebar-action-buttons').append(allCodesExcelButton);
const codeExportDialog = document.createElement('dialog');
codeExportDialog.className = 'create-plan-dialog';
codeExportDialog.id = 'code-export-dialog';
codeExportDialog.innerHTML =
  '<div class="panel-title"><h2>EXCEL出力</h2><button id="code-export-close" aria-label="閉じる">×</button></div><label>指定方法<select id="code-export-mode" style="width:100%"><option value="season">年度・シーズン</option><option value="range">期間指定</option></select></label><div id="code-export-season-controls"><label>年度<select id="code-export-year" style="width:100%"></select></label><label>シーズン<select id="code-export-kind" style="width:100%"><option value="">夏・冬ダイヤ</option><option value="S">夏ダイヤ</option><option value="W">冬ダイヤ</option></select></label></div><div id="code-export-range-controls" hidden><label>開始日<input id="code-export-from" type="date"></label><label>終了日<input id="code-export-to" type="date"></label></div><p>選択した期間の運航カレンダーと各ダイヤのダイヤバーを出力します。</p><p id="code-export-status" role="status"></p><div class="actions"><button id="code-export-download" type="button">出力</button></div>';
document.body.append(codeExportDialog);
let codeExportBusy = false;
function codeExportSeason(plan) {
  const data = plan.id === selectedPlan()?.id ? state : plan.data,
    season = data?.season || {},
    match = /^([SW])(20\d{2})$/.exec(season.key || plan.seasonKey || '');
  return { year: Number(season.year || match?.[2]) || null, kind: season.kind || match?.[1] || '' };
}
allCodesExcelButton.onclick = () => {
  const years = [
    ...new Set(planLibrary.items.map((p) => codeExportSeason(p).year).filter(Boolean)),
  ].sort((a, b) => a - b);
  $('code-export-year').innerHTML =
    '<option value="">すべての年度</option>' +
    years.map((year) => '<option value="' + year + '">' + year + '年度</option>').join('');
  const current = calendarSeason();
  $('code-export-year').value = years.includes(current.year) ? String(current.year) : '';
  $('code-export-kind').value = '';
  $('code-export-mode').value = 'season';
  for (const id of ['code-export-from', 'code-export-to']) {
    $(id).min = START;
    $(id).max = END;
  }
  $('code-export-from').value = current.from < START ? START : current.from;
  $('code-export-to').value = current.to > END ? END : current.to;
  updateCodeExportMode();
  $('code-export-status').textContent = '';
  codeExportDialog.showModal();
};
$('code-export-close').onclick = () => {
  if (!codeExportBusy) codeExportDialog.close();
};
codeExportDialog.addEventListener('cancel', (event) => {
  if (codeExportBusy) event.preventDefault();
});
$('code-export-download').onclick = async () => {
  if (codeExportBusy) return;
  codeExportBusy = true;
  for (const el of codeExportDialog.querySelectorAll('button,select,input')) el.disabled = true;
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const selection =
        $('code-export-mode').value === 'range'
          ? { from: $('code-export-from').value, to: $('code-export-to').value }
          : { year: $('code-export-year').value, kind: $('code-export-kind').value },
      sheets = buildAllCodesExcel(selection),
      today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date()),
      label = selection.from
        ? selection.from + '_' + selection.to
        : (selection.year ? selection.year + '年度' : '全年度') +
          (selection.kind === 'S' ? '_夏' : selection.kind === 'W' ? '_冬' : '_夏冬');
    download(
      'ダイヤ_' + label + '_' + today + '.xlsx',
      exportWorkbookExcel(sheets),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    $('code-export-status').textContent = '出力しました。';
    toast(label + 'のダイヤをExcelに出力しました。');
  } catch (error) {
    $('code-export-status').textContent = error.message;
  } finally {
    codeExportBusy = false;
    for (const el of codeExportDialog.querySelectorAll('button,select,input')) el.disabled = false;
  }
};

function allCodesCalendarSheets(
  plans,
  nameFor,
  selection = {},
  exportedEvents = Toki.fleetEvents || []
) {
  const groups = new Map(),
    cell = (value, fill = '#ffffff', ink = '#243b58', bold = false) => ({
      value,
      fill,
      ink,
      bold,
      grid: true,
    });
  for (const plan of plans) {
    const key =
      plan.data.season?.key ||
      (plan.data.season ? plan.data.season.kind + plan.data.season.year : '期間未設定');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(plan);
  }
  for (let year = 2026; year <= 2036; year++)
    for (const kind of ['S', 'W']) {
      if (
        (selection.year && Number(selection.year) !== year) ||
        (selection.kind && selection.kind !== kind)
      )
        continue;
      const range = seasonRange(year, kind);
      if (
        range.available &&
        exportedEvents.some((e) => e.start <= range.to && e.end >= range.from) &&
        !groups.has(range.key)
      )
        groups.set(range.key, []);
    }
  const sheets = [],
    col = (index) => {
      let name = '';
      for (index++; index; index = Math.floor((index - 1) / 26))
        name = String.fromCharCode(65 + ((index - 1) % 26)) + name;
      return name;
    };
  for (const [key, items] of groups) {
    const match = /^([SW])(20\d{2})$/.exec(key),
      season = items[0]?.data.season || (match ? seasonRange(Number(match[2]), match[1]) : null),
      dates = [
        ...new Set(items.flatMap((p) => (p.data.periods || []).flatMap((r) => r.dates || []))),
      ].sort();
    const originalFrom = season?.from || dates[0],
      originalTo = season?.to || dates.at(-1),
      from = selection.from && originalFrom < selection.from ? selection.from : originalFrom,
      to = selection.to && originalTo > selection.to ? selection.to : originalTo,
      rows = [],
      merges = [],
      heights = [],
      blank = () => Array.from({ length: 23 }, () => cell(''));
    if (from && to && from > to) continue;
    let row = blank();
    row[0] = cell('運航カレンダー ' + key, '#233b59', '#ffffff', true);
    rows.push(row);
    heights.push(30);
    merges.push('A1:W1');
    row = blank();
    row[0] = cell(
      from && to
        ? from + ' ～ ' + to + ' ／ 日付の下に適用済みダイヤコードを表示'
        : '適用期間は未設定です。',
      '#edf3fa'
    );
    rows.push(row);
    heights.push(26);
    merges.push('A2:W2');
    const byDay = new Map();
    for (const plan of items)
      for (const period of plan.data.periods || [])
        for (const day of period.dates || []) {
          const owner = Toki.assignedPlanId?.(day);
          if ((owner !== undefined && owner !== plan.id) || !Toki.isPlanApplied(plan.data, day))
            continue;
          byDay.set(day, plan);
        }
    const months = [];
    if (from && to) {
      let cursor = from.slice(0, 7);
      while (cursor <= to.slice(0, 7)) {
        months.push(cursor);
        const [y, m] = cursor.split('-').map(Number);
        cursor = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
      }
    }
    for (let at = 0; at < months.length; at += 3) {
      const blockMonths = months.slice(at, at + 3),
        monthData = blockMonths.map((month) => {
          const [year, m] = month.split('-').map(Number),
            first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay(),
            count = new Date(Date.UTC(year, m, 0)).getUTCDate();
          return { month, year, m, first, count };
        });
      const header = rows.length;
      rows.push(blank(), blank());
      heights.push(28, 22);
      for (const [slot, month] of monthData.entries()) {
        let flightsTotal = 0,
          seatsTotal = 0;
        const left = slot * 8;
        for (let n = 1; n <= month.count; n++) {
          const day = month.month + '-' + String(n).padStart(2, '0'),
            plan = byDay.get(day);
          if (!plan) continue;
          const period = plan.data.periods.find((p) => p.dates?.includes(day)),
            machines = period?.machines || plan.data.machines;
          for (const original of plan.data.days[day] || []) {
            const f = Toki.aircraftForDate(original, day, plan.id),
              machine = machines.find((m) => m.id === f.aircraft);
            flightsTotal++;
            seatsTotal += Number.isFinite(f.seats)
              ? f.seats
              : machine?.type === 'ATR72'
                ? Number($('integrated-seats72').value)
                : machine?.type === 'ATR42'
                  ? Number($('integrated-seats42').value)
                  : 0;
          }
        }
        rows[header][left] = cell(
          month.year +
            '年' +
            month.m +
            '月 ／ ' +
            flightsTotal.toLocaleString() +
            '便 ／ ' +
            seatsTotal.toLocaleString() +
            '席',
          '#eaf0f6',
          '#233b59',
          true
        );
        merges.push(col(left) + (header + 1) + ':' + col(left + 6) + (header + 1));
        for (let w = 0; w < 7; w++)
          rows[header + 1][left + w] = cell(
            '日月火水木金土'[w],
            '#edf3fa',
            w === 0 ? '#b1283d' : w === 6 ? '#2563b8' : '#243b58',
            true
          );
      }
      for (let week = 0; week < 6; week++) {
        const days = [];
        for (const [slot, month] of monthData.entries())
          for (let w = 0; w < 7; w++) {
            const n = week * 7 + w - month.first + 1;
            if (n < 1 || n > month.count) continue;
            const day = month.month + '-' + String(n).padStart(2, '0'),
              active = day >= from && day <= to,
              plan = byDay.get(day),
              events = active ? exportedEvents.filter((e) => e.start <= day && day <= e.end) : [],
              fill = active ? (plan ? Toki.planColor(plan.name) : '#ffffff') : '#f1f3f6',
              ink = active
                ? plan
                  ? barText(fill)
                  : w === 0
                    ? '#b1283d'
                    : w === 6
                      ? '#2563b8'
                      : '#243b58'
                : '#a4adba';
            days.push({ n, day, column: slot * 8 + w, plan, events, fill, ink });
          }
        const slots = Math.max(0, ...days.map((d) => d.events.length)),
          top = rows.length;
        rows.push(blank());
        heights.push(42);
        for (const d of days)
          rows[top][d.column] = cell(
            String(d.n) + (d.plan ? '\n' + d.plan.name : ''),
            d.fill,
            d.ink,
            !!d.plan
          );
        for (let slot = 0; slot < slots; slot++) {
          const index = rows.length;
          rows.push(blank());
          let height = 24;
          for (const d of days) {
            const event = d.events[slot],
              text = event ? (event.aircraft ? event.aircraft + '\n' : '') + event.title : '';
            const lines = text
              .split('\n')
              .reduce(
                (sum, line) =>
                  sum +
                  Math.max(
                    1,
                    Math.ceil(
                      [...line].reduce((width, ch) => width + (ch.charCodeAt(0) > 255 ? 2 : 1), 0) /
                        12
                    )
                  ),
                0
              );
            height = Math.max(height, lines * 14 + 12);
            rows[index][d.column] = { ...cell(text, d.fill, d.ink), fontSize: 9 };
          }
          heights.push(Math.min(409, height));
        }
      }
      rows.push(blank());
      heights.push(12);
    }
    for (const plan of items) {
      const title =
        typeof timelineMemos === 'undefined' ? '' : timelineMemos['regular:' + plan.id] || '';
      const r = rows.length + 1,
        row = blank();
      row[0] = cell(plan.name, Toki.planColor(plan.name), barText(Toki.planColor(plan.name)), true);
      row[1] = cell(title || 'タイトル未設定');
      rows.push(row);
      heights.push(26);
      merges.push('B' + r + ':W' + r);
    }
    sheets.push([
      nameFor('カレンダー_' + key),
      rows,
      [...Array(23)].map((_, i) => (i === 7 || i === 15 ? 2 : 12)),
      {
        merges,
        rowHeights: heights,
        autoFilter: false,
        freezeRows: 2,
        hideGridlines: true,
        landscape: true,
        zoom: 80,
      },
    ]);
  }
  return sheets;
}

function codeExportEventMatches(event, selection = {}) {
  if (selection.from) return event.start <= selection.to && event.end >= selection.from;
  if (!selection.year && !selection.kind) return true;
  for (let year = 2026; year <= 2036; year++)
    for (const kind of ['S', 'W']) {
      if (
        (selection.year && Number(selection.year) !== year) ||
        (selection.kind && selection.kind !== kind)
      )
        continue;
      const range = seasonRange(year, kind);
      if (range.available && event.start <= range.to && event.end >= range.from) return true;
    }
  return false;
}

function updateCodeExportMode() {
  const range = $('code-export-mode').value === 'range';
  $('code-export-season-controls').hidden = range;
  $('code-export-range-controls').hidden = !range;
}
$('code-export-mode').onchange = updateCodeExportMode;
function codeExportPlanInRange(plan, selection) {
  if (!selection.from) return true;
  const data = plan.data,
    dates = (data.periods || []).flatMap((p) => p.dates || []);
  if (dates.length) return dates.some((day) => day >= selection.from && day <= selection.to);
  const season = codeExportSeason(plan);
  if (season.year && season.kind) {
    const range = seasonRange(season.year, season.kind);
    return range.from <= selection.to && range.to >= selection.from;
  }
  return Object.keys(data.days || {}).some(
    (day) => day >= selection.from && day <= selection.to && (data.days[day] || []).length
  );
}
function codeExportClipData(data, selection) {
  const copy = structuredClone(data),
    inside = (day) => day >= selection.from && day <= selection.to,
    clip = (r) => ({
      ...r,
      start: r.start < selection.from ? selection.from : r.start,
      end: r.end > selection.to ? selection.to : r.end,
    });
  copy.days = Object.fromEntries(Object.entries(copy.days || {}).filter(([day]) => inside(day)));
  copy.periods = (copy.periods || [])
    .map((p) => ({
      ...clip(p),
      dates: (p.dates || []).filter(inside),
      ranges: (p.ranges || [p])
        .filter((r) => r.start <= selection.to && r.end >= selection.from)
        .map(clip),
    }))
    .filter((p) => p.dates.length);
  if (copy.copiedPeriodRanges)
    copy.copiedPeriodRanges = copy.copiedPeriodRanges
      .filter((r) => r.start <= selection.to && r.end >= selection.from)
      .map(clip);
  if (copy.aogDayDrafts)
    copy.aogDayDrafts = Object.fromEntries(
      Object.entries(copy.aogDayDrafts).filter(([day]) => inside(day))
    );
  return copy;
}
