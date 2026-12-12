<!--
  運航計画変更届出書。変更前と変更後(版、または作成中のシーズン)を比べ、プレビューと、印刷/PDF保存・Word保存を行う。
  プレビュー・PDF・Wordは、同じ buildNotice の結果から作る。
-->
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import { buildNotice, dataForSource, defaultNoticeSettings, sourceSpan } from '../../domain/reports/notice.ts';
import type { NoticeResult, NoticeSettings, NoticeSource } from '../../domain/reports/notice.ts';
import { noticeHtml } from '../../domain/reports/noticeHtml.ts';
import { activeVersions, versionName } from '../../domain/versions.ts';
import type { ScheduleVersion } from '../../domain/types.ts';
import { buildNoticeDocx, noticeDocxName } from '../../export/noticeDocx.ts';

defineProps<{ range: DateRange }>();
const { store, notify } = useApp();

// 記載事項は、会社・宛先など毎回同じものだけを、この端末に覚えておく。
const SETTINGS_KEY = 'fsp2:notice-settings';
const REMEMBERED = ['docNo', 'addressee', 'company', 'representative', 'address', 'remark', 'routeOrder', 'names', 'acType', 'mode'] as const;
function loadSettings(): NoticeSettings {
  const settings = defaultNoticeSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<NoticeSettings>;
    for (const key of REMEMBERED) if (typeof saved[key] === 'string') (settings as unknown as Record<string, string>)[key] = saved[key]!;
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

// 変更前・変更後は、どちらも「版」か「作成中のシーズン」から選ぶ。比べる期間の既定値は、そのシーズンの初日〜最終日。
const seasons = computed(() => [...store.data.seasons].sort((a, b) => (a.start < b.start ? -1 : 1)));
const versions = computed(() => activeVersions(store.data).filter((v) => v.body));
const parseSource = (value: string): NoticeSource =>
  value.startsWith('version:') ? { kind: 'version', id: value.slice(8) } : { kind: 'season', key: value.slice(7) };
const versionLabel = (v: ScheduleVersion) => versionName(store.data, v);

const lastSeason = seasons.value.at(-1)?.key ?? '';
const currentSource = ref(
  (() => {
    const v = versions.value.find((x) => x.seasonKey === lastSeason) ?? versions.value[0];
    return v ? `version:${v.id}` : lastSeason ? `season:${lastSeason}` : '';
  })()
);
const changedSource = ref(lastSeason ? `season:${lastSeason}` : '');
const currentFrom = ref('');
const currentTo = ref('');
const changedFrom = ref('');
const changedTo = ref('');

/** 変更前と変更後は、同じ期間で比べる。期間の既定値は、変更後のシーズンの初日〜最終日(変更前の期間も同じにする)。 */
function applySpan(side: 'current' | 'changed') {
  if (side === 'current') return;
  const span = changedSource.value ? sourceSpan(store.data, parseSource(changedSource.value)) : { from: '', to: '' };
  [currentFrom.value, currentTo.value] = [span.from, span.to];
  [changedFrom.value, changedTo.value] = [span.from, span.to];
}
applySpan('current');
applySpan('changed');

const error = computed(() =>
  currentFrom.value > currentTo.value || changedFrom.value > changedTo.value ? '開始日は終了日以前にしてください。' : ''
);
const result = computed<{ notice: NoticeResult | null; message: string }>(() => {
  void store.version.value;
  if (error.value) return { notice: null, message: error.value };
  if (!currentSource.value || !changedSource.value) return { notice: null, message: '変更前と変更後を選んでください(版は「版管理」で作成します)。' };
  try {
    const raw = store.raw();
    return {
      notice: buildNotice(
        dataForSource(raw, parseSource(currentSource.value)),
        dataForSource(raw, parseSource(changedSource.value)),
        { current: { from: currentFrom.value, to: currentTo.value }, changed: { from: changedFrom.value, to: changedTo.value } },
        settings
      ),
      message: '',
    };
  } catch (e) {
    return { notice: null, message: (e as Error).message };
  }
});
const html = computed(() => (result.value.notice ? noticeHtml({ ...settings }, result.value.notice) : ''));
const summary = computed(() => {
  const n = result.value.notice;
  if (!n) return '';
  const segs = n.segments.map((s) => `${Number(s.start.slice(5, 7))}/${Number(s.start.slice(8))}〜${Number(s.end.slice(5, 7))}/${Number(s.end.slice(8))}`);
  return `変更後を ${n.segments.length} 区間に分けて比較（${segs.join(' ／ ') || 'なし'}）　・　全${n.model.rowCount}行のうち変更・新設・運休 ${n.model.changed}行`;
});

const frame = ref<HTMLIFrameElement | null>(null);
function print() {
  frame.value?.contentWindow?.focus();
  frame.value?.contentWindow?.print();
}
function saveDocx() {
  const notice = result.value.notice;
  if (!notice?.annex) {
    notify('変更後のデータがありません。');
    return;
  }
  const blob = new Blob([buildNoticeDocx({ ...settings }, notice) as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = noticeDocxName(settings);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
</script>

<template>
  <section class="panel notice-panel">
    <div class="panel-title"><h2>運航計画変更届出書</h2></div>
    <div class="ntc-compare">
      <fieldset>
        <legend>変更前</legend>
        <label class="src">
          比較する運航計画
          <select v-model="currentSource" @change="applySpan('current')">
            <optgroup v-if="versions.length" label="版">
              <option v-for="v in versions" :key="v.id" :value="`version:${v.id}`">{{ versionLabel(v) }}</option>
            </optgroup>
            <optgroup label="作成中のシーズン">
              <option v-for="s in seasons" :key="s.key" :value="`season:${s.key}`">{{ s.key }}(作成中)</option>
            </optgroup>
          </select>
        </label>
        <label>開始日<input v-model="currentFrom" type="date" /></label>
        <label>終了日<input v-model="currentTo" type="date" /></label>
      </fieldset>
      <fieldset>
        <legend>変更後</legend>
        <label class="src">
          比較する運航計画
          <select v-model="changedSource" @change="applySpan('changed')">
            <optgroup v-if="versions.length" label="版">
              <option v-for="v in versions" :key="v.id" :value="`version:${v.id}`">{{ versionLabel(v) }}</option>
            </optgroup>
            <optgroup label="作成中のシーズン">
              <option v-for="s in seasons" :key="s.key" :value="`season:${s.key}`">{{ s.key }}(作成中)</option>
            </optgroup>
          </select>
        </label>
        <label>開始日<input v-model="changedFrom" type="date" /></label>
        <label>終了日<input v-model="changedTo" type="date" /></label>
      </fieldset>
    </div>
    <div class="ntc-fields">
      <label>文書番号<input v-model="settings.docNo" maxlength="40" /></label>
      <label>届出日(空欄＝Ｘ月Ｘ日)<input v-model="settings.issueDate" type="date" /></label>
      <label>実施予定日の開始日(空欄＝変更がある最初の日)<input v-model="settings.effective" type="date" /></label>
    </div>
    <details>
      <summary>記載事項・表示の設定</summary>
      <div class="ntc-fields">
        <label>宛先(改行可)<textarea v-model="settings.addressee" rows="2" /></label>
        <label>会社名<input v-model="settings.company" maxlength="60" /></label>
        <label>代表者<input v-model="settings.representative" maxlength="60" /></label>
        <label class="wide">住所<input v-model="settings.address" maxlength="120" /></label>
        <label>備考<input v-model="settings.remark" maxlength="200" /></label>
        <label>型式の表記(空欄可)<input v-model="settings.acType" maxlength="20" /></label>
        <label>
          （２）の表現
          <select v-model="settings.mode">
            <option value="annex">別紙(カレンダー＋ダイヤコード別)</option>
            <option value="table">従来の表(期間別)</option>
          </select>
        </label>
        <label>路線の並び順(空港コード)<input v-model="settings.routeOrder" maxlength="40" /></label>
        <label class="wide">空港の表示名(例：OKD=丘珠,NGO=中部。未指定は空港マスターの名称)<input v-model="settings.names" maxlength="120" /></label>
      </div>
    </details>
    <p v-if="result.message" class="notice" role="alert">{{ result.message }}</p>
    <template v-else-if="result.notice">
      <div class="notice" role="status">{{ summary }}</div>
      <div v-for="w in result.notice.warnings" :key="w" class="issue warning">{{ w }}</div>
    </template>
    <iframe ref="frame" class="ntc-frame" title="運航計画変更届出書のプレビュー" :srcdoc="html" />
    <div class="actions">
      <span class="muted">変更・新設・廃止の行は網掛けと記号(◆＋－)で、変わった項目は太字・下線で示します(印刷・Wordにも出ます)。</span>
      <button :disabled="!result.notice?.annex" @click="saveDocx">Word (.docx) で保存</button>
      <button class="primary" :disabled="!html" @click="print">印刷 / PDF保存</button>
    </div>
  </section>
</template>
