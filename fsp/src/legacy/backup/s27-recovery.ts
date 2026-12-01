// @ts-nocheck
/**
 * 利用者のS27ライブラリを一度だけ復旧する。
 * 元のデータはすべて保存しておく。
 */

function s27Plans(library) {
  return (library?.items || []).filter(
    (plan) => plan.seasonKey === 'S2027' || plan.data?.season?.key === 'S2027'
  );
}
function readS27RecoveryCandidates() {
  const candidates = [];
  const keys = [
    'toki-library-period-recovery-original-v1',
    'toki-before-period-reconcile-backup-v2',
    'toki-before-independent-charters-backup',
    'toki-before-saga-charter-backup',
    'toki-before-official2026-backup',
  ];
  for (const key of keys) {
    try {
      let value = JSON.parse(localStorage.getItem(key) || 'null');
      if (value?.libraryRaw) value = JSON.parse(value.libraryRaw);
      if (value?.version === 1 && Array.isArray(value.items)) candidates.push(value);
    } catch (error) {}
  }
  return candidates.sort((a, b) => s27Plans(b).length - s27Plans(a).length);
}
function recoverS27Library() {
  const marker = 'toki-s27-recovery-20261107-v1';
  // An explicit deletion supersedes this historical automatic recovery.
  if (localStorage.getItem(marker) || planLibrary.deletedPlanIds?.length) return;
  const next = structuredClone(planLibrary),
    restored = [];
  if (libraryWritable) {
    for (const candidate of readS27RecoveryCandidates())
      for (const plan of s27Plans(candidate)) {
        if (
          next.items.some(
            (item) =>
              item.id === plan.id || (s27Plans({ items: [item] }).length && item.name === plan.name)
          )
        )
          continue;
        if (next.items.length >= 100) continue;
        try {
          const copy = structuredClone(plan);
          try {
            validate(expandDates(structuredClone(copy.data)));
          } catch (error) {
            copy.data = recoverPlanPeriods(copy);
          }
          next.items.push(copy);
          restored.push(copy.id);
          for (const [day, owner] of Object.entries(candidate.assignments || {})) {
            if (
              owner === copy.id &&
              (!next.assignments?.[day] ||
                !next.items.some((item) => item.id === next.assignments[day]))
            ) {
              next.assignments ||= {};
              next.assignments[day] = copy.id;
            }
          }
        } catch (error) {}
      }
    if (restored.length) {
      const backupKey = 'toki-before-s27-recovery-v1';
      const writes = [[LIBRARY_KEY, next]];
      if (!localStorage.getItem(backupKey))
        writes.unshift([
          backupKey,
          {
            libraryRaw: localStorage.getItem(LIBRARY_KEY),
            stateRaw: localStorage.getItem('toki-dec2026-v1'),
          },
        ]);
      aogStoreTransaction(writes);
      planLibrary = next;
    }
  }
  const plans = s27Plans(planLibrary);
  if (plans.length) {
    const selected = plans.find((plan) => plan.id === selectedPlan()?.id) || plans[0];
    if (libraryWritable) openPlan(selected.id);
    openSeason(2027, 'S');
    renderSidebar();
    if (libraryWritable) {
      capturePlan();
      if (persistLibrary())
        localStorage.setItem(
          marker,
          JSON.stringify({ restored: restored.length, visible: plans.length })
        );
    }
  }
  const repaired = recoveredLibraryPlans.filter((plan) => plan.season === 'S2027').length;
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.id = 's27-recovery-status';
  panel.setAttribute('role', 'status');
  panel.innerHTML =
    '<strong>S27の復旧確認</strong><p>' +
    (!libraryWritable
      ? '保存原本を保護して、読み取れたデータを表示しています。'
      : plans.length
        ? 'S27のダイヤ ' +
          plans.length +
          '件を表示しました。期間修復 ' +
          repaired +
          '件・バックアップから復元 ' +
          restored.length +
          '件。'
        : '現在の保存データとバックアップにS27が見つかりません。復旧用データの確認が必要です。') +
    '</p><button id="s27-recovery-export" type="button">復旧用データを書き出す</button><button id="s27-recovery-close" type="button">閉じる</button>';
  document.querySelector('main').prepend(panel);
  $('s27-recovery-export').onclick = () => {
    const stored = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('toki-')) stored[key] = localStorage.getItem(key);
    }
    download(
      'FSP_復旧用データ_20261107.json',
      JSON.stringify({ format: 'FSP-recovery', stored, visibleLibrary: planLibrary }, null, 2),
      'application/json'
    );
  };
  $('s27-recovery-close').onclick = () => panel.remove();
}
try {
  recoverS27Library();
} catch (error) {
  toast('S27の復旧を保存できませんでした。保存データを確認してください。');
}
