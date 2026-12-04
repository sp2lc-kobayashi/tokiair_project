<!--
  タイムライン。旧画面の #timeline と同じマークアップ(6:00〜22:00、機材ごとの行、便間の入力)。
  バーを左右にドラッグすると時刻(5分単位)、別の行へドラッグすると機材が変わる。
  複数の便は、旧画面と同じ操作で選んでまとめて動かせる
  (空いた所からのドラッグで範囲選択、Ctrl+クリックで追加・解除、Shift+クリックで全便、矢印キーで移動)。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { flightColor, textColorOn } from '../../domain/flightColor.ts';
import { moveFlights, updateFlight } from '../../domain/operations.ts';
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
        servicing: events.some((e) => e.blocksAircraft),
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
                invalid: gap < Math.max(props.dayCode.settings.turnMinutes, data.turnSettings.minMinutes) || prev.to !== next.from,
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
  const delta = d && d.ids.has(f.id) ? d.delta : 0;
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
  const ok = run.ok((d) => {
    if (!/^-?\d{1,4}$/.test(value.trim())) throw new Error('便間は分単位の整数で入力してください。');
    const dep = toMinutes(prev.arr) + Number(value);
    const arr = dep + minutesOf(next);
    if (dep < 0 || arr >= 1440) throw new Error('同日内に収まる便間を入力してください。');
    updateFlight(d, next.id, { dep: toClock(dep), arr: toClock(arr) });
  });
  if (!ok) input.value = String(toMinutes(next.dep) - toMinutes(prev.arr));
}

// ---- 選択 ----
const timeline = ref<HTMLElement>();
const selected = ref(new Set<Id>(ui.selectedFlightId ? [ui.selectedFlightId] : []));
/** 選んだ便のうち、表示中のダイヤコードにある便。 */
const selectedIds = () => props.flights.filter((f) => selected.value.has(f.id)).map((f) => f.id);

/** 選択を置き換える。primary は便の表でも強調する便。 */
function select(ids: Iterable<Id>, primary?: Id) {
  selected.value = new Set(ids);
  ui.selectedFlightId = primary && selected.value.has(primary) ? primary : ([...selected.value].at(-1) ?? '');
}

// 便の表や課題の一覧で便を選んだら、タイムラインの選択もその便にする。
watch(
  () => ui.selectedFlightId,
  (id) => {
    if (!id) selected.value = new Set();
    else if (!selected.value.has(id)) selected.value = new Set([id]);
  }
);
watch(
  () => props.dayCode.id,
  () => (selected.value = new Set())
);

// ---- ドラッグ(便の移動) ----
interface Drag {
  id: Id;
  /** まとめて動かす便。 */
  ids: Set<Id>;
  startX: number;
  startY: number;
  width: number;
  delta: number;
  from: Id;
  lane: Id;
  moved: boolean;
  /** 動かさずに離したときの、クリックとしての選択の変更。 */
  click: () => void;
}
const drag = ref<Drag | null>(null);

function onBarPointerDown(event: PointerEvent, flight: Flight) {
  if (event.button !== 0) return;
  timeline.value!.focus({ preventScroll: true });
  const id = flight.id;
  const toggle = event.ctrlKey || event.metaKey;
  const was = selected.value.has(id);
  if (event.shiftKey) select(props.flights.map((f) => f.id), id);
  else if (!was) select(toggle ? [...selectedIds(), id] : [id], id);
  else ui.selectedFlightId = id;
  const click = () => {
    if (event.shiftKey) return;
    if (!toggle) select([id], id);
    else if (was) select(selectedIds().filter((x) => x !== id));
  };
  const track = (event.currentTarget as HTMLElement).closest('.track') as HTMLElement;
  const from = flight.aircraftId ?? UNASSIGNED;
  drag.value = { id, ids: new Set(selectedIds()), startX: event.clientX, startY: event.clientY, width: track.clientWidth, delta: 0, from, lane: from, moved: false, click };
  // バーは行を移ると作り直されるので、ポインターはタイムライン全体で受け取る。
  timeline.value!.setPointerCapture(event.pointerId);
}

function moveDrag(event: PointerEvent, d: Drag) {
  if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 4) return;
  d.moved = true;
  d.delta = Math.round((((event.clientX - d.startX) / d.width) * SPAN) / SNAP) * SNAP;
  const track = document
    .elementsFromPoint(event.clientX, event.clientY)
    .find((el) => (el as HTMLElement).dataset?.aircraft !== undefined) as HTMLElement | undefined;
  if (track) d.lane = track.dataset.aircraft!;
}

function endDrag(d: Drag) {
  drag.value = null;
  if (!d.moved) return d.click();
  const changedLane = d.lane !== d.from;
  if (!d.delta && !changedLane) return;
  // 別の行へ落としたときは、選んだ便をすべてその機材にする(旧画面と同じ)。左右だけなら機材は変えない。
  run((data) => moveFlights(data, [...d.ids], { minutes: d.delta, ...(changedLane ? { aircraftId: d.lane || null } : {}) }));
}

/** ドラッグで行を移っている便。 */
const changingLane = (f: Flight) => !!drag.value && drag.value.lane !== drag.value.from && drag.value.ids.has(f.id);
/** ドラッグ中の便は、移動先の行に表示する。 */
const laneOf = (f: Flight) => (changingLane(f) ? drag.value!.lane : (f.aircraftId ?? UNASSIGNED));

// ---- 範囲選択 ----
interface Range {
  startX: number;
  startY: number;
  /** 始める前の選択。取りやめたら戻す。 */
  before: Id[];
  add: boolean;
  box: { left: number; top: number; width: number; height: number } | null;
}
const range = ref<Range | null>(null);

function onPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement;
  if (event.button !== 0 || target.closest('button,input') || !target.closest('.track')) return;
  event.preventDefault();
  timeline.value!.focus({ preventScroll: true });
  range.value = { startX: event.clientX, startY: event.clientY, before: selectedIds(), add: event.ctrlKey || event.metaKey || event.shiftKey, box: null };
  timeline.value!.setPointerCapture(event.pointerId);
}

function moveRange(event: PointerEvent, r: Range) {
  if (!r.box && Math.hypot(event.clientX - r.startX, event.clientY - r.startY) < 4) return;
  const left = Math.min(r.startX, event.clientX);
  const top = Math.min(r.startY, event.clientY);
  const right = Math.max(r.startX, event.clientX);
  const bottom = Math.max(r.startY, event.clientY);
  r.box = { left, top, width: right - left, height: bottom - top };
  document.body.classList.add('selecting-bars');
  const hits = [...timeline.value!.querySelectorAll<HTMLElement>('.flight')]
    .filter((bar) => {
      const b = bar.getBoundingClientRect();
      return b.right >= left && b.left <= right && b.bottom >= top && b.top <= bottom;
    })
    .map((bar) => bar.dataset.id!);
  select([...(r.add ? r.before : []), ...hits]);
}

function closeRange() {
  range.value = null;
  document.body.classList.remove('selecting-bars');
}
onBeforeUnmount(closeRange);

function onPointerMove(event: PointerEvent) {
  if (drag.value) moveDrag(event, drag.value);
  else if (range.value) moveRange(event, range.value);
}

function onPointerUp() {
  if (drag.value) endDrag(drag.value);
  else if (range.value) {
    // 空いた所をクリックしただけなら、選択を解除する。
    if (!range.value.box && !range.value.add) select([]);
    closeRange();
  }
}

function onPointerCancel() {
  drag.value = null;
  if (range.value) select(range.value.before);
  closeRange();
}

// ---- キー操作 ----
function onKeyDown(event: KeyboardEvent) {
  if ((event.target as HTMLElement).closest('input') || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (drag.value || range.value) onPointerCancel();
    else select([]);
    return;
  }
  const move = {
    ArrowLeft: { minutes: -SNAP },
    ArrowRight: { minutes: SNAP },
    ArrowUp: { aircraftStep: -1 },
    ArrowDown: { aircraftStep: 1 },
  }[event.key];
  const ids = selectedIds();
  if (!move || !ids.length || drag.value || range.value) return;
  event.preventDefault();
  run((data) => moveFlights(data, ids, move));
}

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
      <span id="drag-status" class="muted" role="status">
        <template v-if="selectedIds().length > 1"><strong>{{ selectedIds().length }}便を選択中。</strong>ドラッグまたは矢印キーでまとめて移動、Escで解除します。</template>
        <template v-else>バーを左右にドラッグすると時刻、別の機材の行へドラッグすると機材が変わります。空いた所からドラッグすると複数の便を選べます(Ctrl+クリックで追加・解除、Shift+クリックで全便)。</template>
      </span>
    </div>
    <div class="scroll">
      <div
        id="timeline"
        ref="timeline"
        class="timeline"
        tabindex="0"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @keydown="onKeyDown"
      >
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
                :class="[`route-${routeOf(f)}`, { bad: issueFlightIds.has(f.id), 'bar-selected': selected.has(f.id), 'flight-charter': f.kind === 'charter' }]"
                :style="barStyle(f, changingLane(f) ? 0 : (lane.layers.get(f.id) ?? 0))"
                :data-focus="f.flightNumber"
                :data-id="f.id"
                :aria-pressed="selected.has(f.id)"
                :title="`${f.flightNumber} ${f.from} → ${f.to} ${f.dep}–${f.arr}${f.kind === 'charter' ? ' ／ チャーター' : ''}`"
                @pointerdown.prevent="onBarPointerDown($event, f)"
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
    <Teleport to="body">
      <div v-if="range?.box" id="bar-selection-box" aria-hidden="true" :style="{ left: `${range.box.left}px`, top: `${range.box.top}px`, width: `${range.box.width}px`, height: `${range.box.height}px` }"></div>
    </Teleport>
  </section>
</template>
