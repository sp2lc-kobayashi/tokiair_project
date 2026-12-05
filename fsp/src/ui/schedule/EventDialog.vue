<!--
  イベントの編集ポップアップ。旧画面のイベント設定ダイアログ(.events-dialog)と同じ見た目で、
  項目の編集・確定・削除を行う。確定するまでは、データを変更しない。
-->
<script lang="ts">
import type { FleetEvent } from '../../domain/types.ts';
export type EventForm = Omit<FleetEvent, 'id'>;
</script>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useApp } from '../../app/appContext.ts';

const props = defineProps<{ form: EventForm; isNew: boolean }>();
const emit = defineEmits<{ confirm: [form: EventForm]; remove: []; close: [] }>();
const { store } = useApp();
const dialog = ref<HTMLDialogElement>();
const draft = reactive<EventForm>({ ...props.form });

onMounted(() => {
  dialog.value?.showModal();
  dialog.value?.querySelector<HTMLInputElement>('input')?.focus();
});

function remove() {
  if (confirm(`「${draft.title || 'このイベント'}」を削除します。`)) emit('remove');
}
</script>

<template>
  <dialog ref="dialog" class="events-dialog" aria-labelledby="event-dialog-title" @close="emit('close')" @cancel.prevent="emit('close')">
    <form @submit.prevent="emit('confirm', { ...draft })">
      <div class="panel-title">
        <h2 id="event-dialog-title">{{ isNew ? 'イベントを追加' : 'イベントを編集' }}</h2>
        <button type="button" @click="emit('close')">閉じる</button>
      </div>
      <div class="event-form">
        <label>イベント名<input v-model="draft.title" maxlength="80" required /></label>
        <label>対象機体
          <select v-model="draft.aircraftId" required>
            <option v-for="a in store.data.aircraft" :key="a.id" :value="a.id">{{ a.registration }}</option>
          </select>
        </label>
        <label class="event-start-label">開始日<input v-model="draft.start" type="date" required /></label>
        <label>終了日<input v-model="draft.end" type="date" required /></label>
        <label>枠の色
          <input type="color" :value="draft.color ?? '#ba6b21'" aria-label="イベントの枠の色" style="width: 64px; height: 30px; padding: 2px; cursor: pointer" @change="draft.color = ($event.target as HTMLInputElement).value" />
        </label>
        <label class="event-block-label"><input v-model="draft.blocksAircraft" type="checkbox" />この期間は運航不可（全日）</label>
        <label class="event-note-label">メモ<input v-model="draft.note" maxlength="500" /></label>
      </div>
      <div class="actions">
        <button type="submit" class="primary" :disabled="!draft.title.trim() || !draft.aircraftId">確定</button>
        <button type="button" @click="emit('close')">キャンセル</button>
        <button v-if="!isNew" type="button" @click="remove">削除</button>
      </div>
    </form>
  </dialog>
</template>
