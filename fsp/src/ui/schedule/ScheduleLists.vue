<!--
  一覧(ダイヤコード・週ダイヤ・イベント・チャーター)。項目を選ぶと、カレンダーの該当日を強調する。
-->
<script setup lang="ts">
import { ref } from 'vue';
import { useApp } from '../../app/appContext.ts';
import DayCodeList from './DayCodeList.vue';
import WeekRuleList from './WeekRuleList.vue';
import EventList from './EventList.vue';
import CharterList from './CharterList.vue';

const { ui } = useApp();
type Tab = 'dayCodes' | 'weekRules' | 'events' | 'charters';
const tab = ref<Tab>('dayCodes');
const tabs: Array<{ id: Tab; label: string }> = [
  { id: 'dayCodes', label: 'ダイヤコード' },
  { id: 'weekRules', label: '週ダイヤ' },
  { id: 'events', label: 'イベント' },
  { id: 'charters', label: 'チャーター' },
];

function select(next: Tab) {
  tab.value = next;
  ui.highlight = next === 'charters' ? { kind: 'charter' } : null;
}
</script>

<template>
  <section class="panel schedule-lists">
    <div class="panel-title">
      <div class="actions schedule-list-tabs" role="tablist" aria-label="一覧">
        <button v-for="t in tabs" :key="t.id" role="tab" :aria-selected="tab === t.id" :class="{ 'tab-selected': tab === t.id }" @click="select(t.id)">
          {{ t.label }}
        </button>
      </div>
      <span class="muted">選ぶと、カレンダーの該当日を強調します。</span>
    </div>
    <DayCodeList v-if="tab === 'dayCodes'" />
    <WeekRuleList v-else-if="tab === 'weekRules'" />
    <EventList v-else-if="tab === 'events'" />
    <CharterList v-else />
  </section>
</template>
