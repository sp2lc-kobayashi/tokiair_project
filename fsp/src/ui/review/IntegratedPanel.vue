<!--
  統合スケジュール。旧画面と同じ、日を列にした1枚の表(区分・項目・内容と、月・日・曜日の見出し)。
  区分と項目は、同じ値が続く行をまとめて表示する。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import { buildIntegrated } from '../../domain/reports/integrated.ts';
import { formatBlock } from '../../domain/time.ts';

const props = defineProps<{ range: DateRange }>();
const { store } = useApp();

const model = computed(() => {
  void store.version.value; // データが変わったときだけ再計算する
  return buildIntegrated(store.raw(), props.range);
});

const WEEKDAYS = '日月火水木金土';
const dayClass = (day: { weekday: number; holiday: string }) =>
  day.holiday || day.weekday === 0 ? 'int-sun' : day.weekday === 6 ? 'int-sat' : '';

/** 月の見出し(同じ月の日をまとめる)。 */
const months = computed(() => {
  const list: Array<{ month: string; span: number }> = [];
  for (const day of model.value.days) {
    const month = day.date.slice(0, 7);
    const last = list[list.length - 1];
    if (last?.month === month) last.span++;
    else list.push({ month, span: 1 });
  }
  return list;
});

/** 区分・項目の列は、同じ値が続く行をまとめる。先頭の行だけが rowspan を持ち、続く行は 0。 */
function spans(field: 'group' | 'label'): number[] {
  const rows = model.value.rows;
  const result = rows.map(() => 0);
  for (let i = 0; i < rows.length; i++) {
    const prior = rows[i - 1];
    const same = prior && prior.group === rows[i].group && (field === 'group' || prior.label === rows[i].label);
    if (same) continue;
    let count = 1;
    while (rows[i + count] && rows[i + count].group === rows[i].group && (field === 'group' || rows[i + count].label === rows[i].label))
      count++;
    result[i] = count;
  }
  return result;
}
const groupSpans = computed(() => spans('group'));
const labelSpans = computed(() => spans('label'));
const sectionStart = (i: number) => i === 0 || model.value.rows[i - 1].group !== model.value.rows[i].group;
</script>

<template>
  <section class="panel">
    <div class="panel-title"><h2>統合スケジュール</h2></div>
    <p id="integrated-summary" class="muted">
      {{ model.range.from }} 〜 {{ model.range.to }} ／ {{ model.days.length }}日 ／ {{ model.totals.flights.toLocaleString('ja-JP') }}便(定期便
      {{ model.totals.regular.toLocaleString('ja-JP') }}便 ／ チャーター {{ model.totals.charter.toLocaleString('ja-JP') }}便) ／
      ブロックタイム {{ formatBlock(model.totals.block) }}
    </p>
    <p v-if="!model.days.length" class="muted">表示期間を確認してください。</p>
    <div v-else class="integrated-scroll">
      <table class="integrated-table">
        <thead>
          <tr>
            <th class="int-label int-group" rowspan="3">区分</th>
            <th class="int-label int-item" rowspan="3">項目</th>
            <th class="int-label int-detail" rowspan="3">内容・便名</th>
            <th v-for="m in months" :key="m.month" class="int-month-header" :colspan="m.span">
              <span class="int-month-label">{{ m.month.replace('-', '年') }}月</span>
            </th>
          </tr>
          <tr>
            <th v-for="d in model.days" :key="d.date" :class="dayClass(d)">{{ Number(d.date.slice(8)) }}</th>
          </tr>
          <tr>
            <th v-for="d in model.days" :key="d.date" :class="dayClass(d)" :title="d.holiday">{{ WEEKDAYS[d.weekday] }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in model.rows" :key="i" :class="{ 'int-section-start': sectionStart(i) }">
            <th v-if="groupSpans[i]" class="int-label int-group" :rowspan="groupSpans[i]" scope="rowgroup">{{ row.group }}</th>
            <th v-if="labelSpans[i]" class="int-label int-item" :rowspan="labelSpans[i]" scope="rowgroup">{{ row.label }}</th>
            <th class="int-label int-detail">{{ row.detail }}</th>
            <td
              v-for="(cell, j) in row.cells"
              :key="j"
              :class="{ 'int-fleet-cell': row.fleet }"
              :style="{ background: cell.color || '' }"
              :title="`${model.days[j].date} ${row.label} ${row.detail}\n${cell.detail || cell.text}`"
            >{{ cell.text }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p id="integrated-note" class="muted">
      定期便・チャーター便・イベントを反映。チャーターは、チャーター便がある日に「○」。予約座席数・搭乗率・メモはデータ未登録のため空欄。
      <template v-if="model.missingSeats">機材未割り当てなどによる座席数未設定:{{ model.missingSeats }}便。</template>
    </p>
  </section>
</template>
