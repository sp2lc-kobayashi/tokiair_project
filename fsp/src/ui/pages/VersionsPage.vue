<!--
  版管理。シーズンのダイヤを、ある時点の写し(版)として残す。作成・一覧・詳細・差分・ファイルの書き出しと読み込み・削除と復元。
  版は作成後に編集できない。版を作ることは、共有・提出を意味しない(共有先などはメモに書く)。
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { sourceSpan, dataForSource } from '../../domain/reports/notice.ts';
import type { NoticeSource } from '../../domain/reports/notice.ts';
import type { ScheduleVersion } from '../../domain/types.ts';
import { datesText, diffSchedules } from '../../domain/versionDiff.ts';
import type { ScheduleDiff } from '../../domain/versionDiff.ts';
import {
  NOTE_LIMIT, changedSinceVersion, createVersion, exportVersionFile, importVersionFile, latestVersion, markExported,
  purgeVersionBody, purgeableVersions, removeVersion, restoreVersion, verifyVersion, versionData, versionFileName, versionName,
} from '../../domain/versions.ts';
import { STORAGE_WARN_RATIO, storageUsage } from '../../repository/storageUsage.ts';
import type { StorageUsage } from '../../repository/storageUsage.ts';

const { store, ui, notify, newId } = useApp();
const run = useAction();
const data = store.data;

const seasons = computed(() => [...data.seasons].sort((a, b) => (a.start < b.start ? -1 : 1)));
const name = (v: ScheduleVersion) => versionName(data, v);
const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ja-JP') : '');

// ---- 容量 ----
const usage = ref<StorageUsage>(storageUsage());
async function refreshUsage() {
  await store.flush();
  usage.value = storageUsage();
}
const percent = computed(() => Math.round(usage.value.ratio * 100));
const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(2);
const nearLimit = computed(() => usage.value.ratio >= STORAGE_WARN_RATIO);

function download(text: string, fileName: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

// ---- 作成 ----
const createSeason = ref(seasons.value.at(-1)?.key ?? '');
const note = ref('');
const exportOnCreate = ref(true);
const latest = computed(() => {
  void store.version.value;
  return createSeason.value ? latestVersion(data, createSeason.value) : null;
});
const changedFromLatest = computed(() => {
  void store.version.value;
  return latest.value ? changedSinceVersion(store.raw(), latest.value) : false;
});

function exportFile(v: ScheduleVersion) {
  try {
    download(exportVersionFile(store.raw(), v.id), versionFileName(data, v));
    run((d) => markExported(d, v.id));
  } catch (e) {
    notify((e as Error).message);
  }
}

async function create() {
  const v = run((d) => createVersion(d, createSeason.value, note.value, newId));
  if (!v) return;
  note.value = '';
  selectedId.value = v.id;
  if (exportOnCreate.value) exportFile(v);
  notify(`版「${name(v)}」を作成しました。`);
  await refreshUsage();
}

// ---- 一覧 ----
const seasonFilter = ref('');
const showDeleted = ref(false);
const list = computed(() => {
  void store.version.value;
  return data.versions
    .filter((v) => (!seasonFilter.value || v.seasonKey === seasonFilter.value) && (showDeleted.value || !v.deletedAt))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.number - a.number));
});
const state = (v: ScheduleVersion) => (v.deletedAt ? (v.body ? '削除済み' : '削除済み・中身なし') : v.body ? 'この端末に保持' : '中身なし(ファイルから戻す)');

async function remove(v: ScheduleVersion) {
  if (run.ok((d) => removeVersion(d, v.id))) notify(`「${name(v)}」を削除しました(「削除済みを表示」から復元できます)。`);
}
function restore(v: ScheduleVersion) {
  if (run.ok((d) => restoreVersion(d, v.id))) notify(`「${name(v)}」を復元しました。`);
}
async function purge(v: ScheduleVersion) {
  if (!window.confirm(`「${name(v)}」の中身をこの端末から物理削除します。ファイルから戻せます。よろしいですか。`)) return;
  if (run.ok((d) => purgeVersionBody(d, v.id))) {
    notify('中身を物理削除しました。');
    await refreshUsage();
  }
}
async function purgeAll() {
  const targets = purgeableVersions(store.raw());
  if (!targets.length || !window.confirm(`削除済みで書き出し済みの ${targets.length} 件の中身を物理削除します。ファイルから戻せます。よろしいですか。`)) return;
  if (run.ok((d) => purgeableVersions(d).forEach((v) => purgeVersionBody(d, v.id)))) {
    notify('中身を物理削除しました。');
    await refreshUsage();
  }
}

// ---- ファイルの読み込み ----
const fileInput = ref<HTMLInputElement>();
async function onFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const text = await file.text();
  const result = run((d) => importVersionFile(d, text));
  if (!result) return;
  notify(
    result.action === 'restored'
      ? `「${name(result.version)}」の中身をファイルから戻しました。`
      : `版「${name(result.version)}」をファイルから追加しました。`
  );
  selectedId.value = result.version.id;
  await refreshUsage();
}

// ---- 詳細 ----
const selectedId = ref('');
const selected = computed(() => data.versions.find((v) => v.id === selectedId.value) ?? null);
const detail = computed(() => {
  void store.version.value;
  const v = selected.value;
  if (!v?.body) return null;
  const view = versionData(store.raw(), v);
  const route = (f: { from: string; to: string }) => `${view.airports.find((a) => a.code === f.from)?.name ?? f.from}→${view.airports.find((a) => a.code === f.to)?.name ?? f.to}`;
  return {
    intact: verifyVersion(store.raw(), v),
    season: view.seasons[0],
    codes: view.dayCodes.map((c) => ({
      code: c.code,
      flights: c.flightIds
        .map((id) => view.flights.find((f) => f.id === id))
        .filter((f) => !!f)
        .sort((a, b) => (a.dep < b.dep ? -1 : 1))
        .map((f) => `${f.flightNumber} ${route(f)} ${f.dep}-${f.arr}${f.kind === 'charter' ? '(チャーター)' : ''}`),
    })),
    rules: view.weekRules.length,
    calendar: view.calendar.length,
    aircraft: view.aircraft.map((a) => `${a.registration}(${a.type})`).join('、') || 'なし',
  };
});

// ---- 差分 ----
const sourceOptions = computed(() => ({
  versions: data.versions.filter((v) => !v.deletedAt && v.body),
}));
const parse = (value: string): NoticeSource =>
  value.startsWith('version:') ? { kind: 'version', id: value.slice(8) } : { kind: 'season', key: value.slice(7) };
const leftSource = ref('');
const rightSource = ref('');
const diff = ref<ScheduleDiff | null>(null);
const diffError = ref('');

function runDiff() {
  diff.value = null;
  diffError.value = '';
  if (!leftSource.value || !rightSource.value) {
    diffError.value = '比べる2つを選んでください。';
    return;
  }
  try {
    const raw = store.raw();
    const l = parse(leftSource.value);
    const r = parse(rightSource.value);
    const ls = sourceSpan(raw, l);
    const rs = sourceSpan(raw, r);
    diff.value = diffSchedules(dataForSource(raw, l), dataForSource(raw, r), ls.from < rs.from ? ls.from : rs.from, ls.to > rs.to ? ls.to : rs.to);
  } catch (e) {
    diffError.value = (e as Error).message;
  }
}
/** 最後の版と、作成中のシーズンを比べる。 */
function diffSinceLatest(seasonKey: string) {
  const v = latestVersion(store.raw(), seasonKey);
  if (!v?.body) {
    diffError.value = 'このシーズンには、比べられる版がありません。';
    return;
  }
  leftSource.value = `version:${v.id}`;
  rightSource.value = `season:${seasonKey}`;
  runDiff();
}
const diffTitle = computed(() => {
  const label = (value: string) => {
    if (!value) return '';
    const s = parse(value);
    return s.kind === 'season' ? `${s.key}(作成中)` : (data.versions.find((v) => v.id === s.id) ? name(data.versions.find((v) => v.id === s.id)!) : '');
  };
  return `${label(leftSource.value)} → ${label(rightSource.value)}`;
});

onMounted(() => {
  if (ui.versionDiffSeason) {
    createSeason.value = ui.versionDiffSeason;
    diffSinceLatest(ui.versionDiffSeason);
    ui.versionDiffSeason = '';
  } else {
    const v = createSeason.value ? latestVersion(data, createSeason.value) : null;
    if (v?.body) {
      leftSource.value = `version:${v.id}`;
      rightSource.value = `season:${createSeason.value}`;
    }
  }
});
</script>

<template>
  <header class="editing-header">
    <div><span class="planner-page-label">版管理</span></div>
  </header>
  <main>
    <section class="panel">
      <div class="panel-title"><h2>版の作成</h2></div>
      <p class="muted">選んだシーズンの、いまのダイヤ(便・ダイヤコード・週ダイヤ・カレンダー)を写しとして保存します。作成した版は編集できません。版を作ることは、共有・提出を意味しません。</p>
      <div class="ntc-fields">
        <label>
          シーズン
          <select v-model="createSeason">
            <option v-for="s in seasons" :key="s.key" :value="s.key">{{ s.key }}</option>
          </select>
        </label>
        <label class="wide">メモ(共有先・変更点など。作成後は変更できません)<textarea v-model="note" rows="2" :maxlength="NOTE_LIMIT" /></label>
      </div>
      <p v-if="createSeason" class="muted" role="status">
        <template v-if="!latest">このシーズンには、まだ版がありません。</template>
        <template v-else-if="changedFromLatest">
          最後の版({{ name(latest) }})から、変更があります。
          <button @click="diffSinceLatest(createSeason)">変更を見る</button>
        </template>
        <template v-else>最後の版({{ name(latest) }})から、変更はありません。</template>
      </p>
      <div class="actions">
        <label><input v-model="exportOnCreate" type="checkbox" /> 作成と同時にファイルを書き出す</label>
        <button class="primary" :disabled="!createSeason" @click="create">版を作成</button>
      </div>
    </section>

    <section class="panel report-table">
      <div class="panel-title">
        <h2>版の一覧</h2>
        <span class="actions">
          <label>
            シーズン
            <select v-model="seasonFilter">
              <option value="">すべて</option>
              <option v-for="s in seasons" :key="s.key" :value="s.key">{{ s.key }}</option>
            </select>
          </label>
          <label><input v-model="showDeleted" type="checkbox" /> 削除済みを表示</label>
          <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFile" />
          <button @click="fileInput?.click()">ファイルから読み込む…</button>
        </span>
      </div>
      <p v-if="!list.length" class="muted">版はありません。</p>
      <div v-else class="scroll">
        <table>
          <thead>
            <tr><th>版</th><th>メモ</th><th>便数</th><th>状態</th><th>ファイル書き出し</th><th></th></tr>
          </thead>
          <tbody>
            <tr v-for="v in list" :key="v.id" :class="{ 'clickable-row': true, 'is-selected': v.id === selectedId }" @click="selectedId = v.id">
              <td><strong>{{ name(v) }}</strong><br /><small class="muted">v{{ v.number }}・{{ dateTime(v.createdAt) }}</small></td>
              <td>{{ v.note }}</td>
              <td>{{ v.flightCount }}</td>
              <td>{{ state(v) }}</td>
              <td>{{ dateTime(v.exportedAt) || '未' }}</td>
              <td class="actions" @click.stop>
                <button :disabled="!v.body" @click="exportFile(v)">ファイルに書き出す</button>
                <button v-if="!v.deletedAt" @click="remove(v)">削除</button>
                <template v-else>
                  <button @click="restore(v)">復元</button>
                  <button v-if="v.body" :disabled="!v.exportedAt" :title="v.exportedAt ? '' : '先にファイルに書き出してください'" @click="purge(v)">中身を物理削除</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="storage-usage" :class="{ 'is-near-limit': nearLimit }">
        <p>
          ブラウザーの保存容量: 約 {{ mb(usage.usedBytes) }}MB / {{ mb(usage.limitBytes) }}MB({{ percent }}%・概算)
        </p>
        <p v-if="nearLimit" class="notice" role="alert">
          容量が足りなくなってきました。版を削除し、ファイルに書き出したうえで、中身を物理削除すると容量が空きます(版の記録は残り、ファイルから戻せます)。
          <button v-if="purgeableVersions(store.raw()).length" @click="purgeAll">削除済みの版の中身をまとめて物理削除</button>
        </p>
      </div>
    </section>

    <section v-if="selected" class="panel report-table">
      <div class="panel-title">
        <h2>版の内容: {{ name(selected) }}</h2>
        <span class="muted">編集できません</span>
      </div>
      <p v-if="selected.note">メモ: {{ selected.note }}</p>
      <p v-if="!detail" class="muted">この版は、この端末に中身がありません。「ファイルから読み込む…」で戻せます。</p>
      <template v-else>
        <p>
          期間 {{ detail.season.start }} 〜 {{ detail.season.end }}　／　ダイヤコード {{ detail.codes.length }}　／　週ダイヤ {{ detail.rules }}　／　カレンダー指定 {{ detail.calendar }}　／　機材 {{ detail.aircraft }}
        </p>
        <p v-if="!detail.intact" class="notice" role="alert">この版の中身が、作成時と一致しません。データが壊れている可能性があります。</p>
        <div class="scroll">
          <table>
            <thead><tr><th>ダイヤコード</th><th>便</th></tr></thead>
            <tbody>
              <tr v-for="c in detail.codes" :key="c.code">
                <td>{{ c.code }}</td>
                <td>{{ c.flights.join('\n') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </section>

    <section class="panel report-table">
      <div class="panel-title"><h2>差分</h2></div>
      <div class="ntc-compare">
        <label>
          比べる元
          <select v-model="leftSource">
            <option value="" disabled>選んでください</option>
            <optgroup v-if="sourceOptions.versions.length" label="版">
              <option v-for="v in sourceOptions.versions" :key="v.id" :value="`version:${v.id}`">{{ name(v) }}</option>
            </optgroup>
            <optgroup label="作成中のシーズン">
              <option v-for="s in seasons" :key="s.key" :value="`season:${s.key}`">{{ s.key }}(作成中)</option>
            </optgroup>
          </select>
        </label>
        <label>
          比べる先
          <select v-model="rightSource">
            <option value="" disabled>選んでください</option>
            <optgroup v-if="sourceOptions.versions.length" label="版">
              <option v-for="v in sourceOptions.versions" :key="v.id" :value="`version:${v.id}`">{{ name(v) }}</option>
            </optgroup>
            <optgroup label="作成中のシーズン">
              <option v-for="s in seasons" :key="s.key" :value="`season:${s.key}`">{{ s.key }}(作成中)</option>
            </optgroup>
          </select>
        </label>
      </div>
      <div class="actions"><button class="primary" @click="runDiff">差分を表示</button></div>
      <p v-if="diffError" class="notice" role="alert">{{ diffError }}</p>
      <template v-if="diff">
        <p><strong>{{ diffTitle }}</strong>（{{ diff.from }} 〜 {{ diff.to }}）</p>
        <p v-if="diff.same" class="muted">差分はありません。</p>
        <template v-else>
          <div v-if="diff.flights.length" class="scroll">
            <table>
              <thead><tr><th>区分</th><th>便名</th><th>路線</th><th>元</th><th>先</th><th>日付</th></tr></thead>
              <tbody>
                <tr v-for="(f, i) in diff.flights" :key="i">
                  <td>{{ f.kind }}</td><td>{{ f.flightNumber }}</td><td>{{ f.route }}</td>
                  <td>{{ f.before || '―' }}</td><td>{{ f.after || '―' }}</td><td>{{ datesText(f.dates) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="diff.assignments.length" class="scroll">
            <table>
              <thead><tr><th>ダイヤコードの割り当て(元 → 先)</th><th>日付</th></tr></thead>
              <tbody>
                <tr v-for="a in diff.assignments" :key="a.label"><td>{{ a.label }}</td><td>{{ datesText(a.dates) }}</td></tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>
    </section>
  </main>
</template>
