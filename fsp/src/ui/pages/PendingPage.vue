<!--
  まだ新しい画面へ移行していないページ。旧画面で使えることを案内する。
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { PageId } from '../../app/appContext.ts';

const props = defineProps<{ page: PageId }>();

const content: Record<Exclude<PageId, 'schedule' | 'backup'>, { title: string; features: string[] }> = {
  aog: {
    title: 'AOG',
    features: ['原因の記録', '復旧案の作成・比較・採用', '典型的な代替案の探索', 'フライトオーダー', 'AOGのExcel出力'],
  },
  review: {
    title: '確認',
    features: ['統合スケジュール', '便数データ', '空港別データ', '機材別データ', '路線別時刻表', 'ダイヤ一覧', '乗員セット'],
  },
  export: {
    title: '出力',
    features: ['全ダイヤコードのExcel', 'データページのExcel', '統合スケジュールのExcel', '路線のExcel', 'SSIM'],
  },
  versions: {
    title: '共有した版',
    features: ['版の作成', '版の一覧', '版どうしの差分', '最後に共有した版以降の変更の表示'],
  },
  settings: {
    title: '設定',
    features: ['空港マスタ・運用制約', '機材(就航開始日・座席数)', '便名の既定値', '新規便の空港候補', '表示言語'],
  },
};

const page = computed(() => content[props.page as Exclude<PageId, 'schedule' | 'backup'>]);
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
