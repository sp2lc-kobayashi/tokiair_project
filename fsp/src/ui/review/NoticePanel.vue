<!--
  運航計画変更届出書。現行と変更後(今のデータ、または共有した版)を期間内で比べ、プレビューと印刷/PDF保存を行う。
-->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import {
  compareSchedules,
  dataForSource,
  defaultNoticeSettings,
  noticeHtml,
} from '../../domain/reports/notice.ts';
import type { NoticeSettings, NoticeSource } from '../../domain/reports/notice.ts';
import { latestVersion } from '../../domain/versions.ts';

defineProps<{ range: DateRange }>();
const { ui, store } = useApp();

// 記載事項は、会社・宛先など毎回同じものだけを、この端末に覚えておく。
const SETTINGS_KEY = 'fsp2:notice-settings';
const REMEMBERED = ['docNo', 'addressee', 'company', 'representative', 'address', 'remark'] as const;
function loadSettings(): NoticeSettings {
  const settings = defaultNoticeSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<NoticeSettings>;
    for (const key of REMEMBERED) if (typeof saved[key] === 'string') settings[key] = saved[key]!;
  } catch {
    /* 保存値が壊れていれば既定値のまま */
  }
  return settings;
}
const settings = reactive<NoticeSettings>(loadSettings());
watch(settings, () => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(Object.fromEntries(REMEMBERED.map((k) => [k, settings[k]]))));
  } catch {
    /* 保存できなくても届出書の作成は続けられる */
  }
});

// 比べる期間と、現行・変更後のダイヤ。
const from = ref(ui.reviewFrom);
const to = ref(ui.reviewTo);
const versions = computed(() =>
  store.data.versions
    .filter((v) => v.seasonKey === ui.seasonKey)
    .sort((a, b) => b.number - a.number)
);
const parseSource = (value: string): NoticeSource =>
  value === 'live' ? { kind: 'live' } : { kind: 'version', id: value.slice(8) };
const latest = computed(() => (ui.seasonKey ? latestVersion(store.data, ui.seasonKey) : null));
const currentSource = ref(latest.value ? `version:${latest.value.id}` : 'live');
const changedSource = ref('live');

const error = computed(() => (from.value > to.value ? '開始日は終了日以前にしてください。' : ''));
const result = computed(() => {
  void store.version.value;
  if (error.value) return { html: '', message: error.value, count: 0 };
  try {
    const raw = store.raw();
    const comparison = compareSchedules(
      dataForSource(raw, parseSource(currentSource.value)),
      dataForSource(raw, parseSource(changedSource.value)),
      { from: from.value, to: to.value }
    );
    return { html: noticeHtml({ ...settings }, comparison), message: '', count: comparison.changes.length };
  } catch (e) {
    return { html: '', message: (e as Error).message, count: 0 };
  }
});

const frame = ref<HTMLIFrameElement | null>(null);
function print() {
  frame.value?.contentWindow?.focus();
  frame.value?.contentWindow?.print();
}
const versionLabel = (number: number, key: string) => `${key} v${number}(共有した版)`;
</script>

<template>
  <section class="panel notice-panel">
    <div class="panel-title"><h2>運航計画変更届出書</h2></div>
    <div class="ntc-compare">
      <fieldset>
        <legend>現行</legend>
        <label>
          比べるダイヤ
          <select v-model="currentSource">
            <option value="live">今のデータ</option>
            <option v-for="v in versions" :key="v.id" :value="`version:${v.id}`">{{ versionLabel(v.number, v.seasonKey) }}</option>
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>変更後</legend>
        <label>
          比べるダイヤ
          <select v-model="changedSource">
            <option value="live">今のデータ</option>
            <option v-for="v in versions" :key="v.id" :value="`version:${v.id}`">{{ versionLabel(v.number, v.seasonKey) }}</option>
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>比べる期間</legend>
        <div class="actions">
          <label>開始日<input v-model="from" type="date" /></label>
          <span>〜</span>
          <label>終了日<input v-model="to" type="date" /></label>
        </div>
      </fieldset>
    </div>
    <div class="ntc-fields">
      <label>文書番号<input v-model="settings.docNo" maxlength="40" /></label>
      <label>届出日(空欄＝Ｘ月Ｘ日)<input v-model="settings.issueDate" type="date" /></label>
      <label>実施予定日の開始日(空欄＝変更がある最初の日)<input v-model="settings.effective" type="date" /></label>
    </div>
    <details>
      <summary>記載事項</summary>
      <div class="ntc-fields">
        <label>宛先(改行可)<textarea v-model="settings.addressee" rows="2" /></label>
        <label>会社名<input v-model="settings.company" maxlength="60" /></label>
        <label>代表者<input v-model="settings.representative" maxlength="60" /></label>
        <label class="wide">住所<input v-model="settings.address" maxlength="120" /></label>
        <label class="wide">備考<input v-model="settings.remark" maxlength="200" /></label>
      </div>
    </details>
    <p v-if="result.message" class="notice" role="alert">{{ result.message }}</p>
    <p v-else class="muted" role="status">
      変更のある便: {{ result.count }}件。変更・新設・運休の行は、プレビュー上だけ黄色で示します(印刷されません)。
    </p>
    <iframe
      ref="frame"
      class="ntc-frame"
      title="運航計画変更届出書のプレビュー"
      :srcdoc="result.html"
    />
    <p class="muted">【拡張点】Word(.docx)での保存と、別紙(カレンダー＋ダイヤコード別)の表現は未実装です。</p>
    <div class="actions">
      <button class="primary" :disabled="!result.html" @click="print">印刷 / PDF保存</button>
    </div>
  </section>
</template>
