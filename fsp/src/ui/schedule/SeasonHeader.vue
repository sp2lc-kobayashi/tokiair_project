<!--
  ヘッダー。旧画面の header.editing-header と同じ構成で、何年のどのシーズンかと、シーズン全体の集計を示す。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { ensureSeason } from '../../domain/operations.ts';
import { parseSeasonKey, seasonKey, seasonRange } from '../../domain/season.ts';
import { formatBlock } from '../../domain/time.ts';
import { changedSinceVersion, latestVersion } from '../../domain/versions.ts';
import { useSchedule } from './useSchedule.ts';

const { ui, store } = useApp();
const run = useAction();
const { data, season, totals } = useSchedule();

const selected = computed(() => parseSeasonKey(ui.seasonKey) ?? { kind: 'S' as const, year: 2026 });
const years = computed(() => {
  const set = new Set<number>(data.seasons.map((s) => s.year));
  for (let y = 2026; y <= 2036; y++) set.add(y);
  return [...set].sort();
});
const slash = (date: string) => date.replaceAll('-', '/');
const range = computed(() => seasonRange(selected.value.kind, selected.value.year));
const version = computed(() => (season.value ? latestVersion(data, season.value.key) : null));
const changed = computed(() => (version.value ? changedSinceVersion(data, version.value) : false));
const seatText = computed(() => {
  const t = totals.value;
  return t.seatsUnknown && t.seatsUnknown === t.flights ? '未設定' : `${t.seats.toLocaleString('ja-JP')}席`;
});

function choose(kind: 'S' | 'W', year: number) {
  ui.seasonKey = seasonKey(kind, year);
  const { start, end } = seasonRange(kind, year);
  if (!ui.date || ui.date < start || ui.date > end) ui.date = start;
  ui.highlight = null;
}

function showChanges() {
  ui.versionDiffSeason = selected.value.kind + selected.value.year;
  ui.page = 'versions';
}

function createSeason() {
  const { kind, year } = selected.value;
  if (run((d) => ensureSeason(d, kind, year))) choose(kind, year);
}
</script>

<template>
  <header class="editing-header">
    <div>
      <span class="planner-page-label header-regular-label">ダイヤ作成</span>
      <div id="editing-season" class="editing-season" :class="{ 'winter-season': selected.kind === 'W' }">
        {{ selected.kind }}{{ String(selected.year).slice(-2) }}
      </div>
      <select
        id="season-year"
        class="header-season-year"
        :value="selected.year"
        aria-label="ダイヤの年"
        @change="choose(selected.kind, Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="year in years" :key="year" :value="year">{{ year }}年</option>
      </select>
      <div class="season-buttons header-season-buttons">
        <button
          v-for="kind in ['S', 'W'] as const"
          :key="kind"
          :class="{ 'selected-season': selected.kind === kind }"
          :aria-pressed="selected.kind === kind"
          @click="choose(kind, selected.year)"
        >
          <strong>{{ kind === 'S' ? '夏ダイヤ' : '冬ダイヤ' }} <span>{{ kind }}{{ String(selected.year).slice(-2) }}</span></strong>
          <small>{{ slash(seasonRange(kind, selected.year).start) }} – {{ slash(seasonRange(kind, selected.year).end) }}</small>
        </button>
      </div>
      <div id="header-apply-actions" class="actions">
        <template v-if="season">
          <span v-if="!version" class="tag">版なし</span>
          <template v-else-if="changed">
            <span class="tag version-changed">v{{ version.number }} 以降に変更あり</span>
            <button title="最後の版以降の変更を、版管理で見る" @click="showChanges">変更を見る</button>
          </template>
          <span v-else class="tag">v{{ version.number }} から変更なし</span>
        </template>
        <div class="edit-history-controls" role="group" aria-label="編集の取り消しとやり直し">
          <button title="編集を元に戻す(Ctrl+Z)" :disabled="!store.canUndo.value" @click="store.undo()">↶ 戻る</button>
          <button title="取り消した編集をやり直す(Ctrl+Y)" :disabled="!store.canRedo.value" @click="store.redo()">↷ 進む</button>
        </div>
      </div>
      <div v-if="season" id="season-totals" class="season-totals" aria-label="シーズン期間全体の集計">
        <span>期間総便数 <b>{{ totals.flights.toLocaleString() }}便</b>
          <small>（定期 {{ totals.regular.toLocaleString() }}／チャーター {{ totals.charter.toLocaleString() }}）</small></span>
        <span>総提供座席数 <b>{{ seatText }}</b>
          <small v-if="totals.seatsUnknown">（未設定 {{ totals.seatsUnknown.toLocaleString('ja-JP') }}便）</small></span>
        <span>総ブロックタイム <b>{{ formatBlock(totals.block) }}</b></span>
        <span class="season-issue-total" :class="totals.issues ? 'issues-present' : 'issues-clear'">
          総エラー件数 <b>{{ totals.issues.toLocaleString() }}件</b></span>
      </div>
    </div>
    <div class="actions header-date-controls">
      <div id="editing-range" class="editing-range">{{ slash(range.start) }} 〜 {{ slash(range.end) }}</div>
    </div>
    <div v-if="!season" class="season-empty">
      <p class="muted">このシーズンのダイヤはまだありません。</p>
      <button class="primary" @click="createSeason">このシーズンのダイヤを作り始める</button>
    </div>
  </header>
</template>
