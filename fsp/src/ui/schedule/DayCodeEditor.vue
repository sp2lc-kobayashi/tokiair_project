<!--
  ダイヤコードの編集。旧画面と同じ並び(課題・統計・タイムライン・運航便の編集)とマークアップ。
  ここでの変更は、このコードで運航する全ての日に反映されるため、その日数を先頭に示す。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { checkDay } from '../../domain/checks.ts';
import { seatsOf } from '../../domain/display.ts';
import { setDayCodeTurn } from '../../domain/operations.ts';
import { addDays } from '../../domain/dates.ts';
import { flightsOfDayCode, resolveDay } from '../../domain/resolve.ts';
import { formatBlock, toMinutes } from '../../domain/time.ts';
import type { DayCode } from '../../domain/types.ts';
import FlightTable from './FlightTable.vue';
import FlightTimeline from './FlightTimeline.vue';
import { useSchedule } from './useSchedule.ts';

const props = defineProps<{ dayCode: DayCode }>();
const { ui } = useApp();
const run = useAction();
const { data, season, usage, resolution } = useSchedule();

const flights = computed(() => flightsOfDayCode(data, props.dayCode));
/** このコードが選んだ日の運航か(そうでなければ、一覧から選んで編集している)。 */
const isDayCode = computed(() => resolution.value?.dayCode.id === props.dayCode.id);
const days = computed(() => usage.value.get(props.dayCode.id) ?? 0);
const dayEvents = computed(() =>
  isDayCode.value ? data.events.filter((e) => e.start <= ui.date && ui.date <= e.end) : []
);

/** 前日の運航の便(選んだ日のダイヤコードを編集しているときだけ。シーズンの初日は前のシーズンを見ない)。 */
const previousDayFlights = computed(() => {
  if (!isDayCode.value || !season.value || ui.date <= season.value.start) return undefined;
  const previous = resolveDay(data, addDays(ui.date, -1));
  return previous ? flightsOfDayCode(data, previous.dayCode) : undefined;
});

const issues = computed(() =>
  checkDay(flights.value, props.dayCode, ui.date, {
    airports: data.airports,
    aircraft: data.aircraft,
    events: dayEvents.value,
    minTurnMinutes: data.turnSettings.minMinutes,
    previousDayFlights: previousDayFlights.value,
  })
);
const warnings = computed(() => issues.value.filter((i) => i.severity === 'error').length);
const cautions = computed(() => issues.value.filter((i) => i.severity === 'warning').length);
const issueFlightIds = computed(() => new Set(issues.value.filter((i) => i.severity === 'error').flatMap((i) => i.flightIds)));

const block = computed(() => flights.value.reduce((sum, f) => sum + Math.max(0, toMinutes(f.arr) - toMinutes(f.dep)), 0));
const machineBlocks = computed(() =>
  data.aircraft.map((a) => ({
    name: a.registration,
    block: flights.value
      .filter((f) => f.aircraftId === a.id)
      .reduce((sum, f) => sum + Math.max(0, toMinutes(f.arr) - toMinutes(f.dep)), 0),
  }))
);

/** 機材ごとの便数(旧画面の machine-flight-counts)。 */
const machineCounts = computed(() => {
  const rows = data.aircraft.map((a) => ({ name: a.registration, count: flights.value.filter((f) => f.aircraftId === a.id).length }));
  const unassigned = flights.value.filter((f) => !f.aircraftId || !data.aircraft.some((a) => a.id === f.aircraftId)).length;
  if (unassigned) rows.push({ name: '未割当', count: unassigned });
  return rows;
});

/** 提供座席数。機種ごとの座席数で数え、座席数が分からない便は別に数える。 */
const seats = computed(() => {
  let total = 0;
  let unknown = 0;
  for (const f of flights.value) {
    const value = seatsOf(data.aircraft.find((a) => a.id === f.aircraftId), data.aircraftTypes);
    if (value === null) unknown++;
    else total += value;
  }
  return { total, unknown };
});

const turnInput = ref<HTMLInputElement>();
function setTurn(value: string) {
  if (!run.ok((d) => setDayCodeTurn(d, props.dayCode.id, Number(value))) && turnInput.value)
    turnInput.value.value = String(props.dayCode.settings.turnMinutes);
}
</script>

<template>
  <p class="notice code-impact" :class="{ 'code-impact-unplaced': !days }">
    <strong>ダイヤコード「{{ dayCode.code }}」を編集中。</strong>
    <template v-if="days">このコードを編集すると、このコードで運航する{{ days }}日すべてに反映されます。</template>
    <template v-else>このコードはカレンダーに配置されていません(作業用)。</template>
  </p>

  <div id="period-diagnostics">
    <div id="issues" class="period-issues" aria-live="polite">
      <div v-for="(issue, index) in issues" :key="index" class="issue" :class="issue.severity" @click="ui.selectedFlightId = issue.flightIds[0] ?? ''">
        <strong class="issue-severity">{{ issue.severity === 'error' ? 'Warning' : 'Caution' }}</strong> {{ issue.message }}
      </div>
      <div v-if="!issues.length" class="good">設定した条件内で、当日の不整合はありません。</div>
    </div>
  </div>

  <section id="stats" class="stats" aria-label="検討結果">
    <div class="stat">
      <small>運航便数</small><strong>{{ flights.length }} 便</strong><small></small>
      <div id="machine-flight-counts" class="machine-flight-counts">
        <span v-for="m in machineCounts" :key="m.name">{{ m.name }} <b>{{ m.count }}便</b></span>
      </div>
    </div>
    <div id="flight-seat-stat" class="stat">
      <small>提供座席数</small><strong>{{ seats.total.toLocaleString() }} 席</strong>
      <small>{{ seats.unknown ? `座席未設定 ${seats.unknown}便` : '機種別の座席数を反映' }}</small>
    </div>
    <div class="stat">
      <small>総運航時間</small><strong>{{ Math.floor(block / 60) }}時間{{ block % 60 }}分</strong><small></small>
      <div class="machine-block-summary" aria-label="機材別 総ブロックタイム">
        <span v-for="m in machineBlocks" :key="m.name"><span>{{ m.name }}</span><b>{{ formatBlock(m.block) }}</b></span>
      </div>
    </div>
    <div class="stat">
      <small>エラー</small><strong>{{ issues.length }} 件</strong>
      <small>Warning {{ warnings }} ／ Caution {{ cautions }}</small>
    </div>
  </section>

  <FlightTimeline :day-code="dayCode" :flights="flights" :issue-flight-ids="issueFlightIds" :events="dayEvents" />
  <FlightTable :day-code="dayCode" :flights="flights" :issue-flight-ids="issueFlightIds" />

  <section class="panel code-settings">
    <div class="panel-title"><h2>このダイヤコードの設定</h2></div>
    <div class="actions">
      <label>折り返し時間（分）
        <input id="turn" ref="turnInput" type="number" :min="data.turnSettings.minMinutes" max="240" :value="dayCode.settings.turnMinutes" @change="setTurn(($event.target as HTMLInputElement).value)" />
      </label>
      <span class="muted">運用制約 {{ dayCode.settings.constraints.length }}件(制約の編集は、設定画面の移行時に追加します)</span>
    </div>
  </section>
</template>
