<!--
  チャーターの一覧。チャーター便を含むダイヤコードで運航する日を並べる。
  チャーターは「通常の便 + チャーター便」を持つダイヤコードを、その日にカレンダーで指定して表す。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { selectDate, useApp } from '../../app/appContext.ts';
import { formatDay, useSchedule } from './useSchedule.ts';

const { ui } = useApp();
const { calendar } = useSchedule();

const days = computed(() =>
  calendar.value
    .filter((day) => day.charters.length && day.resolution)
    .map((day) => ({ date: day.date, code: day.resolution!.dayCode.code, flights: day.charters }))
);

function open(date: string) {
  selectDate(ui, date);
  ui.highlight = ui.highlight?.kind === 'charter' && ui.highlight.date === date ? { kind: 'charter' } : { kind: 'charter', date };
}
</script>

<template>
  <table>
    <thead>
      <tr>
        <th>日付</th>
        <th>ダイヤコード</th>
        <th>チャーター便</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="day in days" :key="day.date" :class="{ 'row-highlighted': ui.highlight?.kind === 'charter' && ui.highlight.date === day.date }">
        <td>{{ formatDay(day.date) }}</td>
        <td>{{ day.code }}</td>
        <td>
          <span v-for="f in day.flights" :key="f.id" class="tag" style="margin-right: 4px">✈ {{ f.flightNumber }} {{ f.from }}−{{ f.to }} {{ f.dep }}〜{{ f.arr }}</span>
        </td>
        <td><button @click="open(day.date)">カレンダーを見る</button></td>
      </tr>
      <tr v-if="!days.length">
        <td colspan="4" class="muted">このシーズンにチャーターの日はありません。</td>
      </tr>
    </tbody>
  </table>
  <p class="muted">
    チャーターの日を作るには、カレンダーで日を選び「この日だけ別のコードにする」で「便を共有」を選んでから、チャーター便を追加します。
  </p>
</template>
