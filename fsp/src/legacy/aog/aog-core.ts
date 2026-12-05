// @ts-nocheck
/**
 * AOG(機材故障による運航変更)の下書きを、通常の編集内容から分離して保持する。
 * 明示的に確定したときだけ、選択した日の運航を更新する。
 */

const AOG_KEY = 'toki-aog-v1';
let aogStore = { version: 1, days: {} },
  aogWritable = true,
  aogDraft = null,
  showingAog = false;
try {
  const raw = localStorage.getItem(AOG_KEY);
  if (raw) {
    const saved = JSON.parse(raw);
    if (
      saved.version !== 1 ||
      !saved.days ||
      typeof saved.days !== 'object' ||
      Array.isArray(saved.days)
    )
      throw Error();
    for (const [day, record] of Object.entries(saved.days)) {
      if (!validDate(day) || !record || typeof record !== 'object') throw Error();
      if (
        record.proposals !== undefined &&
        (!Array.isArray(record.proposals) ||
          record.proposals.length > 26 ||
          new Set(record.proposals.map((p) => p.id)).size !== record.proposals.length ||
          record.proposals.some(
            (p) => !p || !/^[A-Z]$/.test(p.id) || typeof p.name !== 'string' || !p.draft
          ))
      )
        throw Error();
      for (const draft of [
        record.draft,
        record.published,
        ...(record.proposals || []).map((p) => p.draft),
      ].filter(Boolean)) {
        if (
          draft.day !== day ||
          typeof draft.reason !== 'string' ||
          typeof draft.fingerprint !== 'string' ||
          !draft.source ||
          !Array.isArray(draft.source.machines) ||
          !Array.isArray(draft.source.events) ||
          !Array.isArray(draft.entries) ||
          draft.entries.some(
            (e) =>
              !e ||
              !e.flight ||
              aogFieldsForLoad(e.flight) ||
              (e.original && aogFieldsForLoad(e.original))
          )
        )
          throw Error();
      }
    }
    aogStore = saved;
  }
} catch (e) {
  aogWritable = false;
}
function aogFieldsForLoad(f) {
  return ['id', 'from', 'to', 'dep', 'arr', 'aircraft'].some((k) => typeof f[k] !== 'string');
}
const aogFields = ['id', 'from', 'to', 'dep', 'arr', 'aircraft'];
function aogSource(day) {
  const daily = (Toki.regularDailyForAog || integratedDaily)(day),
    plan = planLibrary.items.find((p) => p.id === daily.planId),
    data = plan?.id === selectedPlan()?.id ? state : plan?.data;
  // Ordinary dates use the same editable code template as the regular screen.
  // Confirmed daily AOG operations retain their independent date-specific snapshot.
  const template = data?.aogViewingDay ? data.aogTemplateFlights : data?.flights;
  const regular =
    !data?.aogSavedDays?.[day] && Array.isArray(template)
      ? template.map((f) =>
          Toki.aircraftForDate
            ? Toki.aircraftForDate(structuredClone(f), day, plan.id)
            : structuredClone(f)
        )
      : daily.regular;
  return {
    ...structuredClone(daily),
    regular: structuredClone(regular),
    flights: structuredClone([...regular, ...daily.charters]),
    machines: structuredClone(data?.machines || daily.machines),
    turn: data?.turn ?? state.turn,
    constraints: structuredClone(data?.constraints || []),
  };
}

function aogFingerprint(source) {
  return JSON.stringify({
    planId: source.planId,
    code: source.code,
    machines: source.machines,
    flights: source.flights.map((f) => [
      ...aogFields.map((k) => f[k]),
      f.charter || false,
      f.recordId || '',
    ]),
    events: source.events,
    turn: source.turn,
    constraints: source.constraints,
  });
}
function aogComparableFingerprint(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || !Array.isArray(parsed.flights) || !Array.isArray(parsed.machines)) return null;
    return JSON.stringify({
      planId: parsed.planId || '',
      flights: parsed.flights
        .map((f) =>
          Array.isArray(f)
            ? f
            : [...aogFields.map((k) => f[k]), f.charter || false, f.recordId || '']
        )
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      machines: parsed.machines
        .map((m) => [m.id, m.name, m.type || '', m.start || '', m.end || m.start || ''])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    });
  } catch (error) {
    return null;
  }
}
function aogStale(draft) {
  const saved = aogStore.days[draft.day]?.published,
    expected =
      draft.reviewedFingerprint ||
      (saved?.savedToRegular
        ? saved.savedFingerprint
        : draft.savedFingerprint || draft.fingerprint),
    before = aogComparableFingerprint(expected),
    after = aogComparableFingerprint(aogSource(draft.day));
  return before === null || after === null || before !== after;
}
function aogChanges(draft) {
  return draft.entries.filter(
    (e) => !e.original || e.cancelled || aogFields.some((k) => e.original[k] !== e.flight[k])
  );
}
function aogEffective(draft) {
  return draft.entries.filter((e) => !e.cancelled).map((e) => e.flight);
}
const aogElementListeners = [];
function listenAogElement(id, type, listener, options) {
  aogElementListeners.push({ id, type, listener, options });
  $(id).addEventListener(type, listener, options);
}
function syncAogProposalRecord(record, draft) {
  record.proposals ||= [];
  for (const p of record.proposals) {
    p.name = (p.name || 'リダイヤ案' + p.id).replace(/^プラン/, 'リダイヤ案');
    if (p.draft) p.draft.proposalName = p.name;
  }
  if (!record.proposals.length && record.draft) {
    const legacy = structuredClone(record.draft);
    legacy.proposalId ||= 'A';
    legacy.proposalName = (legacy.proposalName || 'リダイヤ案' + legacy.proposalId).replace(
      /^プラン/,
      'リダイヤ案'
    );
    record.proposals.push({ id: legacy.proposalId, name: legacy.proposalName, draft: legacy });
  }
  if (draft) {
    draft.proposalId ||= record.activeProposalId || 'A';
    draft.proposalName = (draft.proposalName || 'リダイヤ案' + draft.proposalId).replace(
      /^プラン/,
      'リダイヤ案'
    );
    let item = record.proposals.find((p) => p.id === draft.proposalId);
    if (!item) {
      item = { id: draft.proposalId, name: draft.proposalName };
      record.proposals.push(item);
    }
    item.name = draft.proposalName;
    item.draft = structuredClone(draft);
    record.activeProposalId = item.id;
    record.draft = structuredClone(draft);
  }
  if (record.published) record.publishedProposalId ||= record.published.proposalId || 'A';
  else delete record.publishedProposalId;
  return record;
}
function aogWrite(day, patch) {
  if (!aogWritable)
    throw Error('AOG保存データを読み込めません。既存データ保護のため保存を停止しています。');
  const next = structuredClone(aogStore);
  next.days[day] = { ...next.days[day], ...structuredClone(patch) };
  syncAogProposalRecord(next.days[day], patch.draft ? next.days[day].draft : null);
  localStorage.setItem(AOG_KEY, JSON.stringify(next));
  aogStore = next;
}

function aogValidate(draft) {
  if (!draft || !validDate(draft.day) || !Array.isArray(draft.entries))
    throw Error('対象日・便データを確認してください。');
  const ids = new Set();
  for (const e of draft.entries) {
    const f = e.flight;
    if (e.cancelled) continue;
    if (
      !f.id?.trim() ||
      f.id.length > 24 ||
      ids.has(f.id) ||
      !airports[f.from] ||
      !airports[f.to] ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.dep) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.arr) ||
      minutes(f.arr) <= minutes(f.dep) ||
      f.from === f.to ||
      !draft.source.machines.some((m) => m.id === f.aircraft)
    )
      throw Error('便名の重複、空港、時刻、機材を確認してください。到着は同日内で指定します。');
    ids.add(f.id);
  }
}
function aogAircraftUnavailable(draft, id) {
  const machine = draft.source.machines.find((m) => m.id === id);
  return (
    (!!Toki.machineServiceStart?.(machine?.name) &&
      draft.day < Toki.machineServiceStart(machine.name)) ||
    (draft.unavailableAircraft || []).includes(id) ||
    draft.source.events.some(
      (e) => e.blocks && e.aircraft === machine?.name && e.start <= draft.day && draft.day <= e.end
    )
  );
}
function refreshAogEventAvailability(draft) {
  if (!draft) return false;
  const before = JSON.stringify([draft.source.events, draft.entries]);
  const previous = draft.source.events || [];
  const current = (Toki.fleetEvents || []).filter(
    (event) => event.start <= draft.day && draft.day <= event.end
  );
  const eventBlocked = (events, id) => {
    const machine = draft.source.machines.find((item) => item.id === id);
    return events.some(
      (event) =>
        event.blocks &&
        event.aircraft === machine?.name &&
        event.start <= draft.day &&
        draft.day <= event.end
    );
  };
  draft.source.events = structuredClone(current);
  for (const entry of draft.entries) {
    const legacyAutomatic =
      entry.cancellationOrigin !== 'manual' &&
      eventBlocked(previous, entry.flight.aircraft) &&
      entry.original &&
      aogFields.every((field) => entry.flight[field] === entry.original[field]);
    if (aogAircraftUnavailable(draft, entry.flight.aircraft)) {
      if (!entry.cancelled) {
        entry.cancelled = true;
        entry.autoCancellation = 'availability';
        if (entry.original) {
          entry.flight.dep = entry.original.dep;
          entry.flight.arr = entry.original.arr;
        }
      } else if (legacyAutomatic) entry.autoCancellation = 'availability';
    } else if (entry.cancelled && (entry.autoCancellation === 'availability' || legacyAutomatic)) {
      entry.cancelled = false;
      delete entry.autoCancellation;
    }
  }
  return before !== JSON.stringify([draft.source.events, draft.entries]);
}
function aogIssues(draft) {
  const issues = Toki.check(
    aogEffective(draft),
    draft.source.machines,
    draft.source.turn,
    draft.source.events,
    draft.day,
    draft.source.constraints
  );
  for (const entry of draft.entries) {
    if (
      !entry.cancelled &&
      entry.original &&
      minutes(entry.flight.dep) < minutes(entry.original.dep)
    )
      issues.push({
        type: 'warning',
        text:
          entry.flight.id +
          '：元ダイヤ ' +
          entry.original.dep +
          ' より ' +
          (minutes(entry.original.dep) - minutes(entry.flight.dep)) +
          '分早発です。リダイヤは原則、早発なしで設定してください。',
        ids: [entry.flight.id],
      });
  }
  for (const m of draft.source.machines.filter((m) =>
    (draft.unavailableAircraft || []).includes(m.id)
  )) {
    const fs = aogEffective(draft).filter((f) => f.aircraft === m.id);
    if (fs.length)
      issues.push({
        type: 'error',
        text:
          m.name +
          '：使用不可の機材に' +
          fs.length +
          '便が残っています。機材変更または欠航にしてください。',
        ids: fs.map((f) => f.id),
      });
  }
  return issues;
}

function aogCharterGroupExists(f) {
  return !f?.charterGroupId || charterGroups.items.some((g) => g.id === f.charterGroupId);
}
function removeDeletedAogCharters(draft) {
  if (!draft) return;
  draft.entries = draft.entries.filter(
    (e) => aogCharterGroupExists(e.original) && aogCharterGroupExists(e.flight)
  );
  for (const key of ['flights', 'charters'])
    if (Array.isArray(draft.source[key]))
      draft.source[key] = draft.source[key].filter(aogCharterGroupExists);
}
function loadAogDay(day, reload = false) {
  if (!validDate(day)) {
    toast('対象日を確認してください。');
    return false;
  }
  const saved = aogStore.days[day]?.draft;
  if (saved && !reload) {
    aogDraft = structuredClone(saved);
    const current = aogSource(day);
    // Untouched drafts follow newly applied operations; edited/confirmed revisions retain their work.
    if (
      !aogStore.days[day]?.published &&
      !saved.savedToRegular &&
      !aogChanges(saved).length &&
      aogComparableFingerprint(saved.fingerprint) !== aogComparableFingerprint(current)
    ) {
      aogDraft.source = current;
      aogDraft.fingerprint = aogFingerprint(current);
      aogDraft.entries = current.flights.map((f, i) => ({
        key: 'base-' + i,
        original: structuredClone(f),
        flight: structuredClone(f),
        cancelled: aogAircraftUnavailable(aogDraft, f.aircraft),
      }));
    }
    aogDraft.source.constraints = structuredClone(current.constraints);
  } else {
    const source = aogSource(day);
    aogDraft = {
      day,
      reason: '',
      unavailableAircraft: structuredClone(saved?.unavailableAircraft || []),
      source,
      fingerprint: aogFingerprint(source),
      entries: source.flights.map((f, i) => ({
        key: 'base-' + i,
        original: structuredClone(f),
        flight: structuredClone(f),
        cancelled: false,
      })),
    };
  }
  aogDraft.proposalId ||= aogStore.days[day]?.activeProposalId || 'A';
  aogDraft.proposalName = (aogDraft.proposalName || 'リダイヤ案' + aogDraft.proposalId).replace(
    /^プラン/,
    'リダイヤ案'
  );
  removeDeletedAogCharters(aogDraft);
  const availabilityUpdated = refreshAogEventAvailability(aogDraft);
  if (availabilityUpdated && aogWritable) {
    try {
      aogWrite(day, { draft: aogDraft });
    } catch (error) {
      toast('最新の使用可否を表示していますが、保存できませんでした。');
    }
  }
  rememberAogHistory();
  renderAog();
  return true;
}
function saveAogDraft() {
  refreshAogEventAvailability(aogDraft);
  aogWrite(aogDraft.day, { draft: aogDraft });
  rememberAogHistory();
}
function publishAog() {
  aogValidate(aogDraft);
  if (aogStale(aogDraft))
    throw Error('元ダイヤが更新されています。内容を確認してから「確定」を押してください。');
  if (!aogChanges(aogDraft).length) throw Error('変更した便がありません。');
  if (!aogDraft.reason.trim()) throw Error('AOGの理由・対応メモを入力してください。');
  const issues = aogIssues(aogDraft);
  if (issues.some((i) => i.type === 'error'))
    throw Error('チェックのエラーを解消してから反映してください。');
  aogWrite(aogDraft.day, {
    draft: aogDraft,
    published: { ...structuredClone(aogDraft), publishedAt: new Date().toISOString() },
  });
  return true;
}
function aogMachineName(source, id) {
  return source.machines.find((m) => m.id === id)?.name || '未割当';
}
function aogFlightText(f, source) {
  return f
    ? `${f.id} ${f.from}−${f.to} ${f.dep}–${f.arr} ／ ${aogMachineName(source, f.aircraft)}`
    : '追加便';
}
function aogChangeText(e, source) {
  return `${e.original ? aogFlightText(e.original, source) : '追加'} → ${e.cancelled ? '欠航' : aogFlightText(e.flight, source)}`;
}
const aogPage = document.createElement('div');
aogPage.id = 'aog-page';
aogPage.hidden = true;
aogPage.innerHTML = `<div class="panel-title aog-page-heading"><h1 class="aog-emergency-heading"><span class="aog-emergency-icon" aria-hidden="true">⚠</span><span>AOG対応</span></h1><span id="aog-confirmation-state" class="aog-confirmation-state is-draft" role="status" aria-live="polite">検討中</span><div class="aog-heading-actions"><div class="aog-date-navigation header-date-controls"><span id="aog-date-range"></span><button id="aog-prev-day" aria-label="前日のダイヤ" title="前日">←</button><input id="aog-date" class="date" type="date" aria-label="AOG対象日" min="2026-03-29" max="2036-03-31"><button id="aog-next-day" aria-label="翌日のダイヤ" title="翌日">→</button><span id="aog-weekday" class="tag"></span><button id="aog-today" type="button">今日</button></div></div></div><div class="actions aog-controls"><button id="aog-save">確定</button><button id="aog-withdraw">検討中に戻す</button></div><div id="aog-unavailable" class="aog-unavailable" role="group" aria-label="当日の使用不可機材"></div><section id="aog-timeline-panel" class="panel"><div class="panel-title aog-timeline-heading"><h2>リダイヤ案</h2><div class="actions"><button id="aog-reset-original">オリジナルに戻す</button><button id="aog-undo" aria-label="元に戻す" title="元に戻す（Ctrl+Z）">↶</button><button id="aog-redo" aria-label="やり直す" title="やり直す（Ctrl+Y）">↷</button></div><span id="aog-summary"></span></div><div id="aog-drag-status" role="status" aria-live="polite"></div><div class="scroll"><div id="aog-timeline" class="timeline"></div></div><div id="aog-quick-add" class="aog-quick-add"><strong>フライトを追加</strong><label>機材 <select id="aog-add-machine"></select></label><label>出発空港 <select id="aog-add-from"></select></label><label>到着空港 <select id="aog-add-to"></select></label><label>出発 <input id="aog-add-dep" type="time" value="12:00"></label><label>所要時間 <input id="aog-add-block" value="1+00" aria-label="所要時間（時間＋分）"></label><label>便名（省略可） <input id="aog-add-id" maxlength="24" placeholder="フェリーはBVFRY（番号入力可）"></label><button id="aog-add">＋ フェリーフライト</button><button id="aog-add-flight">＋ 追加便</button></div></section><p id="aog-status" role="status"></p><div class="actions aog-controls"><label class="aog-reason-label">理由・対応メモ <input id="aog-reason" maxlength="500" placeholder="例：JA01QQの不具合により機材変更・出発時刻調整"></label></div><section class="panel"><div class="panel-title"><h2>当日のリダイヤ</h2><button id="aog-add-focus">＋ フライトを追加</button></div><p class="muted">出発・到着時刻、機材、経路を直接編集できます。出発時刻を変更すると所要時間を保って到着時刻も移動します。元の便は削除せず「欠航」にします。変更内容は検討データとして自動保存されます。</p><div class="scroll"><table class="aog-table"><thead><tr><th>状態</th><th>元のダイヤ</th><th>便名</th><th>出発空港</th><th>到着空港</th><th>出発</th><th>到着</th><th>機材</th><th>操作</th></tr></thead><tbody id="aog-flights"></tbody></table></div></section><div id="aog-checks" aria-live="polite"></div>`;
document.querySelector('main').appendChild(aogPage);
$('aog-timeline').tabIndex = 0;
$('aog-drag-status').insertAdjacentElement('beforebegin', $('aog-checks'));
const aogButton = document.createElement('button');
aogButton.id = 'aog-open';
aogButton.textContent = 'AOG';
aogButton.className = 'season-create';
$('events-open').insertAdjacentElement('afterend', aogButton);
function renderAogTimeline() {
  removeDeletedAogCharters(aogDraft);
  const airportIssues = aogIssues(aogDraft).filter((i) =>
    /開港時刻|閉港時刻|空港運用時間|運用時間は/.test(i.text)
  );
  const draft = aogDraft,
    original = draft.entries.filter((e) => e.original).map((e) => e.original),
    effective = aogEffective(draft),
    all = [...original, ...draft.entries.map((e) => e.flight)],
    start = Math.min(360, ...all.map((f) => minutes(f.dep))),
    end = Math.max(1320, ...all.map((f) => minutes(f.arr))),
    span = end - start,
    changed = new Set(aogChanges(draft));
  const left = $('aog-timeline').parentElement.scrollLeft;
  function lane(machine, baseline) {
    const entries = baseline
        ? draft.entries.filter((e) => e.original && e.original.aircraft === machine.id)
        : draft.entries.filter((e) => e.flight.aircraft === machine.id),
      ends = [],
      layers = new Map();
    const bars = entries
      .sort(
        (a, b) =>
          minutes((baseline ? a.original : a.flight).dep) -
          minutes((baseline ? b.original : b.flight).dep)
      )
      .map((e) => {
        const f = baseline ? e.original : e.flight;
        let layer = ends.findIndex((t) => t <= minutes(f.dep));
        if (layer < 0) layer = ends.length;
        ends[layer] = minutes(f.arr);
        layers.set(e.key, layer);
        const flightAirportIssues =
            !baseline && !e.cancelled ? airportIssues.filter((i) => i.ids.includes(f.id)) : [],
          airportError = flightAirportIssues.some((i) => i.type === 'error');
        const revised = !baseline && changed.has(e),
          label = baseline ? '元ダイヤ' : 'AOG変更後',
          departureOffset =
            !baseline && !e.cancelled && e.original ? minutes(f.dep) - minutes(e.original.dep) : 0,
          delayText = baseline
            ? 'ORG'
            : e.cancelled
              ? 'CNL'
              : departureOffset > 0
                ? formatBlock(departureOffset) + 'DLA'
                : departureOffset < 0
                  ? formatBlock(-departureOffset) + '早発'
                  : !baseline && e.original && f.dep === e.original.dep && f.arr === e.original.arr
                    ? 'ORG'
                    : '';
        return `<div class="flight ${baseline ? 'aog-original-flight' : e.cancelled ? 'aog-cancelled-flight' : revised ? 'aog-flight-changed' : ''} ${flightAirportIssues.length ? (airportError ? 'aog-airport-error' : 'aog-airport-warning') : ''}" tabindex="0" draggable="${!baseline}" data-aog-key="${esc(e.key)}" aria-label="${esc(f.id + ' ' + label + (!baseline && e.cancelled ? ' 欠航' : '') + (delayText ? ' ' + delayText : ''))}" data-aog-comparison="${baseline ? 'original' : 'revised'}" style="left:${((minutes(f.dep) - start) / span) * 100}%;width:${Math.max(0.5, ((minutes(f.arr) - minutes(f.dep)) / span) * 100)}%;top:${baseline ? 28 + layer * 64 : 28 + layer * 84}px;background:${barColor(f)};color:${barText(barColor(f))}" title="${esc(label + ' ／ ' + (baseline ? aogFlightText(f, draft.source) : aogChangeText(e, draft.source)) + (flightAirportIssues.length ? '\n' + flightAirportIssues.map((i) => i.text).join('\n') : ''))}"><span class="flight-bar-line">${esc(f.from + ' − ' + f.to)}</span><span class="flight-bar-line">${esc(f.dep + ' − ' + f.arr)}</span><span class="flight-bar-line"><b>${esc(f.id)}</b>${!baseline && e.cancelled ? ' 欠航' : ''}</span>${flightAirportIssues.length ? `<span class="aog-airport-badge" aria-label="${airportError ? '空港運用時間Warning' : '空港運用時間Caution'}">⚠</span>` : ''}${!baseline && e.cancelled ? '<span class="aog-cancel-mark" aria-hidden="true">×</span>' : ''}</div>${delayText ? `<span class="${delayText === 'ORG' ? 'aog-org-label' : 'aog-delay-label'}" style="left:${((minutes(f.dep) - start) / span) * 100}%;top:${8 + layer * (baseline ? 64 : 84)}px" title="${esc(delayText === 'ORG' ? f.id + '：元ダイヤ' : e.cancelled ? f.id + '：欠航' : f.id + '：元の出発 ' + e.original.dep + ' → ' + f.dep)}">${esc(delayText)}</span>` : ''}`;
      })
      .join('');
    const operating = entries.filter((e) => baseline || !e.cancelled),
      gaps = machine.id
        ? operating
            .slice(1)
            .map((next, i) => {
              const prior = operating[i],
                a = baseline ? prior.original : prior.flight,
                b = baseline ? next.original : next.flight,
                gap = minutes(b.dep) - minutes(a.arr),
                center = (minutes(a.arr) + minutes(b.dep)) / 2,
                layer = layers.get(next.key) || 0;
              return `<span class="aog-flight-gap ${gap < 0 ? 'aog-gap-overlap' : gap < draft.source.turn ? 'aog-gap-short' : ''}" data-aog-gap="${baseline ? 'original' : 'revised'}" style="left:${((center - start) / span) * 100}%;top:${baseline ? 28 + layer * 64 : 48 + layer * 84}px" title="${esc(a.id + ' 到着 ' + a.arr + ' → ' + b.id + ' 出発 ' + b.dep + ' ／ ' + (gap < 0 ? '運航時間が重複' : '便間時間') + ' ' + gap + '分')}">${gap}分</span>`;
            })
            .join('')
        : '';
    return `<div class="lane ${baseline ? 'aog-original-lane' : 'aog-revised-lane'} ${!baseline && aogAircraftUnavailable(draft, machine.id) ? 'aog-unavailable-lane' : ''}" style="min-height:${baseline ? Math.max(100, ends.length * 64 + 36) : Math.max(100, ends.length * 84 + 32)}px"><div class="lane-label"><strong>${esc(machine.name)}</strong>${!baseline && aogAircraftUnavailable(draft, machine.id) ? '<span class="aog-comparison-label">使用不可</span>' : ''}</div><div class="track" ${baseline ? '' : `data-aog-machine="${esc(machine.id)}" data-aog-start="${start}" data-aog-span="${span}"`}>${bars || '<span class="aog-empty-lane">運航便なし</span>'}${gaps}</div></div>`;
  }
  const machines = [
    ...operatingMachines(draft.source.machines, draft.day),
    { id: '', name: '未割当' },
  ].filter((m) => m.id || all.some((f) => !f.aircraft));
  const axis = (baseline) =>
    `<div class="axis aog-comparison-heading"><span>${baseline ? '元ダイヤ' : 'AOG変更後'}</span><div class="hours">${Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => `<span>${clock(start + i * 60)}</span>`).join('')}</div></div>`;
  $('aog-timeline').innerHTML = [false, true]
    .map(
      (baseline) =>
        `<div class="aog-comparison-group" data-aog-group="${baseline ? 'original' : 'revised'}">${axis(baseline)}${machines.map((m) => lane(m, baseline)).join('')}</div>`
    )
    .join('');
  $('aog-timeline').parentElement.scrollLeft = left;
}
function renderAog() {
  if (!aogDraft) return;
  refreshAogEventAvailability(aogDraft);
  closeAogFlightMenu();
  const d = aogDraft,
    changes = aogChanges(d),
    stale = aogStale(d),
    published = aogStore.days[d.day]?.published;
  $('aog-date').value = d.day;
  $('aog-reason').value = d.reason;
  const year = Number(d.day.slice(0, 4)),
    season = [
      [year, 'S'],
      [year, 'W'],
      [year - 1, 'W'],
    ]
      .filter(([y]) => y >= 2026)
      .map(([y, k]) => seasonRange(y, k))
      .find((r) => r.from <= d.day && d.day <= r.to),
    formatDate = (value) => {
      const [y, m, day] = value.split('-').map(Number);
      return `${y}年${m}月${day}日`;
    };
  $('aog-date-range').textContent = season
    ? formatDate(season.from) + ' 〜 ' + formatDate(season.to)
    : '';
  const dow = new Date(d.day + 'T00:00:00Z').getUTCDay(),
    holiday = Toki.holiday(d.day);
  $('aog-weekday').textContent = '日月火水木金土'[dow] + '曜日';
  $('aog-weekday').className =
    'tag' + (holiday || dow === 0 ? ' weekday-red' : dow === 6 ? ' weekday-blue' : '');
  $('aog-weekday').title = holiday?.name || '';
  $('aog-prev-day').disabled = d.day === '2026-03-29';
  $('aog-next-day').disabled = d.day === '2036-03-31';
  if ($('aog-quick-add').dataset.day !== d.day) {
    const airportOptions = Object.entries(airports)
      .map(([code, name]) => `<option value="${esc(code)}">${esc(code + ' ' + name)}</option>`)
      .join('');
    $('aog-add-from').innerHTML = airportOptions;
    $('aog-add-to').innerHTML = airportOptions;
    $('aog-add-machine').innerHTML = operatingMachines(d.source.machines, d.day)
      .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`)
      .join('');
    $('aog-add-from').value = d.source.machines[0]?.start || Object.keys(airports)[0];
    $('aog-add-to').value =
      Object.keys(airports).find((code) => code !== $('aog-add-from').value) || '';
    $('aog-add-dep').value = '12:00';
    $('aog-add-block').value = '1+00';
    $('aog-add-id').value = '';
    $('aog-quick-add').dataset.day = d.day;
  }
  $('aog-status').textContent =
    `${d.day} ／ 元ダイヤ ${d.source.code || '適用便なし'} ／ ${changes.length}便変更 ／ ${published ? (published.savedToRegular ? '定期便へ保存済み' : '差分反映中') + (JSON.stringify(published.entries) !== JSON.stringify(d.entries) || published.reason !== d.reason || JSON.stringify(published.unavailableAircraft || []) !== JSON.stringify(d.unavailableAircraft || []) ? '（未反映の編集あり）' : '') : '未保存（検討中）'}${stale ? ' ／ 元ダイヤ更新あり：保存時に確認' : ''}${!aogWritable ? ' ／ 保存データの読込エラー' : ''}`;
  $('aog-unavailable').innerHTML =
    '<strong>使用不可の機材（当日）</strong>' +
    operatingMachines(d.source.machines, d.day)
      .map((m) => {
        const manual = (d.unavailableAircraft || []).includes(m.id),
          blocked = aogAircraftUnavailable(d, m.id),
          reason = d.source.events
            .filter(
              (event) =>
                event.blocks &&
                event.aircraft === m.name &&
                event.start <= d.day &&
                d.day <= event.end
            )
            .map((event) => event.title + '（' + event.start + '〜' + event.end + '）')
            .join(' ／ ');
        return `<label title="${esc(reason)}" class="${blocked ? 'aog-unavailable-selected' : ''}"><input type="checkbox" data-aog-unavailable="${esc(m.id)}" ${blocked ? 'checked' : ''} ${blocked && !manual ? 'disabled' : ''}> ${esc(m.name)}${blocked && !manual ? '（整備・イベント）' : ''}</label>`;
      })
      .join('') +
    '<span class="muted">チェックした機材への割り当てを禁止します。</span>';
  const priorMachine = $('aog-add-machine').value,
    available = d.source.machines.filter((m) => !aogAircraftUnavailable(d, m.id));
  $('aog-add-machine').innerHTML = available.length
    ? available.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')
    : '<option value="">使用可能な機材なし</option>';
  $('aog-add-machine').value = available.some((m) => m.id === priorMachine)
    ? priorMachine
    : available[0]?.id || '';
  $('aog-add').disabled = !available.length;
  $('aog-add-flight').disabled = !available.length;
  $('aog-withdraw').disabled = !published;
  $('aog-save').disabled = !aogWritable || !libraryWritable;
  $('aog-save').title =
    !aogWritable || !libraryWritable
      ? '保存データの読み込みに問題があります。既存データの保護のため保存できません。'
      : stale
        ? '元ダイヤの更新内容を確認して保存します。'
        : 'この日だけ上書き保存します。';
  const options = (value) =>
    Object.entries(airports)
      .map(
        ([code, name]) =>
          `<option value="${esc(code)}" ${code === value ? 'selected' : ''}>${esc(code + ' ' + name)}</option>`
      )
      .join('');
  $('aog-flights').innerHTML =
    d.entries
      .map((e, i) => {
        const f = e.flight,
          changed = changes.includes(e),
          input = (key, type = 'text') =>
            `<input data-aog-field="${key}" type="${type}" value="${esc(f[key])}" ${key === 'id' ? 'maxlength="24"' : ''} aria-label="${esc(f.id + ' ' + ({ id: '便名', dep: '出発時刻', arr: '到着時刻' }[key] || key))}" ${e.cancelled ? 'disabled' : ''}>`;
        return `<tr data-aog-index="${i}" class="${e.cancelled ? 'aog-cancelled' : changed ? 'aog-modified' : ''}"><td><span class="aog-badge">${e.cancelled ? '欠航' : !e.original ? '追加' : changed ? '変更' : '元ダイヤ'}</span></td><td class="aog-original">${esc(e.original ? aogFlightText(e.original, d.source) : '追加便')}</td><td>${input('id')}</td><td class="route-swap-cell"><div class="route-swap-field"><select data-aog-field="from" aria-label="出発空港" ${e.cancelled ? 'disabled' : ''}>${options(f.from)}</select><button type="button" class="route-swap-button" data-route-swap="aog" aria-label="出発空港と到着空港を入れ替え" title="出発空港と到着空港を入れ替え" ${e.cancelled ? 'disabled' : ''}>⇄</button></div></td><td><select data-aog-field="to" aria-label="到着空港" ${e.cancelled ? 'disabled' : ''}>${options(f.to)}</select></td><td>${input('dep', 'time')}</td><td>${input('arr', 'time')}</td><td><select data-aog-field="aircraft" aria-label="機材"><option value="">未割当</option>${operatingMachines(
          d.source.machines,
          d.day
        )
          .map(
            (m) =>
              `<option value="${esc(m.id)}" ${f.aircraft === m.id ? 'selected' : ''} ${aogAircraftUnavailable(d, m.id) ? 'disabled' : ''}>${esc(m.name)}${aogAircraftUnavailable(d, m.id) ? '（使用不可）' : ''}</option>`
          )
          .join(
            ''
          )}</select></td><td><button data-aog-action="${e.original ? 'cancel' : 'remove'}">${e.original ? (e.cancelled ? '運航に戻す' : '欠航') : '追加を取消'}</button>${e.original && changed ? '<button data-aog-action="restore">元に戻す</button>' : ''}</td></tr>`;
      })
      .join('') ||
    '<tr><td colspan="9">この日の適用便はありません。対象日を確認するか、追加便を登録してください。</td></tr>';
  const issues = aogIssues(d);
  $('aog-checks').innerHTML = issues.length
    ? issues
        .map(
          (i) =>
            `<div class="issue ${esc(i.type)}"><strong class="issue-severity">${Toki.issueLabel(i.type)}</strong> ${esc(i.text)}</div>`
        )
        .join('')
    : '<div class="good">機材重複・折り返し・運用時間のチェックに問題はありません。</div>';
  $('aog-summary').textContent =
    `運航 ${aogEffective(d).length}便 ／ 欠航 ${d.entries.filter((e) => e.cancelled).length}便 ／ Warning ${issues.filter((i) => i.type === 'error').length}件・Caution ${issues.filter((i) => i.type === 'warning').length}件`;
  renderAogTimeline();
  markAogSelection();
  updateAogHistoryButtons();
  updateAogConfirmationState();
}
function showAogPage(day) {
  if (Toki.charterMode) exitCharterMode();
  showSettingsPage(false);
  showingAog = true;
  aogPage.hidden = false;
  $('planner-content').hidden = true;
  $('settings-page').hidden = true;
  $('integrated-page').hidden = true;
  document.querySelector('header.editing-header').hidden = true;
  aogButton.setAttribute('aria-pressed', 'true');
  loadAogDay(day || date);
  window.scrollTo?.({ top: 0 });
}
const settingsBeforeAog = showSettingsPage;
showSettingsPage = function (show) {
  closeAogFlightMenu();
  showingAog = false;
  aogPage.hidden = true;
  aogButton.setAttribute('aria-pressed', 'false');
  settingsBeforeAog(show);
};
aogButton.onclick = () => showAogPage();
$('plan-list').addEventListener('click', (e) => {
  if (showingAog && e.target.closest('[data-plan-id]')) showSettingsPage(false);
});
const createBeforeAog = $('create-plan').onclick;
$('create-plan').onclick = () => {
  if (showingAog) {
    showSettingsPage(false);
    return;
  }
  return createBeforeAog();
};
function aogAction(action) {
  const previous = structuredClone(aogDraft);
  try {
    action();
  } catch (e) {
    aogDraft = previous;
    renderAog();
    toast(e.message);
    return;
  }
  renderAog();
}
function switchAogDay(day) {
  if (!validDate(day)) return false;
  try {
    if (aogDraft && $('aog-reason').value !== aogDraft.reason) {
      aogDraft.reason = $('aog-reason').value;
      saveAogDraft();
    }
    return loadAogDay(day);
  } catch (e) {
    $('aog-date').value = aogDraft.day;
    toast(e.message);
    return false;
  }
}
function stepAogDay(offset) {
  if (!aogDraft) return;
  const day = new Date(Date.parse(aogDraft.day + 'T00:00:00Z') + offset * 86400000)
    .toISOString()
    .slice(0, 10);
  return switchAogDay(day);
}
$('aog-today').onclick = () => {
  const now = new Date(),
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now),
    part = (type) => parts.find((p) => p.type === type).value;
  switchAogDay(part('year') + '-' + part('month') + '-' + part('day'));
};
$('aog-prev-day').onclick = () => stepAogDay(-1);
$('aog-next-day').onclick = () => stepAogDay(1);
$('aog-date').onchange = () => {
  if (!switchAogDay($('aog-date').value)) $('aog-date').value = aogDraft.day;
};
$('aog-reason').onchange = () => {
  if (aogDraft.reason === $('aog-reason').value) return;
  aogAction(() => {
    aogDraft.reason = $('aog-reason').value;
    saveAogDraft();
  });
};
$('aog-save').onclick = () =>
  aogAction(() => {
    if (saveAogFromButton()) toast(aogDraft.day + ' のダイヤを上書き保存しました。');
  });
$('aog-withdraw').onclick = () =>
  aogAction(() => {
    if (aogStore.days[aogDraft.day]?.published?.savedToRegular) restoreAogRegularDay();
    else aogWrite(aogDraft.day, { published: null });
    toast('保存前のダイヤに戻しました。検討内容は残っています。');
  });
function addAogFlight(ferry = true) {
  const from = $('aog-add-from').value,
    to = $('aog-add-to').value,
    dep = $('aog-add-dep').value,
    aircraft = $('aog-add-machine').value,
    arr = arrival(dep, parseBlock($('aog-add-block').value));
  if (aogAircraftUnavailable(aogDraft, aircraft))
    throw Error('使用不可の機材には割り当てできません。');
  if (
    !airports[from] ||
    !airports[to] ||
    from === to ||
    !aogDraft.source.machines.some((m) => m.id === aircraft)
  )
    throw Error('出発・到着空港と機材を選択してください。');
  const used = new Set(aogDraft.entries.map((e) => e.flight.id)),
    prefix = ferry ? 'BVFRY' : 'EXTRA';
  let n = ferry ? 0 : 1;
  while (used.has(prefix + (n || ''))) n = n ? n + 1 : 2;
  const entered = $('aog-add-id').value.trim(),
    id = entered ? (ferry && /^\d+$/.test(entered) ? 'BV' + entered : entered) : prefix + (n || '');
  if (used.has(id)) throw Error('同じ便名があります。別の便名を入力してください。');
  const entry = {
    key: 'add-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    original: null,
    cancelled: false,
    flight: { id, from, to, dep, arr, aircraft, color: ferry ? '#b67a32' : '#5373af', ferry },
  };
  aogDraft.entries.push(entry);
  try {
    saveAogDraft();
  } catch (e) {
    aogDraft.entries.pop();
    throw e;
  }
  $('aog-add-id').value = '';
}
$('aog-add').onclick = () => aogAction(() => addAogFlight(true));
$('aog-add-flight').onclick = () => aogAction(() => addAogFlight(false));
$('aog-add-focus').onclick = () => {
  $('aog-quick-add').scrollIntoView({ block: 'center', behavior: 'smooth' });
  $('aog-add-from').focus();
};
$('aog-unavailable').onchange = (e) => {
  const input = e.target.closest('[data-aog-unavailable]');
  if (!input) return;
  aogAction(() => {
    const before = structuredClone(aogDraft),
      id = input.dataset.aogUnavailable,
      ids = new Set(aogDraft.unavailableAircraft || []);
    if (input.checked) {
      ids.add(id);
      for (const entry of aogDraft.entries) {
        if (entry.flight.aircraft !== id || entry.cancelled) continue;
        entry.cancelled = true;
        if (entry.original) {
          entry.flight.dep = entry.original.dep;
          entry.flight.arr = entry.original.arr;
          if (entry.original.blockUnset) entry.flight.blockUnset = true;
          else delete entry.flight.blockUnset;
        }
      }
    } else {
      ids.delete(id);
      aogDraft.unavailableAircraft = [...ids];
      if (!aogAircraftUnavailable(aogDraft, id))
        for (const entry of aogDraft.entries)
          if (entry.flight.aircraft === id) entry.cancelled = false;
    }
    aogDraft.unavailableAircraft = [...ids];
    try {
      saveAogDraft();
    } catch (error) {
      aogDraft = before;
      renderAog();
      throw error;
    }
  });
};
$('aog-flights').onchange = (e) => {
  const input = e.target.closest('[data-aog-field]'),
    row = input?.closest('[data-aog-index]');
  if (!row) return;
  aogAction(() => {
    const entry = aogDraft.entries[Number(row.dataset.aogIndex)],
      key = input.dataset.aogField,
      previous = entry.flight[key];
    if (key === 'aircraft' && aogAircraftUnavailable(aogDraft, input.value)) {
      renderAog();
      throw Error('使用不可の機材には割り当てできません。');
    }
    entry.flight[key] =
      key === 'id' && entry.flight.ferry && /^\d+$/.test(input.value.trim())
        ? 'BV' + input.value.trim()
        : input.value;
    if (key === 'id') {
      entry.flight.id = entry.flight.id.trim();
      if (
        !entry.flight.id ||
        entry.flight.id.length > 24 ||
        aogDraft.entries.some((other) => other !== entry && other.flight.id === entry.flight.id)
      )
        throw Error('便名が空欄または重複しています。別の便名を入力してください。');
    }
    if (key === 'dep' && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.value)) {
      const end = minutes(input.value) + minutes(entry.flight.arr) - minutes(previous);
      if (end >= 1440) {
        entry.flight[key] = previous;
        renderAog();
        throw Error('翌日到着になる変更はできません。');
      }
      entry.flight.arr = clock(end);
    }
    if (
      (key === 'dep' || key === 'arr') &&
      (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.value) ||
        minutes(entry.flight.arr) <= minutes(entry.flight.dep))
    ) {
      entry.flight[key] = previous;
      renderAog();
      throw Error('到着時刻は出発時刻より後の同日内で指定してください。');
    }
    saveAogDraft();
  });
};
$('aog-flights').onclick = (e) => {
  const button = e.target.closest('[data-aog-action]'),
    row = button?.closest('[data-aog-index]');
  if (!row) return;
  aogAction(() => {
    const i = Number(row.dataset.aogIndex),
      entry = aogDraft.entries[i];
    if (button.dataset.aogAction === 'remove') aogDraft.entries.splice(i, 1);
    else if (button.dataset.aogAction === 'restore') {
      if (aogAircraftUnavailable(aogDraft, entry.original.aircraft))
        throw Error('元の機材は使用不可です。別の機材を選択してください。');
      entry.flight = structuredClone(entry.original);
      entry.cancelled = false;
    } else {
      if (entry.cancelled && aogAircraftUnavailable(aogDraft, entry.flight.aircraft))
        throw Error('使用不可の機材のまま運航には戻せません。別の機材に変更してください。');
      entry.cancelled = !entry.cancelled;
      entry.cancellationOrigin = 'manual';
      delete entry.autoCancellation;
    }
    saveAogDraft();
  });
};
// A compact presence marker keeps the integrated schedule's original column width.
const buildIntegratedBeforeAog = buildIntegratedSchedule;
buildIntegratedSchedule = function (...args) {
  const model = buildIntegratedBeforeAog(...args),
    records = model.days.map((day) => {
      const saved = aogStore.days[day.day]?.published;
      return saved && (!saved.source.planId || saved.source.planId === day.planId) ? saved : null;
    });
  if (records.some(Boolean)) {
    const index = model.rows.findIndex((r) => r.group === '運航集計');
    model.rows.splice(index < 0 ? model.rows.length : index, 0, {
      group: 'ダイヤ',
      label: 'AOG',
      detail: '対応日',
      cells: records.map((p) => ({ text: p ? 'AOG' : '', color: p ? '#fff0f2' : '' })),
    });
  }
  return model;
};
const aogPreview = document.createElement('div');
aogPreview.id = 'integrated-aog-preview';
aogPreview.hidden = true;
$('integrated-day-preview').appendChild(aogPreview);
const previewBeforeAog = showIntegratedDayPreview;
showIntegratedDayPreview = function (day) {
  previewBeforeAog(day);
  const p = aogStore.days[day]?.published;
  aogPreview.hidden = !p;
  if (!p) {
    aogPreview.innerHTML = '';
    return;
  }
  aogPreview.innerHTML =
    '<strong>AOG対応あり</strong> <button id="integrated-aog-edit">AOG対応を開く</button>';
  $('integrated-aog-edit').onclick = () => showAogPage(day);
};

// Context actions edit the AOG copy; baseline bars remain unchanged.
let aogContextTarget = null;
const aogFlightMenu = document.createElement('div');
aogFlightMenu.id = 'aog-flight-menu';
aogFlightMenu.className = 'plan-context-menu';
aogFlightMenu.hidden = true;
aogFlightMenu.setAttribute('role', 'menu');
aogFlightMenu.innerHTML =
  '<button id="aog-context-register" type="button" role="menuitem">便名登録に追加</button><button id="aog-context-cancel" type="button" role="menuitem">欠航</button><button id="aog-context-delete" type="button" role="menuitem" hidden>この追加便を削除</button><button id="aog-context-add" type="button" role="menuitem">＋ フライトを追加</button>';
document.body.appendChild(aogFlightMenu);
function closeAogFlightMenu() {
  aogFlightMenu.hidden = true;
  aogContextTarget = null;
}
function openAogFlightMenu(bar, x, y) {
  const entry = bar ? aogDraft?.entries.find((e) => e.key === bar.dataset.aogKey) : null;
  if (!aogDraft || !showingAog || (bar && !entry)) return;
  aogContextTarget = { day: aogDraft.day, key: entry?.key || '' };
  const button = $('aog-context-cancel');
  button.hidden = !entry;
  if (entry) {
    button.textContent = entry.cancelled ? '欠航を解除' : '欠航';
    button.disabled = entry.cancelled && aogAircraftUnavailable(aogDraft, entry.flight.aircraft);
    button.title = button.disabled ? '使用可能な機材に変更してから欠航を解除してください。' : '';
  }
  $('aog-context-delete').hidden = !entry || !!entry.original;
  $('aog-context-register').hidden = !entry;
  aogFlightMenu.hidden = false;
  const height = aogFlightMenu.offsetHeight || (entry ? (entry.original ? 90 : 125) : 50);
  aogFlightMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - 210)) + 'px';
  aogFlightMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - height - 8)) + 'px';
  (entry ? button : $('aog-context-add')).focus({ preventScroll: true });
}
function setAogCancelled(key, cancelled) {
  const entry = aogDraft.entries.find((e) => e.key === key);
  if (!entry) return;
  if (!cancelled && aogAircraftUnavailable(aogDraft, entry.flight.aircraft))
    throw Error('使用不可の機材のまま欠航を解除できません。機材を変更してください。');
  const before = entry.cancelled;
  entry.cancelled = cancelled;
  entry.cancellationOrigin = 'manual';
  delete entry.autoCancellation;
  try {
    saveAogDraft();
  } catch (error) {
    entry.cancelled = before;
    throw error;
  }
}
listenAogElement('aog-timeline', 'contextmenu', (e) => {
  if (!showingAog) return;
  const bar = e.target.closest('[data-aog-key]');
  e.preventDefault();
  openAogFlightMenu(bar, e.clientX, e.clientY);
});
listenAogElement('aog-timeline', 'keydown', (e) => {
  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
    e.preventDefault();
    const bar = e.target.closest('[data-aog-key]'),
      rect = (bar || $('aog-timeline')).getBoundingClientRect();
    openAogFlightMenu(bar, rect.left, rect.bottom);
  }
});
$('aog-context-register').onclick = () => {
  const target = aogContextTarget,
    flight =
      target && aogDraft?.day === target.day
        ? aogDraft.entries.find((e) => e.key === target.key)?.flight
        : null;
  closeAogFlightMenu();
  if (flight) registerBarFlightDefault(flight);
};
$('aog-context-cancel').onclick = () => {
  const target = aogContextTarget;
  closeAogFlightMenu();
  if (!target || !showingAog || aogDraft.day !== target.day) return;
  aogAction(() => {
    const entry = aogDraft.entries.find((e) => e.key === target.key);
    if (entry) setAogCancelled(entry.key, !entry.cancelled);
  });
};
function deleteAogAddedFlight(key) {
  const index = aogDraft.entries.findIndex((e) => e.key === key);
  if (index < 0) return;
  if (aogDraft.entries[index].original)
    throw Error('元ダイヤの便は削除できません。欠航を選択してください。');
  const [entry] = aogDraft.entries.splice(index, 1);
  try {
    saveAogDraft();
  } catch (error) {
    aogDraft.entries.splice(index, 0, entry);
    throw error;
  }
  aogSelection.delete(key);
  renderAog();
}
$('aog-context-delete').onclick = () => {
  const target = aogContextTarget;
  closeAogFlightMenu();
  if (!target || !showingAog || aogDraft.day !== target.day) return;
  aogAction(() => deleteAogAddedFlight(target.key));
};
$('aog-context-add').onclick = () => {
  const target = aogContextTarget;
  closeAogFlightMenu();
  if (!target || !showingAog || aogDraft?.day !== target.day) return;
  $('aog-add-focus').onclick();
};
document.addEventListener('pointerdown', (e) => {
  if (!aogFlightMenu.contains(e.target)) closeAogFlightMenu();
});
document.addEventListener('scroll', closeAogFlightMenu, true);
window.addEventListener('resize', closeAogFlightMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAogFlightMenu();
});

// AOG bar manipulation follows regular-plan gestures while editing only its copy.
const aogHistory = new Map();
let aogSelection = new Set(),
  aogSelectionDay = '',
  aogDrag = null,
  aogRange = null,
  aogIgnoreClickUntil = 0;
function rememberAogHistory() {
  if (!aogDraft) return;
  let h = aogHistory.get(aogDraft.day + '|' + (aogDraft.proposalId || 'A'));
  const json = JSON.stringify(aogDraft);
  if (!h) {
    h = { items: [json], index: 0 };
    aogHistory.set(aogDraft.day + '|' + (aogDraft.proposalId || 'A'), h);
  } else if (h.items[h.index] !== json) {
    h.items.splice(h.index + 1);
    h.items.push(json);
    if (h.items.length > 50) h.items.shift();
    h.index = h.items.length - 1;
  }
}
function updateAogHistoryButtons() {
  const h = aogHistory.get(aogDraft?.day + '|' + (aogDraft?.proposalId || 'A'));
  $('aog-undo').disabled = !h || h.index === 0;
  $('aog-redo').disabled = !h || h.index === h.items.length - 1;
}
function restoreAogHistory(delta) {
  const h = aogHistory.get(aogDraft?.day + '|' + (aogDraft?.proposalId || 'A')),
    index = (h?.index ?? 0) + delta;
  if (!h || index < 0 || index >= h.items.length) return;
  const next = JSON.parse(h.items[index]);
  aogWrite(next.day, { draft: next });
  h.index = index;
  aogDraft = next;
  aogSelection.clear();
  renderAog();
}
$('aog-undo').onclick = () => aogAction(() => restoreAogHistory(-1));
$('aog-redo').onclick = () => aogAction(() => restoreAogHistory(1));
function markAogSelection() {
  if (aogSelectionDay !== aogDraft?.day + '|' + aogDraft?.proposalId) {
    aogSelection.clear();
    aogSelectionDay = aogDraft?.day + '|' + aogDraft?.proposalId;
  }
  const keys = new Set(aogDraft?.entries.map((e) => e.key));
  aogSelection = new Set([...aogSelection].filter((key) => keys.has(key)));
  for (const bar of $('aog-timeline').querySelectorAll('[data-aog-comparison=revised]')) {
    const selected = aogSelection.has(bar.dataset.aogKey);
    bar.classList.toggle('aog-bar-selected', selected);
    bar.setAttribute('aria-selected', String(selected));
  }
}
function aogDragEntries(keys) {
  return aogDraft.entries.filter((e) => keys.includes(e.key));
}
function aogMovableEntries(keys) {
  return aogDraft.entries.filter((e) => keys.includes(e.key) && !e.cancelled);
}
function moveAogFlights(keys, delta, machine) {
  if (!Number.isInteger(delta)) throw Error('移動する時刻を確認してください。');
  const entries = aogMovableEntries(keys);
  if (!entries.length) return;
  if (
    machine !== undefined &&
    ((machine !== '' && !aogDraft.source.machines.some((m) => m.id === machine)) ||
      aogAircraftUnavailable(aogDraft, machine))
  )
    throw Error('使用不可または存在しない機材には割り当てできません。');
  if (
    entries.some((e) => minutes(e.flight.dep) + delta < 0 || minutes(e.flight.arr) + delta >= 1440)
  )
    throw Error('同じ日の00:00〜23:59に収めてください。');
  const before = entries.map((e) => structuredClone(e.flight));
  try {
    for (const e of entries) {
      e.flight.dep = clock(minutes(e.flight.dep) + delta);
      e.flight.arr = clock(minutes(e.flight.arr) + delta);
      if (machine !== undefined) e.flight.aircraft = machine;
    }
    saveAogDraft();
  } catch (error) {
    entries.forEach((e, i) => (e.flight = before[i]));
    throw error;
  }
  renderAog();
}
function dropAogFlights(keys, delta, machine) {
  const entries = aogDragEntries(keys);
  if (!entries.length) return;
  if (machine !== '' && !aogDraft.source.machines.some((m) => m.id === machine))
    throw Error('移動先の機材を確認してください。');
  const cancelled = aogAircraftUnavailable(aogDraft, machine);
  if (
    !cancelled &&
    (!Number.isInteger(delta) ||
      entries.some(
        (e) => minutes(e.flight.dep) + delta < 0 || minutes(e.flight.arr) + delta >= 1440
      ))
  )
    throw Error('同じ日の00:00〜23:59に収めてください。');
  const before = entries.map((e) => ({
    flight: structuredClone(e.flight),
    cancelled: e.cancelled,
  }));
  try {
    for (const e of entries) {
      e.flight.aircraft = machine;
      e.cancelled = cancelled;
      if (cancelled) {
        if (e.original) {
          e.flight.dep = e.original.dep;
          e.flight.arr = e.original.arr;
          if (e.original.blockUnset) e.flight.blockUnset = true;
          else delete e.flight.blockUnset;
        }
      } else {
        e.flight.dep = clock(minutes(e.flight.dep) + delta);
        e.flight.arr = clock(minutes(e.flight.arr) + delta);
      }
    }
    saveAogDraft();
  } catch (error) {
    entries.forEach((e, i) => {
      e.flight = before[i].flight;
      e.cancelled = before[i].cancelled;
    });
    throw error;
  }
  renderAog();
}
function finishAogDrag() {
  aogDrag = null;
  $('aog-drag-status').textContent = '';
  for (const el of $('aog-timeline').querySelectorAll('.drop-target,.dragging'))
    el.classList.remove('drop-target', 'dragging');
}
function aogDropDelta(event, track) {
  const drag = aogDrag,
    snap = event.shiftKey ? 1 : 5,
    width = track.getBoundingClientRect().width;
  if (!drag || width <= 0) throw Error('ドロップ位置を確認してください。');
  const entries = aogDragEntries(drag.keys),
    min = Math.min(...entries.map((e) => minutes(e.flight.dep))),
    max = Math.max(...entries.map((e) => minutes(e.flight.arr))),
    raw =
      Math.round((((event.clientX - drag.x) / width) * Number(track.dataset.aogSpan)) / snap) *
      snap;
  return Math.max(-min, Math.min(1439 - max, raw));
}
$('aog-timeline').onclick = (e) => {
  if (Date.now() < aogIgnoreClickUntil) return;
  const bar = e.target.closest('[data-aog-comparison=revised]');
  if (!bar) return;
  markAogSelection();
  const key = bar.dataset.aogKey;
  if (e.ctrlKey || e.metaKey) {
    if (aogSelection.has(key)) aogSelection.delete(key);
    else aogSelection.add(key);
  } else if (e.shiftKey) {
    for (const entry of aogDraft.entries.filter((e) => !e.cancelled)) aogSelection.add(entry.key);
  } else aogSelection = new Set([key]);
  markAogSelection();
  bar.focus();
};
$('aog-timeline').ondragstart = (e) => {
  const bar = e.target.closest('[data-aog-comparison=revised]'),
    entry = aogDraft?.entries.find((f) => f.key === bar?.dataset.aogKey);
  if (!bar || !entry) {
    e.preventDefault();
    return;
  }
  closeAogFlightMenu();
  markAogSelection();
  if (!aogSelection.has(entry.key)) aogSelection = new Set([entry.key]);
  markAogSelection();
  aogDrag = {
    day: aogDraft.day,
    keys: aogDragEntries([...aogSelection]).map((e) => e.key),
    x: e.clientX,
  };
  e.dataTransfer.setData('text/plain', 'AOG');
  e.dataTransfer.effectAllowed = 'move';
  bar.classList.add('dragging');
};
$('aog-timeline').ondragover = (e) => {
  if (!aogDrag || aogDrag.day !== aogDraft?.day) return;
  const track = e.target.closest('[data-aog-machine]');
  if (!track) return;
  const machine = track.dataset.aogMachine;
  for (const el of $('aog-timeline').querySelectorAll('.drop-target'))
    el.classList.remove('drop-target');
  if (aogAircraftUnavailable(aogDraft, machine)) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    track.classList.add('drop-target');
    $('aog-drag-status').textContent =
      aogDrag.keys.length +
      '便 → ' +
      aogMachineName(aogDraft.source, machine) +
      ' ／ 元ダイヤの時刻に戻して欠航';
    return;
  }
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  track.classList.add('drop-target');
  const delta = aogDropDelta(e, track),
    first = aogDragEntries(aogDrag.keys)[0]?.flight;
  $('aog-drag-status').textContent =
    aogDrag.keys.length +
    '便 → ' +
    aogMachineName(aogDraft.source, machine) +
    (first
      ? ' ／ ' + clock(minutes(first.dep) + delta) + '–' + clock(minutes(first.arr) + delta)
      : '');
};
$('aog-timeline').ondrop = (e) => {
  const drag = aogDrag,
    track = e.target.closest('[data-aog-machine]');
  if (!drag || !track) return;
  e.preventDefault();
  if (drag.day !== aogDraft?.day) {
    finishAogDrag();
    return;
  }
  try {
    const machine = track.dataset.aogMachine,
      delta = aogAircraftUnavailable(aogDraft, machine) ? 0 : aogDropDelta(e, track);
    dropAogFlights(drag.keys, delta, machine);
    aogIgnoreClickUntil = Date.now() + 400;
  } catch (error) {
    toast(error.message);
  } finally {
    finishAogDrag();
  }
};
$('aog-timeline').ondragend = finishAogDrag;
listenAogElement('aog-timeline', 'keydown', (e) => {
  if (
    e.defaultPrevented ||
    !showingAog ||
    e.target.closest('input,select,textarea') ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  const bar = e.target.closest('[data-aog-comparison=revised]');
  if (
    e.target.closest('[data-aog-comparison=original]') ||
    !['ArrowLeft', 'ArrowRight', 'Delete', 'Backspace'].includes(e.key)
  )
    return;
  markAogSelection();
  if (!aogSelection.size && bar) aogSelection = new Set([bar.dataset.aogKey]);
  if (!aogSelection.size) return;
  e.preventDefault();
  const key =
    bar && aogSelection.has(bar.dataset.aogKey) ? bar.dataset.aogKey : [...aogSelection][0];
  aogAction(() => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      const entries = aogMovableEntries([...aogSelection]),
        before = entries.map((entry) => entry.cancelled);
      try {
        entries.forEach((entry) => {
          entry.cancelled = true;
          entry.cancellationOrigin = 'manual';
          delete entry.autoCancellation;
        });
        saveAogDraft();
      } catch (error) {
        entries.forEach((entry, i) => (entry.cancelled = before[i]));
        throw error;
      }
    } else moveAogFlights([...aogSelection], e.key === 'ArrowRight' ? 5 : -5);
  });
  [...$('aog-timeline').querySelectorAll('[data-aog-comparison=revised]')]
    .find((el) => el.dataset.aogKey === key)
    ?.focus();
});
document.addEventListener(
  'keydown',
  (e) => {
    if (typeof activateAogStackEvent === 'function' && !activateAogStackEvent(e)) return;
    if (
      !showingAog ||
      !(e.ctrlKey || e.metaKey) ||
      e.altKey ||
      e.target.closest('input,textarea,select,[contenteditable="true"]')
    )
      return;
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      e.stopImmediatePropagation();
      aogAction(() => restoreAogHistory(key === 'y' || e.shiftKey ? 1 : -1));
    }
  },
  true
);
// Rectangle selection mirrors the regular timeline's empty-track gesture.
const aogSelectionBox = document.createElement('div');
aogSelectionBox.id = 'aog-selection-box';
aogSelectionBox.hidden = true;
document.body.appendChild(aogSelectionBox);
function finishAogRange(cancel = false) {
  if (!aogRange) return;
  const range = aogRange;
  aogRange = null;
  if (cancel && range.day === aogDraft?.day) aogSelection = new Set(range.before);
  aogSelectionBox.hidden = true;
  document.body.classList.remove('selecting-bars');
  if ($('aog-timeline').hasPointerCapture?.(range.pointer))
    $('aog-timeline').releasePointerCapture(range.pointer);
  markAogSelection();
}
$('aog-timeline').onpointerdown = (e) => {
  if (
    e.button !== 0 ||
    e.target.closest('[data-aog-key],input,select,button') ||
    !e.target.closest('[data-aog-machine]')
  )
    return;
  markAogSelection();
  aogRange = {
    day: aogDraft.day,
    x: e.clientX,
    y: e.clientY,
    pointer: e.pointerId,
    before: [...aogSelection],
    add: e.ctrlKey || e.metaKey || e.shiftKey,
    moved: false,
  };
  $('aog-timeline').setPointerCapture?.(e.pointerId);
  e.preventDefault();
};
$('aog-timeline').onpointermove = (e) => {
  const range = aogRange;
  if (!range || e.pointerId !== range.pointer) return;
  if (range.day !== aogDraft?.day) {
    finishAogRange(true);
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
  document.body.classList.add('selecting-bars');
  aogSelectionBox.hidden = false;
  Object.assign(aogSelectionBox.style, {
    left: box.left + 'px',
    top: box.top + 'px',
    width: box.right - box.left + 'px',
    height: box.bottom - box.top + 'px',
  });
  const hits = [
    ...$('aog-timeline').querySelectorAll('[data-aog-comparison=revised][draggable=true]'),
  ].filter((bar) => {
    const r = bar.getBoundingClientRect();
    return r.right >= box.left && r.left <= box.right && r.bottom >= box.top && r.top <= box.bottom;
  });
  aogSelection = new Set([
    ...(range.add ? range.before : []),
    ...hits.map((bar) => bar.dataset.aogKey),
  ]);
  markAogSelection();
};
$('aog-timeline').onpointerup = (e) => {
  if (!aogRange || aogRange.pointer !== e.pointerId) return;
  if (!aogRange.moved && !aogRange.add) aogSelection.clear();
  finishAogRange();
  const selected = [...$('aog-timeline').querySelectorAll('[data-aog-comparison=revised]')].find(
    (bar) => aogSelection.has(bar.dataset.aogKey)
  );
  (selected || $('aog-timeline')).focus({ preventScroll: true });
  aogIgnoreClickUntil = Date.now() + 350;
};
$('aog-timeline').onpointercancel = () => finishAogRange(true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    finishAogRange(true);
    finishAogDrag();
  }
});
window.addEventListener('blur', () => {
  finishAogRange(true);
  finishAogDrag();
});

// Explicit Save replaces only the day's materialized operations, never the period template.
function aogStoreTransaction(writes) {
  const previous = writes.map(([key]) => [key, localStorage.getItem(key)]),
    completed = [];
  try {
    for (const [key, value] of writes) {
      localStorage.setItem(key, JSON.stringify(value));
      completed.push(key);
    }
  } catch (error) {
    let rollbackFailed = false;
    for (const [key, value] of previous.filter(([key]) => completed.includes(key)).reverse()) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch (ignore) {
        rollbackFailed = true;
      }
    }
    if (rollbackFailed)
      throw Error('保存に失敗し、復元も完了していません。画面を閉じずにデータを確認してください。');
    throw error;
  }
}
function aogDaySaveContext(draft = aogDraft) {
  const day = draft.day,
    owner = draft.source.planId,
    plan = planLibrary.items.find((p) => p.id === owner);
  if (!aogWritable || !libraryWritable)
    throw Error('保存データを確認できないため上書きできません。');
  if (!plan)
    throw Error('この日に適用された定期便がありません。定期便を設定してから保存してください。');
  if (plan.locked)
    throw Error(
      'ロック中のダイヤ「' +
        plan.name +
        '」は上書きできません。ロックを解除してから確定してください。'
    );
  return { day, owner, plan };
}
function saveAogToRegularDay() {
  removeDeletedAogCharters(aogDraft);
  aogValidate(aogDraft);
  if (aogStale(aogDraft))
    throw Error('元ダイヤが更新されています。内容を確認してから「確定」を押してください。');
  if (aogIssues(aogDraft).some((i) => i.type === 'error'))
    throw Error('チェックのエラーを解消してから保存してください。');
  const { day, owner, plan } = aogDaySaveContext(),
    current = aogSource(day),
    oldRecord = aogStore.days[day] || {},
    nextLibrary = structuredClone(planLibrary),
    active = selectedPlan()?.id === owner,
    data = expandDates(compactPlan(active ? state : plan.data)),
    nextSubstitutions = structuredClone(aircraftSubstitutions);
  const revisedCharters = aogEffective(aogDraft)
    .filter((f) => f.charter)
    .map((f) => {
      const c = structuredClone(f);
      c.name = c.id;
      delete c.id;
      delete c.charter;
      c.day = day;
      return c;
    });
  const charterChanged =
    charterApplySignature(revisedCharters) !==
    charterApplySignature(appliedCharterRecords.filter((c) => c.day === day));
  if (charterChanged && (charterDayLocked(day) || !charterAppliedWritable))
    throw Error('当日のチャーターはロック中、または保存できない状態です。');
  const backup = (oldRecord.regularBackup?.planId === owner ? oldRecord.regularBackup : null) || {
    planId: owner,
    flights: structuredClone(data.days[day] || []),
    savedMarker: !!data.aogSavedDays?.[day],
    aircraft: structuredClone(aircraftSubstitutions[owner]?.[day] || null),
    appliedCharters: structuredClone(appliedCharterRecords.filter((c) => c.day === day)),
    draftCharters: structuredClone(charterRecords.filter((c) => c.day === day)),
  };
  const regular = aogEffective(aogDraft)
    .filter((f) => !f.charter)
    .map((f) => {
      const copy = structuredClone(f);
      delete copy.aircraftChanged;
      delete copy.originalAircraft;
      return copy;
    });
  if (data.aogDayDrafts) delete data.aogDayDrafts[day];
  data.days[day] = regular;
  data.aogSavedDays = { ...data.aogSavedDays, [day]: true };
  validate(expandDates(structuredClone(data)));
  nextLibrary.items.find((p) => p.id === owner).data = compactPlan(data);
  nextLibrary.items.find((p) => p.id === owner).updated = new Date().toISOString();
  nextLibrary.items.find((p) => p.id === owner).date = day;
  if (nextSubstitutions[owner]) delete nextSubstitutions[owner][day];
  const sourceIds = new Set(current.charters.map((f) => f.recordId));
  const nextApplied = charterChanged
      ? [...appliedCharterRecords.filter((c) => c.day !== day), ...revisedCharters]
      : structuredClone(appliedCharterRecords),
    nextCharters = charterChanged
      ? [
          ...charterRecords.filter((c) => c.day !== day || !sourceIds.has(c.recordId)),
          ...revisedCharters,
        ]
      : structuredClone(charterRecords);
  const afterCharters = nextApplied
      .filter((c) => c.day === day)
      .map((c) => ({ ...c, id: c.name, charter: true, color: c.color || '#8058a5' })),
    nextDraft = structuredClone(aogDraft);
  nextDraft.savedFingerprint = aogFingerprint({
    ...current,
    regular,
    charters: afterCharters,
    flights: [...regular, ...afterCharters],
  });
  delete nextDraft.reviewedFingerprint;
  nextDraft.savedToRegular = true;
  const nextStore = structuredClone(aogStore);
  nextStore.days[day] = {
    ...oldRecord,
    draft: nextDraft,
    published: { ...structuredClone(nextDraft), publishedAt: new Date().toISOString() },
    regularBackup: backup,
  };
  syncAogProposalRecord(nextStore.days[day], nextDraft);
  nextStore.days[day].publishedProposalId = nextDraft.proposalId;
  const writes = [
    [LIBRARY_KEY, nextLibrary],
    [AIRCRAFT_CHANGE_KEY, nextSubstitutions],
  ];
  if (active) writes.push(['toki-dec2026-v1', data]);
  if (charterChanged) writes.push([CHARTER_APPLIED_KEY, nextApplied], [CHARTERS_KEY, nextCharters]);
  writes.push([AOG_KEY, nextStore]);
  aogStoreTransaction(writes);
  planLibrary = nextLibrary;
  aircraftSubstitutions = nextSubstitutions;
  if (active) state = expandDates(data);
  appliedCharterRecords = nextApplied;
  charterRecords = nextCharters;
  aogStore = nextStore;
  aogDraft = nextDraft;
  librarySaved = true;
  rememberAogHistory();
  refreshAogSavedViews(owner, day);
}
function restoreAogRegularDay(draft = aogDraft, removeRecord = false) {
  const { day, owner, plan } = aogDaySaveContext(draft),
    record = aogStore.days[day],
    backup = record?.regularBackup;
  if (!backup || backup.planId !== owner) throw Error('保存前のデータがありません。');
  if (aogStale(record.published))
    throw Error('保存後に定期便が変更されています。上書き復元はできません。');
  if (
    charterDayLocked(day) &&
    JSON.stringify(appliedCharterRecords.filter((c) => c.day === day)) !==
      JSON.stringify(backup.appliedCharters)
  )
    throw Error('当日のチャーターはロック中です。解除してから復元してください。');
  const active = selectedPlan()?.id === owner,
    data = expandDates(compactPlan(active ? state : plan.data)),
    nextLibrary = structuredClone(planLibrary),
    nextSubstitutions = structuredClone(aircraftSubstitutions);
  if (data.aogDayDrafts) delete data.aogDayDrafts[day];
  data.days[day] = structuredClone(backup.flights);
  data.aogSavedDays = { ...data.aogSavedDays };
  if (backup.savedMarker) data.aogSavedDays[day] = true;
  else delete data.aogSavedDays[day];
  nextLibrary.items.find((p) => p.id === owner).data = compactPlan(data);
  nextSubstitutions[owner] ||= {};
  if (backup.aircraft) nextSubstitutions[owner][day] = structuredClone(backup.aircraft);
  else delete nextSubstitutions[owner][day];
  const nextApplied = [
      ...appliedCharterRecords.filter((c) => c.day !== day),
      ...structuredClone(backup.appliedCharters).filter(aogCharterGroupExists),
    ],
    nextCharters = [
      ...charterRecords.filter((c) => c.day !== day),
      ...structuredClone(backup.draftCharters).filter(aogCharterGroupExists),
    ];
  const nextDraft = structuredClone(draft);
  delete nextDraft.savedFingerprint;
  delete nextDraft.reviewedFingerprint;
  delete nextDraft.savedToRegular;
  const nextStore = structuredClone(aogStore);
  nextStore.days[day] = { ...record, draft: nextDraft, published: null };
  delete nextStore.days[day].regularBackup;
  syncAogProposalRecord(nextStore.days[day], nextDraft);
  if (removeRecord) delete nextStore.days[day];
  const writes = [
    [LIBRARY_KEY, nextLibrary],
    [AIRCRAFT_CHANGE_KEY, nextSubstitutions],
    [CHARTER_APPLIED_KEY, nextApplied],
    [CHARTERS_KEY, nextCharters],
    [AOG_KEY, nextStore],
  ];
  if (active) writes.push(['toki-dec2026-v1', data]);
  aogStoreTransaction(writes);
  planLibrary = nextLibrary;
  aircraftSubstitutions = nextSubstitutions;
  if (active) state = expandDates(data);
  appliedCharterRecords = nextApplied;
  charterRecords = nextCharters;
  aogStore = nextStore;
  if (removeRecord) {
    editHistories.delete(owner);
    charterModeDraft = null;
    for (const key of charterHistories.keys())
      if (key.endsWith('|' + day)) charterHistories.delete(key);
    return;
  }
  aogDraft = nextDraft;
  rememberAogHistory();
  refreshAogSavedViews(owner, day);
}
const appliedBeforeAogSavedDay = Toki.isPlanApplied;
Toki.isPlanApplied = function (data, day) {
  return !!data.aogSavedDays?.[day] || appliedBeforeAogSavedDay(data, day);
};

function resetAogToOriginal() {
  if (!aogDraft) return;
  const previous = aogDraft,
    next = structuredClone(aogDraft);
  next.entries = next.entries
    .filter((e) => e.original)
    .map((e) => ({
      ...e,
      flight: structuredClone(e.original),
      cancelled: aogAircraftUnavailable(next, e.original.aircraft),
    }));
  aogDraft = next;
  try {
    saveAogDraft();
  } catch (error) {
    aogDraft = previous;
    throw error;
  }
  aogSelection.clear();
  renderAog();
}
$('aog-reset-original').onclick = () => aogAction(resetAogToOriginal);

// Let the user keep a working revision when its source changed, rather than disabling Save.
function saveAogFromButton() {
  const previous = structuredClone(aogDraft),
    current = aogSource(aogDraft.day);
  aogDraft.reason = $('aog-reason').value;
  try {
    if (aogStale(aogDraft)) {
      if (!current.planId)
        throw Error('この日の適用済み定期便が見つかりません。日付と適用コードを確認してください。');
      const text =
        aogDraft.day +
        ' の元ダイヤが更新されています。\n元コード：' +
        (aogDraft.source.code || '未設定') +
        ' → 現在：' +
        (current.code || '未設定') +
        '\n現在の便数：' +
        current.flights.length +
        '便 ／ 検討案の運航便数：' +
        aogEffective(aogDraft).length +
        '便\n\n検討中の編集を維持して、この日だけ上書き保存しますか？';
      if (!confirm(text)) {
        aogDraft = previous;
        return false;
      }
      aogDraft.reviewedFingerprint = aogFingerprint(current);
      aogDraft.source.planId = current.planId;
      aogDraft.source.code = current.code;
      aogDraft.source.machines = structuredClone(current.machines);
    }
    aogDraft.source.code = current.code;
    aogDraft.source.planId = current.planId;
    aogDraft.source.constraints = structuredClone(current.constraints || []);
    aogDraft.source.events = structuredClone(current.events || []);
    aogDraft.source.turn = current.turn;
    saveAogToRegularDay();
    return true;
  } catch (error) {
    aogDraft = previous;
    throw error;
  }
}

function updateAogConfirmationState() {
  if (!aogDraft) return;
  const saved = aogStore.days[aogDraft.day]?.published,
    reason = $('aog-reason').value;
  const confirmed =
    !!saved?.savedToRegular &&
    (!aogStore.days[aogDraft.day]?.publishedProposalId ||
      aogStore.days[aogDraft.day].publishedProposalId === aogDraft.proposalId) &&
    !aogStale(aogDraft) &&
    JSON.stringify(saved.entries) === JSON.stringify(aogDraft.entries) &&
    (saved.reason || '') === reason &&
    JSON.stringify(saved.unavailableAircraft || []) ===
      JSON.stringify(aogDraft.unavailableAircraft || []);
  const badge = $('aog-confirmation-state');
  badge.textContent = confirmed ? '確定済' : '検討中';
  badge.className = 'aog-confirmation-state ' + (confirmed ? 'is-confirmed' : 'is-draft');
  badge.title = confirmed
    ? '保存済みのリダイヤ案です。'
    : '未保存、または保存後に変更したリダイヤ案です。';
}
listenAogElement('aog-reason', 'input', updateAogConfirmationState);
