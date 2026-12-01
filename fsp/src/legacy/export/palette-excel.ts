// @ts-nocheck
/**
 * ダイヤパレットをExcelへ出力する。
 * 路線の色と、機材・時刻のレイアウトをセルで再現する。
 */

function paletteTimelineExcelSheet(draft) {
  const start = Math.floor(Math.min(360, ...draft.flights.map((f) => minutes(f.dep))) / 60) * 60,
    end = Math.ceil(Math.max(1320, ...draft.flights.map((f) => minutes(f.arr))) / 60) * 60,
    step = 5,
    count = Math.ceil((end - start) / step),
    width = count + 1,
    rows = [],
    merges = [],
    heights = [];
  const col = (i) => {
    let text = '';
    for (i++; i; i = Math.floor((i - 1) / 26))
      text = String.fromCharCode(65 + ((i - 1) % 26)) + text;
    return text;
  };
  const grid = () =>
      Array.from({ length: width }, () => ({ value: '', fill: '#ffffff', grid: true })),
    label = (value, fill = '#eaf0f6', ink = '#142033', bold = false) => ({
      value,
      fill,
      ink,
      bold,
      grid: true,
    });
  let row = grid();
  row[0] = label(draft.name + (draft.memo ? ' ／ ' + draft.memo : ''), '#eaf0f6', '#142033', true);
  rows.push(row);
  heights.push(28);
  merges.push('A1:' + col(count) + '1');
  row = grid();
  row[0] = label('機材 / JST', '#233b59', '#ffffff', true);
  for (let i = 0; i < count; i += 12) {
    row[i + 1] = label(clock(start + i * step), '#233b59', '#ffffff', true);
    const last = Math.min(count, i + 12);
    if (last > i + 1) merges.push(col(i + 1) + '2:' + col(last) + '2');
  }
  rows.push(row);
  heights.push(23);
  const known = new Set(draft.machines.map((m) => m.id)),
    machines = [...draft.machines, { id: '', name: '未割当', type: '' }].filter(
      (m) => m.id || draft.flights.some((f) => !known.has(f.aircraft))
    );
  for (const m of machines) {
    const flights = draft.flights
        .filter((f) => (m.id ? f.aircraft === m.id : !known.has(f.aircraft)))
        .slice()
        .sort((a, b) => minutes(a.dep) - minutes(b.dep)),
      ends = [],
      placements = [];
    for (const f of flights) {
      const from = Math.max(0, Math.floor((minutes(f.dep) - start) / step)),
        to = Math.min(count, Math.max(from + 1, Math.ceil((minutes(f.arr) - start) / step)));
      let layer = ends.findIndex((t) => t <= from);
      if (layer < 0) layer = ends.length;
      ends[layer] = to;
      placements.push({ f, from, to, layer });
    }
    const base = rows.length,
      layers = Math.max(1, ends.length);
    for (let i = 0; i < layers; i++) {
      rows.push(grid(), grid());
      heights.push(58, 18);
    }
    rows[base][0] = label(m.name + (m.type ? '\n' + m.type : ''), '#eaf0f6', '#142033', true);
    merges.push('A' + (base + 1) + ':A' + (base + layers * 2));
    for (const { f, from, to, layer } of placements) {
      const index = base + layer * 2,
        r = rows[index],
        color = barColor(f),
        text =
          f.from +
          ' - ' +
          f.to +
          '\n' +
          f.dep +
          ' - ' +
          (f.blockUnset ? '未入力' : f.arr) +
          '\n' +
          f.id;
      for (let c = from + 1; c <= to; c++)
        r[c] = label(c === from + 1 ? text : '', color, barText(color), true);
      if (to > from + 1) merges.push(col(from + 1) + (index + 1) + ':' + col(to) + (index + 1));
    }
    for (let i = 0; i < flights.length - 1; i++) {
      const a = flights[i],
        b = flights[i + 1];
      if (a.blockUnset) continue;
      const gap = minutes(b.dep) - minutes(a.arr),
        from = Math.ceil((minutes(a.arr) - start) / step),
        to = Math.floor((minutes(b.dep) - start) / step);
      if (gap <= 0 || to <= from) continue;
      const placement = placements.find((p) => p.f === a),
        index = base + placement.layer * 2 + 1;
      rows[index][from + 1] = label(gap + '分', '#ffffff', '#52657c');
      if (to > from + 1) merges.push(col(from + 1) + (index + 1) + ':' + col(to) + (index + 1));
    }
  }
  rows.push([label('バー位置は5分単位。正確な時刻はバー内の記載を参照してください。', '#ffffff')]);
  heights.push(24);
  merges.push('A' + rows.length + ':' + col(count) + rows.length);
  return [
    'ダイヤバー',
    rows,
    [18, ...Array(count).fill(1.4)],
    {
      merges,
      rowHeights: heights,
      freezeRows: 2,
      freezeCols: 1,
      autoFilter: false,
      landscape: true,
      zoom: 65,
    },
  ];
}
// Export the active scratch timetable without applying or changing any schedule.
function paletteExcelSheets(draft) {
  const timed = (minutes) => ({ value: minutes / 1440, style: 3 }),
    block = (minutes) => ({ value: minutes / 1440, style: 4 }),
    connections = new Map();
  for (const machine of draft.machines) {
    const flights = draft.flights
      .filter((f) => f.aircraft === machine.id)
      .slice()
      .sort((a, b) => minutes(a.dep) - minutes(b.dep));
    for (let i = 0; i < flights.length - 1; i++)
      if (!flights[i].blockUnset)
        connections.set(flights[i], {
          next: flights[i + 1].id,
          gap: minutes(flights[i + 1].dep) - minutes(flights[i].arr),
        });
  }
  const flights = [
    [
      '便名',
      '機番',
      '機種',
      '出発空港',
      '到着空港',
      '出発 JST',
      '到着 JST',
      'ブロックタイム',
      'ブロック 分',
      '次便',
      '便間 分',
      '備考',
    ],
  ];
  for (const f of draft.flights) {
    const machine = draft.machines.find((m) => m.id === f.aircraft),
      connection = connections.get(f),
      duration = f.blockUnset ? null : minutes(f.arr) - minutes(f.dep);
    flights.push([
      f.id,
      machine?.name || '未割当',
      machine?.type || '未設定',
      f.from,
      f.to,
      timed(minutes(f.dep)),
      f.blockUnset ? '' : timed(minutes(f.arr)),
      duration === null ? '' : block(duration),
      duration ?? '',
      connection?.next || '',
      connection?.gap ?? '',
      f.blockUnset ? 'ブロックタイム未入力' : '',
    ]);
  }
  const issues = [
    ...draft.flights
      .filter((f) => f.blockUnset)
      .map((f) => ({ type: 'warning', text: f.id + '：ブロックタイム未入力', ids: [f.id] })),
    ...Toki.check(draft.flights, draft.machines, draft.turn, [], '', draft.constraints || []),
  ];
  const checks = [
    ['区分', '関連便', 'チェック結果'],
    ...issues.map((issue) => [
      Toki.issueLabel(issue.type),
      (issue.ids || []).join(' / '),
      issue.text,
    ]),
  ];
  if (!issues.length) checks.push(['確認結果', '', '設定した条件内で不整合はありません。']);
  const machines = [
    ['機番', '機種', '出発空港', '最終到着空港', '便数'],
    ...draft.machines.map((m) => [
      m.name,
      m.type || '未設定',
      m.start,
      m.end || m.start,
      draft.flights.filter((f) => f.aircraft === m.id).length,
    ]),
  ];
  const overview = [
    ['項目', '内容'],
    ['パレット名', draft.name],
    ['タイトル メモ', draft.memo || ''],
    ['便数', draft.flights.length],
    [
      '総ブロック 分',
      draft.flights
        .filter((f) => !f.blockUnset)
        .reduce((sum, f) => sum + minutes(f.arr) - minutes(f.dep), 0),
    ],
    ['最低折り返し 分', draft.turn],
    ['Warning件数', issues.filter((i) => i.type === 'error').length],
    ['Caution件数', issues.filter((i) => i.type === 'warning').length],
    ['対象', '出力対象のパレット。運航カレンダーには反映しません。'],
    ['時刻', '日本時間。日付を持たない便パターンです。'],
    ['チェック', '出力時点のパレット条件。日別イベント・季節別の運用条件は別途確認してください。'],
    [
      'Excelでの編集',
      'Excel内の変更はFSPへ反映されません。時刻やチェック結果の再計算も行いません。',
    ],
  ];
  return [
    paletteTimelineExcelSheet(draft),
    ['便一覧', flights, [16, 17, 12, 13, 13, 13, 13, 23, 16, 16, 14, 32]],
    ['機材', machines, [18, 14, 16, 20, 12]],
    ['チェック', checks, [16, 32, 100]],
    ['概要', overview, [27, 105]],
  ];
}
function exportPaletteExcel(draft) {
  try {
    const filename = (
      draft.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'パレット'
    ).slice(0, 80);
    download(
      'ダイヤパレット_' + filename + '.xlsx',
      exportWorkbookExcel(paletteExcelSheets(draft)),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    toast('「' + draft.name + '」をExcelに出力しました。');
  } catch (error) {
    toast('Excel出力に失敗しました：' + error.message);
  }
}
