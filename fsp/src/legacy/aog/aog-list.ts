// @ts-nocheck
/**
 * AOGを日付ごとに1件ずつ一覧にする。
 * 保存済みの運航と、下書きの編集を区別して表示する。
 */

function collectAogListRows() {
  const saved = savedAogSidebarDays(),
    days = new Set([...Object.keys(aogStore.days), ...saved.keys()]),
    rows = [];
  for (const day of days) {
    if (!validDate(day)) continue;
    const record = aogStore.days[day] || {},
      draft = record.draft,
      published = record.published,
      actual = saved.get(day),
      snapshot = published || draft;
    if (!snapshot) {
      if (actual)
        rows.push({
          day,
          code: actual.code,
          status: '保存済み',
          kind: 'saved',
          reason: '比較データなし',
          unavailable: '',
          changed: 0,
          cancelled: 0,
          delayed: 0,
          updated: '',
        });
      continue;
    }
    if (
      !published &&
      !actual &&
      !aogChanges(snapshot).length &&
      !snapshot.reason?.trim() &&
      !(snapshot.unavailableAircraft || []).length &&
      !(record.proposals || []).some(
        (p) =>
          aogChanges(p.draft).length ||
          p.draft.reason?.trim() ||
          p.draft.unavailableAircraft?.length
      )
    )
      continue;
    const isSaved =
        !!actual && (!snapshot.source.planId || snapshot.source.planId === actual.planId),
      dirty =
        !!published &&
        !!draft &&
        ((record.publishedProposalId && record.publishedProposalId !== draft.proposalId) ||
          JSON.stringify(draft.entries) !== JSON.stringify(published.entries) ||
          draft.reason !== published.reason ||
          JSON.stringify(draft.unavailableAircraft || []) !==
            JSON.stringify(published.unavailableAircraft || []));
    const kind = isSaved ? 'saved' : published ? 'history' : 'draft',
      status = isSaved
        ? '保存済み' + (dirty ? '（未保存の変更あり）' : '')
        : published
          ? '保存履歴（現在は未適用）'
          : '検討中';
    const planStatus =
      status +
      (record.proposals?.length
        ? ' ／ ' +
          record.proposals.length +
          'プラン' +
          (record.publishedProposalId ? ' ／ 採用 プラン' + record.publishedProposalId : '')
        : '');
    rows.push({
      day,
      code: snapshot.source.code || actual?.code || '—',
      status: planStatus,
      kind,
      reason: snapshot.reason || '',
      unavailable: operatingMachines(snapshot.source.machines, day)
        .filter((m) => aogAircraftUnavailable(snapshot, m.id))
        .map((m) => m.name)
        .join('・'),
      changed: aogChanges(snapshot).length,
      cancelled: snapshot.entries.filter((e) => e.cancelled).length,
      delayed: snapshot.entries.filter(
        (e) => !e.cancelled && e.original && minutes(e.flight.dep) > minutes(e.original.dep)
      ).length,
      updated: published?.publishedAt || '',
    });
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day));
}
const aogListButton = document.createElement('button');
aogListButton.id = 'aog-list-open';
aogListButton.type = 'button';
aogListButton.textContent = 'AOG一覧';
$('aog-flight-order').insertAdjacentElement('afterend', aogListButton);
const aogListDialog = document.createElement('dialog');
aogListDialog.id = 'aog-list-dialog';
aogListDialog.innerHTML =
  '<div class="panel-title"><h2>AOG一覧</h2><button id="aog-list-close" aria-label="AOG一覧を閉じる">×</button></div><div class="actions aog-list-controls"><label>表示 <select id="aog-list-filter"><option value="all">すべて</option><option value="saved">保存済み</option><option value="draft">検討中</option><option value="history">保存履歴</option></select></label><input id="aog-list-search" type="search" aria-label="AOG一覧を検索" placeholder="日付・ダイヤコード・機番・理由で検索"><span id="aog-list-count"></span></div><div class="scroll"><table><thead><tr><th>対象日</th><th>状態</th><th>ダイヤコード</th><th>使用不可機材</th><th>変更</th><th>CNL</th><th>DLA</th><th>理由・対応メモ</th><th>保存日時</th><th></th></tr></thead><tbody id="aog-list-rows"></tbody></table></div>';
document.body.appendChild(aogListDialog);
function renderAogList() {
  const all = collectAogListRows(),
    kind = $('aog-list-filter').value,
    query = $('aog-list-search').value.trim().toLowerCase(),
    rows = all.filter(
      (r) =>
        (kind === 'all' || r.kind === kind) &&
        (!query ||
          (
            r.day +
            ' ' +
            r.day.replaceAll('-', '/') +
            ' ' +
            r.code +
            ' ' +
            r.unavailable +
            ' ' +
            r.reason +
            ' ' +
            r.status
          )
            .toLowerCase()
            .includes(query))
    );
  $('aog-list-count').textContent = rows.length + '件 ／ 全' + all.length + '件';
  $('aog-list-rows').innerHTML =
    rows
      .map((row) => {
        const stamp = new Date(row.updated),
          updated =
            row.updated && Number.isFinite(stamp.getTime())
              ? stamp.toLocaleString('ja-JP', {
                  timeZone: 'Asia/Tokyo',
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '—';
        return `<tr><td class="aog-list-date">${esc(row.day.replaceAll('-', '/'))}</td><td><span class="aog-list-state aog-list-state-${row.kind}">${esc(row.status)}</span></td><td>${esc(row.code)}</td><td>${esc(row.unavailable || '—')}</td><td>${row.changed}便</td><td>${row.cancelled}便</td><td>${row.delayed}便</td><td class="aog-list-reason">${esc(row.reason || '—')}</td><td class="aog-list-timestamp">${esc(updated)}</td><td><button data-aog-list-day="${row.day}">開く</button> <button type="button" data-delete-aog-day="${row.day}">削除</button></td></tr>`;
      })
      .join('') ||
    '<tr><td colspan="10">' +
      (all.length ? '条件に一致するAOGはありません。' : 'AOGの保存・検討データはありません。') +
      '</td></tr>';
}
function openAogList() {
  try {
    if (aogDraft && $('aog-reason').value !== aogDraft.reason) {
      const before = aogDraft.reason;
      aogDraft.reason = $('aog-reason').value;
      try {
        saveAogDraft();
      } catch (error) {
        aogDraft.reason = before;
        throw error;
      }
    }
    $('aog-list-filter').value = 'all';
    $('aog-list-search').value = '';
    renderAogList();
    aogListDialog.showModal();
  } catch (error) {
    toast(error.message);
  }
}
aogListButton.onclick = openAogList;
$('aog-list-close').onclick = () => aogListDialog.close();
$('aog-list-filter').onchange = renderAogList;
$('aog-list-search').oninput = renderAogList;
function deleteListedAog(day) {
  const record = aogStore.days[day],
    saved = savedAogSidebarDays().get(day);
  if (!aogWritable) throw Error('AOGデータを保存できません。');
  if (
    saved &&
    !record?.published?.reportOnly &&
    (!record?.published ||
      record.regularBackup?.planId !== saved.planId ||
      record.regularBackup.savedMarker)
  )
    throw Error('確定前の元ダイヤを確認できないため削除できません。');
  if (!record) return;
  const message =
    day +
    ' のAOGと全リダイヤ案を削除しますか？' +
    (saved ? ' 当日の運航は確定前のダイヤに戻ります。' : '');
  if (!confirm(message)) return;
  if (saved && !record.published?.reportOnly) restoreAogRegularDay(record.published, true);
  else {
    const next = structuredClone(aogStore);
    delete next.days[day];
    aogStoreTransaction([[AOG_KEY, next]]);
    aogStore = next;
  }
  for (const key of aogHistory.keys())
    if (key === day || key.startsWith(day + '|')) aogHistory.delete(key);
  if (aogDraft?.day === day) {
    aogEditorSelections.clear();
    aogStackDay = '';
    aogDraft = null;
    showSettingsPage(false);
    selectAppliedDate(day);
  }
  renderSidebar();
  renderCalendar();
  renderAogList();
  if (showingIntegrated) renderIntegratedSchedule();
}
$('aog-list-rows').onclick = (e) => {
  const remove = e.target.closest('[data-delete-aog-day]');
  if (remove) {
    try {
      deleteListedAog(remove.dataset.deleteAogDay);
    } catch (error) {
      alert(error.message);
    }
    return;
  }
  const button = e.target.closest('[data-aog-list-day]');
  if (!button) return;
  aogListDialog.close();
  showAogPage(button.dataset.aogListDay);
};
