<!--
  ダイヤ作成画面。上から、シーズン(ヘッダー)、一覧、カレンダー、選んだ日、そのダイヤコードの編集。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { selectedDayCodeId, useApp } from '../../app/appContext.ts';
import SeasonHeader from '../schedule/SeasonHeader.vue';
import ScheduleLists from '../schedule/ScheduleLists.vue';
import SeasonCalendar from '../schedule/SeasonCalendar.vue';
import DayPanel from '../schedule/DayPanel.vue';
import DayCodeEditor from '../schedule/DayCodeEditor.vue';
import { provideSchedule } from '../schedule/useSchedule.ts';

const { ui } = useApp();
const { season, resolution, dayCodes } = provideSchedule();

/** 編集するダイヤコード。一覧で選んだものがあればそれ、なければ選んだ日のもの。 */
const editing = computed(
  () =>
    dayCodes.value.find((d) => d.id === selectedDayCodeId(ui)) ?? resolution.value?.dayCode ?? null
);
</script>

<template>
  <SeasonHeader />
  <main>
    <div id="planner-content">
      <slot name="notices" />
      <template v-if="season">
      <ScheduleLists />
      <SeasonCalendar />
      <DayPanel />
      <DayCodeEditor v-if="editing" :key="editing.id" :day-code="editing" />
      </template>
    </div>
  </main>
</template>
