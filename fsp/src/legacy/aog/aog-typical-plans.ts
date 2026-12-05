// @ts-nocheck
/**
 * 上限付きの復旧探索で、典型的な代替案を作る。
 * 明示的に採用するまで、運航は変更しない。
 */

function buildTypicalAogPlans(draft, maxDelay = 180) {
  if (!Number.isInteger(maxDelay) || maxDelay < 0 || maxDelay > 720)
    throw Error('遅延上限は0〜720分で指定してください。');
  const machines = draft.source.machines,
    available = machines
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => !aogAircraftUnavailable(draft, m.id));
  if (available.length === machines.length) throw Error('先に使用不可の機材を指定してください。');
  const bases = draft.entries.map((entry, index) => ({
    entry,
    index,
    f: structuredClone(entry.original || entry.flight),
  }));
  if (
    bases.some(
      ({ f }) =>
        f.blockUnset ||
        !airports[f.from] ||
        !airports[f.to] ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.dep) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.arr) ||
        minutes(f.arr) <= minutes(f.dep)
    )
  )
    throw Error('全便の空港・時刻・ブロックタイムを入力してから作成してください。');
  const constraints = Toki.effectiveConstraints(draft.source.constraints || [], draft.day).filter(
      (c) => c.kind !== 'airport-note'
    ),
    slots = new Map(),
    turn = draft.source.turn;
  const slot = (base, earliest) => {
    const key = base.index + '|' + earliest;
    if (slots.has(key)) return slots.get(key);
    const f = base.f,
      block = minutes(f.arr) - minutes(f.dep),
      limit = Math.min(1439 - block, minutes(f.dep) + maxDelay);
    for (let dep = earliest; dep <= limit; dep++) {
      const times = [
        [f.from, clock(dep)],
        [f.to, clock(dep + block)],
      ];
      if (
        times.every(([airport, time]) =>
          constraints
            .filter((c) => c.airport === airport)
            .every((c) =>
              c.start <= c.end ? time >= c.start && time <= c.end : time >= c.start || time <= c.end
            )
        )
      ) {
        slots.set(key, dep);
        return dep;
      }
    }
    slots.set(key, null);
    return null;
  };
  const summaries = [];
  for (const mode of ['delay', 'stable']) {
    const compare = (a, b) =>
      a.cnl - b.cnl ||
      (mode === 'delay'
        ? a.delay - b.delay || a.changes - b.changes
        : a.changes - b.changes || a.delay - b.delay) ||
      a.typeChanges - b.typeChanges;
    let beam = [
      {
        positions: machines.map((m) => ({ airport: m.start, ready: 0, used: false })),
        remaining: bases
          .map((_, i) => i)
          .sort((a, b) => minutes(bases[a].f.dep) - minutes(bases[b].f.dep) || a - b),
        assignments: Array(bases.length).fill(null),
        cnl: 0,
        delay: 0,
        changes: 0,
        typeChanges: 0,
      },
    ];
    for (let step = 0; step < bases.length; step++) {
      const next = [];
      for (const state of beam) {
        for (const index of state.remaining.slice(0, 8)) {
          const base = bases[index],
            f = base.f,
            duration = minutes(f.arr) - minutes(f.dep),
            originalMachine = machines.find((m) => m.id === f.aircraft);
          for (const { m, i } of available) {
            const pos = state.positions[i];
            if (pos.airport !== f.from) continue;
            const dep = slot(base, Math.max(minutes(f.dep), pos.ready));
            if (dep === null) continue;
            const positions = state.positions.slice(),
              assignments = state.assignments.slice();
            positions[i] = { airport: f.to, ready: dep + duration + turn, used: true };
            assignments[index] = {
              ...f,
              aircraft: m.id,
              dep: clock(dep),
              arr: clock(dep + duration),
            };
            next.push({
              ...state,
              positions,
              assignments,
              remaining: state.remaining.filter((v) => v !== index),
              delay: state.delay + dep - minutes(f.dep),
              changes: state.changes + (f.aircraft !== m.id ? 1 : 0),
              typeChanges:
                state.typeChanges +
                (originalMachine?.type && m.type && originalMachine.type !== m.type ? 1 : 0),
            });
          }
        }
        const index = state.remaining[0];
        next.push({ ...state, remaining: state.remaining.slice(1), cnl: state.cnl + 1 });
      }
      next.sort(compare);
      const seen = new Set();
      beam = [];
      for (const state of next) {
        const key =
          state.remaining.join(',') +
          '|' +
          state.positions.map((p) => p.airport + ':' + p.ready).join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        beam.push(state);
        if (beam.length >= 64) break;
      }
    }
    beam.sort(
      (a, b) =>
        compare(a, b) ||
        a.positions.filter((p, i) => p.used && p.airport !== (machines[i].end || machines[i].start))
          .length -
          b.positions.filter(
            (p, i) => p.used && p.airport !== (machines[i].end || machines[i].start)
          ).length
    );
    const best = beam[0],
      result = structuredClone(draft);
    delete result.savedToRegular;
    delete result.savedFingerprint;
    delete result.reviewedFingerprint;
    result.entries = bases.map(({ entry, f }, i) => ({
      ...structuredClone(entry),
      flight: best.assignments[i] || f,
      cancelled: !best.assignments[i],
    }));
    const issues = aogIssues(result);
    if (issues.some((i) => i.type === 'error'))
      throw Error('条件内で提案を作成できませんでした。設定内容を確認してください。');
    const summary = {
      kind: mode === 'delay' ? '遅延を抑える案' : '機材変更を抑える案',
      cancelled: best.cnl,
      delay: best.delay,
      changes: best.changes,
      cautions: issues.filter((i) => i.type === 'warning').length,
      maxDelay,
    };
    result.autoSummary = summary;
    const signature = JSON.stringify(
      result.entries.map((e) => [
        e.flight.id,
        e.flight.aircraft,
        e.flight.dep,
        e.flight.arr,
        e.cancelled,
      ])
    );
    if (!summaries.some((p) => p.signature === signature))
      summaries.push({ draft: result, summary, signature });
  }
  return summaries;
}
function createTypicalAogPlans(maxDelay) {
  if (!aogDraft) return [];
  const record = activeAogProposals(),
    free = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).filter(
      (id) => !record.proposals.some((p) => p.id === id)
    );
  if (!free.length) throw Error('プランは1日26件までです。');
  const source = structuredClone(aogDraft);
  source.reason = $('aog-reason').value;
  const current = record.proposals.find((p) => p.id === source.proposalId);
  current.draft = structuredClone(source);
  const candidates = buildTypicalAogPlans(source, maxDelay).slice(0, free.length);
  candidates.forEach((candidate, i) => {
    candidate.draft.proposalId = free[i];
    candidate.draft.proposalName =
      'リダイヤ案' + free[i] + '（自動・' + candidate.summary.kind + '）';
    record.proposals.push({
      id: free[i],
      name: candidate.draft.proposalName,
      draft: candidate.draft,
    });
  });
  const selected = candidates[0].draft;
  record.activeProposalId = selected.proposalId;
  record.draft = selected;
  aogWrite(selected.day, record);
  aogDraft = selected;
  aogSelection.clear();
  rememberAogHistory();
  renderAog();
  return candidates;
}
const autoAogResult = document.createElement('div');
autoAogResult.id = 'aog-auto-result';
autoAogResult.setAttribute('role', 'status');
$('aog-drag-status').insertAdjacentElement('beforebegin', autoAogResult);
const renderBeforeTypicalAog = renderAog;
renderAog = function () {
  renderBeforeTypicalAog();
  const summary = aogDraft?.autoSummary;
  $('aog-auto-result').hidden = !summary;
  $('aog-auto-result').textContent = summary
    ? '自動作成時：' +
      aogDraft.proposalName +
      ' ／ CNL ' +
      summary.cancelled +
      '便 ／ 合計遅延 ' +
      formatBlock(summary.delay) +
      ' ／ 機材変更 ' +
      summary.changes +
      '便 ／ Caution ' +
      summary.cautions +
      '件'
    : '';
};
const autoAogDialog = document.createElement('dialog');
autoAogDialog.id = 'aog-auto-dialog';
autoAogDialog.innerHTML =
  '<h2>自動リダイヤ案</h2><p>元ダイヤと使用不可機材を基準に、遅延を抑える案・機材変更を抑える案を検討します。同じ結果になる場合は1案にまとめます。</p><p class="muted">早発なし・空港のつながり・最低折り返し・設定済み運用時間を確認します。組めない便は欠航とします。フェリーの自動追加、乗員・旅客条件は含みません。採用前にCautionと運航条件を確認してください。</p><div class="actions"><button id="aog-auto-create" type="button">典型案を作成</button><button id="aog-auto-close" type="button">閉じる</button></div>';
document.body.appendChild(autoAogDialog);
$('aog-auto-close').onclick = () => autoAogDialog.close();
let aogAutoBusy = false;
$('aog-auto-create').onclick = async () => {
  if (aogAutoBusy) return;
  const limit = 180;
  aogAutoBusy = true;
  $('aog-auto-create').disabled = true;
  autoAogDialog.inert = true;
  const day = aogDraft?.day,
    proposal = aogDraft?.proposalId;
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (aogDraft?.day !== day || aogDraft?.proposalId !== proposal)
      throw Error('対象日・プランが変わりました。もう一度作成してください。');
    const candidates = createTypicalAogPlans(limit);
    autoAogDialog.close();
    toast(candidates.map((c) => c.draft.proposalName).join('・') + 'を検討用として作成しました。');
  } catch (error) {
    toast(error.message);
  } finally {
    aogAutoBusy = false;
    autoAogDialog.inert = false;
    $('aog-auto-create').disabled = false;
  }
};
