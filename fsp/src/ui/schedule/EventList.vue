<!--
  機材イベント(整備などで機材が使えない期間)の一覧。チャーターの一覧と同じ表で、
  行をクリックするとポップアップが開き、各項目の編集・確定・削除ができる。
-->
<script setup lang="ts">
import { ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { eventColor } from '../../domain/display.ts';
import { addEvent, deleteEvent, updateEvent } from '../../domain/operations.ts';
import type { FleetEvent } from '../../domain/types.ts';
import EventDialog from './EventDialog.vue';
import type { EventForm } from './EventDialog.vue';
import { formatDay, useSchedule } from './useSchedule.ts';

const { ui, newId } = useApp();
const run = useAction();
const { data, season, seasonEvents } = useSchedule();

const aircraftName = (id: string) => data.aircraft.find((a) => a.id === id)?.registration ?? '機体指定なし';

/** ポップアップで編集中のイベント。id が空なら新規。 */
const dialog = ref<{ id: string; form: EventForm } | null>(null);

function openNew() {
  const day = ui.date || season.value?.start || '';
  dialog.value = {
    id: '',
    form: { title: '', aircraftId: data.aircraft[0]?.id ?? '', start: day, end: day, blocksAircraft: true, note: '', color: null },
  };
}

function openEdit(event: FleetEvent) {
  const { id, ...form } = event;
  dialog.value = { id, form };
  ui.highlight = { kind: 'event', id };
}

function confirm(form: EventForm) {
  const current = dialog.value;
  if (!current) return;
  const saved = current.id
    ? run.ok((d) => updateEvent(d, current.id, form))
    : run.ok((d) => addEvent(d, form, newId));
  if (saved) dialog.value = null;
}

function remove() {
  const current = dialog.value;
  if (!current?.id) return;
  if (run.ok((d) => deleteEvent(d, current.id))) {
    if (ui.highlight?.kind === 'event' && ui.highlight.id === current.id) ui.highlight = null;
    dialog.value = null;
  }
}

function toggleHighlight(id: string) {
  ui.highlight = ui.highlight?.kind === 'event' && ui.highlight.id === id ? null : { kind: 'event', id };
}
</script>

<template>
  <table class="event-table">
    <thead>
      <tr>
        <th>イベント</th>
        <th>機材</th>
        <th>期間</th>
        <th>運航</th>
        <th>メモ</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="event in seasonEvents"
        :key="event.id"
        class="clickable-row"
        :class="{ 'row-highlighted': ui.highlight?.kind === 'event' && ui.highlight.id === event.id }"
        tabindex="0"
        @click="openEdit(event)"
        @keydown.enter="openEdit(event)"
      >
        <td><i class="event-color-chip" :style="{ background: eventColor(event, data.aircraft) }"></i> <strong>{{ event.title }}</strong></td>
        <td>{{ aircraftName(event.aircraftId) }}</td>
        <td>{{ formatDay(event.start) }}〜{{ formatDay(event.end) }}</td>
        <td>{{ event.blocksAircraft ? '運航不可' : '運航可' }}</td>
        <td class="muted">{{ event.note }}</td>
        <td @click.stop>
          <button @click="toggleHighlight(event.id)">カレンダーで見る</button>
        </td>
      </tr>
      <tr v-if="!seasonEvents.length">
        <td colspan="6" class="muted">このシーズンのイベントはありません。</td>
      </tr>
    </tbody>
  </table>
  <div class="actions list-form">
    <button class="primary" @click="openNew">＋ イベントを追加</button>
    <span class="muted">行をクリックすると、編集・削除できます。</span>
  </div>

  <EventDialog v-if="dialog" :form="dialog.form" :is-new="!dialog.id" @confirm="confirm" @remove="remove" @close="dialog = null" />
</template>
