<!--
  運航カレンダー。旧画面の #main-operation-calendar と同じマークアップで、旧画面のスタイルがそのまま効く。
  旧画面にない表示は2つだけ: カレンダーで指定した日の印(cal-letter-pinned)と、一覧で選んだ対象の強調(calendar-highlighted)。
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApp } from '../../app/appContext.ts';
import { dayCodeColor, eventColor } from '../../domain/display.ts';
import type { CalendarDay } from '../../domain/seasonView.ts';
import { useSchedule } from './useSchedule.ts';

const { ui } = useApp();
const { data, season, calendar, totals, highlightedDates } = useSchedule();
const open = ref(true);

const HEAD = ['日', '月', '火', '水', '木', '金', '土'];

interface Cell {
  key: string;
  day: CalendarDay | null;
  /** シーズン外の日(表示のみ)。 */
  outside?: { date: string; dayOfMonth: number; weekday: number };
}

/** シーズンにかかる月ごとに、日曜始まりの並びを作る。シーズン外の日は無効の日として並べる。 */
const months = computed(() => {
  const s = season.value;
  if (!s) return [];
  const byDate = new Map(calendar.value.map((d) => [d.date, d]));
  const result: Array<{ prefix: string; year: number; month: number; cells: Cell[]; count: number; seatText: string; seatHint: string }> = [];
  let cursor = Date.UTC(Number(s.start.slice(0, 4)), Number(s.start.slice(5, 7)) - 1, 1);
  const last = s.end.slice(0, 7);
  while (new Date(cursor).toISOString().slice(0, 7) <= last) {
    const first = new Date(cursor);
    const year = first.getUTCFullYear();
    const month = first.getUTCMonth() + 1;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells: Cell[] = [];
    for (let i = 0; i < first.getUTCDay(); i++) cells.push({ key: `e${i}`, day: null });
    for (let d = 1; d <= count; d++) {
      const date = `${prefix}-${String(d).padStart(2, '0')}`;
      const day = byDate.get(date) ?? null;
      cells.push(
        day
          ? { key: date, day }
          : { key: date, day: null, outside: { date, dayOfMonth: d, weekday: (first.getUTCDay() + d - 1) % 7 } }
      );
    }
    const tail = (first.getUTCDay() + count) % 7;
    for (let i = tail; i && i < 7; i++) cells.push({ key: `t${i}`, day: null });
    const monthTotals = totals.value.byMonth.get(prefix);
    const flights = monthTotals?.flights ?? 0;
    const seatsUnknown = monthTotals?.seatsUnknown ?? 0;
    result.push({
      prefix,
      year,
      month,
      cells,
      count: flights,
      seatText:
        seatsUnknown && seatsUnknown === flights
          ? '座席未設定'
          : `${(monthTotals?.seats ?? 0).toLocaleString('ja-JP')}席${seatsUnknown ? '*' : ''}`,
      seatHint: `提供座席数${seatsUnknown ? `（座席数未設定 ${seatsUnknown}便）` : ''}`,
    });
    first.setUTCMonth(first.getUTCMonth() + 1);
    cursor = first.getTime();
  }
  return result;
});

const aircraftName = (id: string) => data.aircraft.find((a) => a.id === id)?.registration ?? '';

function label(day: CalendarDay): string {
  const code = day.resolution?.dayCode.code;
  return (
    day.date +
    (day.holiday ? ` ${day.holiday}` : '') +
    (code ? ` ／ ダイヤ ${code}（${day.resolution!.source === 'calendar' ? 'カレンダーで指定' : '週ダイヤ'}）` : ' ／ 運航なし') +
    (day.issues.length
      ? ` ／ チェック ${day.issues.length}件\n` +
        day.issues.map((i) => `${i.severity === 'error' ? 'Warning' : 'Caution'} ${i.message}`).join('\n')
      : '') +
    (day.charters.length
      ? ' ／ チャーター ' + day.charters.map((f) => `${f.from}−${f.to} ${f.dep}〜${f.arr}`).join('、')
      : '') +
    day.events.map((e) => ` ／ ${aircraftName(e.aircraftId)} ${e.title}`).join('')
  );
}

function eventEdge(day: CalendarDay, edge: 'start' | 'end'): boolean {
  if (!day.events.length || !season.value) return false;
  const dayOfMonth = Number(day.date.slice(8));
  const monthEnd = new Date(Date.UTC(Number(day.date.slice(0, 4)), Number(day.date.slice(5, 7)), 0)).getUTCDate();
  return edge === 'start'
    ? day.weekday === 0 || dayOfMonth === 1 || day.date === season.value.start || day.events[0].start === day.date
    : day.weekday === 6 || dayOfMonth === monthEnd || day.date === season.value.end || day.events[0].end === day.date;
}

function select(day: CalendarDay) {
  ui.date = day.date;
  ui.editingDayCodeId = '';
}
</script>

<template>
  <details id="main-operation-calendar" class="panel" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary>運航カレンダー</summary>
    <section class="sidebar-calendar">
      <p class="calendar-legend">
        <span><span class="cal-letter" :style="{ background: dayCodeColor('A') }">A</span> 週ダイヤで運航</span>
        <span><span class="cal-letter cal-letter-pinned" :style="{ background: dayCodeColor('A') }">A</span> カレンダーで指定</span>
      </p>
      <div id="calendar-grid" class="calendar-grid season-calendar">
        <section v-for="month in months" :key="month.prefix" class="calendar-month-card" :data-month="month.prefix">
          <h3>
            {{ month.year }}<span>年</span> {{ month.month }}<span>月</span>
            <span class="calendar-month-count" style="margin-left: 6px; white-space: nowrap" title="表示期間内の定期便とチャーターの合計">{{ month.count.toLocaleString('ja-JP') }}便</span>
            <span class="calendar-month-seats" style="white-space: nowrap" :title="month.seatHint" :aria-label="`${month.seatHint} ${month.seatText}`">／ {{ month.seatText }}</span>
          </h3>
          <div class="month-grid">
            <div v-for="(h, i) in HEAD" :key="h" class="cal-head" :class="{ sun: i === 0, sat: i === 6 }">{{ h }}</div>
            <template v-for="cell in month.cells" :key="cell.key">
              <button
                v-if="cell.day"
                class="cal-day"
                :class="{
                  'charter-calendar-day': cell.day.charters.length,
                  sun: !!cell.day.holiday || cell.day.weekday === 0,
                  sat: !cell.day.holiday && cell.day.weekday === 6,
                  selected: ui.date === cell.day.date,
                  'has-flights': cell.day.totals.flights > 0,
                  'event-calendar-day': cell.day.events.length,
                  'event-range-start': eventEdge(cell.day, 'start'),
                  'event-range-end': eventEdge(cell.day, 'end'),
                  'calendar-highlighted': highlightedDates.has(cell.day.date),
                }"
                :style="{ '--event-color': cell.day.events.length ? eventColor(cell.day.events[0], data.aircraft) : 'transparent' }"
                :data-calendar-date="cell.day.date"
                :aria-label="label(cell.day)"
                :title="label(cell.day)"
                @click="select(cell.day)"
              >
                <b>{{ Number(cell.day.date.slice(8)) }}</b>
                <i v-if="cell.day.charters.length" class="calendar-charter-mark" aria-label="チャーターあり">✈</i>
                <i
                  v-if="cell.day.issues.length"
                  class="calendar-issue-dot"
                  :class="cell.day.issues.some((i) => i.severity === 'error') ? 'is-warning' : 'is-caution'"
                >!{{ cell.day.issues.length }}</i>
                <span v-if="cell.day.events.length > 1" class="calendar-event-overlap" :aria-label="`イベント${cell.day.events.length}件`">
                  <i v-for="e in cell.day.events" :key="e.id" :style="{ background: eventColor(e, data.aircraft) }"></i>
                  <em>{{ cell.day.events.length }}</em>
                </span>
                <span class="cal-holiday">{{ cell.day.holiday }}</span>
                <span v-if="cell.day.resolution" class="cal-applied-name" :data-applied-name="cell.day.resolution.dayCode.code">
                  <span
                    class="cal-letter"
                    :class="{ 'cal-letter-pinned': cell.day.resolution.source === 'calendar' }"
                    :style="{ background: dayCodeColor(cell.day.resolution.dayCode.code) }"
                  >{{ cell.day.resolution.dayCode.code }}</span>
                </span>
              </button>
              <button
                v-else-if="cell.outside"
                class="cal-day"
                :class="{ sun: cell.outside.weekday === 0, sat: cell.outside.weekday === 6 }"
                disabled
                :aria-label="`${cell.outside.date} ／ 期間外`"
              >
                <b>{{ cell.outside.dayOfMonth }}</b>
              </button>
              <div v-else class="cal-empty"></div>
            </template>
          </div>
        </section>
      </div>
    </section>
  </details>
</template>
