<!--
  乗員セット。シーズンのダイヤコードごとに、1組の乗員が続けて担当する便をセットにまとめる。
  セットを選んで便のバーをクリックするとセットに入り、もう一度押すと外れる。
  同じセットの便は出発順に線でつなぎ、便間の時間(重なりは「◯分重複」)を表示する。
  勤務時間は、最初の出発〜最後の到着に90分(前後の準備・片付け)を足したもの。
-->
<script setup lang="ts">
import { computed, reactive } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { flightColor, textColorOn } from '../../domain/flightColor.ts';
import { flightsOfDayCode } from '../../domain/resolve.ts';
import { addCrewSet, crewSetSummary, crewSetsOf, deleteCrewSet, setStaffMemo, toggleCrewFlight } from '../../domain/staffSets.ts';
import { formatBlock, toClock, toMinutes } from '../../domain/time.ts';
import type { CrewSet, DayCode, Id } from '../../domain/types.ts';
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

const { store, newId, notify } = useApp();
const run = useAction();
const { seasonKey, seasons, dayCodes, operatingDays } = useSeasonDayCodes();

const COLORS = ['#1d4ed8', '#a21caf', '#047857', '#a24a06', '#be123c', '#0e7490'];
const colorOf = (index: number) => COLORS[index % COLORS.length];

/** ダイヤコードごとに選んでいるセット。 */
const activeSet = reactive(new Map<Id, Id>());

function onMemo(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value;
  if (text !== store.data.staffMemos.crew) run(() => setStaffMemo(store.data, 'crew', text));
}

const cards = computed(() =>
  dayCodes.value.map((dayCode) => {
    const flights = flightsOfDayCode(store.data, dayCode);
    const sets = crewSetsOf(store.data, dayCode.id);
    const owner = new Map<Id, number>();
    sets.forEach((set, index) => set.flightIds.forEach((id) => owner.set(id, index)));
    const summaries = sets.map((set) => crewSetSummary(set, flights));
    const active = sets.find((s) => s.id === activeSet.get(dayCode.id)) ?? sets[0];

    const { start, end } = axisRange(360, 1320, flights.map((f) => [toMinutes(f.dep), toMinutes(f.arr)]));
    const x = (minutes: number) => LABEL_WIDTH + (minutes - start) * PX_PER_MINUTE;
    let top = 24;
    const lanes = flightLanes(flights, store.data.aircraft).map((lane) => {
      const height = lane.layers * LAYER_HEIGHT + LANE_PADDING * 2;
      const laneTop = top;
      top += height;
      return {
        ...lane,
        top: laneTop,
        height,
        bars: lane.flights.map(({ flight, layer }) => ({
          flight,
          left: x(toMinutes(flight.dep)),
          width: Math.max(18, (toMinutes(flight.arr) - toMinutes(flight.dep)) * PX_PER_MINUTE),
          top: laneTop + LANE_PADDING + layer * LAYER_HEIGHT,
          set: owner.get(flight.id),
        })),
      };
    });
    const barById = new Map(lanes.flatMap((l) => l.bars).map((b) => [b.flight.id, b]));
    const links = summaries.flatMap((summary, index) =>
      summary.connections.flatMap(({ from, to, gap }) => {
        const a = barById.get(from.id);
        const b = barById.get(to.id);
        if (!a || !b) return [];
        const x1 = a.left + a.width;
        const x2 = b.left;
        const y1 = a.top + BAR_HEIGHT / 2;
        const y2 = b.top + BAR_HEIGHT / 2;
        const mid = (x1 + x2) / 2;
        return [{ key: `${from.id}-${to.id}`, color: colorOf(index), d: `M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`, labelX: mid, labelY: (y1 + y2) / 2, label: gap < 0 ? `${-gap}分重複` : `${gap}分`, overlap: gap < 0 }];
      })
    );
    return {
      dayCode,
      flights,
      sets,
      summaries,
      active,
      unassigned: flights.filter((f) => !owner.has(f.id)).length,
      used: summaries.filter((s) => s.flights.length).length,
      days: operatingDays.value.get(dayCode.id) ?? 0,
      axis: { start, end, hours: hoursBetween(start, end), x, width: x(end) + 12, height: top + 8 },
      lanes,
      links,
    };
  })
);

function addSet(dayCode: DayCode) {
  const set = run((data) => addCrewSet(data, dayCode.id, newId));
  if (set) activeSet.set(dayCode.id, set.id);
}
function removeSet(set: CrewSet, number: number) {
  if (set.flightIds.length && !confirm(`セット${number}(${set.flightIds.length}便)を削除しますか？`)) return;
  run((data) => deleteCrewSet(data, set.id));
}
function toggle(active: CrewSet | undefined, flightId: Id) {
  if (!active) {
    notify('先にこのダイヤコードの「＋ セットを追加」を押してください。');
    return;
  }
  run((data) => toggleCrewFlight(data, active.id, flightId));
}
</script>

<template>
  <section class="panel">
    <div class="panel-title"><h2>乗員セット</h2></div>
    <label for="crew-sets-memo" class="staff-memo-label">メモ</label>
    <textarea id="crew-sets-memo" class="staff-memo" rows="3" placeholder="メモを入力" :value="store.data.staffMemos.crew" @change="onMemo"></textarea>
    <div class="staff-controls">
      <label>
        表示シーズン
        <select v-model="seasonKey" aria-label="表示シーズン">
          <option v-for="s in seasons" :key="s.key" :value="s.key">{{ s.key }}</option>
        </select>
      </label>
    </div>
    <p class="muted">各ダイヤコードでセットを選び、担当する便のバーをクリックしてください。もう一度押すと、その便をセットから外せます。勤務時間は最初の出発〜最後の到着に90分を足した時間です。</p>
  </section>

  <p v-if="!cards.length" class="panel">このシーズンにはダイヤコードがありません。</p>
  <section v-for="card in cards" :key="card.dayCode.id" class="panel staff-card" :data-crew-day-code="card.dayCode.code">
    <div class="panel-title">
      <h2>ダイヤコード {{ card.dayCode.code }} <small class="muted">運航 {{ card.days }}日</small></h2>
      <strong aria-live="polite">乗員 {{ card.used }}セット ／ 未割当 {{ card.unassigned }}便</strong>
      <button type="button" :disabled="!card.flights.length" @click="addSet(card.dayCode)">＋ セットを追加</button>
    </div>
    <div class="crew-set-groups">
      <div v-for="(set, index) in card.sets" :key="set.id" class="crew-set-chip" :style="{ '--crew-color': colorOf(index) }">
        <button type="button" :aria-pressed="set.id === card.active?.id" @click="activeSet.set(card.dayCode.id, set.id)">
          セット{{ index + 1 }} · {{ card.summaries[index].flights.length }}便<template v-if="card.summaries[index].dutyMinutes !== null"> · 勤務 {{ formatBlock(card.summaries[index].dutyMinutes!) }}</template>
        </button>
        <button type="button" :aria-label="`セット${index + 1}を削除`" @click="removeSet(set, index + 1)">×</button>
      </div>
    </div>
    <p v-if="!card.flights.length" class="muted">このダイヤコードには便がありません。</p>
    <div v-else class="staff-scroll">
      <div class="staff-chart" :style="{ width: card.axis.width + 'px', height: card.axis.height + 'px', '--chart-height': card.axis.height - 20 + 'px' }">
        <span v-for="h in card.axis.hours" :key="h" class="staff-hour" :style="{ left: card.axis.x(h) + 'px' }">{{ toClock(h % 1440).slice(0, 2) }}</span>
        <div v-for="lane in card.lanes" :key="lane.id" class="staff-lane" :style="{ top: lane.top + 'px', height: lane.height + 'px' }">
          <span class="staff-lane-label">{{ lane.label }}</span>
        </div>
        <svg class="staff-links" :width="card.axis.width" :height="card.axis.height" aria-hidden="true">
          <path v-for="link in card.links" :key="link.key" :d="link.d" :stroke="link.color" />
        </svg>
        <button
          v-for="bar in card.lanes.flatMap((l) => l.bars)"
          :key="bar.flight.id"
          type="button"
          class="staff-flight"
          :class="{ 'in-set': bar.set !== undefined }"
          :style="{
            left: bar.left + 'px',
            top: bar.top + 'px',
            width: bar.width + 'px',
            background: flightColor(bar.flight),
            color: textColorOn(flightColor(bar.flight)),
            '--crew-color': bar.set !== undefined ? colorOf(bar.set) : 'transparent',
          }"
          :aria-pressed="bar.set !== undefined"
          :title="`${bar.flight.flightNumber} ${bar.flight.from}→${bar.flight.to} ${bar.flight.dep}-${bar.flight.arr}`"
          @click="toggle(card.active, bar.flight.id)"
        >
          <b>{{ bar.flight.flightNumber }}</b>
          <span>{{ bar.flight.from }}-{{ bar.flight.to }} {{ bar.flight.dep }}</span>
          <span v-if="bar.set !== undefined" class="crew-set-number" :title="`セット${bar.set + 1}`">{{ bar.set + 1 }}</span>
        </button>
        <span
          v-for="link in card.links"
          :key="'label-' + link.key"
          class="staff-link-label"
          :class="{ overlap: link.overlap }"
          :style="{ left: link.labelX + 'px', top: link.labelY + 'px', '--crew-color': link.color }"
        >{{ link.label }}</span>
      </div>
    </div>
  </section>
</template>
