// @ts-nocheck
/**
 * FSPが使う全保存キーと、編集中の下書きを含む、持ち運び可能なフルバックアップを作成・復元する。
 */

const FULL_BACKUP_FORMAT = 'FSP_FULL_BACKUP';
function fullBackupSummary(values) {
  const parse = (key, fallback) => (values[key] ? JSON.parse(values[key]) : fallback);
  const library = parse(LIBRARY_KEY, { items: [] }),
    aog = parse(AOG_KEY, { days: {} });
  return {
    plans: library.items.length,
    charters: parse(CHARTERS_KEY, []).length,
    events: parse(EVENTS_KEY, []).length,
    aogDays: Object.keys(aog.days).length,
    palettes: parse(PALETTE_KEY, { items: [] }).items.length,
  };
}
function validateFullBackupData(values) {
  FspBackupStorage.validateValues(values);
  if (!values[LIBRARY_KEY] || !values['toki-dec2026-v1'])
    throw Error('全データのバックアップファイルを選択してください。');
  const parse = (key, fallback) => (values[key] ? JSON.parse(values[key]) : fallback);
  const knownAirports = {
    KIJ: '新潟',
    OKD: '札幌（丘珠）',
    NGO: '名古屋（中部）',
    UKB: '神戸',
    ...parse('toki-airports-v1', {}),
  };
  const library = parse(LIBRARY_KEY);
  validateLibrary(structuredClone(library), false, knownAirports);
  const rootState = parse('toki-dec2026-v1');
  validate(expandDates(rootState), knownAirports);
  // Draft screens permit incomplete times, repeated provisional numbers and historical fleet IDs.
  function validateEditableFlights(flights) {
    if (!Array.isArray(flights) || flights.some((f) => !f || aogFieldsForLoad(f)))
      throw Error('編集中の便の保存形式を確認してください。');
  }
  for (const key of [CHARTERS_KEY, CHARTER_APPLIED_KEY]) {
    const records = parse(key, []);
    if (!Array.isArray(records)) throw Error('チャーターの保存形式を確認してください。');
    for (const record of records) {
      if (!validDate(record.day)) throw Error('チャーターの日付が不正です。');
      validateEditableFlights([{ aircraft: '', ...record, id: record.name }]);
    }
  }
  Toki.validateEvents(parse(EVENTS_KEY, []));
  const groups = parse(CHARTER_GROUPS_KEY, { items: [] });
  if (
    !Array.isArray(groups.items) ||
    groups.items.some(
      (group) =>
        !group ||
        typeof group.id !== 'string' ||
        typeof group.code !== 'string' ||
        !validDate(group.day)
    )
  )
    throw Error('チャーターコードの保存形式を確認してください。');
  const aog = parse(AOG_KEY, { version: 1, days: {} });
  if (aog.version !== 1 || !aog.days || typeof aog.days !== 'object' || Array.isArray(aog.days))
    throw Error('AOGの保存形式を確認してください。');
  for (const [day, record] of Object.entries(aog.days)) {
    if (!validDate(day) || !record || typeof record !== 'object')
      throw Error('AOGの日付が不正です。');
    if (
      record.proposals &&
      (!Array.isArray(record.proposals) ||
        record.proposals.length > 26 ||
        new Set(record.proposals.map((plan) => plan.id)).size !== record.proposals.length ||
        record.proposals.some(
          (plan) =>
            !plan || !/^[A-Z]$/.test(plan.id) || typeof plan.name !== 'string' || !plan.draft
        ))
    )
      throw Error('AOG案の保存形式を確認してください。');
    for (const draft of [
      record.draft,
      record.published,
      ...(record.proposals || []).map((plan) => plan.draft),
    ].filter(Boolean)) {
      if (
        draft.day !== day ||
        typeof draft.reason !== 'string' ||
        typeof draft.fingerprint !== 'string' ||
        !draft.source ||
        !Array.isArray(draft.source.events) ||
        !Array.isArray(draft.source.machines) ||
        !Array.isArray(draft.entries)
      )
        throw Error('AOG案のデータが不正です。');
      validateEditableFlights(draft.entries.map((entry) => entry.flight));
      validateEditableFlights(
        draft.entries.flatMap((entry) => (entry.original ? [entry.original] : []))
      );
    }
  }
  const palette = parse(PALETTE_KEY, { items: [] });
  if (!Array.isArray(palette.items)) throw Error('ダイヤパレットの保存形式を確認してください。');
  for (const draft of palette.items) {
    if (
      typeof draft.id !== 'string' ||
      typeof draft.name !== 'string' ||
      !Array.isArray(draft.machines) ||
      !Array.isArray(draft.flights)
    )
      throw Error('パレット名が不正です。');
    validateEditableFlights(draft.flights);
  }
  const savedPalettes = parse(PALETTE_SAVED_KEY, []);
  if (!Array.isArray(savedPalettes)) throw Error('保存済みパレットの形式を確認してください。');
  for (const record of savedPalettes) {
    if (
      typeof record.id !== 'string' ||
      typeof record.data?.name !== 'string' ||
      !Array.isArray(record.data.machines) ||
      !Array.isArray(record.data.flights)
    )
      throw Error('保存済みパレットが不正です。');
    validateEditableFlights(record.data.flights);
  }
  if (values[SEAT_REQUESTS_KEY]) readSeatChangeStore(values[SEAT_REQUESTS_KEY]);
  return fullBackupSummary(values);
}
function createFullBackup() {
  if (!libraryWritable || !aogWritable)
    throw Error(
      '保存データに読込エラーがあります。先に復旧用データを書き出して内容を確認してください。'
    );
  const values = FspBackupStorage.read(),
    library = structuredClone(planLibrary),
    current = library.items.find((plan) => plan.id === planLibrary.activeId);
  if (current) {
    current.data = compactPlan(state);
    current.date = date;
  }
  values[LIBRARY_KEY] = JSON.stringify(library);
  values['toki-dec2026-v1'] = JSON.stringify(state);
  values['toki-airports-v1'] = JSON.stringify(airports);
  const aog = structuredClone(aogStore);
  if (aogDraft) {
    const draft = structuredClone(aogDraft);
    draft.reason = $('aog-reason').value;
    aog.days[draft.day] ||= {};
    syncAogProposalRecord(aog.days[draft.day], draft);
  }
  values[AOG_KEY] = JSON.stringify(aog);
  values[AIRCRAFT_CHANGE_KEY] = JSON.stringify(aircraftSubstitutions);
  values[CHARTERS_KEY] = JSON.stringify(charterRecords);
  values[CHARTER_APPLIED_KEY] = JSON.stringify(appliedCharterRecords);
  values[CHARTER_GROUPS_KEY] = JSON.stringify(charterGroups);
  values[EVENTS_KEY] = JSON.stringify(aircraftEvents);
  values[SEAT_REQUESTS_KEY] = JSON.stringify(seatChangeStore);
  const palettes = structuredClone(paletteLibrary);
  if (showingPalette) {
    const draft = palettes.items.find((item) => item.id === palettes.active);
    if (draft) {
      draft.name = $('palette-name').value.trim() || draft.name;
      draft.memo = $('palette-memo').value;
    }
  }
  values[PALETTE_KEY] = JSON.stringify(palettes);
  values[PALETTE_SAVED_KEY] = JSON.stringify(paletteSavedRecords);
  // Repair only period metadata, retaining the exact pre-repair snapshots in the file.
  const repairPeriods = (data, name) => {
    try {
      validate(expandDates(structuredClone(data)));
      return data;
    } catch (error) {
      if (
        !['期間の対象日が正しくありません。', '期間設定が正しくありません。'].includes(
          error.message
        )
      )
        throw error;
      return compactPlan(recoverPlanPeriods({ name, data: expandDates(structuredClone(data)) }));
    }
  };
  const root = JSON.parse(values['toki-dec2026-v1']);
  const repairedRoot = repairPeriods(root, current?.name || '編集中のダイヤ');
  let repaired = false;
  for (const plan of library.items) {
    const updated = repairPeriods(plan.data, plan.name);
    if (updated !== plan.data) {
      plan.data = updated;
      repaired = true;
    }
  }
  if (repaired || repairedRoot !== root) {
    const originalKey = 'toki-backup-period-original-' + Date.now();
    values[originalKey] = JSON.stringify({
      library: values[LIBRARY_KEY],
      state: values['toki-dec2026-v1'],
    });
    values[LIBRARY_KEY] = JSON.stringify(library);
    values['toki-dec2026-v1'] = JSON.stringify(repairedRoot);
  }
  const summary = validateFullBackupData(values);
  return {
    format: FULL_BACKUP_FORMAT,
    version: 1,
    createdAt: new Date().toISOString(),
    summary,
    integrity: { algorithm: 'fnv1a32', value: FspBackupStorage.checksum(values) },
    storage: values,
  };
}
function parseFullBackup(text) {
  if (text.length > 100000000) throw Error('バックアップファイルが大きすぎます。');
  const backup = JSON.parse(text);
  if (
    backup.format !== FULL_BACKUP_FORMAT ||
    backup.version !== 1 ||
    !Number.isFinite(Date.parse(backup.createdAt))
  )
    throw Error('FSPの「全データを保存」で作成したJSONファイルを選択してください。');
  FspBackupStorage.validateValues(backup.storage);
  if (
    backup.integrity?.algorithm !== 'fnv1a32' ||
    backup.integrity.value !== FspBackupStorage.checksum(backup.storage)
  )
    throw Error('ファイルの整合性を確認できません。別のバックアップを選択してください。');
  return { ...backup, summary: validateFullBackupData(backup.storage) };
}
function fullBackupFilename(prefix) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const part = (type) => parts.find((value) => value.type === type).value;
  return (
    prefix +
    '_' +
    part('year') +
    part('month') +
    part('day') +
    '_' +
    part('hour') +
    part('minute') +
    part('second') +
    '.json'
  );
}
async function restoreWithExternalJournal(checked, before) {
  const journal = { before, checksum: FspBackupStorage.checksum(before) };
  await FspBackupStorage.journalDatabase('write', journal);
  if (FspBackupStorage.checksum(FspBackupStorage.read()) !== journal.checksum)
    throw Error('退避中にデータが変更されました。もう一度復元してください。');
  localStorage.setItem(FspBackupStorage.journalKey, FspBackupStorage.externalMarker);
  try {
    FspBackupStorage.replace(checked.storage);
    if (FspBackupStorage.checksum(FspBackupStorage.read()) !== checked.integrity.value)
      throw Error('復元内容が一致しません。');
    localStorage.removeItem(FspBackupStorage.journalKey);
  } catch (error) {
    await FspBackupStorage.recoverExternal();
    throw Error('復元先に保存できませんでした。復元前のデータに戻しました。');
  }
  await FspBackupStorage.journalDatabase('clear').catch(() => {});
  return checked.summary;
}
function restoreFullBackup(backup) {
  const checked = parseFullBackup(JSON.stringify(backup)),
    before = FspBackupStorage.read();
  if (localStorage.getItem(FspBackupStorage.journalKey))
    throw Error('中断された復元の退避データが残っています。先に再読み込みしてください。');
  if (typeof indexedDB !== 'undefined') return restoreWithExternalJournal(checked, before);
  try {
    localStorage.setItem(
      FspBackupStorage.journalKey,
      JSON.stringify({ version: 1, before, checksum: FspBackupStorage.checksum(before) })
    );
  } catch (error) {
    throw Error(
      '復元前の退避データを保存できないため、復元を開始できません。保存領域を確認してください。'
    );
  }
  try {
    FspBackupStorage.replace(checked.storage);
    if (FspBackupStorage.checksum(FspBackupStorage.read()) !== checked.integrity.value)
      throw Error('復元後の保存内容が一致しません。');
    localStorage.removeItem(FspBackupStorage.journalKey);
  } catch (error) {
    try {
      FspBackupStorage.recover();
    } catch (rollbackError) {
      throw Error('復元を中断しました。画面を再読み込みして退避データを復旧してください。');
    }
    throw Error('復元に失敗したため、復元前の保存データへ戻しました。');
  }
  return checked.summary;
}
const fullBackupSection = document.createElement('section');
fullBackupSection.className = 'sidebar-action-group sidebar-full-backup';
fullBackupSection.innerHTML =
  '<h3>バックアップ</h3><div class="sidebar-action-buttons"><button id="full-data-save" type="button">全データを保存</button><button id="full-data-load" type="button">全データを読込</button></div><input id="full-data-file" type="file" accept=".json,application/json" hidden>';
sidebarPlanningMenu.appendChild(fullBackupSection);
const fullRestoreDialog = document.createElement('dialog');
fullRestoreDialog.id = 'full-data-restore-dialog';
fullRestoreDialog.innerHTML =
  '<h2>全データを復元</h2><p id="full-data-restore-info"></p><p>現在の全データを、選んだバックアップの内容に置き換えます。復元前のデータもファイルに書き出してから復元します。</p><div class="actions"><button id="full-data-restore-confirm" type="button">このデータで復元</button><button id="full-data-restore-cancel" type="button">閉じる</button></div><p id="full-data-restore-status" role="status"></p>';
document.body.appendChild(fullRestoreDialog);
let pendingFullBackup = null;
$('full-data-save').onclick = () => {
  try {
    let backup,
      prefix = 'FSP_全データ';
    try {
      backup = createFullBackup();
    } catch (error) {
      prefix = 'FSP_復旧用原本';
      backup = {
        format: 'FSP_RECOVERY_RAW',
        createdAt: new Date().toISOString(),
        reason: error.message,
        storage: FspBackupStorage.read(),
        live: {
          state,
          planLibrary,
          charterRecords,
          appliedCharterRecords,
          charterGroups,
          aircraftEvents,
          aogStore,
          aogDraft,
          paletteLibrary,
          paletteSavedRecords,
          seatChangeStore,
          aircraftSubstitutions,
          airports,
          periodDraft: periodFormRows(),
          pendingDayCodes: Object.fromEntries(pendingDayCodes),
        },
      };
    }
    download(fullBackupFilename(prefix), JSON.stringify(backup), 'application/json');
    toast(
      backup.format === FULL_BACKUP_FORMAT
        ? '全データをダウンロードします。'
        : '通常のバックアップを作成できないため復旧用原本を書き出しました：' + backup.reason
    );
  } catch (error) {
    toast('ファイルを書き出せません：' + error.message);
  }
};
$('full-data-load').onclick = () => $('full-data-file').click();
$('full-data-file').onchange = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 100000000) throw Error('バックアップファイルが大きすぎます。');
    pendingFullBackup = parseFullBackup(await file.text());
    const summary = pendingFullBackup.summary;
    $('full-data-restore-info').textContent =
      '保存日時 ' +
      new Date(pendingFullBackup.createdAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) +
      ' ／ ダイヤ ' +
      summary.plans +
      '件 ／ チャーター ' +
      summary.charters +
      '便 ／ イベント ' +
      summary.events +
      '件 ／ AOG ' +
      summary.aogDays +
      '日 ／ パレット ' +
      summary.palettes +
      '件';
    $('full-data-restore-status').textContent = '';
    fullRestoreDialog.showModal();
  } catch (error) {
    pendingFullBackup = null;
    toast('読み込めません：' + error.message);
  } finally {
    event.target.value = '';
  }
};
$('full-data-restore-cancel').onclick = () => {
  pendingFullBackup = null;
  fullRestoreDialog.close();
};
$('full-data-restore-confirm').onclick = async () => {
  if (!pendingFullBackup) return;
  $('full-data-restore-confirm').disabled = true;
  try {
    let previous;
    try {
      previous = createFullBackup();
    } catch (error) {
      previous = {
        format: 'FSP_RECOVERY_RAW',
        createdAt: new Date().toISOString(),
        storage: FspBackupStorage.read(),
      };
    }
    download(
      fullBackupFilename('FSP_復元前のデータ'),
      JSON.stringify(previous, null, 2),
      'application/json'
    );
    await restoreFullBackup(pendingFullBackup);
    pendingFullBackup = null;
    $('full-data-restore-status').textContent = '復元しました。画面を再読み込みします。';
    document.body.inert = true;
    window.location.reload();
  } catch (error) {
    $('full-data-restore-status').textContent = error.message;
  } finally {
    $('full-data-restore-confirm').disabled = false;
  }
};
if (FspBackupStorage.recovered) toast('中断された復元を取り消し、復元前の保存データへ戻しました。');
if (FspBackupStorage.error) {
  $('full-data-restore-info').textContent =
    '中断された復元の復旧が必要です。' + FspBackupStorage.error;
  $('full-data-restore-status').textContent =
    '画面を再読み込みして退避データの復旧を再試行してください。';
  $('full-data-restore-confirm').disabled = true;
  $('full-data-restore-cancel').disabled = true;
  fullRestoreDialog.addEventListener('cancel', (event) => event.preventDefault());
  const emergency = document.createElement('button');
  emergency.type = 'button';
  emergency.textContent = '退避原本を書き出す';
  emergency.onclick = () =>
    download(
      fullBackupFilename('FSP_復旧用原本'),
      JSON.stringify(
        {
          format: 'FSP_RECOVERY_RAW',
          journal: localStorage.getItem(FspBackupStorage.journalKey),
          storage: FspBackupStorage.read(),
        },
        null,
        2
      ),
      'application/json'
    );
  fullRestoreDialog.querySelector('.actions').appendChild(emergency);
  fullRestoreDialog.showModal();
}
