<!--
  Excel出力。確認画面の全ての表を、1つのブック(1表1シート)にしてダウンロードする。プレビューは持たない。
-->
<script setup lang="ts">
import { ref } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import { buildXlsx, tablesToSheets } from '../../export/xlsx.ts';
import { excelReports } from './registry.ts';

const props = defineProps<{ range: DateRange; rangeError: string }>();
const { store, notify } = useApp();
const busy = ref(false);

async function download() {
  busy.value = true;
  try {
    await new Promise((resolve) => setTimeout(resolve, 0)); // 「作成中」の表示を先に描く
    const data = store.raw();
    const sheets = excelReports.flatMap((page) =>
      tablesToSheets(page.build!(data, props.range)).map((sheet) => ({
        ...sheet,
        name: page.id === 'route' ? `路線 ${sheet.name}` : sheet.name,
      }))
    );
    const blob = new Blob([buildXlsx(sheets) as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `ダイヤ確認_${props.range.from}_${props.range.to}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    notify('Excelに出力しました。');
  } catch (error) {
    notify(`Excel出力に失敗しました:${(error as Error).message}`);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="panel">
    <div class="panel-title"><h2>Excel出力</h2></div>
    <p>表示期間 {{ range.from }} 〜 {{ range.to }} の、次の項目を1つのブックに出力します。</p>
    <ul>
      <li v-for="page in excelReports" :key="page.id">{{ page.label }}</li>
    </ul>
    <p class="muted">【拡張点】出力項目は registry.ts の build を持つ項目です。項目を足すと、ここにも出力されます。</p>
    <div class="actions">
      <button class="primary" :disabled="busy || !!rangeError" @click="download">
        {{ busy ? '作成中…' : 'Excelをダウンロード' }}
      </button>
    </div>
  </section>
</template>
