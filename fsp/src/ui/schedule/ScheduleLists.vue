<!--
  一覧(ダイヤコード・週ダイヤ・イベント・チャーター)。項目を選ぶと、カレンダーの該当日を強調する。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApp } from '../../app/appContext.ts';
import DayCodeList from './DayCodeList.vue';
import WeekRuleList from './WeekRuleList.vue';
import EventList from './EventList.vue';
import CharterList from './CharterList.vue';
import ErrorList from './ErrorList.vue';
import { useSchedule } from './useSchedule.ts';

const { ui } = useApp();
type Tab = 'dayCodes' | 'weekRules' | 'events' | 'charters' | 'errors';
const { issueGroups } = useSchedule();
const tab = ref<Tab>('dayCodes');
const tabs = computed<Array<{ id: Tab; label: string }>>(() => [
  { id: 'dayCodes', label: 'ダイヤコード' },
  { id: 'weekRules', label: '週ダイヤ' },
  { id: 'events', label: 'イベント' },
  { id: 'charters', label: 'チャーター' },
  { id: 'errors', label: issueGroups.value.length ? `エラー ${issueGroups.value.length}` : 'エラー' },
]);

function select(next: Tab) {
  tab.value = next;
  ui.highlight = next === 'charters' ? { kind: 'charter' } : null;
}
</script>

<template>
  <section class="panel schedule-lists">
    <div id="schedule-tab-strip" class="schedule-tab-strip" role="tablist" aria-label="一覧">
      <button
        v-for="t in tabs"
        :id="`tab-${t.id}`"
        :key="t.id"
        role="tab"
        :aria-selected="tab === t.id"
        aria-controls="schedule-tab-panel"
        :class="{ 'tab-selected': tab === t.id, 'tab-has-issues': t.id === 'errors' && issueGroups.length }"
        @click="select(t.id)"
      >
        {{ t.label }}
      </button>
      <span class="muted tab-note">選ぶと、カレンダーの該当日を強調します。</span>
    </div>
    <div id="schedule-tab-panel" class="schedule-tab-body" role="tabpanel" :aria-labelledby="`tab-${tab}`">
      <DayCodeList v-if="tab === 'dayCodes'" />
      <WeekRuleList v-else-if="tab === 'weekRules'" />
      <EventList v-else-if="tab === 'events'" />
      <CharterList v-else-if="tab === 'charters'" />
      <ErrorList v-else />
    </div>
  </section>
</template>
