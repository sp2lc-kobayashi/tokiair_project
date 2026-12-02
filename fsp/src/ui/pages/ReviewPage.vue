<!--
  確認・出力画面。ヘッダーの「確認・出力 ＞ 項目名」から項目を切り替える。
  表で見せる項目は registry.ts の build が作る ReportTable を ReportTables で描き、Excel出力も同じ表を使う。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import { reviewPages } from '../review/registry.ts';
import type { ReviewPageDef } from '../review/registry.ts';
import ReportTables from '../review/ReportTables.vue';
import IntegratedPanel from '../review/IntegratedPanel.vue';
import RoutePanel from '../review/RoutePanel.vue';
import NoticePanel from '../review/NoticePanel.vue';
import ExcelPanel from '../review/ExcelPanel.vue';

const { ui, store } = useApp();

const current = computed<ReviewPageDef>(() => reviewPages.find((p) => p.id === ui.reviewPage) ?? reviewPages[0]);

// 表示期間。空のあいだは、選んでいるシーズン全体。
const seasons = computed(() => [...store.data.seasons].sort((a, b) => a.start.localeCompare(b.start)));
function applySeason(key: string) {
  const season = store.data.seasons.find((s) => s.key === key);
  if (season) {
    ui.reviewFrom = season.start;
    ui.reviewTo = season.end;
  }
}
watch(
  () => ui.seasonKey,
  (key) => {
    if (!ui.reviewFrom || !ui.reviewTo) applySeason(key);
  },
  { immediate: true }
);
const presetKey = computed(
  () => seasons.value.find((s) => s.start === ui.reviewFrom && s.end === ui.reviewTo)?.key ?? 'custom'
);
const range = computed<DateRange>(() => ({ from: ui.reviewFrom, to: ui.reviewTo }));
const rangeError = computed(() =>
  !range.value.from || !range.value.to
    ? '表示期間を指定してください。'
    : range.value.from > range.value.to
      ? '開始日は終了日以前にしてください。'
      : ''
);

const tables = computed(() => {
  const page = current.value;
  if (!page.build || rangeError.value) return [];
  void store.version.value; // データが変わったときだけ再計算する
  return page.build(store.raw(), range.value);
});

// ヘッダーの項目メニュー。
const menuOpen = ref(false);
const menuRoot = ref<HTMLElement | null>(null);
function choose(page: ReviewPageDef) {
  ui.reviewPage = page.id;
  menuOpen.value = false;
}
function onDocumentClick(event: MouseEvent) {
  if (menuOpen.value && !menuRoot.value?.contains(event.target as Node)) menuOpen.value = false;
}
onMounted(() => document.addEventListener('click', onDocumentClick));
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick));
</script>

<template>
  <header class="editing-header review-header">
    <div>
      <span class="planner-page-label">確認・出力</span>
      <span class="review-crumb-separator" aria-hidden="true">＞</span>
      <div ref="menuRoot" class="review-menu">
        <button
          id="review-menu-button"
          class="review-menu-button"
          aria-haspopup="true"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          {{ current.label }} <span aria-hidden="true">▾</span>
        </button>
        <ul v-if="menuOpen" id="review-menu-list" class="review-menu-list" role="menu" aria-label="確認・出力の項目">
          <li v-for="page in reviewPages" :key="page.id" role="none">
            <button
              role="menuitem"
              :class="{ current: page.id === current.id }"
              :aria-current="page.id === current.id ? 'page' : undefined"
              @click="choose(page)"
            >
              <span class="review-menu-label">{{ page.label }}</span>
              <small>{{ page.description }}</small>
            </button>
          </li>
        </ul>
      </div>
      <div v-if="!current.noRange" class="review-range" role="group" aria-label="表示期間">
        <label>
          <span>シーズン</span>
          <select :value="presetKey" aria-label="表示期間のシーズン" @change="applySeason(($event.target as HTMLSelectElement).value)">
            <option v-if="presetKey === 'custom'" value="custom">日付で指定中</option>
            <option v-for="s in seasons" :key="s.key" :value="s.key">{{ s.key }}</option>
          </select>
        </label>
        <label><span>開始日</span><input v-model="ui.reviewFrom" type="date" /></label>
        <span class="review-range-separator" aria-hidden="true">〜</span>
        <label><span>終了日</span><input v-model="ui.reviewTo" type="date" /></label>
      </div>
    </div>
  </header>
  <main>
    <div id="planner-content">
      <p v-if="rangeError && !current.noRange" class="notice" role="alert">{{ rangeError }}</p>
      <section v-if="current.pending" class="panel review-pending">
        <div class="panel-title"><h2>{{ current.label }}</h2></div>
        <p>{{ current.pending }}</p>
      </section>
      <IntegratedPanel v-else-if="current.id === 'integrated'" :range="range" />
      <RoutePanel v-else-if="current.id === 'route'" :range="range" />
      <NoticePanel v-else-if="current.id === 'notice'" :range="range" />
      <ExcelPanel v-else-if="current.id === 'excel'" :range="range" :range-error="rangeError" />
      <ReportTables v-else :tables="tables" />
    </div>
  </main>
</template>
