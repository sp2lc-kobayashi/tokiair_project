<!--
  エラーの一覧。シーズン内のカレンダーに出ている課題を、同じ内容ごとにまとめて、該当する日を並べる。
  (同じダイヤコードの日は同じ課題が出るので、日ごとに並べると長くなりすぎる。)
-->
<script setup lang="ts">
import { selectDate, useApp } from '../../app/appContext.ts';
import { formatDay, useSchedule } from './useSchedule.ts';
import type { IssueGroup } from './useSchedule.ts';

const { ui } = useApp();
const { issueGroups } = useSchedule();

const SHOWN_DATES = 4;
const isHighlighted = (g: IssueGroup) => ui.highlight?.kind === 'issue' && ui.highlight.key === g.key;

function view(group: IssueGroup) {
  if (isHighlighted(group)) {
    ui.highlight = null;
    return;
  }
  selectDate(ui, group.dates[0]);
  ui.highlight = { kind: 'issue', key: group.key };
}
</script>

<template>
  <table class="error-table">
    <thead>
      <tr>
        <th>区分</th>
        <th>内容</th>
        <th>該当日</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="group in issueGroups" :key="group.key" :class="{ 'row-highlighted': isHighlighted(group) }">
        <td>
          <span class="issue-severity" :class="group.severity === 'error' ? 'is-warning' : 'is-caution'">{{ group.severity === 'error' ? 'Warning' : 'Caution' }}</span>
        </td>
        <td class="error-message">{{ group.message }}</td>
        <td class="error-dates">
          <span v-for="date in group.dates.slice(0, SHOWN_DATES)" :key="date" class="tag">{{ formatDay(date) }}</span>
          <span v-if="group.dates.length > SHOWN_DATES" class="muted">ほか{{ group.dates.length - SHOWN_DATES }}日（計{{ group.dates.length }}日）</span>
        </td>
        <td><button @click="view(group)">カレンダーを見る</button></td>
      </tr>
      <tr v-if="!issueGroups.length">
        <td colspan="4" class="muted">このシーズンにエラーはありません。</td>
      </tr>
    </tbody>
  </table>
  <p class="muted">Warning は運航できない・規則違反、Caution は注意です。同じ内容は1行にまとめています。</p>
</template>
