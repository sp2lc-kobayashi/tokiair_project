<!--
  アプリの最上位コンポーネント。
  元のHTMLの<body>直下にあった要素を、元と同じ順序で並べる。
  画面の動的な描画はlegacyスクリプトが行うため、ここは静的なマークアップのみを持つ。
-->
<script setup lang="ts">
import AppSidebar from './components/layout/AppSidebar.vue';
import AppHeader from './components/layout/AppHeader.vue';
import AppMain from './components/layout/AppMain.vue';
import CharterDialog from './components/dialogs/CharterDialog.vue';
import EventContextMenu from './components/overlays/EventContextMenu.vue';
import RenamePlanDialog from './components/dialogs/RenamePlanDialog.vue';
import DatePickerDialog from './components/dialogs/DatePickerDialog.vue';
import EventsDialog from './components/dialogs/EventsDialog.vue';
import CreatePlanDialog from './components/dialogs/CreatePlanDialog.vue';
import BarColorPalette from './components/overlays/BarColorPalette.vue';
import BarSelectionBox from './components/overlays/BarSelectionBox.vue';
import BarContextMenu from './components/overlays/BarContextMenu.vue';
import PlanContextMenu from './components/overlays/PlanContextMenu.vue';
import ToastMessage from './components/overlays/ToastMessage.vue';
</script>

<template>
  <AppSidebar />
  <AppHeader />
  <AppMain />
  <CharterDialog />
  <EventContextMenu />
  <RenamePlanDialog />
  <DatePickerDialog />
  <EventsDialog />
  <CreatePlanDialog />
  <BarColorPalette />
  <BarSelectionBox />
  <BarContextMenu />
  <PlanContextMenu />
  <ToastMessage />
</template>
