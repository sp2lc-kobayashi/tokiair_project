<!--
  メイン領域。定期便の編集・設定・統合スケジュールの各ページを格納する。
  表示するページの切り替えはスクリプトが行う。
-->
<script setup lang="ts">
import PlannerPage from '../pages/PlannerPage.vue';
import SettingsPage from '../pages/SettingsPage.vue';
import IntegratedPage from '../pages/IntegratedPage.vue';
</script>

<template>
  <main>
    <PlannerPage />
    <SettingsPage />
    <IntegratedPage />
  </main>
</template>
