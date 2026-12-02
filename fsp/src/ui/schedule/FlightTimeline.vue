<!--
  タイムライン。旧画面の #timeline と同じマークアップ(6:00〜22:00、機材ごとの行、便間の入力)。
  バーを左右にドラッグすると時刻(5分単位)、別の行へドラッグすると機材が変わる。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { flightColor, textColorOn } from '../../domain/flightColor.ts';
import { updateFlight } from '../../domain/operations.ts';
import { formatBlock, toClock, toMinutes } from '../../domain/time.ts';
import type { DayCode, FleetEvent, Flight, Id } from '../../domain/types.ts';

const props = defineProps<{ dayCode: DayCode; flights: Flight[]; issueFlightIds: Set<Id>; events: FleetEvent[] }>();
const { store, ui } = useApp();
const run = useAction();
const data = store.data;

const START = 360; // 6:00
const SPAN = 960; // 16時間
const LAYER = 78;
const SNAP = 5;
const UNASSIGNED = '';
const HOURS = Array.from({ length: 17 }, (_, i) => String(i + 6).padStart(2, '0'));

const minutesOf = (f: Flight) => Math.max(0, toMinutes(f.arr) - toMinutes(f.dep));

/** 機材ごとの行。重なる便は別の段に置き、どの便もクリックできるようにする。 */
const lanes = computed(() =>
  [...data.aircraft.map((a) => ({ id: a.id as Id, name: a.registration, type: a.type })), { id: UNASSIGNED, name: '未割り当て', type: '' }].map(
    (lane) => {
      const rows = props.flights
        .filter((f) => (f.aircraftId ?? UNASSIGNED) === lane.id)
        .sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep));
      const ends: number[] = [];
      const layers = new Map<Id, number>();
      for (const f of rows) {
        let layer = ends.findIndex((end) => end <= toMinutes(f.dep));
        if (layer < 0) layer = ends.length;
        ends[layer] = Math.max(toMinutes(f.arr), toMinutes(f.dep) + 1);
        layers.set(f.id, layer);
      }
      const events = props.events.filter((e) => e.aircraftId === lane.id);
      return {
        ...lane,
        rows,
        layers,
        height: Math.max(96, ends.length * LAYER + 18),
        block: rows.reduce((sum, f) => sum + minutesOf(f), 0),
        events,
        servicing: events.some((e) => e.blocksAircraft || ['maintenance', 'inspection', 'airworthiness'].includes(e.category)),
        gaps: lane.id
          ? rows.slice(1).map((next, i) => {
              const prev = rows[i];
              const end = toMinutes(prev.arr);
              const start = toMinutes(next.dep);
              const gap = start - end;
              return {
                prev,
                next,
                gap,
                hidden: Math.max(start, end) < START || Math.min(start, end) > 1320,
                invalid: gap < props.dayCode.settings.turnMinutes || prev.to !== next.from,
                center: Math.max(1, Math.min(99, (((end + start) / 2 - START) / SPAN) * 100)),
                top: 40 + (layers.get(next.id) ?? 0) * LAYER,
              };
            })
          : [],
      };
    }
  )
);

function barStyle(f: Flight, layer: number) {
  const d = drag.value;
  const delta = d && d.id === f.id ? d.delta : 0;
  const left = ((toMinutes(f.dep) + delta - START) / SPAN) * 100;
  const width = Math.max(0.3, (minutesOf(f) / SPAN) * 100);
  const visualLeft = Math.max(0, Math.min(97, left));
  const color = flightColor(f);
  return {
    left: `${visualLeft}%`,
    width: `${Math.max(3, Math.min(100 - visualLeft, width))}%`,
    top: `${20 + layer * LAYER}px`,
    backgroundColor: color,
    color: textColorOn(color),
  };
}

/** 便間を変えると、次の便をブロックタイムを保ったまま動かす(旧画面と同じ)。 */
function editGap(prev: Flight, next: Flight, value: string, input: HTMLInputElement) {
  const result = run((d) => {
    if (!/^-?\d{1,4}$/.test(value.trim())) throw new Error('便間は分単位の整数で入力してください。');
    const dep = toMinutes(prev.arr) + Number(value);
    const arr = dep + minutesOf(next);
    if (dep < 0 || arr >= 1440) throw new Error('同日内に収まる便間を入力してください。');
    updateFlight(d, next.id, { dep: toClock(dep), arr: toClock(arr) });
  });
  if (result === undefined) input.value = String(toMinutes(next.dep) - toMinutes(prev.arr));
}

// ---- ドラッグ ----
const drag = ref<{ id: Id; startX: number; width: number; delta: number; lane: Id; moved: boolean } | null>(null);

function onPointerDown(event: PointerEvent, flight: Flight) {
  ui.selectedFlightId = flight.id;
  const track = (event.currentTarget as HTMLElement).closest('.track') as HTMLElement;
  drag.value = { id: flight.id, startX: event.clientX, width: track.clientWidth, delta: 0, lane: flight.aircraftId ?? UNASSIGNED, moved: false };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
  const d = drag.value;
  if (!d) return;
  const delta = Math.round((((event.clientX - d.startX) / d.width) * SPAN) / SNAP) * SNAP;
  if (delta !== d.delta) d.moved = true;
  d.delta = delta;
  const track = document
    .elementsFromPoint(event.clientX, event.clientY)
    .find((el) => (el as HTMLElement).dataset?.aircraft !== undefined) as HTMLElement | undefined;
  if (track && track.dataset.aircraft !== d.lane) {
    d.lane = track.dataset.aircraft!;
    d.moved = true;
  }
}

function onPointerUp() {
  const d = drag.value;
  drag.value = null;
  if (!d || !d.moved) return;
  const flight = props.flights.find((f) => f.id === d.id);
  if (!flight) return;
  const dep = toMinutes(flight.dep) + d.delta;
  const arr = toMinutes(flight.arr) + d.delta;
  run((data) => {
    if (dep < 0 || arr >= 1440) throw new Error('同日内に収まる時刻にしてください。');
    updateFlight(data, flight.id, { dep: toClock(dep), arr: toClock(arr), aircraftId: d.lane || null });
  });
}

/** ドラッグ中の便は、移動先の行に表示する。 */
const laneOf = (f: Flight) => (drag.value?.id === f.id ? drag.value.lane : (f.aircraftId ?? UNASSIGNED));
const routeOf = (f: Flight) => (f.from === 'KIJ' ? f.to : f.from);
</script>

<template>
  <section class="panel timeline-panel">
    <div class="panel-title">
      <div>
        <div class="timeline-heading">
          <span id="timeline-page-label" class="planner-page-label">{{ dayCode.code }}</span>
        </div>
      </div>
    </div>
    <div class="actions" style="margin-bottom: 12px">
      <span id="drag-status" class="muted" role="status">バーを左右にドラッグすると時刻、別の機材の行へドラッグすると機材が変わります。</span>
    </div>
    <div class="scroll">
      <div id="timeline" class="timeline" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="drag = null">
        <div class="axis">
          <span>機材</span>
          <div class="hours"><span v-for="h in HOURS" :key="h">{{ h }}</span></div>
        </div>
        <div v-for="lane in lanes" :key="lane.id" class="lane" :class="{ 'maintenance-lane': lane.servicing }" :style="{ minHeight: `${lane.height}px` }">
          <div class="lane-label">
            <strong>{{ lane.name }}</strong>
            <template v-if="lane.type"><span class="muted">{{ lane.type }}</span><br /></template>
            <span class="muted">{{ lane.rows.length }}便</span>
            <span class="machine-block-total" style="display: block; font-size: 11px; font-weight: 600; margin-top: 3px; white-space: nowrap" title="表示中の機材の合計ブロックタイム">BT {{ formatBlock(lane.block) }}</span>
            <span v-for="e in lane.events" :key="e.id" class="aircraft-event-tag" :class="{ 'event-blocking': e.blocksAircraft }">{{ e.title }}</span>
          </div>
          <div class="track" :data-aircraft="lane.id">
            <template v-for="f in flights.filter((x) => laneOf(x) === lane.id)" :key="f.id">
              <button
                class="flight"
                :class="[`route-${routeOf(f)}`, { bad: issueFlightIds.has(f.id), 'bar-selected': ui.selectedFlightId === f.id, 'flight-charter': f.kind === 'charter' }]"
                :style="barStyle(f, drag?.id === f.id ? 0 : (lane.layers.get(f.id) ?? 0))"
                :data-focus="f.flightNumber"
                :title="`${f.flightNumber} ${f.from} → ${f.to} ${f.dep}–${f.arr}${f.kind === 'charter' ? ' ／ チャーター' : ''}`"
                @pointerdown.prevent="onPointerDown($event, f)"
              >
                <span class="flight-bar-line">{{ f.from }} - {{ f.to }}</span>
                <span class="flight-bar-line">{{ f.dep }} - {{ f.arr }}</span>
                <span class="flight-bar-line flight-bar-block"><b>{{ f.flightNumber }}</b> <span class="flight-block-inline">{{ formatBlock(minutesOf(f)) }}</span></span>
                <span class="flight-block-badge" aria-label="ブロックタイム">{{ formatBlock(minutesOf(f)) }}</span>
              </button>
            </template>
            <template v-if="!drag">
              <input
                v-for="g in lane.gaps.filter((x) => !x.hidden)"
                :key="`${g.prev.id}-${g.next.id}`"
                type="text"
                inputmode="numeric"
                class="flight-gap"
                :class="{ 'gap-short': g.invalid }"
                :value="g.gap"
                maxlength="5"
                :aria-label="`${g.prev.flightNumber}から${g.next.flightNumber}までの便間（分）`"
                :title="`${g.prev.flightNumber} → ${g.next.flightNumber}：${g.gap < 0 ? '重複' + Math.abs(g.gap) : g.gap}${g.prev.to !== g.next.from ? '（到着・出発空港が不一致）' : ''}`"
                :style="{ left: `${g.center}%`, top: `${g.top}px` }"
                @change="editGap(g.prev, g.next, ($event.target as HTMLInputElement).value, $event.target as HTMLInputElement)"
              />
            </template>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
