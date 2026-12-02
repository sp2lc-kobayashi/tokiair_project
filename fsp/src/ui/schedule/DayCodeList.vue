<!--
  ダイヤコードの一覧(旧画面のダイヤコードのカード .plan-card)。選んだコードの名前変更・複製・他シーズンへの複製・削除を行う。
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { dayCodeColor } from '../../domain/display.ts';
import { createDayCode, deleteDayCode, duplicateDayCode, ensureSeason, renameDayCode } from '../../domain/operations.ts';
import { parseSeasonKey } from '../../domain/season.ts';
import { useSchedule } from './useSchedule.ts';

const { ui, newId } = useApp();
const run = useAction();
const { data, dayCodes, usage } = useSchedule();

const charterIds = computed(() => new Set(data.flights.filter((f) => f.kind === 'charter').map((f) => f.id)));
const selected = computed(() => {
  const h = ui.highlight;
  return h?.kind === 'dayCode' ? (dayCodes.value.find((d) => d.id === h.id) ?? null) : null;
});

const newCode = ref('');
const renameTo = ref('');
const duplicateName = ref('');
const duplicateMode = ref<'share' | 'copy'>('copy');
const targetSeason = ref('');

watch(selected, (code) => {
  renameTo.value = code?.code ?? '';
  duplicateName.value = code ? `${code.code}-2` : '';
});

const otherSeasons = computed(() => {
  const keys = new Set(data.seasons.map((s) => s.key));
  for (let y = 2026; y <= 2036; y++) for (const k of ['S', 'W']) keys.add(`${k}${y}`);
  keys.delete(ui.seasonKey);
  return [...keys].sort((a, b) => a.slice(1).localeCompare(b.slice(1)) || b.localeCompare(a));
});

function toggle(id: string) {
  ui.highlight = ui.highlight?.kind === 'dayCode' && ui.highlight.id === id ? null : { kind: 'dayCode', id };
}

function create() {
  const created = run((d) => createDayCode(d, ui.seasonKey, newCode.value, newId));
  if (created) {
    newCode.value = '';
    ui.highlight = { kind: 'dayCode', id: created.id };
    ui.editingDayCodeId = created.id;
  }
}

function rename() {
  if (selected.value) run((d) => renameDayCode(d, selected.value!.id, renameTo.value));
}

function duplicate() {
  if (!selected.value) return;
  const created = run((d) => duplicateDayCode(d, selected.value!.id, duplicateName.value, duplicateMode.value, newId));
  if (created) ui.highlight = { kind: 'dayCode', id: created.id };
}

function copyToSeason() {
  const source = selected.value;
  const target = parseSeasonKey(targetSeason.value);
  if (!source || !target) return;
  const created = run((d) => {
    ensureSeason(d, target.kind, target.year);
    return duplicateDayCode(d, source.id, source.code, 'copy', newId, targetSeason.value);
  });
  if (created) targetSeason.value = '';
}

function remove() {
  const code = selected.value;
  if (!code) return;
  const days = usage.value.get(code.id) ?? 0;
  const message = days
    ? `「${code.code}」を削除します。このコードで運航している${days}日は、運航なしになります(週ダイヤ・カレンダーの指定も外れます)。`
    : `「${code.code}」を削除します。`;
  if (!confirm(message)) return;
  if (run((d) => deleteDayCode(d, code.id)) !== undefined) {
    ui.highlight = null;
    if (ui.editingDayCodeId === code.id) ui.editingDayCodeId = '';
  }
}
</script>

<template>
  <div class="plan-list code-card-list">
    <button
      v-for="code in dayCodes"
      :key="code.id"
      class="plan-card"
      :class="{ active: selected?.id === code.id }"
      :style="{ '--plan-color': dayCodeColor(code.code) }"
      :aria-pressed="selected?.id === code.id"
      :title="`${code.code} ／ ${usage.get(code.id) ?? 0}日・${code.flightIds.length}便`"
      @click="toggle(code.id)"
    >
      <strong>{{ code.code }}</strong>
      <span>
        {{ usage.get(code.id) ? `${usage.get(code.id)}日` : '未配置' }}・{{ code.flightIds.length }}便
        <template v-if="code.flightIds.some((id) => charterIds.has(id))"> ・✈ チャーター</template>
      </span>
    </button>
  </div>
  <p v-if="!dayCodes.length" class="muted">このシーズンのダイヤコードはまだありません。</p>

  <form class="actions list-form" @submit.prevent="create">
    <input v-model="newCode" placeholder="新しいダイヤコード（例：A）" aria-label="新しいダイヤコード" maxlength="20" />
    <button type="submit" class="primary" :disabled="!newCode.trim()">＋ ダイヤコードを作成</button>
  </form>

  <div v-if="selected" class="list-selected-actions">
    <div class="actions">
      <strong>「{{ selected.code }}」</strong>
      <button class="primary" @click="ui.editingDayCodeId = selected.id">このコードを編集</button>
      <button @click="remove">削除</button>
    </div>
    <form class="actions" @submit.prevent="rename">
      <label>名前 <input v-model="renameTo" maxlength="20" /></label>
      <button type="submit" :disabled="renameTo.trim() === selected.code">名前を変更</button>
    </form>
    <form class="actions" @submit.prevent="duplicate">
      <label>複製して <input v-model="duplicateName" maxlength="20" aria-label="複製先の名前" /> を作る</label>
      <label><input v-model="duplicateMode" type="radio" value="copy" /> 便を複製</label>
      <label><input v-model="duplicateMode" type="radio" value="share" /> 便を共有</label>
      <button type="submit" :disabled="!duplicateName.trim()">複製</button>
      <span class="muted">{{ duplicateMode === 'share' ? '便の変更は、元のコードと共有されます。' : '便の変更は、元のコードと共有されません。' }}</span>
    </form>
    <form class="actions" @submit.prevent="copyToSeason">
      <label>同じ名前で別のシーズンへ複製
        <select v-model="targetSeason" aria-label="複製先のシーズン">
          <option value="" disabled>シーズンを選ぶ</option>
          <option v-for="key in otherSeasons" :key="key" :value="key">{{ key }}</option>
        </select>
      </label>
      <button type="submit" :disabled="!targetSeason">複製</button>
      <span class="muted">便は複製され、元のシーズンとは共有されません。</span>
    </form>
  </div>
</template>
