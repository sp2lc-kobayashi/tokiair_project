<!--
  まだ新しい画面へ移行していないページ。旧画面で使えることを案内する。
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { PageId } from '../../app/appContext.ts';

const props = defineProps<{ page: PageId }>();

const content: Record<Exclude<PageId, 'schedule' | 'backup' | 'settings' | 'review' | 'versions' | 'help'>, { title: string; features: string[] }> = {
  aog: {
    title: 'AOG',
    features: ['原因の記録', '復旧案の作成・比較・採用', '典型的な代替案の探索', 'フライトオーダー', 'AOGのExcel出力'],
  },
};

const page = computed(() => content[props.page as Exclude<PageId, 'schedule' | 'backup' | 'settings' | 'review' | 'versions' | 'help'>]);
</script>

<template>
  <header class="editing-header">
    <div>
      <span class="planner-page-label">{{ page.title }}</span>
    </div>
  </header>
  <main>
    <section class="panel">
      <h2>{{ page.title }}</h2>
      <p>この画面は、新しい形式へ移行中です。移行が終わるまでは、旧画面で使えます。</p>
      <ul>
        <li v-for="feature in page.features" :key="feature">{{ feature }}</li>
      </ul>
      <p><a href="?legacy">旧画面を開く</a></p>
      <p class="muted">旧画面は、変換前の旧データを使います。新しい画面での変更は、旧画面には反映されません。</p>
    </section>
  </main>
</template>
