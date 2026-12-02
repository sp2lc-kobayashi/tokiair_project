<!--
  週ダイヤの一覧と編集。「期間内のこの曜日は、このダイヤコードで運航する」を並べる。
  入力欄は旧画面の適用期間(期間・運航曜日)と同じ形。
-->
<script setup lang="ts">
import { computed, reactive } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { addWeekRule, deleteWeekRule, moveWeekRule, overlappingRules, updateWeekRule } from '../../domain/operations.ts';
import type { Weekday, WeekRule } from '../../domain/types.ts';
import { formatDay, formatWeekdays, useSchedule, weekdayLabel } from './useSchedule.ts';

const { ui, newId } = useApp();
const run = useAction();
const { data, season, dayCodes, weekRules } = useSchedule();
const WEEK: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

const codeName = (id: string) => data.dayCodes.find((d) => d.id === id)?.code ?? '?';
const overlaps = computed(() => overlappingRules(data, ui.seasonKey));

const draft = reactive({
  start: season.value?.start ?? '',
  end: season.value?.end ?? '',
  weekdays: [...WEEK] as Weekday[],
  dayCodeId: dayCodes.value[0]?.id ?? '',
});

const toggleDay = (list: Weekday[], day: Weekday): Weekday[] =>
  list.includes(day) ? list.filter((d) => d !== day) : [...list, day];

function add() {
  const rule = run((d) =>
    addWeekRule(d, { seasonKey: ui.seasonKey, start: draft.start, end: draft.end, weekdays: draft.weekdays, dayCodeId: draft.dayCodeId }, newId)
  );
  if (rule) ui.highlight = { kind: 'weekRule', id: rule.id };
}

function update(rule: WeekRule, patch: Partial<WeekRule>, input?: HTMLInputElement) {
  const before = input ? (rule[input.dataset.field as 'start' | 'end'] ?? '') : '';
  if (!run.ok((d) => updateWeekRule(d, rule.id, patch)) && input) input.value = before;
}

function move(id: string, direction: -1 | 1) {
  run((d) => moveWeekRule(d, id, direction));
}

function toggle(id: string) {
  ui.highlight = ui.highlight?.kind === 'weekRule' && ui.highlight.id === id ? null : { kind: 'weekRule', id };
}
</script>

<template>
  <table class="week-rule-table">
    <thead>
      <tr>
        <th>優先</th>
        <th>適用期間</th>
        <th>運航曜日</th>
        <th>ダイヤコード</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(rule, index) in weekRules" :key="rule.id" :class="{ 'row-highlighted': ui.highlight?.kind === 'weekRule' && ui.highlight.id === rule.id }">
        <td class="move-buttons">
          <button :disabled="index === 0" aria-label="優先順位を上げる" title="上へ(優先)" @click="move(rule.id, -1)">▲</button>
          <button :disabled="index === weekRules.length - 1" aria-label="優先順位を下げる" title="下へ" @click="move(rule.id, 1)">▼</button>
        </td>
        <td class="date-range">
          <input type="date" data-field="start" :value="rule.start" :min="season?.start" :max="season?.end" aria-label="開始日"
            @change="update(rule, { start: ($event.target as HTMLInputElement).value }, $event.target as HTMLInputElement)" />
          <span class="period-range-separator">〜</span>
          <input type="date" data-field="end" :value="rule.end" :min="season?.start" :max="season?.end" aria-label="終了日"
            @change="update(rule, { end: ($event.target as HTMLInputElement).value }, $event.target as HTMLInputElement)" />
        </td>
        <td class="weekdays">
          <label v-for="day in WEEK" :key="day" class="weekday-check">
            <input type="checkbox" :checked="rule.weekdays.includes(day)" @change="update(rule, { weekdays: toggleDay(rule.weekdays, day) })" />
            {{ weekdayLabel(day) }}</label>
        </td>
        <td class="dayCode-cell">
          <select :value="rule.dayCodeId" aria-label="ダイヤコード" @change="update(rule, { dayCodeId: ($event.target as HTMLSelectElement).value })">
            <option v-for="code in dayCodes" :key="code.id" :value="code.id">{{ code.code }}</option>
          </select>
        </td>
        <td class="actions rule-actions">
          <button @click="toggle(rule.id)">カレンダーを見る</button>
          <button @click="run((d) => deleteWeekRule(d, rule.id))">削除</button>
        </td>
      </tr>
      <tr v-if="!weekRules.length">
        <td colspan="5" class="muted">週ダイヤはまだありません。</td>
      </tr>
    </tbody>
  </table>

  <p v-for="([a, b], index) in overlaps" :key="index" class="notice">
    {{ formatDay(a.start) }}〜{{ formatDay(a.end) }} {{ formatWeekdays(a.weekdays) }}→{{ codeName(a.dayCodeId) }} と
    {{ formatDay(b.start) }}〜{{ formatDay(b.end) }} {{ formatWeekdays(b.weekdays) }}→{{ codeName(b.dayCodeId) }}
    が重なっています。重なる日は、上の行が優先されます。
  </p>

  <form class="actions list-form" @submit.prevent="add">
    <span class="period-range-label">適用期間を追加</span>
    <input v-model="draft.start" type="date" :min="season?.start" :max="season?.end" aria-label="開始日" />
    <span class="period-range-separator">〜</span>
    <input v-model="draft.end" type="date" :min="season?.start" :max="season?.end" aria-label="終了日" />
    <span>運航曜日</span>
    <label v-for="day in WEEK" :key="day" class="weekday-check">
      <input type="checkbox" :checked="draft.weekdays.includes(day)" @change="draft.weekdays = toggleDay(draft.weekdays, day)" />
      {{ weekdayLabel(day) }}</label>
    <select v-model="draft.dayCodeId" aria-label="ダイヤコード">
      <option value="" disabled>ダイヤコード</option>
      <option v-for="code in dayCodes" :key="code.id" :value="code.id">{{ code.code }}</option>
    </select>
    <button type="submit" class="primary" :disabled="!draft.dayCodeId">適用</button>
  </form>
</template>
