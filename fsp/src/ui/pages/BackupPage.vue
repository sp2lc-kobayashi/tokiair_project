<!--
  バックアップ画面。全データを JSON ファイルとしてダウンロードし、そのファイルから復元する。
  復元は全データの置き換えだが、取り消し(Ctrl+Z)で直前の状態に戻せる。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApp } from '../../app/appContext.ts';
import { backupFileName, createBackup, parseBackup, summarize } from '../../domain/backup.ts';
import type { BackupSummary } from '../../domain/backup.ts';
import { replaceAllData } from '../../domain/operations.ts';
import type { ScheduleData } from '../../domain/types.ts';

const { store, ui, notify } = useApp();
const fileInput = ref<HTMLInputElement>();
const error = ref('');
/** 読み込んで検証が済み、復元の確認待ちのバックアップ。 */
const pending = ref<{ fileName: string; data: ScheduleData; summary: BackupSummary } | null>(null);

const current = computed(() => {
  void store.version.value;
  return summarize(store.raw());
});

function download() {
  const blob = new Blob([JSON.stringify(createBackup(store.raw()), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = backupFileName();
  link.click();
  URL.revokeObjectURL(url);
  notify('バックアップをダウンロードしました。');
}

async function choose(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  error.value = '';
  pending.value = null;
  if (!file) return;
  try {
    const { data, createdAt } = parseBackup(await file.text());
    pending.value = { fileName: file.name, data, summary: summarize(data, createdAt) };
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function restore() {
  const target = pending.value;
  if (!target) return;
  store.mutate((d) => replaceAllData(d, target.data));
  await store.flush();
  // 復元後のデータに無い選択を外し、最新のシーズンを開く。
  const season = target.data.seasons.find((s) => s.key === ui.seasonKey) ?? target.data.seasons.at(-1);
  ui.seasonKey = season?.key ?? '';
  ui.date = season && ui.date >= season.start && ui.date <= season.end ? ui.date : (season?.start ?? '');
  ui.highlight = null;
  ui.selectedFlightId = '';
  pending.value = null;
  notify('バックアップから復元しました。元に戻すには Ctrl+Z を押してください。');
}

const formatTime = (iso: string) => (iso ? new Date(iso).toLocaleString('ja-JP') : '不明');
</script>

<template>
  <header class="editing-header">
    <div><span class="planner-page-label">バックアップ</span></div>
  </header>
  <main>
    <section class="panel">
      <div class="panel-title"><h2>バックアップのダウンロード</h2></div>
      <p>空港・機材・便・ダイヤコード・週ダイヤ・カレンダー・イベント・共有した版の全てを、1つのJSONファイルに保存します。</p>
      <ul class="backup-counts">
        <li v-for="item in current.counts" :key="item.label">{{ item.label }} {{ item.count.toLocaleString('ja-JP') }}</li>
      </ul>
      <div class="actions"><button class="primary" @click="download">バックアップをダウンロード</button></div>
    </section>

    <section class="panel">
      <div class="panel-title"><h2>バックアップから復元</h2></div>
      <p>ダウンロードしたJSONファイルを選びます。<strong>現在のデータは全て、ファイルの内容に置き換わります。</strong>復元の直後なら、Ctrl+Z で元に戻せます。</p>
      <div class="actions">
        <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="choose" />
        <button @click="fileInput?.click()">バックアップファイルを選ぶ…</button>
      </div>
      <p v-if="error" class="notice" role="alert">{{ error }}</p>
      <div v-if="pending" class="backup-confirm">
        <p>
          <strong>{{ pending.fileName }}</strong>（作成: {{ formatTime(pending.summary.createdAt) }}）を復元します。
        </p>
        <table class="backup-compare">
          <thead><tr><th></th><th>現在</th><th>ファイル</th></tr></thead>
          <tbody>
            <tr v-for="(item, i) in pending.summary.counts" :key="item.label">
              <td>{{ item.label }}</td>
              <td>{{ current.counts[i].count.toLocaleString('ja-JP') }}</td>
              <td>{{ item.count.toLocaleString('ja-JP') }}</td>
            </tr>
          </tbody>
        </table>
        <div class="actions">
          <button class="primary" @click="restore">この内容で復元する</button>
          <button @click="pending = null">キャンセル</button>
        </div>
      </div>
    </section>
  </main>
</template>
