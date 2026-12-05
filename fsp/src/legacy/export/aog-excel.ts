// @ts-nocheck
/**
 * 当日の全AOG案のスナップショットをExcelへ出力する。
 * 出力しても案は確定しない。
 */

function aogExcelStatus(entry) {
  if (entry.cancelled) return 'CNL';
  if (!entry.original) return '追加';
  const diff = minutes(entry.flight.dep) - minutes(entry.original.dep),
    parts = [];
  if (diff > 0) parts.push(formatBlock(diff) + 'DLA');
  else if (diff < 0) parts.push(formatBlock(-diff) + '早発');
  if (entry.flight.aircraft !== entry.original.aircraft) parts.push('機材変更');
  if (entry.flight.from !== entry.original.from || entry.flight.to !== entry.original.to)
    parts.push('経路変更');
  if (!diff && entry.flight.arr !== entry.original.arr) parts.push('到着時刻変更');
  return parts.join(' / ') || 'ORG';
}
function buildAogExcelSheets(record, day) {
  const overview = [
    ['項目', '内容'],
    ['対象日', day],
    ['時刻', '日本時間（JST）'],
    ['内容', '出力時点のリダイヤ案。Excelの編集内容はFSPに反映されません。'],
    [
      '採用済み案',
      record.publishedProposalId ? 'リダイヤ案' + record.publishedProposalId : '未確定',
    ],
    [],
    ['リダイヤ案', '運航便数', 'CNL便数', 'メモ'],
  ];
  const sheets = [['概要', overview, [24, 65, 14, 60]]];
  for (const proposal of record.proposals) {
    const draft = proposal.draft,
      id = proposal.id,
      name = 'リダイヤ案' + id;
    overview.push([
      name,
      draft.entries.filter((e) => !e.cancelled).length,
      draft.entries.filter((e) => e.cancelled).length,
      draft.reason || '',
    ]);
    const machine = (f) =>
      draft.source.machines.find((m) => m.id === f?.aircraft)?.name || '未割当';
    const rows = [
      [
        '状態',
        '便名',
        '種別',
        '機番',
        '出発空港',
        '到着空港',
        '出発 JST',
        '到着 JST',
        'BT',
        '元の機番',
        '元の出発空港',
        '元の到着空港',
        '元の出発 JST',
        '元の到着 JST',
      ],
    ];
    for (const entry of draft.entries) {
      const f = entry.flight,
        o = entry.original;
      rows.push([
        aogExcelStatus(entry),
        f.id,
        f.ferry ? 'フェリー' : f.charter ? 'チャーター' : '定期便',
        machine(f),
        f.from,
        f.to,
        f.dep,
        f.arr,
        f.blockUnset ? '未設定' : formatBlock(minutes(f.arr) - minutes(f.dep)),
        o ? machine(o) : '',
        o?.from || '',
        o?.to || '',
        o?.dep || '',
        o?.arr || '',
      ]);
    }
    sheets.push([name + ' 便一覧', rows, [26, 14, 13, 16, 13, 13, 13, 13, 12, 16, 16, 16, 17, 17]]);
    const timeline = paletteTimelineExcelSheet({
      name: day + ' ' + name,
      memo: 'ORG：元時刻 / DLA：遅延 / CNL：欠航',
      machines: operatingMachines(draft.source.machines, day),
      flights: draft.entries.map((e) => ({
        ...structuredClone(e.flight),
        id: e.flight.id + ' [' + aogExcelStatus(e) + ']',
        ...(e.cancelled ? { color: '#a8b1bd' } : {}),
      })),
    });
    timeline[0] = name + ' ダイヤバー';
    sheets.push(timeline);
  }
  if (record.proposals.length) {
    const draft = record.proposals[0].draft,
      baseline = paletteTimelineExcelSheet({
        name: day + ' 元ダイヤ',
        machines: operatingMachines(draft.source.machines, day),
        flights: draft.entries.filter((e) => e.original).map((e) => structuredClone(e.original)),
      });
    baseline[0] = '元ダイヤ';
    sheets.push(baseline);
  }
  return sheets;
}
const aogExcelButton = document.createElement('button');
aogExcelButton.id = 'aog-excel';
aogExcelButton.type = 'button';
aogExcelButton.textContent = 'Excel出力';
aogExcelButton.title = '対象日の全リダイヤ案をExcelに出力';
$('aog-save').parentElement.appendChild(aogExcelButton);
aogExcelButton.onclick = () => {
  try {
    if (!aogDraft) throw Error('対象日のAOGを開いてください。');
    const record = activeAogProposals(),
      active = record.proposals.find((p) => p.id === aogDraft.proposalId);
    if (active) active.draft.reason = $('aog-reason').value;
    const sheets = buildAogExcelSheets(record, aogDraft.day);
    download(
      'AOG_リダイヤ案_' + aogDraft.day + '.xlsx',
      exportWorkbookExcel(sheets),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    toast('対象日の全リダイヤ案をExcelに出力しました。');
  } catch (error) {
    toast('Excelを出力できませんでした：' + error.message);
  }
};
