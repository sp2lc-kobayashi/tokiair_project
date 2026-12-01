// @ts-nocheck
/**
 * アプリ全体が共有する基盤を定義する。
 * 画面の状態(state)、DOM取得ヘルパー`$`、トースト通知、状態の保存を扱う。
 */

'use strict';
const {
  formatBlock,
  parseBlock,
  START,
  END,
  validDate,
  expandDates,
  airports,
  minutes,
  clock,
  arrival,
  schedule,
  assign,
  check,
  fresh,
  validate,
} = Toki;
let aogEditingScope = null;
const $ = (id) =>
    (aogEditingScope && id.startsWith('aog-')
      ? aogEditingScope.querySelector('[data-aog-control="' + id + '"]')
      : null) || document.getElementById(id),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
function migrateAircraftNames(s) {
  expandDates(s);
  s.machines.forEach((m) => {
    if (typeof m.type !== 'string')
      m.type =
        {
          JA01QQ: 'ATR72',
          JA02QQ: 'ATR72',
          JA03QQ: 'ATR42',
          M1: 'ATR72',
          M2: 'ATR72',
          M3: 'ATR42',
        }[m.name] ||
        { M1: 'ATR72', M2: 'ATR72', M3: 'ATR42' }[m.id] ||
        '';
    const i = ['M1', 'M2', 'M3'].indexOf(m.id);
    if (i >= 0 && m.name === '検討機 ' + (i + 1)) m.name = ['JA01QQ', 'JA02QQ', 'JA03QQ'][i];
  });
  return s;
}
let state = fresh(),
  date = START,
  storageOK = true;
try {
  const saved = localStorage.getItem('toki-dec2026-v1');
  if (saved) state = migrateAircraftNames(validate(expandDates(JSON.parse(saved))));
} catch (e) {
  storageOK = false;
}
function toast(s) {
  $('toast').textContent = s;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('toast').style.display = 'none'), 4000);
}
function compactRootState(data) {
  return {
    ...data,
    days: Object.fromEntries(Object.entries(data.days).filter(([, flights]) => flights.length)),
  };
}
function save() {
  try {
    localStorage.setItem('toki-dec2026-v1', JSON.stringify(compactRootState(state)));
    storageOK = true;
  } catch (e) {
    storageOK = false;
  }
  $('storage').textContent = storageOK
    ? ''
    : ' ブラウザーへの自動保存が利用できません。ファイル保存を使ってください。';
}
const airportOptions = (value) =>
  Object.entries(airports)
    .map(
      ([id, label]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${label}</option>`
    )
    .join('');
const airportOptionsForFlight = (value, direction) =>
  Object.entries(airports)
    .filter(
      ([id]) =>
        !Toki.airportChoices?.[direction] ||
        Toki.airportChoices[direction].includes(id) ||
        id === value
    )
    .map(
      ([id, label]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${label}</option>`
    )
    .join('');
function operatingMachines(machines, day) {
  // The 2027 operating fleet consists of JA01QQ, JA02QQ and JA03QQ.
  // Keep later fleet records intact for future schedules and settings.
  return machines.filter((m) => {
    if (
      String(day).startsWith('2027-') &&
      !['JA01QQ', 'JA02QQ', 'JA03QQ'].includes(String(m.name).trim().toUpperCase())
    )
      return false;
    const start = Toki.machineServiceStart?.(m.name);
    return !start || day >= start;
  });
}
const machineOptions = (value) =>
  `<option value="">未割り当て</option>` +
  operatingMachines(state.machines, date)
    .map(
      (m) =>
        `<option value="${m.id}" ${m.id === value ? 'selected' : ''}>${esc(m.name)}${m.type ? ' ／ ' + esc(m.type) : ''}</option>`
    )
    .join('');
const barColor = (f) =>
  (f.manualColor && f.color) ||
  Toki.registeredFlightColor?.(f) ||
  f.color ||
  { OKD: '#5373af', NGO: '#e4c13b', UKB: '#739b35' }[f.from === 'KIJ' ? f.to : f.from] ||
  '#5373af';
const barPalette = [
  ['#c81827', '赤'],
  ['#df6b31', 'オレンジ'],
  ['#b8860b', '黄土'],
  ['#e4c13b', '黄'],
  ['#739b35', '黄緑'],
  ['#378251', '緑'],
  ['#2e8b82', '青緑'],
  ['#356f80', 'ティール'],
  ['#419dc1', '水色'],
  ['#5373af', '青'],
  ['#283b72', '紺'],
  ['#7654a4', '紫'],
  ['#b3558b', 'ピンク'],
  ['#a8743e', '茶'],
  ['#6c7888', 'グレー'],
  ['#f08a91', 'ライトレッド'],
  ['#ef9d65', 'アプリコット'],
  ['#e1b874', 'サンド'],
  ['#f4db75', 'ライトイエロー'],
  ['#b3cf70', 'ライト黄緑'],
  ['#78b88b', 'ライトグリーン'],
  ['#78c8b6', 'ミント'],
  ['#70a5b6', 'ライトティール'],
  ['#8bcbe1', 'スカイブルー'],
  ['#8fa9d6', 'ライトブルー'],
  ['#596a9b', 'ブルーグレー'],
  ['#b09bcf', 'ラベンダー'],
  ['#db94b6', 'ローズ'],
  ['#c39d82', 'ベージュ'],
  ['#a8b1bd', 'ライトグレー'],
  ['#881337', 'ワイン'],
  ['#be123c', 'ルビー'],
  ['#fb7185', 'コーラル'],
  ['#9a3412', 'レンガ'],
  ['#f97316', '鮮橙'],
  ['#fbbf24', 'アンバー'],
  ['#a3a635', 'オリーブ'],
  ['#365314', '深緑'],
  ['#10b981', 'エメラルド'],
  ['#065f46', 'ボトルグリーン'],
  ['#06b6d4', 'シアン'],
  ['#155e75', '深青緑'],
  ['#2563eb', 'ロイヤルブルー'],
  ['#1e3a8a', '藍'],
  ['#4f46e5', 'インディゴ'],
  ['#7c3aed', 'バイオレット'],
  ['#a21caf', 'マゼンタ'],
  ['#ec4899', '鮮桃'],
  ['#713f12', 'こげ茶'],
  ['#374151', 'チャコール'],
];
function colorChoices(f) {
  const value = barColor(f).toLowerCase(),
    choices = [...barPalette];
  if (!choices.some(([color]) => color === value)) choices.push([value, '']);
  const name = choices.find(([color]) => color === value)?.[1] || '色';
  return `<button type="button" class="bar-color-select" data-color-picker="${esc(f.id)}" aria-label="${esc(f.id)}のバー色：${name}" aria-haspopup="dialog"><i style="background:${value}"></i>${name}<span>▾</span></button>`;
}
function barText(color) {
  if (color.toLowerCase() === '#b3558b') return '#ffffff';
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((x) => {
      const v = parseInt(x, 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
  const l = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return l > 0.179 ? '#142033' : '#ffffff';
}
// Keep a saved AOG day's editable view separate from the shared period template.
function activateAogDayView(data, day) {
  const saved = !!data.aogSavedDays?.[day];
  if (data.aogViewingDay && (!saved || data.aogViewingDay !== day)) {
    data.aogDayDrafts ||= {};
    data.aogDayDrafts[data.aogViewingDay] = data.flights;
    data.flights = data.aogTemplateFlights || [];
    delete data.aogViewingDay;
    delete data.aogTemplateFlights;
  }
  if (!saved) return null;
  if (!data.aogViewingDay) {
    data.aogTemplateFlights = data.flights || [];
    data.aogViewingDay = day;
    data.aogDayDrafts ||= {};
    data.flights = structuredClone(data.aogDayDrafts[day] ?? data.days[day] ?? []);
  }
  data.aogDayDrafts[day] = data.flights;
  return data.flights;
}
function currentFlights() {
  const daily = activateAogDayView(state, date);
  if (daily) return daily;
  if (!Array.isArray(state.flights)) {
    const active = (state.periods || []).find((p) => p.id === state.editingPeriodId);
    const source =
      active?.flights ||
      (state.days[date]?.length
        ? state.days[date]
        : Object.values(state.days).find((fs) => fs.length)) ||
      [];
    state.flights = structuredClone(source);
  }
  if (state.periods?.length > 1) {
    const first = state.periods[0],
      ranges = state.periods.flatMap((p) => p.ranges || [{ start: p.start, end: p.end }]);
    first.ranges = ranges;
    first.start = ranges.map((r) => r.start).sort()[0];
    first.end = ranges
      .map((r) => r.end)
      .sort()
      .at(-1);
    first.dates = [...new Set(state.periods.flatMap((p) => p.dates))].sort();
    first.flights = structuredClone(state.flights);
    state.periods = [first];
    state.editingPeriodId = first.id;
  }
  return state.flights;
}
const collapsedFlightRoutes = new Set();
function flightRouteKey(f) {
  return f.aircraft || 'unassigned';
}
function render() {
  const known = date.startsWith('2026-12-');
  $('reset').disabled = !known;
  const fs = [
      ...(Toki.dateViewUnset && !Toki.charterMode ? [] : currentFlights()).map((f) =>
        typeof displayedRegularFlight === 'function' ? displayedRegularFlight(f) : f
      ),
      ...(Toki.charterMode ? [] : Toki.charterFlights?.(date) || []),
    ],
    base = schedule(date),
    issues = Toki.pendingIssues(
      check(
        fs,
        state.machines,
        state.turn,
        Toki.fleetEvents || [],
        date,
        state.constraints || [],
        Toki.charterMode || Toki.dateViewUnset ? [] : Toki.timelineNotesForDay?.(date) || []
      ),
      { ...state, flights: fs },
      Toki.fleetEvents || [],
      date
    ),
    bad = new Set(issues.filter((i) => i.type === 'error').flatMap((i) => i.ids));
  $('date').value = date;
  $('weekday').textContent = new Date(date + 'T12:00:00+09:00').toLocaleDateString('ja-JP', {
    weekday: 'long',
    timeZone: 'Asia/Tokyo',
  });
  $('prev').disabled = date === START;
  $('next').disabled = date === END;
  $('period').textContent = !date.startsWith('2026-12-')
    ? ''
    : Number(date.slice(8)) < 5
      ? '12月1〜4日の公表ダイヤ'
      : '12月5日以降の公表ダイヤ（曜日・特定日を反映）';
  const block = fs.reduce((s, f) => s + Math.max(0, minutes(f.arr) - minutes(f.dep)), 0),
    baseBlock = base.reduce((s, f) => s + minutes(f.arr) - minutes(f.dep), 0);
  const allIssues = check(
      fs,
      state.machines,
      state.turn,
      Toki.fleetEvents || [],
      date,
      state.constraints || [],
      Toki.charterMode || Toki.dateViewUnset ? [] : Toki.timelineNotesForDay?.(date) || []
    ),
    acceptedIssues = allIssues.filter(
      (i) =>
        !Toki.pendingIssues([i], { ...state, flights: fs }, Toki.fleetEvents || [], date).length
    );
  $('stats').innerHTML = [
    [
      '運航便数',
      fs.length + ' 便',
      known
        ? `公表 ${base.length}便 ／ 差分 ${fs.length - base.length >= 0 ? '+' : ''}${fs.length - base.length}`
        : '',
    ],
    [
      '総運航時間',
      `${Math.floor(block / 60)}時間${block % 60}分`,
      known ? `公表との差 ${block - baseBlock >= 0 ? '+' : ''}${block - baseBlock}分` : '',
    ],
    [
      'エラー',
      issues.length + ' 件',
      `Warning ${issues.filter((i) => i.type === 'error').length} ／ Caution ${issues.filter((i) => i.type === 'warning').length}${acceptedIssues.length ? ' ／ Accept済 ' + acceptedIssues.length + '件' : ''}`,
    ],
  ]
    .map(
      ([label, value, sub]) =>
        `<div class="stat"><small>${label}</small><strong>${value}</strong>${label === 'エラー' && issues.length ? '<button id="accept-issues" class="accept-issues">Accept</button>' : ''}<small>${sub}</small></div>`
    )
    .join('');
  const machineBlocks = operatingMachines(state.machines, date)
    .map((machine) => {
      const flights = fs.filter((f) => f.aircraft === machine.id && !f.cancelled),
        unknown = flights.filter((f) => f.blockUnset).length;
      const total = flights.reduce(
        (sum, f) => sum + (f.blockUnset ? 0 : Math.max(0, minutes(f.arr) - minutes(f.dep))),
        0
      );
      return `<span><span>${esc(machine.name)}</span><b>${formatBlock(total)}</b>${unknown ? `<small>未設定 ${unknown}便</small>` : ''}</span>`;
    })
    .join('');
  $('stats').children[1].insertAdjacentHTML(
    'beforeend',
    `<div class="machine-block-summary" aria-label="機材別 総ブロックタイム">${machineBlocks}</div>`
  );
  const axis = `<div class="axis"><span>機材</span><div class="hours">${Array.from({ length: 17 }, (_, i) => `<span>${String(i + 6).padStart(2, '0')}</span>`).join('')}</div></div>`;
  $('timeline').innerHTML =
    axis +
    [...operatingMachines(state.machines, date), { id: '', name: '未割り当て', start: '' }]
      .map((m) => {
        const maintenance = (Toki.fleetEvents || []).filter(
          (e) => e.aircraft === m.name && e.start <= date && date <= e.end
        );
        const rows = fs
          .filter((f) => f.aircraft === m.id)
          .sort((a, b) => minutes(a.dep) - minutes(b.dep));
        // Assign overlapping flights to separate visual layers so every flight remains clickable.
        const ends = [],
          barLayers = new Map();
        const bars = rows
          .map((f) => {
            let layer = ends.findIndex((n) => n <= minutes(f.dep));
            if (layer < 0) layer = ends.length;
            ends[layer] = Math.max(minutes(f.arr), minutes(f.dep) + 1);
            barLayers.set(f.id, layer);
            const left = ((minutes(f.dep) - 360) / 960) * 100,
              width = Math.max(0.3, ((minutes(f.arr) - minutes(f.dep)) / 960) * 100),
              route = f.from === 'KIJ' ? f.to : f.from;
            const out = left < 0 || left + width > 100 || minutes(f.arr) <= minutes(f.dep);
            const visualLeft = Math.max(0, Math.min(97, left)),
              visualWidth = Math.max(3, Math.min(100 - visualLeft, width));
            return `<button draggable="${Toki.charterMode ? !!f.charter : !f.charter}" class="flight ${f.aircraftChanged ? 'aircraft-substituted' : ''} ${f.charter ? 'charter-flight' : ''} route-${route} ${bad.has(f.id) ? 'bad' : ''}" style="left:${visualLeft}%;width:${visualWidth}%;top:${20 + layer * 78}px;background-color:${barColor(f)};color:${barText(barColor(f))};${f.aircraftChanged ? 'border:3px solid #16a34a!important;' : ''}" ${(Toki.charterMode ? !f.charter : f.charter) ? 'data-charter-bar="true"' : `data-focus="${esc(f.id)}"`} title="${esc(f.id)} ${airports[f.from]} → ${airports[f.to]} ${f.dep}–${f.arr}${out ? '（表示範囲外・時刻を確認）' : ''}${!Toki.charterMode && !f.charter && f.memo ? ' ／ メモ：' + esc(f.memo) : ''}${f.aircraftChanged ? ' ／ 機材変更：' + esc(state.machines.find((m) => m.id === f.originalAircraft)?.name || '未割当') + ' → ' + esc(state.machines.find((m) => m.id === f.aircraft)?.name || '未割当') : ''}"><span class="flight-bar-line">${f.from} - ${f.to}</span><span class="flight-bar-line">${f.dep} - ${f.arr}</span><span class="flight-bar-line flight-bar-block"><b>${esc(f.id)}</b>${!Toki.charterMode && !f.charter && f.memo ? (f.memoIssue ? ' <span aria-label="手動エラーあり" style="font-weight:700">⚠</span>' : ' <span aria-label="メモあり">✎</span>') : ''} <span class="flight-block-inline">${f.blockUnset ? '' : formatBlock(minutes(f.arr) - minutes(f.dep))}</span></span>${f.blockUnset ? '' : `<span class="flight-block-badge" aria-label="ブロックタイム">${formatBlock(minutes(f.arr) - minutes(f.dep))}</span>`}</button>${typeof renderFlightTimingLabel === 'function' ? renderFlightTimingLabel(f, date, selectedPlan()?.id, visualLeft, 4 + layer * 78) : ''}`;
          })
          .join('');
        const gaps = m.id
          ? rows
              .slice(1)
              .map((next, i) => {
                const prev = rows[i],
                  end = minutes(prev.arr),
                  start = minutes(next.dep),
                  gap = start - end;
                if (Math.max(start, end) < 360 || Math.min(start, end) > 1320) return '';
                const center = Math.max(1, Math.min(99, (((end + start) / 2 - 360) / 960) * 100)),
                  invalid = gap < state.turn || prev.to !== next.from;
                const label = gap < 0 ? '重複' + Math.abs(gap) : String(gap);
                const title = `${prev.id} → ${next.id}：${label}${prev.to !== next.from ? '（到着・出発空港が不一致）' : ''}`;
                return `<input type="text" inputmode="numeric" class="flight-gap ${invalid ? 'gap-short' : ''}" data-gap-prev="${esc(prev.id)}" data-gap-next="${esc(next.id)}" value="${gap}" maxlength="5" aria-label="${esc(prev.id)}から${esc(next.id)}までの便間（分）" style="left:${center}%;top:${40 + (barLayers.get(next.id) || 0) * 78}px" title="${esc(title)}">`;
              })
              .join('')
          : '';
        const servicing = maintenance.some(
          (e) =>
            e.blocks ||
            e.type === 'maintenance' ||
            e.type === 'inspection' ||
            e.type === 'airworthiness'
        );
        return `<div class="lane ${servicing ? 'maintenance-lane' : ''}" style="min-height:${Math.max(96, ends.length * 78 + 18)}px"><div class="lane-label"><strong>${esc(m.name)}</strong>${m.type ? `<span class="muted">${esc(m.type)}</span><br>` : ''}<span class="muted">${rows.length}便</span><span class="machine-block-total" style="display:block;font-size:11px;font-weight:600;margin-top:3px;white-space:nowrap" title="表示中の機材の合計ブロックタイム">BT ${formatBlock(rows.reduce((total, f) => total + (f.blockUnset ? 0 : Math.max(0, minutes(f.arr) - minutes(f.dep))), 0))}</span>${maintenance.map((e) => `<span class="aircraft-event-tag ${e.blocks ? 'event-blocking' : ''}">${esc(e.title)}</span>`).join('')}</div><div class="track" data-aircraft="${m.id}">${bars}${gaps}</div></div>`;
      })
      .join('');
  const flightGroups = new Map();
  fs.forEach((f, i) => {
    if (Toki.charterMode && !f.charter) return;
    const key = flightRouteKey(f);
    if (!flightGroups.has(key)) flightGroups.set(key, []);
    flightGroups.get(key).push({ f, i });
  });
  const nextFlightById = new Map();
  for (const entries of flightGroups.values()) {
    const ordered = [...entries].sort((a, b) => minutes(a.f.dep) - minutes(b.f.dep));
    ordered.forEach((entry, index) => {
      if (ordered[index + 1]) nextFlightById.set(entry.f.id, ordered[index + 1].f);
    });
  }
  $('flights').innerHTML = [...flightGroups]
    .sort(([a, af], [b, bf]) => {
      if (Toki.charterMode) {
        const priority = Number(bf.some((e) => e.f.charter)) - Number(af.some((e) => e.f.charter));
        if (priority) return priority;
      }
      const order = state.machines.map((m) => m.id);
      return (
        (a === 'unassigned' ? 999 : order.indexOf(a)) -
        (b === 'unassigned' ? 999 : order.indexOf(b))
      );
    })
    .map(([key, entries]) => {
      const collapsed = collapsedFlightRoutes.has(key),
        machine = state.machines.find((m) => m.id === key);
      entries.sort(
        (a, b) =>
          (Toki.charterMode ? Number(!!b.f.charter) - Number(!!a.f.charter) : 0) ||
          minutes(a.f.dep) - minutes(b.f.dep)
      );
      return (
        `<tr class="flight-route-heading"><td colspan="10"><button type="button" data-toggle-route="${key}" aria-expanded="${!collapsed}"><span class="route-chevron">${collapsed ? '▸' : '▾'}</span><strong>${esc(machine ? machine.name : '未割り当て')}${machine?.type ? ' ／ ' + esc(machine.type) : ''}</strong><span class="route-flight-count">${entries.length}便</span></button></td></tr>` +
        entries
          .map(({ f, i }, position) =>
            (Toki.charterMode ? !f.charter : f.charter)
              ? `<tr class="charter-edit-row"><td>${esc(f.id)}</td><td>${esc(airports[f.from])}</td><td>${esc(airports[f.to])}</td><td>—</td><td>${f.dep}</td><td>${formatBlock(minutes(f.arr) - minutes(f.dep))}</td><td>${f.arr}</td><td>${esc(machine?.name || '未割り当て')}</td><td colspan="2">${Toki.charterMode ? (f.readOnlyCharter ? '別コードのチャーター（表示のみ）' : '定期便（編集不可）') : 'チャーター設定で編集'}</td></tr>`
              : `<tr data-index="${i}" ${collapsed ? 'hidden' : ''}><td><span class="flight-number-field"><span class="flight-number-prefix" aria-hidden="true">BV</span><input class="code" data-key="id" value="${esc(f.id.replace(/^BV/i, ''))}" aria-label="便名の数字（BVは固定）" inputmode="numeric" pattern="[0-9]+" maxlength="${Toki.charterMode ? 22 : 6}"></span></td><td class="route-swap-cell"><div class="route-swap-field"><select data-key="from" aria-label="出発空港">${airportOptionsForFlight(f.from, 'from')}</select><button type="button" class="route-swap-button" data-route-swap="regular" aria-label="出発空港と到着空港を入れ替え" title="出発空港と到着空港を入れ替え">⇄</button></div></td><td><select data-key="to" aria-label="到着空港">${airportOptionsForFlight(f.to, 'to')}</select></td><td>${machine && nextFlightById.has(f.id) && (!Toki.charterMode || nextFlightById.get(f.id).charter) ? `<input class="table-flight-gap" data-key="gap" type="text" inputmode="numeric" maxlength="5" value="${minutes(nextFlightById.get(f.id).dep) - minutes(f.arr)}" aria-label="${esc(f.id)}の次便までの便間（分）">` : '—'}</td><td><input type="time" data-key="dep" value="${f.dep}" aria-label="出発時刻"></td><td><input type="text" data-key="block" value="${f.blockUnset ? '' : formatBlock(minutes(f.arr) - minutes(f.dep))}" placeholder="" maxlength="8" aria-label="ブロックタイム（時間＋分）" class="block-time"></td><td><output aria-label="到着時刻（自動計算）">${f.blockUnset ? '' : f.arr}</output></td><td><select data-key="aircraft" aria-label="使用機材">${machineOptions(f.aircraft)}</select></td><td>${colorChoices(f)}</td><td><button data-delete="${i}" aria-label="${esc(f.id)}を削除">削除</button></td></tr>`
          )
          .join('')
      );
    })
    .join('');
  $('turn').value = state.turn;
  $('count').innerHTML = Array.from(
    { length: 10 },
    (_, i) => `<option ${state.machines.length === i + 1 ? 'selected' : ''}>${i + 1}</option>`
  ).join('');
  $('machines').innerHTML = state.machines
    .map(
      (m, i) =>
        `<div class="machine" style="margin:8px 0"><input data-machine="${i}" data-field="name" value="${esc(m.name)}" aria-label="機材名" maxlength="40"><select data-machine="${i}" data-field="type" aria-label="機種"><option value="">未設定</option>${['ATR72', 'ATR42'].map((t) => `<option ${m.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`
    )
    .join('');
  $('issue-count').textContent = issues.length + '件 ／ Accept済 ' + acceptedIssues.length + '件';
  $('issues').innerHTML =
    issues
      .map(
        (i) =>
          `<div class="issue ${i.type}"><strong class="issue-severity">${Toki.issueLabel(i.type)}</strong> ${esc(i.text)}</div>`
      )
      .join('') +
    acceptedIssues
      .map(
        (i, index) =>
          `<div class="issue accepted-issue"><span class="accepted-issue-badge">✓ Accept済</span><span>${esc(i.text)}</span><button data-revoke-accept="${index}">Acceptを取消</button></div>`
      )
      .join('') +
    (!allIssues.length
      ? '<div class="good">設定した条件内で、当日の不整合はありません。</div>'
      : '');
  $('storage').textContent = storageOK
    ? ''
    : ' ブラウザーへの自動保存が利用できません。ファイル保存を使ってください。';
}
function commit() {
  Toki.dateViewUnset = false;
  save();
  render();
}
$('date').onchange = (e) => {
  if (validDate(e.target.value)) {
    date = e.target.value;
    render();
  } else {
    $('date').value = date;
    toast('2026年4月1日〜2036年3月31日の日付を選んでください。');
  }
};
function step(n) {
  const next = new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  if (validDate(next)) {
    date = next;
    render();
  }
}
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('flights').onchange = (e) => {
  const key = e.target.dataset.key;
  if (!key) return;
  const i = Number(e.target.closest('tr').dataset.index),
    old = { ...currentFlights()[i] };
  try {
    const value = e.target.value.trim(),
      flight = currentFlights()[i];
    if (key === 'gap') {
      if (!/^-?\d{1,4}$/.test(value)) throw Error('便間は分単位の整数で入力してください。');
      const rows = currentFlights()
          .filter((f) => f.aircraft === flight.aircraft)
          .sort((a, b) => minutes(a.dep) - minutes(b.dep)),
        position = rows.indexOf(flight),
        next = rows[position + 1];
      if (!flight.aircraft || !next)
        throw Error('次便のある機体割り当て済みの便を選んでください。');
      const start = minutes(flight.arr) + Number(value);
      if (start < 0 || start > 1439) throw Error('同日内に収まる便間を入力してください。');
      if (Toki.charterMode && !next.charter) throw Error('定期便は変更できません。');
      const dep = clock(start),
        arr = arrival(dep, minutes(next.arr) - minutes(next.dep));
      next.dep = dep;
      next.arr = arr;
    } else if (key === 'block') {
      if (!value) throw Error('ブロックタイムを入力してください。');
      flight.arr = arrival(flight.dep, parseBlock(value));
      delete flight.blockUnset;
    } else if (key === 'dep') {
      const block = minutes(old.arr) - minutes(old.dep);
      flight.arr = arrival(value, block);
      flight.dep = value;
    } else if (key === 'id') {
      if (Toki.charterMode) {
        const code = value.normalize('NFKC').toUpperCase();
        if (!/^[A-Z0-9][A-Z0-9 _-]{0,21}$/.test(code))
          throw Error('チャーター便名は英数字・ハイフンで入力してください。');
        flight.id = /^\d+$/.test(code) ? 'BV' + code : code.startsWith('BV') ? code : 'BV' + code;
        if (Toki.applyFlightDefaults) Toki.applyFlightDefaults(flight);
      } else {
        const number = value.normalize('NFKC').toUpperCase().replace(/^BV/, '');
        if (!/^\d{1,6}$/.test(number)) throw Error('便名は数字1〜6桁で入力してください。');
        flight.id = 'BV' + number;
        if (Toki.applyFlightDefaults) Toki.applyFlightDefaults(flight);
      }
    } else {
      flight[key] = value;
    }
    validate(state);
    commit();
  } catch (err) {
    currentFlights()[i] = old;
    if (key === 'block') {
      e.target.value = old.blockUnset ? '' : formatBlock(minutes(old.arr) - minutes(old.dep));
    } else {
      render();
    }
    toast(err.message);
  }
};
$('flights').onclick = (e) => {
  const group = e.target.closest('[data-toggle-route]');
  if (group) {
    const key = group.dataset.toggleRoute;
    if (collapsedFlightRoutes.has(key)) collapsedFlightRoutes.delete(key);
    else collapsedFlightRoutes.add(key);
    render();
    return;
  }
  const b = e.target.closest('[data-delete]');
  if (b && confirm('この便を当日の検討案から削除しますか？')) {
    currentFlights().splice(Number(b.dataset.delete), 1);
    commit();
  }
};
$('timeline').onclick = (e) => {
  if (Date.now() < suppressBarClickUntil) return;
  const b = e.target.closest('[data-focus]');
  if (!b) return;
  const i = currentFlights().findIndex((f) => f.id === b.dataset.focus),
    row = $('flights').querySelector(`[data-index="${i}"]`);
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row.querySelector('input').focus();
};
$('turn').onchange = (e) => {
  const v = Number(e.target.value);
  if (!Number.isInteger(v) || v < 0 || v > 240) {
    render();
    toast('折り返し時間は0〜240分の整数で設定してください。');
    return;
  }
  state.turn = v;
  commit();
};
$('count').onchange = (e) => {
  const count = Number(e.target.value);
  if (
    count < state.machines.length &&
    !confirm('機材を減らすと、削除される機材の便は全日で未割り当てになります。続けますか？')
  ) {
    render();
    return;
  }
  state.machines = Array.from(
    { length: count },
    (_, i) =>
      state.machines[i] || {
        id: 'M' + (i + 1),
        name: ['JA01QQ', 'JA02QQ', 'JA03QQ'][i] || '検討機 ' + (i + 1),
        type: ['ATR72', 'ATR72', 'ATR42'][i] || '',
        start: 'KIJ',
      }
  );
  const ids = new Set(state.machines.map((m) => m.id));
  Object.values(state.days)
    .flat()
    .forEach((f) => {
      if (!ids.has(f.aircraft)) f.aircraft = '';
    });
  commit();
};
$('machines').onchange = (e) => {
  if (e.target.dataset.machine === undefined) return;
  const v = e.target.value.trim();
  if (!v && e.target.dataset.field === 'name') {
    render();
    toast('機材名を入力してください。');
    return;
  }
  state.machines[Number(e.target.dataset.machine)][e.target.dataset.field] = v;
  commit();
};
$('auto').onclick = () => {
  if (!confirm('当日の機材割り当てを自動割り当てで置き換えますか？')) return;
  state.flights = assign(
    currentFlights(),
    state.machines,
    state.turn,
    Toki.fleetEvents || [],
    date
  );
  commit();
  toast('当日の機材を割り当てました。未割り当てとチェック結果を確認してください。');
};
$('reset').onclick = () => {
  if (confirm('当日の便・時刻・機材割り当てを初期状態に戻しますか？')) {
    state.flights = assign(schedule(date), state.machines, state.turn);
    commit();
  }
};
$('add').onclick = () => {
  if (currentFlights().some((f) => f.id === 'BV')) {
    toast('追加済みの便に便名の数字を入力してください。');
    return;
  }
  currentFlights().push({
    id: 'BV',
    from: Toki.newFlightAirports?.from || 'KIJ',
    to: Toki.newFlightAirports?.to || 'NGO',
    dep: '12:00',
    arr: '13:20',
    aircraft: '',
    blockUnset: true,
  });
  commit();
};
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('download').onclick = () =>
  download('TOKI-2026-2036-検討案.json', JSON.stringify(state, null, 2), 'application/json');
$('upload').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 50000000) throw Error('ファイルが大きすぎます。');
    const next = migrateAircraftNames(validate(expandDates(JSON.parse(await file.text()))));
    if (confirm('現在の全日分の検討案を、ファイルの内容で置き換えますか？')) {
      state = next;
      commit();
      toast('検討案を読み込みました。');
    }
  } catch (err) {
    toast('読み込めません：' + err.message);
  }
  e.target.value = '';
};
const csvCell = (s) =>
  '"' +
  String(s)
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replace(/"/g, '""') +
  '"';
$('csv').onclick = () => {
  const rows = [
    [
      '日付',
      '便名',
      '出発空港',
      '到着空港',
      '出発時刻(JST)',
      'ブロックタイム(時間+分)',
      '到着時刻(JST)',
      '検討機',
      '機種',
      '最低折り返し(分)',
      '祝日',
    ],
  ];
  for (const [d, fs] of Object.entries(state.days).filter(([d]) => d.startsWith(date.slice(0, 7))))
    for (const f of fs)
      rows.push([
        d,
        f.id,
        airports[f.from],
        airports[f.to],
        f.dep,
        formatBlock(minutes(f.arr) - minutes(f.dep)),
        f.arr,
        state.machines.find((m) => m.id === f.aircraft)?.name || '未割り当て',
        state.machines.find((m) => m.id === f.aircraft)?.type || '',
        state.turn,
        Toki.holiday(d)
          ? Toki.holiday(d).name + (Toki.holiday(d).provisional ? '（暫定）' : '')
          : '',
      ]);
  download(
    'TOKI-' + date.slice(0, 7) + '-月間.csv',
    '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'),
    'text/csv;charset=utf-8'
  );
};
render();

$('excel').onclick = () => {
  try {
    download(
      'TOKI-' + date.slice(0, 7) + '-検討結果.xlsx',
      exportTokiExcel(
        {
          ...state,
          events: Toki.fleetEvents || [],
          days: Object.fromEntries(
            Object.entries(state.days).filter(([d]) => d.startsWith(date.slice(0, 7)))
          ),
        },
        Toki
      ),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    toast('表示月の検討結果をExcelファイルに出力しました。');
  } catch (err) {
    toast('Excel出力に失敗しました：' + err.message);
  }
};
