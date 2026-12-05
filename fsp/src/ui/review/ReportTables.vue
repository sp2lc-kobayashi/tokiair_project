<!--
  ReportTable の配列を表として描く。行が多いときは、画面では先頭だけを描く(Excelには全行が入る)。
-->
<script setup lang="ts">
import type { ReportTable } from '../../domain/reports/common.ts';

defineProps<{ tables: ReportTable[] }>();
const PREVIEW_ROWS = 1000;
</script>

<template>
  <section v-for="(table, index) in tables" :key="index" class="panel report-table">
    <div class="panel-title">
      <h2>{{ table.title }}</h2>
      <span class="muted">{{ table.rows.length.toLocaleString('ja-JP') }}行</span>
    </div>
    <p v-if="table.note" class="muted">{{ table.note }}</p>
    <p v-if="!table.rows.length" class="muted">この期間に該当するデータはありません。</p>
    <div v-else class="scroll">
      <table>
        <thead>
          <tr>
            <th v-for="(column, c) in table.columns" :key="c" scope="col" :class="column.align && `align-${column.align}`">
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in table.rows.slice(0, PREVIEW_ROWS)" :key="r">
            <td v-for="(cell, c) in row" :key="c" :class="table.columns[c]?.align && `align-${table.columns[c].align}`">
              {{ cell }}
            </td>
          </tr>
        </tbody>
        <tfoot v-if="table.foot?.length">
          <tr v-for="(row, r) in table.foot" :key="r">
            <th v-for="(cell, c) in row" :key="c" :class="table.columns[c]?.align && `align-${table.columns[c].align}`">
              {{ cell }}
            </th>
          </tr>
        </tfoot>
      </table>
    </div>
    <p v-if="table.rows.length > PREVIEW_ROWS" class="muted">
      画面には先頭の{{ PREVIEW_ROWS.toLocaleString('ja-JP') }}行だけを表示しています。全行はExcel出力に入ります。
    </p>
  </section>
</template>
