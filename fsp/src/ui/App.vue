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
import PendingPage from './pages/PendingPage.vue';

const props = defineProps<{ migration: MigrationReport | null }>();
const { ui, store, toastMessage } = useApp();

const groups: Array<{ title: string; kind: string; pages: Array<{ id: PageId; label: string }> }> = [
  {
    title: '作成・編集',
    kind: 'input',
    pages: [
      { id: 'schedule', label: 'ダイヤ作成' },
      { id: 'aog', label: 'AOG' },
      { id: 'settings', label: '設定' },
    ],
  },
  {
    title: '出力・確認',
    kind: 'output',
    pages: [
      { id: 'review', label: '確認' },
      { id: 'export', label: '出力' },
      { id: 'versions', label: '共有した版' },
    ],
  },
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
    <section class="season-picker">
      <div class="sidebar-planning-menu">
        <section
          v-for="group in groups"
          :key="group.kind"
          :class="['sidebar-action-group', `sidebar-action-${group.kind}`]"
          :aria-label="group.title"
        >
          <h3>{{ group.title }}</h3>
          <div class="sidebar-action-buttons">
            <button
              v-for="page in group.pages"
              :key="page.id"
              class="season-create"
              :class="{ primary: ui.page === page.id }"
              :aria-current="ui.page === page.id ? 'page' : undefined"
              @click="ui.page = page.id"
            >
              {{ page.label }}
            </button>
          </div>
        </section>
      </div>
    </section>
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
  <PendingPage v-else :page="ui.page" />

  <div v-if="toastMessage" id="toast" role="status" style="display: block">{{ toastMessage }}</div>
</template>
