<!--
  運航管理者セット・整備士セット(role で切り替える)。
  シーズンのダイヤコードごとに、便が飛んでいる時間を担当者の勤務枠でカバーする。
  - 枠は、開始時刻と勤務時間(11+00 の形)で入力するか、バーをドラッグして動かす(両端をドラッグすると開始・終了だけを変える。5分単位)。
  - 機材を選んだ枠は、その機材の行の下に表示する。選ばない枠は、下にまとめて表示する。
  - どの枠にも入っていない運航時間を「未カバー」として赤で示す。「必要枠を自動配置」は、未カバーが無くなるまで11時間の枠を足す。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { flightColor, textColorOn } from '../../domain/flightColor.ts';
import { flightsOfDayCode } from '../../domain/resolve.ts';
import {
  STAFF_ROLE_LABELS,
  addStaffShift,
  autoStaffShifts,
  deleteStaffShift,
  parseDuration,
  setStaffMemo,
  staffShiftsOf,
  uncoveredMinutes,
  updateStaffShift,
} from '../../domain/staffSets.ts';
import { TIME_PATTERN, formatBlock, toClock, toMinutes } from '../../domain/time.ts';
import type { DayCode, Flight, Id, StaffRole, StaffShift } from '../../domain/types.ts';
import {
  BAR_HEIGHT,
  LABEL_WIDTH,
  LANE_PADDING,
  LAYER_HEIGHT,
  PX_PER_MINUTE,
  axisRange,
  flightLanes,
  hoursBetween,
  useSeasonDayCodes,
} from './staffTimeline.ts';

const props = defineProps<{ role: StaffRole }>();
const { store, newId, notify } = useApp();
const run = useAction();
const { seasonKey, seasons, dayCodes, operatingDays } = useSeasonDayCodes();

const title = computed(() => `${STAFF_ROLE_LABELS[props.role]}セット`);
const SHIFT_ROW = 44;
const SNAP = 5;

function onMemo(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value;
  if (text !== store.data.staffMemos[props.role]) run(() => setStaffMemo(store.data, props.role, text));
}

/** ドラッグ中の枠(保存前の見た目だけを変える)。 */
interface Drag {
  id: Id;
  pointer: number;
  x: number;
  mode: 'move' | 'start' | 'end';
  original: { start: number; end: number };
  min: number;
  max: number;
  start: number;
  end: number;
}
const drag = ref<Drag | null>(null);
const rangeOf = (s: StaffShift) =>
  drag.value?.id === s.id ? { start: drag.value.start, end: drag.value.end } : { start: s.start, end: s.start + s.duration };

/** 未カバーの時間を、連続した区間にまとめる。 */
function segments(minutes: number[]): Array<[number, number]> {
  const list: Array<[number, number]> = [];
  for (const t of minutes) {
    const last = list[list.length - 1];
    if (last && last[1] === t) last[1] = t + 1;
    else list.push([t, t + 1]);
  }
  return list;
}

const cards = computed(() =>
  dayCodes.value.map((dayCode) => {
    const flights = flightsOfDayCode(store.data, dayCode);
    const shifts = staffShiftsOf(store.data, dayCode.id, props.role);
    const number = new Map(shifts.map((s, i) => [s.id, i + 1]));
    const missing = uncoveredMinutes(flights, shifts.map((s) => { const r = rangeOf(s); return { start: r.start, duration: r.end - r.start }; }));
    const { start, end } = axisRange(
      300,
      props.role === 'mechanic' ? 1380 : 1320,
      [...flights.map((f) => [toMinutes(f.dep), toMinutes(f.arr)]), ...shifts.map((s) => [s.start, s.start + s.duration])]
    );
    const x = (minutes: number) => LABEL_WIDTH + (minutes - start) * PX_PER_MINUTE;
    const lanesWithFlights = flightLanes(flights, store.data.aircraft);
    // 機材を選んだ枠のうち、便の無い機材の枠も表示できるよう、その機材の行を足す。
    for (const s of shifts)
      if (s.aircraftId && !lanesWithFlights.some((l) => l.id === s.aircraftId)) {
        const a = store.data.aircraft.find((x) => x.id === s.aircraftId);
        if (a) lanesWithFlights.push({ id: a.id, label: a.registration, flights: [], layers: 0 });
      }
    let top = 30;
    const lanes = lanesWithFlights.map((lane) => {
      const laneShifts = shifts.filter((s) => lane.id && s.aircraftId === lane.id);
      const flightHeight = Math.max(1, lane.layers) * LAYER_HEIGHT + LANE_PADDING;
      const height = flightHeight + laneShifts.length * SHIFT_ROW + LANE_PADDING;
      const laneTop = top;
      top += height;
      return {
        id: lane.id,
        label: lane.label,
        top: laneTop,
        height,
        bars: lane.flights.map(({ flight, layer }) => ({
          flight,
          left: x(toMinutes(flight.dep)),
          width: Math.max(18, (toMinutes(flight.arr) - toMinutes(flight.dep)) * PX_PER_MINUTE),
          top: laneTop + LANE_PADDING + layer * LAYER_HEIGHT,
        })),
        shiftTops: laneShifts.map((s, i) => ({ shift: s, top: laneTop + flightHeight + i * SHIFT_ROW })),
      };
    });
    const free = shifts.filter((s) => !s.aircraftId || !lanes.some((l) => l.id === s.aircraftId));
    const freeTop = top;
    if (free.length) top += free.length * SHIFT_ROW + LANE_PADDING;
    const placed = [
      ...lanes.flatMap((l) => l.shiftTops),
      ...free.map((s, i) => ({ shift: s, top: freeTop + LANE_PADDING + i * SHIFT_ROW })),
    ].map(({ shift, top: y }) => {
      const r = rangeOf(shift);
      return { shift, number: number.get(shift.id)!, top: y, left: x(r.start), width: (r.end - r.start) * PX_PER_MINUTE, start: r.start, end: r.end };
    });
    return {
      dayCode,
      flights,
      shifts,
      missing: missing.length,
      gaps: segments(missing).map(([a, b]) => ({ left: x(a), width: (b - a) * PX_PER_MINUTE, label: `${toClock(a)}〜${toClock(b)}` })),
      days: operatingDays.value.get(dayCode.id) ?? 0,
      axis: { start, end, hours: hoursBetween(start, end), x, width: x(end) + 12, height: top + 8 },
      lanes,
      freeTop: free.length ? freeTop : null,
      freeHeight: free.length * SHIFT_ROW + LANE_PADDING,
      placed,
    };
  })
);

const aircraftChoices = computed(() => store.data.aircraft.map((a) => ({ id: a.id, label: a.registration })));

function add(dayCode: DayCode, flights: Flight[]) {
  run((data) => addStaffShift(data, dayCode.id, props.role, flights, newId));
}
function auto(dayCode: DayCode, flights: Flight[], count: number) {
  if (count && !confirm('現在の担当枠を自動配置で置き換えますか？')) return;
  run((data) => autoStaffShifts(data, dayCode.id, props.role, flights, newId));
}
function remove(shift: StaffShift) {
  run((data) => deleteStaffShift(data, shift.id));
}
function changeStart(shift: StaffShift, event: Event) {
  const input = event.target as HTMLInputElement;
  if (!TIME_PATTERN.test(input.value)) {
    notify('開始時刻を正しく入力してください。');
    input.value = toClock(shift.start);
    return;
  }
  if (!run.ok((data) => updateStaffShift(data, shift.id, { start: toMinutes(input.value) }))) input.value = toClock(shift.start);
}
function changeDuration(shift: StaffShift, event: Event) {
  const input = event.target as HTMLInputElement;
  let duration: number;
  try {
    duration = parseDuration(input.value);
  } catch (error) {
    notify((error as Error).message);
    input.value = formatBlock(shift.duration);
    return;
  }
  if (!run.ok((data) => updateStaffShift(data, shift.id, { duration }))) input.value = formatBlock(shift.duration);
}
function changeAircraft(shift: StaffShift, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  run((data) => updateStaffShift(data, shift.id, { aircraftId: value || null }));
}

// ---- ドラッグ(5分単位)・矢印キー ----
function onPointerDown(event: PointerEvent, shift: StaffShift) {
  if (event.button !== 0 || drag.value) return;
  const handle = (event.target as HTMLElement).closest<HTMLElement>('[data-resize]')?.dataset.resize;
  drag.value = {
    id: shift.id,
    pointer: event.pointerId,
    x: event.clientX,
    mode: handle === 'start' || handle === 'end' ? handle : 'move',
    original: { start: shift.start, end: shift.start + shift.duration },
    min: 0,
    max: 1440,
    start: shift.start,
    end: shift.start + shift.duration,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  event.preventDefault();
}
function onPointerMove(event: PointerEvent) {
  const d = drag.value;
  if (!d || d.pointer !== event.pointerId) return;
  const change = Math.round((event.clientX - d.x) / PX_PER_MINUTE / SNAP) * SNAP;
  const { start, end } = d.original;
  if (d.mode === 'start') d.start = Math.max(d.min, Math.min(end - SNAP, start + change));
  else if (d.mode === 'end') d.end = Math.max(start + SNAP, Math.min(d.max, end + change));
  else {
    const next = Math.max(d.min, Math.min(d.max - (end - start), start + change));
    d.start = next;
    d.end = next + end - start;
  }
}
function onPointerUp(event: PointerEvent, cancel = false) {
  const d = drag.value;
  if (!d || d.pointer !== event.pointerId) return;
  drag.value = null;
  if (cancel || (d.start === d.original.start && d.end === d.original.end)) return;
  run((data) => updateStaffShift(data, d.id, { start: d.start, duration: d.end - d.start }));
}
function onKey(event: KeyboardEvent, shift: StaffShift) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const start = Math.max(0, Math.min(1440 - shift.duration, shift.start + (event.key === 'ArrowRight' ? SNAP : -SNAP)));
  if (start !== shift.start) run((data) => updateStaffShift(data, shift.id, { start }));
}
</script>

<template>
  <section class="panel">
    <div class="panel-title"><h2>{{ title }}</h2></div>
    <label :for="`${role}-sets-memo`" class="staff-memo-label">メモ</label>
    <textarea :id="`${role}-sets-memo`" class="staff-memo" rows="3" placeholder="メモを入力" :value="store.data.staffMemos[role]" @change="onMemo"></textarea>
    <div class="staff-controls">
      <label>
        表示シーズン
        <select v-model="seasonKey" aria-label="表示シーズン">
          <option v-for="s in seasons" :key="s.key" :value="s.key">{{ s.key }}</option>
        </select>
      </label>
    </div>
    <p class="muted">
      便が飛んでいる時間を、担当者の勤務枠でカバーします。枠はドラッグで移動(両端のドラッグで開始・終了を調整、5分単位)、選んで左右の矢印キーでも動かせます。
      機材を選んだ枠は、その機材の行の下に表示します。
    </p>
  </section>

  <p v-if="!cards.length" class="panel">このシーズンにはダイヤコードがありません。</p>
  <section v-for="card in cards" :key="card.dayCode.id" class="panel staff-card" :data-staff-day-code="card.dayCode.code">
    <div class="panel-title">
      <h2>ダイヤコード {{ card.dayCode.code }} <small class="muted">運航 {{ card.days }}日</small></h2>
      <strong>{{ card.shifts.length }}人</strong>
      <span :class="card.missing ? 'staff-gap-text' : 'good'">{{ !card.flights.length ? '運航便なし' : card.missing ? '未カバー ' + formatBlock(card.missing) : '全運航時間をカバー' }}</span>
      <span class="staff-card-actions">
        <button type="button" :disabled="!card.flights.length" @click="add(card.dayCode, card.flights)">＋ 担当者を追加</button>
        <button type="button" :disabled="!card.flights.length" @click="auto(card.dayCode, card.flights, card.shifts.length)">必要枠を自動配置</button>
      </span>
    </div>
    <div class="staff-shift-rows">
      <div v-for="(shift, index) in card.shifts" :key="shift.id" class="staff-controls">
        <label>担当者{{ index + 1 }} 開始 <input type="time" step="300" :value="toClock(shift.start)" :aria-label="`担当者${index + 1}の開始時刻`" @change="changeStart(shift, $event)" /></label>
        <label>勤務時間 <input type="text" :value="formatBlock(shift.duration)" placeholder="11+00" :aria-label="`担当者${index + 1}の勤務時間(時間＋分)`" title="11+00 または 11:00 の形式で入力" @change="changeDuration(shift, $event)" /></label>
        <span>終了 {{ toClock(shift.start + shift.duration) }}</span>
        <label>
          機材
          <select :value="shift.aircraftId ?? ''" :aria-label="`担当者${index + 1}の機材`" @change="changeAircraft(shift, $event)">
            <option value="">決めない</option>
            <option v-for="a in aircraftChoices" :key="a.id" :value="a.id">{{ a.label }}</option>
          </select>
        </label>
        <button type="button" :aria-label="`担当者${index + 1}を削除`" @click="remove(shift)">削除</button>
      </div>
    </div>
    <p v-if="!card.flights.length && !card.shifts.length" class="muted">便がありません。</p>
    <div v-else class="staff-scroll">
      <div class="staff-chart" :style="{ width: card.axis.width + 'px', height: card.axis.height + 'px', '--chart-height': card.axis.height - 20 + 'px' }">
        <span v-for="h in card.axis.hours" :key="h" class="staff-hour" :style="{ left: card.axis.x(h) + 'px' }">{{ toClock(h % 1440).slice(0, 2) }}</span>
        <span v-for="gap in card.gaps" :key="gap.left" class="staff-uncovered" :style="{ left: gap.left + 'px', width: gap.width + 'px' }" :title="`未カバー ${gap.label}`"></span>
        <div v-for="lane in card.lanes" :key="lane.id || 'unassigned'" class="staff-lane" :style="{ top: lane.top + 'px', height: lane.height + 'px' }">
          <span class="staff-lane-label">{{ lane.label }}</span>
        </div>
        <div v-if="card.freeTop !== null" class="staff-lane staff-free-lane" :style="{ top: card.freeTop + 'px', height: card.freeHeight + 'px' }">
          <span class="staff-lane-label">機材を決めない</span>
        </div>
        <span
          v-for="bar in card.lanes.flatMap((l) => l.bars)"
          :key="bar.flight.id"
          class="staff-flight static"
          :style="{ left: bar.left + 'px', top: bar.top + 'px', width: bar.width + 'px', height: BAR_HEIGHT + 'px', background: flightColor(bar.flight), color: textColorOn(flightColor(bar.flight)) }"
          :title="`${bar.flight.flightNumber} ${bar.flight.from}→${bar.flight.to} ${bar.flight.dep}-${bar.flight.arr}`"
        >
          <b>{{ bar.flight.flightNumber }}</b>
          <span>{{ bar.flight.dep }}-{{ bar.flight.arr }}</span>
        </span>
        <div
          v-for="p in card.placed"
          :key="p.shift.id"
          class="staff-shift"
          :class="{ dragging: drag?.id === p.shift.id }"
          :style="{ left: p.left + 'px', top: p.top + 'px', width: p.width + 'px' }"
          tabindex="0"
          role="slider"
          :aria-label="`担当者${p.number}の開始時刻`"
          :aria-valuemin="0"
          :aria-valuemax="1440 - (p.end - p.start)"
          :aria-valuenow="p.start"
          :aria-valuetext="`${toClock(p.start)}から${toClock(p.end)}`"
          title="ドラッグで移動(5分単位)"
          @pointerdown="onPointerDown($event, p.shift)"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp($event)"
          @pointercancel="onPointerUp($event, true)"
          @keydown="onKey($event, p.shift)"
        >
          <span class="staff-shift-start" data-resize="start" title="ドラッグで開始時刻を調整">{{ toClock(p.start) }}</span>
          <span class="staff-shift-label">担当者{{ p.number }} · {{ formatBlock(p.end - p.start) }}</span>
          <span class="staff-shift-end" data-resize="end" title="ドラッグで終了時刻を調整">{{ toClock(p.end) }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
