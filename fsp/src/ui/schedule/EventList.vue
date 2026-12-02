<!--
  機材イベント(整備・AOGなどで機材が使えない期間)。旧画面のイベントのカード(.sidebar-event-card)と入力欄(.event-form)を使う。
-->
<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { eventColor } from '../../domain/display.ts';
import { addEvent, deleteEvent, updateEvent } from '../../domain/operations.ts';
import type { FleetEvent } from '../../domain/types.ts';
import { useSchedule } from './useSchedule.ts';

const { ui, newId } = useApp();
const run = useAction();
const { data, season, seasonEvents } = useSchedule();

const categories: Record<string, string> = {
  maintenance: '整備',
  inspection: '点検',
  airworthiness: '耐空検査',
  aog: 'AOG',
  other: 'その他',
};
const aircraftName = (id: string) => data.aircraft.find((a) => a.id === id)?.registration ?? '機体指定なし';

const editingId = ref('');
const empty = () => ({
  title: '',
  aircraftId: data.aircraft[0]?.id ?? '',
  start: ui.date || season.value?.start || '',
  end: ui.date || season.value?.start || '',
  category: 'maintenance',
  blocksAircraft: true,
  note: '',
  color: null as string | null,
});
const form = reactive(empty());

function edit(event: FleetEvent) {
  editingId.value = event.id;
  Object.assign(form, { ...event });
  ui.highlight = { kind: 'event', id: event.id };
}

function reset() {
  editingId.value = '';
  Object.assign(form, empty());
}

function submit() {
  const input = { ...form };
  if (editingId.value) {
    if (run((d) => updateEvent(d, editingId.value, input)) !== undefined) reset();
  } else {
    const created = run((d) => addEvent(d, input, newId));
    if (created) {
      ui.highlight = { kind: 'event', id: created.id };
      reset();
    }
  }
}

function toggle(id: string) {
  ui.highlight = ui.highlight?.kind === 'event' && ui.highlight.id === id ? null : { kind: 'event', id };
}
</script>

<template>
  <div id="sidebar-event-list" class="event-card-list">
    <div v-for="event in seasonEvents" :key="event.id" class="event-card-row">
      <button
        class="sidebar-event-card"
        :class="{ active: ui.highlight?.kind === 'event' && ui.highlight.id === event.id }"
        :style="{ '--event-color': eventColor(event, data.aircraft) }"
        :aria-pressed="ui.highlight?.kind === 'event' && ui.highlight.id === event.id"
        @click="toggle(event.id)"
      >
        <strong>{{ event.title }}</strong>
        <span>{{ aircraftName(event.aircraftId) }}・{{ categories[event.category] ?? event.category }}{{ event.blocksAircraft ? '・運航不可' : '' }}</span>
        <span>{{ event.start }} 〜 {{ event.end }}</span>
        <span v-if="event.note">{{ event.note }}</span>
      </button>
      <div class="actions">
        <button @click="edit(event)">編集</button>
        <button @click="run((d) => deleteEvent(d, event.id))">削除</button>
      </div>
    </div>
    <div v-if="!seasonEvents.length" class="muted">イベント未設定</div>
  </div>

  <form class="list-form" @submit.prevent="submit">
    <div class="event-form">
      <label>イベント名<input v-model="form.title" maxlength="80" /></label>
      <label>対象機体<select v-model="form.aircraftId">
          <option v-for="a in data.aircraft" :key="a.id" :value="a.id">{{ a.registration }}</option>
        </select></label>
      <label>開始日<input v-model="form.start" type="date" /></label>
      <label>終了日<input v-model="form.end" type="date" /></label>
      <label>種別<select v-model="form.category">
          <option v-for="(label, key) in categories" :key="key" :value="key">{{ label }}</option>
          <option v-if="!(form.category in categories)" :value="form.category">{{ form.category }}</option>
        </select></label>
      <label>枠の色<input type="color" :value="form.color ?? '#ba6b21'" aria-label="イベントの枠の色" style="width: 64px; height: 30px; padding: 2px; cursor: pointer" @change="form.color = ($event.target as HTMLInputElement).value" /></label>
      <label class="event-block-label"><input v-model="form.blocksAircraft" type="checkbox" />この期間は運航不可（全日）</label>
      <label class="event-note-label">メモ<input v-model="form.note" maxlength="500" /></label>
    </div>
    <div class="actions">
      <button type="submit" class="primary" :disabled="!form.title.trim() || !form.aircraftId">登録・更新</button>
      <button type="button" @click="reset">入力をクリア</button>
      <span class="muted">{{ editingId ? '選んだイベントを編集中' : '新しいイベント' }}</span>
    </div>
  </form>
</template>
