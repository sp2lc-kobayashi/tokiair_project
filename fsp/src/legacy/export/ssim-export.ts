// @ts-nocheck
/**
 * TOKI AIRのSSIM出力を作成する。
 * 列の配置は、提供された2026-11-19付の記述仕様に従う。
 */

function ssimDate(day) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day + 'T00:00:00Z')) ||
    new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day
  )
    throw Error('日付を確認してください。');
  const [year, month, date] = day.split('-').map(Number);
  return (
    String(date).padStart(2, '0') +
    ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][
      month - 1
    ] +
    String(year).slice(-2)
  );
}
function ssimRecord(fields) {
  const row = Array(200).fill(' ');
  for (const [start, end, value, align] of fields) {
    const text = String(value),
      width = end - start + 1;
    if (!/^[\x20-\x7e]*$/.test(text) || text.length > width)
      throw Error(`SSIM ${start}〜${end}列の値を確認してください。`);
    row.splice(
      start - 1,
      width,
      ...(align === 'right' ? text.padStart(width) : text.padEnd(width))
    );
  }
  return row.join('');
}
function buildSsimExport(options, getDaily = integratedDaily) {
  const { from, to, season, title, creation, release, status, configs, terminator } = options;
  if (!validDate(from) || !validDate(to) || from > to) throw Error('出力期間を確認してください。');
  if (!/^[SW]\d{2}$/.test(season) || !['P', 'C'].includes(status))
    throw Error('シーズンと状態を確認してください。');
  if (!/^[\x20-\x7e]{1,22}$/.test(title))
    throw Error('タイトルは半角英数字・記号22文字以内で入力してください。');
  const patterns = new Map(),
    expected = new Set();
  for (const day of Toki.dateKeys()) {
    if (day < from || day > to) continue;
    const daily = getDaily(day);
    for (const flight of daily.flights) {
      if (flight.cancelled) continue;
      const match = /^BV(\d{1,4})$/.exec(flight.id);
      if (!match) throw Error(`${day} ${flight.id}：便名はBVと1〜4桁の数字で指定してください。`);
      const number = Number(match[1]);
      const key = number + ':' + day;
      if (expected.has(key)) throw Error(`${day} BV${number} が重複しています。`);
      expected.add(key);
      if (
        flight.blockUnset ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(flight.dep) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(flight.arr) ||
        minutes(flight.arr) <= minutes(flight.dep)
      )
        throw Error(`${day} ${flight.id}：時刻・ブロックタイムを確認してください。`);
      if (
        !/^[A-Z]{3}$/.test(flight.from) ||
        !/^[A-Z]{3}$/.test(flight.to) ||
        flight.from === flight.to
      )
        throw Error(flight.id + '：空港を確認してください。');
      const machine = daily.machines.find((m) => m.id === flight.aircraft),
        config = configs[machine?.type];
      if (!config || !/^[\x21-\x7e]{1,20}$/.test(config))
        throw Error(
          `${day} ${flight.id}：${machine?.type || '未割当機材'} の機材構成識別子を設定してください。`
        );
      const signature = JSON.stringify([
        number,
        flight.from,
        flight.to,
        flight.dep,
        flight.arr,
        config,
      ]);
      if (!patterns.has(signature))
        patterns.set(signature, {
          number,
          from: flight.from,
          to: flight.to,
          dep: flight.dep.replace(':', ''),
          arr: flight.arr.replace(':', ''),
          config,
          dates: [],
        });
      patterns.get(signature).dates.push(day);
    }
  }
  if (!expected.size) throw Error('期間内に適用済みの運航便がありません。');
  const legs = [];
  for (const pattern of patterns.values()) {
    for (let weekday = 1; weekday <= 7; weekday++) {
      const dates = pattern.dates.filter(
        (day) => (new Date(day + 'T00:00:00Z').getUTCDay() || 7) === weekday
      );
      let run = null;
      for (const day of dates) {
        if (run && Date.parse(day) - Date.parse(run.end) === 7 * 86400000) run.end = day;
        else {
          run = { ...pattern, start: day, end: day, weekday };
          legs.push(run);
        }
      }
    }
  }
  legs.sort(
    (a, b) => a.number - b.number || a.start.localeCompare(b.start) || a.end.localeCompare(b.end)
  );
  const serial = (n) => {
    if (n > 999999) throw Error('SSIM通し番号の上限を超えました。');
    return String(n).padStart(6, '0');
  };
  const record = (type, n, fields) => ssimRecord([[1, 1, type], ...fields, [195, 200, serial(n)]]);
  const zero = '0'.repeat(200),
    rows = [
      record('1', 1, [
        [2, 35, 'AIRLINE STANDARD SCHEDULE DATA SET'],
        [192, 194, '001'],
      ]),
      ...Array(4).fill(zero),
    ];
  rows.push(
    record('2', 2, [
      [2, 2, 'L'],
      [3, 5, 'BV'],
      [11, 13, season],
      [15, 21, ssimDate(from)],
      [22, 28, ssimDate(to)],
      [29, 35, ssimDate(creation)],
      [36, 64, title],
      [65, 71, ssimDate(release)],
      [72, 72, status],
      [86, 107, title, 'right'],
      [109, 130, title],
      [191, 194, '0000'],
    ]),
    ...Array(4).fill(zero)
  );
  const variations = new Map(),
    actual = new Set();
  let n = 2;
  for (const leg of legs) {
    const variation = (variations.get(leg.number) || 0) + 1;
    variations.set(leg.number, variation);
    if (variation > 99)
      throw Error(`BV${leg.number} が99バリエーションを超えます。出力期間を短くしてください。`);
    const mask = Array.from({ length: 7 }, (_, i) =>
      i + 1 === leg.weekday ? String(i + 1) : ' '
    ).join('');
    rows.push(
      record('3', ++n, [
        [3, 5, 'BV'],
        [6, 9, String(leg.number).padStart(4, '0')],
        [10, 11, String(variation).padStart(2, '0')],
        [12, 13, '01'],
        [14, 14, 'J'],
        [15, 21, ssimDate(leg.start)],
        [22, 28, ssimDate(leg.end)],
        [29, 35, mask],
        [37, 39, leg.from],
        [40, 43, leg.dep],
        [44, 47, leg.dep],
        [48, 52, '+0900'],
        [53, 53, '1'],
        [55, 57, leg.to],
        [58, 61, leg.arr],
        [62, 65, leg.arr],
        [66, 70, '+0900'],
        [71, 71, '1'],
        [73, 75, 'ATR'],
        [120, 121, 'DD'],
        [173, 192, leg.config],
      ])
    );
    for (let time = Date.parse(leg.start); time <= Date.parse(leg.end); time += 86400000) {
      const date = new Date(time);
      if ((date.getUTCDay() || 7) !== leg.weekday) continue;
      const key = leg.number + ':' + date.toISOString().slice(0, 10);
      if (actual.has(key)) throw Error('SSIM出力の運航日が重複しています。');
      actual.add(key);
    }
  }
  rows.push(
    ...Array(2).fill(zero),
    record('5', n + 1, [
      [3, 5, 'BV'],
      [6, 12, ssimDate(release)],
      [188, 193, serial(n)],
      [194, 194, 'E'],
    ]),
    ...Array(4).fill(zero)
  );
  if (actual.size !== expected.size || [...expected].some((key) => !actual.has(key)))
    throw Error('SSIM出力の運航日が一致しません。');
  return {
    text: rows.join(terminator === 'LF' ? '\n' : '\r\n') + (terminator === 'LF' ? '\n' : '\r\n'),
    records: legs.length,
    flights: expected.size,
  };
}
const ssimButton = document.createElement('button');
ssimButton.type = 'button';
ssimButton.textContent = 'SSIM出力';
$('integrated-excel').after(ssimButton);
const ssimDialog = document.createElement('dialog');
ssimDialog.id = 'ssim-dialog';
ssimDialog.className = 'create-plan-dialog';
ssimDialog.style.cssText = 'width:min(680px,94vw);max-height:90vh;overflow:auto';
ssimDialog.innerHTML = `<div class="panel-title"><h2>SSIM出力</h2><button type="button" id="ssim-close" aria-label="閉じる">×</button></div><label>シーズン<select id="ssim-season"></select></label><label>開始日<input type="date" id="ssim-from"></label><label>終了日<input type="date" id="ssim-to"></label><label>タイトル（ASCII 22文字以内）<input id="ssim-title" maxlength="22"></label><label>作成日<input type="date" id="ssim-creation"></label><label>Release（発売日）<input type="date" id="ssim-release"></label><label>状態<select id="ssim-status"><option value="P">P 暫定</option><option value="C">C 確定</option></select></label><label>改行<select id="ssim-newline"><option value="CRLF">CRLF</option><option value="LF">LF</option></select></label><div id="ssim-configs"></div><p>機材構成識別子はRES登録済みの値を入力してください。座席在庫はRES側で別途設定します。</p><p id="ssim-result" role="status"></p><button type="button" id="ssim-export">出力</button>`;
document.body.append(ssimDialog);
$('ssim-season').innerHTML = $('aircraft-data-period').innerHTML;
for (const option of [...$('ssim-season').options])
  if (!/^[SW]/.test(option.value)) option.remove();
function setSsimRange() {
  const range = aircraftDataRange($('ssim-season').value);
  $('ssim-from').value = range.from < START ? START : range.from;
  $('ssim-to').value = range.to > END ? END : range.to;
  $('ssim-title').value = (range.kind === 'S' ? 'Summer ' : 'Winter ') + range.year;
  $('ssim-from').min = $('ssim-to').min = range.from;
  $('ssim-from').max = $('ssim-to').max = range.to;
}
ssimButton.onclick = () => {
  const range = calendarSeason();
  $('ssim-season').value = range.key || range.kind + range.year;
  setSsimRange();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  $('ssim-creation').value = today;
  $('ssim-release').value = today;
  const types = new Set(['ATR72', 'ATR42']);
  for (const plan of planLibrary.items)
    for (const m of plan.data.machines) if (m.type) types.add(m.type);
  $('ssim-configs').replaceChildren();
  for (const type of types) {
    const label = document.createElement('label');
    label.append(type + ' 機材構成識別子');
    const input = document.createElement('input');
    input.dataset.ssimType = type;
    input.maxLength = 20;
    input.value = type === 'ATR72' ? '72ECONOMY' : type === 'ATR42' ? '46ECONOMY' : '';
    label.append(input);
    $('ssim-configs').append(label);
  }
  $('ssim-result').textContent = '';
  ssimDialog.showModal();
};
$('ssim-season').onchange = setSsimRange;
$('ssim-close').onclick = () => ssimDialog.close();
$('ssim-export').onclick = () => {
  try {
    const range = aircraftDataRange($('ssim-season').value),
      from = $('ssim-from').value,
      to = $('ssim-to').value;
    if (from < range.from || to > range.to) throw Error('出力期間をシーズン内に指定してください。');
    const result = buildSsimExport({
      from,
      to,
      season: range.kind + String(range.year).slice(-2),
      title: $('ssim-title').value.trim(),
      creation: $('ssim-creation').value,
      release: $('ssim-release').value,
      status: $('ssim-status').value,
      terminator: $('ssim-newline').value,
      configs: Object.fromEntries(
        [...document.querySelectorAll('#ssim-configs input')].map((input) => [
          input.dataset.ssimType,
          input.value.trim(),
        ])
      ),
    });
    download(
      `BV_SSIM_${range.kind}${String(range.year).slice(-2)}_${from}_${to}.txt`,
      result.text,
      'text/plain;charset=us-ascii'
    );
    $('ssim-result').textContent =
      `${result.records}レコード ／ ${result.flights}便日を出力しました。`;
  } catch (error) {
    $('ssim-result').textContent = error.message;
  }
};
