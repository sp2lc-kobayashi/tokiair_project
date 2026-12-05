// @ts-nocheck
/**
 * チャーターコード(グループ)を、定期便のコードとは独立して管理する。
 */

const CHARTER_GROUPS_KEY = 'toki-charter-groups-v1';
let charterGroups = { active: '', items: [] },
  charterGroupsWritable = true;
try {
  const raw = localStorage.getItem(CHARTER_GROUPS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.items) ||
      parsed.items.some(
        (g) => !g || typeof g.id !== 'string' || typeof g.code !== 'string' || !validDate(g.day)
      )
    )
      throw Error('invalid');
    charterGroups = parsed;
  }
} catch (e) {
  charterGroupsWritable = false;
  toast('保存済みチャーターコードを読み込めません。既存データは上書きしません。');
}
function charterSeasonForDay(day) {
  for (let y = 2026; y <= 2036; y++)
    for (const kind of ['S', 'W']) {
      const range = seasonRange(y, kind);
      if (day >= range.from && day <= range.to) return range.key;
    }
  return '';
}
function charterGroupDays(group) {
  const records = [
    ...charterRecords,
    ...(typeof appliedCharterRecords === 'undefined' ? [] : appliedCharterRecords),
  ].filter((c) => c.charterGroupId === group.id);
  return records.length ? [...new Set(records.map((c) => c.day))] : [group.day];
}
function charterCodeUsed(group, season, days) {
  return group.seasonKey === season;
}
function nextCharterCode(season, days, letter = 'A') {
  const used = new Set(
    charterGroups.items.filter((g) => charterCodeUsed(g, season, days)).map((g) => g.code)
  );
  let n = 1;
  while (used.has('C' + letter + n)) n++;
  return 'C' + letter + n;
}
function charterLetterOptions() {
  return Array.from({ length: 26 }, (_, i) => {
    const letter = String.fromCharCode(65 + i);
    return '<option value="' + letter + '">' + letter + '</option>';
  }).join('');
}

function persistCharterGroups() {
  if (!charterGroupsWritable) throw Error('チャーターコードを保存できません。');
  localStorage.setItem(CHARTER_GROUPS_KEY, JSON.stringify(charterGroups));
}
if (charterGroupsWritable) {
  const priorRecords = structuredClone(charterRecords),
    priorGroups = structuredClone(charterGroups),
    priorLocks = { ...charterLocks };
  try {
    let changed = false;
    const migration = new Map();
    for (const record of charterRecords) {
      if (charterGroups.items.some((g) => g.id === record.charterGroupId)) continue;
      const seasonKey = charterSeasonForDay(record.day),
        key = seasonKey + '|' + (record.source || record.day);
      let group = migration.get(key);
      if (!group) {
        group = {
          id: 'G' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
          code: nextCharterCode(seasonKey),
          seasonKey,
          day: record.day,
          locked: false,
        };
        charterGroups.items.push(group);
        migration.set(key, group);
      }
      group.locked = group.locked || !!charterLocks[record.day];
      record.charterGroupId = group.id;
      changed = true;
    }
    if (changed) {
      if (!localStorage.getItem('toki-before-charter-codes-backup'))
        localStorage.setItem(
          'toki-before-charter-codes-backup',
          JSON.stringify({ records: priorRecords, locks: priorLocks, groups: priorGroups })
        );
      for (const record of charterRecords) delete charterLocks[record.day];
      persistCharterGroups();
      localStorage.setItem(CHARTERS_KEY, JSON.stringify(charterRecords));
      localStorage.setItem('toki-charter-locks-v1', JSON.stringify(charterLocks));
    }
  } catch (e) {
    charterRecords = priorRecords;
    charterGroups = priorGroups;
    charterLocks = priorLocks;
    charterGroupsWritable = false;
    toast('既存チャーターのコード移行を中止しました。');
  }
}
// Rename only code labels; IDs, records, locks and applied snapshots stay connected.
if (charterGroupsWritable && charterGroups.items.some((g) => !/^C[A-Z][1-9][0-9]*$/.test(g.code))) {
  const before = structuredClone(charterGroups);
  try {
    if (!localStorage.getItem('toki-before-cf-codes-backup'))
      localStorage.setItem('toki-before-cf-codes-backup', JSON.stringify(before));
    for (const group of charterGroups.items)
      if (!/^C[A-Z][1-9][0-9]*$/.test(group.code)) group.code = nextCharterCode(group.seasonKey);
    persistCharterGroups();
  } catch (e) {
    charterGroups = before;
    toast('チャーターコードの表示変更を保存できませんでした。');
  }
}
Toki.activeCharterGroupId = charterGroups.items.some((g) => g.id === charterGroups.active)
  ? charterGroups.active
  : charterGroups.items[0]?.id || '';
function activeCharterGroup() {
  return charterGroups.items.find((g) => g.id === Toki.activeCharterGroupId);
}
const charterLockedBeforeGroups = charterDayLocked;
charterDayLocked = function (day) {
  if (charterLockedBeforeGroups(day)) return true;
  if (Toki.charterMode && activeCharterGroup()) return !!activeCharterGroup().locked;
  return charterRecords.some(
    (c) => c.day === day && charterGroups.items.some((g) => g.id === c.charterGroupId && g.locked)
  );
};
const charterCodeSection = document.createElement('section');
charterCodeSection.className = 'charter-code-section';
charterCodeSection.innerHTML =
  '<h2>作成したチャーターコード</h2><div id="charter-code-list"></div>';
$('plan-list').insertAdjacentElement('afterend', charterCodeSection);
// Reuse the lock control in exactly the same header position as regular schedules.
$('plan-lock-toggle').insertAdjacentElement('afterend', $('charter-lock-toggle'));
$('charter-mode-heading').hidden = true;
function charterGroupOnDay(group, day) {
  const records = [
    ...charterRecords,
    ...(typeof appliedCharterRecords === 'undefined' ? [] : appliedCharterRecords),
  ].filter((c) => c.charterGroupId === group.id);
  return records.length ? records.some((c) => c.day === day) : group.day === day;
}
function renderCharterCodes() {
  const season = chosenEventSeason()?.key || Toki.planListSeasonKey;
  const visible = charterGroups.items.filter((g) => g.seasonKey === season);
  if (
    Toki.charterMode &&
    !visible.some((g) => g.id === Toki.activeCharterGroupId && charterGroupOnDay(g, date))
  ) {
    const next = visible.find((g) => charterGroupOnDay(g, date))?.id || '';
    if (Toki.activeCharterGroupId !== next) {
      Toki.activeCharterGroupId = next;
      charterModeDraft = null;
      render();
      return;
    }
  }
  $('charter-code-list').innerHTML =
    visible
      .map(
        (g) =>
          `<button type="button" data-charter-group="${esc(g.id)}" class="charter-code-card ${Toki.charterMode && g.id === Toki.activeCharterGroupId ? 'selected' : ''} ${g.locked ? 'locked-code' : ''}" title="${esc(g.code + ' ／ ' + g.day + (g.locked ? ' ／ ロック中' : ''))}">${esc(g.code)}${g.locked ? '<small>🔒</small>' : ''}</button>`
      )
      .join('') || '';
  const pageLabel = document.querySelector('header .header-regular-label');
  if (pageLabel) {
    pageLabel.hidden = false;
    pageLabel.textContent = Toki.charterMode ? 'チャーター' : '定期便';
    pageLabel.classList.toggle('header-charter-label', !!Toki.charterMode);
  }
  const lock = $('charter-lock-toggle');
  lock.hidden = !Toki.charterMode;
  if (Toki.charterMode) {
    const group = activeCharterGroup();
    $('add').disabled = !!group && charterDayLocked(date);
    $('active-plan-name').innerHTML =
      '<span class="header-plan-code ' +
      (group?.locked ? 'locked-code' : '') +
      '" style="background:#8058a5">' +
      esc(group?.code || '未作成') +
      '</span>';
    lock.textContent = group?.locked ? '🔒 ロック解除' : '🔓 ロック';
    lock.setAttribute('aria-pressed', String(!!group?.locked));
    lock.disabled = !group;
  }
}
function openCharterGroup(id) {
  const group = charterGroups.items.find((g) => g.id === id);
  if (!group) return;
  Toki.activeCharterGroupId = group.id;
  charterGroups.active = group.id;
  try {
    persistCharterGroups();
  } catch (e) {
    toast(e.message);
  }
  const records = charterRecords.filter((c) => c.charterGroupId === id),
    day = records.some((c) => c.day === date) ? date : records[0]?.day || group.day;
  selectAppliedDate(day);
  enterCharterMode();
}
$('charter-code-list').onclick = (e) => {
  const b = e.target.closest('[data-charter-group]');
  if (b) openCharterGroup(b.dataset.charterGroup);
};
const charterCodeDialog = document.createElement('dialog');
charterCodeDialog.id = 'charter-code-dialog';
charterCodeDialog.innerHTML =
  '<h2>チャーターコードを作成</h2><p id="charter-code-season"></p><label>チャーターコード <span class="charter-code-prefix">C</span><select id="charter-code-letter" aria-label="チャーターコードの英字">' +
  charterLetterOptions() +
  '</select><select id="charter-code-number" aria-label="チャーターコードの番号">' +
  Array.from(
    { length: 999 },
    (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>'
  ).join('') +
  '</select></label><p><label>運航日 <input id="charter-code-day" type="date"></label></p><div class="actions"><button id="charter-code-create" class="primary">作成</button><button id="charter-code-cancel">キャンセル</button></div>';
document.body.appendChild(charterCodeDialog);
function refreshCharterCodeNumbers() {
  const used = new Set(
    charterGroups.items
      .filter((g) =>
        charterCodeUsed(g, charterCodeDialog._season?.key, [$('charter-code-day').value])
      )
      .map((g) => g.code)
  );
  for (const option of $('charter-code-number').querySelectorAll('option'))
    option.disabled = used.has('C' + $('charter-code-letter').value + option.value);
  if (used.has('C' + $('charter-code-letter').value + $('charter-code-number').value))
    $('charter-code-number').value =
      [...$('charter-code-number').querySelectorAll('option')].find((o) => !o.disabled)?.value ||
      '';
}
$('charters-open').onclick = () => {
  const season = chosenEventSeason();
  if (!season) {
    toast('年度と夏・冬ダイヤを選択してください。');
    return;
  }
  const onCharterPage =
    Toki.charterMode &&
    !showingSettings &&
    !showingIntegrated &&
    !(typeof showingPalette !== 'undefined' && showingPalette);
  if (!onCharterPage) {
    const group =
      charterGroups.items.find(
        (g) =>
          g.id === Toki.activeCharterGroupId &&
          g.seasonKey === season.key &&
          charterGroupOnDay(g, date)
      ) ||
      charterGroups.items.find((g) => g.seasonKey === season.key && charterGroupOnDay(g, date));
    if (group) openCharterGroup(group.id);
    else {
      Toki.activeCharterGroupId = '';
      if (date < season.from || date > season.to) date = season.from;
      enterCharterMode();
    }
    return;
  }
  charterCodeDialog._season = season;
  $('charter-code-season').textContent = season.key + ' ／ チャーターコード';
  $('charter-code-day').min = season.from;
  $('charter-code-day').max = season.to;
  $('charter-code-day').value = date >= season.from && date <= season.to ? date : season.from;
  $('charter-code-letter').value = 'A';
  $('charter-code-number').value = nextCharterCode(season.key, [$('charter-code-day').value]).slice(
    2
  );
  refreshCharterCodeNumbers();
  charterCodeDialog.showModal();
};
$('charter-code-day').onchange = refreshCharterCodeNumbers;
$('charter-code-letter').onchange = refreshCharterCodeNumbers;
$('charter-code-cancel').onclick = () => {
  Toki.addAfterCharterCode = false;
  charterCodeDialog.close();
};
$('charter-code-create').onclick = () => {
  const season = charterCodeDialog._season,
    day = $('charter-code-day').value,
    code = 'C' + $('charter-code-letter').value + $('charter-code-number').value;
  if (!season || !validDate(day) || day < season.from || day > season.to) {
    toast('選択シーズン内の運航日を指定してください。');
    return;
  }
  if (
    !/^C[A-Z][1-9][0-9]{0,2}$/.test(code) ||
    charterGroups.items.some((g) => g.code === code && charterCodeUsed(g, season.key, [day]))
  ) {
    toast('このチャーターコードは使用済みです。');
    return;
  }
  const group = {
    id: 'G' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    code,
    seasonKey: season.key,
    day,
    locked: false,
  };
  charterGroups.items.push(group);
  try {
    persistCharterGroups();
    charterCodeDialog.close();
    openCharterGroup(group.id);
    if (Toki.addAfterCharterCode) {
      Toki.addAfterCharterCode = false;
      $('add').onclick();
    }
  } catch (e) {
    charterGroups.items = charterGroups.items.filter((g) => g.id !== group.id);
    toast(e.message);
  }
};
$('charter-lock-toggle').onclick = () => {
  const group = activeCharterGroup();
  if (!group) return;
  const before = !!group.locked;
  group.locked = !before;
  try {
    persistCharterGroups();
    charterModeDraft = null;
    render();
    renderSidebar();
  } catch (e) {
    group.locked = before;
    toast(e.message);
  }
};
const renderBeforeCharterCodes = render;
render = function () {
  renderBeforeCharterCodes();
  renderCharterCodes();
};
const sidebarBeforeCharterCodes = renderSidebar;
renderSidebar = function () {
  sidebarBeforeCharterCodes();
  renderCharterCodes();
};
renderCharterCodes();

Toki.currentCharterCode = () => {
  const group = activeCharterGroup();
  return group && charterGroupOnDay(group, date) ? group.code : '';
};
