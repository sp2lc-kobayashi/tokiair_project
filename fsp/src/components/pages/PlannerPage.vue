<!--
  定期便の編集ページ。ページを構成する各パネルを、元の並び順で配置する。
-->
<script setup lang="ts">
import PeriodPanel from './planner/PeriodPanel.vue';
import DataToolbar from './planner/DataToolbar.vue';
import StatsSummary from './planner/StatsSummary.vue';
import TimelinePanel from './planner/TimelinePanel.vue';
import FlightListPanel from './planner/FlightListPanel.vue';
import PlannerFooter from './planner/PlannerFooter.vue';
</script>

<template>
  <div id="planner-content">
    <PeriodPanel />
    <DataToolbar />
    <StatsSummary />
    <TimelinePanel />
    <FlightListPanel />
    <PlannerFooter />
  </div>
</template>
