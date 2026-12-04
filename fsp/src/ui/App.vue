<!--
  アプリの枠。見た目は旧画面と同じ構成(#plan-sidebar・header・main)で、旧画面のスタイルがそのまま効く。
  サイドバーは画面遷移だけを持つ。各ページは header と main を自分で描画する。
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useApp } from '../app/appContext.ts';
import type { PageId } from '../app/appContext.ts';
import type { MigrationReport } from '../migration/migrateLegacy.ts';
import brandLogo from '../assets/brand-logo.png';
import SchedulePage from './pages/SchedulePage.vue';
import SettingsPage from './pages/SettingsPage.vue';
import BackupPage from './pages/BackupPage.vue';
import PendingPage from './pages/PendingPage.vue';
import VersionsPage from './pages/VersionsPage.vue';
import ReviewPage from './pages/ReviewPage.vue';
import HelpPage from './pages/HelpPage.vue';

const props = defineProps<{ migration: MigrationReport | null }>();
const { ui, store, toastMessage } = useApp();

const pages: Array<{ id: PageId; label: string; description: string }> = [
  { id: 'schedule', label: 'ダイヤ作成', description: 'ダイヤコード・カレンダー・便の編集' },
  { id: 'aog', label: 'AOG', description: '当日の緊急対応' },
  { id: 'versions', label: '版管理', description: '版の作成・一覧・差分' },
  { id: 'review', label: '確認・出力', description: '統合スケジュール・各種データ・届出・Excel' },
  { id: 'settings', label: '設定', description: '空港・便名・機材・座席数' },
  { id: 'help', label: '使い方', description: '手順と便利な操作' },
  { id: 'backup', label: 'バックアップ', description: 'ダウンロードと復元' },
];

const showMigration = ref(!!props.migration?.foundLegacyData);

/** Ctrl+Z で取り消し、Ctrl+Y(Ctrl+Shift+Z)でやり直し。入力欄の中では、入力欄の取り消しを優先する。 */
function onKeydown(event: KeyboardEvent) {
  if (!(event.ctrlKey || event.metaKey)) return;
  if ((event.target as HTMLElement).closest('input, select, textarea')) return;
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) store.undo();
  else if (key === 'y' || (key === 'z' && event.shiftKey)) store.redo();
  else return;
  event.preventDefault();
}
onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <nav id="plan-sidebar" aria-label="画面">
    <div class="sidebar-brand">
      <img class="brand-logo" :src="brandLogo" alt="TOKI AIR" />
      <span class="brand-caption app-wordmark"><span>FLIGHT SCHEDULE</span> <strong>PLANNER</strong></span>
    </div>
    <div class="sidebar-nav">
      <button
        v-for="page in pages"
        :key="page.id"
        class="nav-item"
        :class="{ current: ui.page === page.id }"
        :aria-current="ui.page === page.id ? 'page' : undefined"
        @click="ui.page = page.id"
      >
        <span class="nav-label">{{ page.label }}</span>
        <span class="nav-description">{{ page.description }}</span>
      </button>
    </div>
    <p class="note" role="status">
      {{ store.saveState.value === 'saved' ? '保存済み' : store.saveState.value === 'pending' ? '保存中…' : '保存できません' }}
      ／ <a href="?legacy">旧画面を開く</a>
    </p>
  </nav>

  <SchedulePage v-if="ui.page === 'schedule'">
    <template #notices>
      <div v-if="store.saveState.value === 'error'" class="notice" role="alert">
        保存できませんでした：{{ store.saveError.value }}
      </div>
      <section v-if="showMigration && migration" class="panel migration-report" aria-label="旧データの変換結果">
        <div class="panel-title"><h2>旧データの変換</h2></div>
        <p>旧データを新しい形式へ変換しました。旧データ(旧画面)はそのまま残っています。</p>
        <ul v-if="migration.warnings.length">
          <li v-for="(warning, index) in migration.warnings" :key="index">{{ warning }}</li>
        </ul>
        <div class="actions"><button @click="showMigration = false">閉じる</button></div>
      </section>
    </template>
  </SchedulePage>
  <SettingsPage v-else-if="ui.page === 'settings'" />
  <BackupPage v-else-if="ui.page === 'backup'" />
  <HelpPage v-else-if="ui.page === 'help'" />
  <ReviewPage v-else-if="ui.page === 'review'" />
  <VersionsPage v-else-if="ui.page === 'versions'" />
  <PendingPage v-else :page="ui.page" />

  <div v-if="toastMessage" id="toast" role="status" style="display: block">{{ toastMessage }}</div>
</template>
