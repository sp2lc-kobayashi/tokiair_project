<!--
  路線別データ。旧画面の「路線別データ」と同じ構成:
  絞り込み(路線・集計単位・便名・表示・便の種類)、集計、路線(便)ごとの時刻表または提供座席数の月別表。
  運航日を開くと、月ごとのカレンダーで運航日が分かり、日を押すとダイヤ作成画面でその日を開く。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { selectDate, useApp } from '../../app/appContext.ts';
import { eachDate, weekdayOf } from '../../domain/dates.ts';
import { dayCodeColor } from '../../domain/display.ts';
import type { DateRange } from '../../domain/reports/common.ts';
import {
  buildRoutePatterns,
  defaultRouteFilter,
  filterRoutePatterns,
  groupDays,
  monthsOf,
  patternDates,
  routeGroups,
  routeKey,
  seatText,
  seatTotals,
} from '../../domain/reports/route.ts';
import type { RouteFilter, RoutePattern } from '../../domain/reports/route.ts';
import type { ScheduleData } from '../../domain/types.ts';

/** openable: 運航日のカレンダーの日を押すと、ダイヤ作成でその日を開く。版を見ているときは false(押せない)。 */
const props = defineProps<{ range: DateRange; data: ScheduleData; openable: boolean }>();
const { ui, store } = useApp();

const filter = reactive<RouteFilter>(defaultRouteFilter());
const view = ref<'timetable' | 'seats'>('timetable');

const patterns = computed(() => {
  return props.range.from > props.range.to ? [] : buildRoutePatterns(props.data, props.range);
});
const routes = computed(() => [...new Set(patterns.value.map(routeKey))]);
const flightNumbers = computed(() =>
  [...new Set(patterns.value.map((p) => p.flightNumber))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
);
// 期間やデータが変わって無くなった路線・便名は、絞り込みから外す。
watch([routes, flightNumbers], () => {
  filter.routes = filter.routes.filter((r) => routes.value.includes(r));
  if (!flightNumbers.value.includes(filter.flight)) filter.flight = '';
});

const byFlight = computed(() => filter.group === 'flight');
const filtered = computed(() => filterRoutePatterns(patterns.value, filter));
const groups = computed(() => routeGroups(props.data, filtered.value, byFlight.value));
const overall = computed(() => seatTotals(filtered.value.flatMap((p) => [...p.days.values()])));
const months = computed(() => monthsOf(props.range));
const monthLabel = (m: string) => m.replace('-', '年') + '月';

// 路線の複数選択(旧画面と同じ details + チェックボックス)。
const routeMenu = ref<HTMLDetailsElement | null>(null);
const routeTitle = computed(() => (filter.routes.length ? filter.routes.join('、') : 'すべての路線'));
function toggleRoute(route: string) {
  filter.routes = filter.routes.includes(route) ? filter.routes.filter((r) => r !== route) : [...filter.routes, route];
}
function onPointerDown(event: PointerEvent) {
  if (routeMenu.value?.open && !routeMenu.value.contains(event.target as Node)) routeMenu.value.open = false;
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown));
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown));

// 運航日のカレンダー(開いた時刻パターンだけ描く)。
const opened = ref(new Set<string>());
function onToggle(event: Event, pattern: RoutePattern) {
  const open = (event.target as HTMLDetailsElement).open;
  const next = new Set(opened.value);
  if (open) next.add(pattern.id);
  else next.delete(pattern.id);
  opened.value = next;
}
interface MonthCells {
  month: string;
  label: string;
  blanks: number;
  days: Array<{ date: string; day: number }>;
}
function monthCells(): MonthCells[] {
  return months.value.map((month) => {
    const [year, number] = month.split('-').map(Number);
    const first = `${month}-01`;
    const last = `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`;
    return {
      month,
      label: `${year}年 ${number}月`,
      blanks: weekdayOf(first),
      days: eachDate(first, last).map((date) => ({ date, day: Number(date.slice(8)) })),
    };
  });
}
const calendars = computed(monthCells);
const dayTitle = (p: RoutePattern, date: string) => {
  const d = p.days.get(date)!;
  return `${date} ${p.flightNumber} ${p.dep}–${p.arr} ／ ${d.code} ／ ${d.machine} ／ 提供 ${d.seats === null ? '未設定' : `${d.seats}席`}`;
};

/** その日のダイヤ作成画面を開く。 */
function openDay(date: string) {
  const season = store.data.seasons.find((s) => s.start <= date && date <= s.end);
  if (season) ui.seasonKey = season.key;
  selectDate(ui, date);
  ui.page = 'schedule';
}
</script>

<template>
  <div class="route-panel">
    <div class="panel route-timetable-controls">
      <div class="route-filter-field">
        <span>路線</span>
        <details id="route-timetable-route" ref="routeMenu">
          <summary id="route-timetable-route-title" :title="routeTitle">{{ routeTitle }}</summary>
          <div id="route-timetable-route-options">
            <label><input type="checkbox" :checked="!filter.routes.length" @change="filter.routes = []" />すべての路線</label>
            <label v-for="route in routes" :key="route">
              <input type="checkbox" :checked="filter.routes.includes(route)" @change="toggleRoute(route)" />{{ route }}
            </label>
          </div>
        </details>
      </div>
      <label>
        集計単位
        <select v-model="filter.group">
          <option value="route">路線別</option>
          <option value="flight">便別</option>
        </select>
      </label>
      <label v-if="byFlight">
        便名
        <select v-model="filter.flight">
          <option value="">すべての便</option>
          <option v-for="f in flightNumbers" :key="f" :value="f">{{ f }}</option>
        </select>
      </label>
      <label>
        表示
        <select v-model="view">
          <option value="timetable">ダイヤ一覧</option>
          <option value="seats">提供座席数</option>
        </select>
      </label>
      <label>
        便の種類
        <select v-model="filter.kind">
          <option value="">すべて</option>
          <option value="regular">定期便</option>
          <option value="charter">チャーター</option>
        </select>
      </label>
    </div>

    <div class="route-timetable-summary">
      <span><b>{{ new Set(filtered.map(routeKey)).size }}</b> 路線</span>
      <span><b>{{ filtered.length }}</b> 時刻パターン</span>
      <span><b>{{ overall.flights.toLocaleString('ja-JP') }}</b> 運航便</span>
      <span><b>{{ overall.seats.toLocaleString('ja-JP') }}</b> 提供席<template v-if="overall.missing"> ＋ 未設定{{ overall.missing }}便</template></span>
    </div>
    <p class="muted">
      提供座席数は機種別の座席設定から求めます(座席数変更の反映は未実装)。「運航日」を開くと各日を確認できます<template v-if="openable">。日を押すとその日のダイヤを開きます</template>。
    </p>

    <div v-if="!groups.length" class="panel muted">この条件に該当する運航はありません。</div>

    <template v-else-if="view === 'timetable'">
      <section v-for="group in groups" :key="group.key" class="panel route-timetable-card">
        <h2>{{ group.title }} <small>{{ group.subtitle }}</small></h2>
        <div class="scroll">
          <table class="route-timetable-table">
            <colgroup>
              <col class="col-name" /><col class="col-time" /><col class="col-time" /><col class="col-machine" /><col class="col-code" />
              <col class="col-count" /><col class="col-seats" /><col />
            </colgroup>
            <thead>
              <tr>
                <th>{{ byFlight ? '路線' : '便名' }}</th><th>出発</th><th>到着</th><th>機材</th><th>コード</th>
                <th>期間便数</th><th>期間提供席数</th><th>運航日</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in group.patterns" :key="p.id">
                <td>
                  <strong>{{ byFlight ? `${p.from} → ${p.to}` : p.flightNumber }}</strong>
                  <small v-if="p.kind === 'charter'" class="route-charter-tag">チャーター</small>
                </td>
                <td class="route-flight-time">{{ p.dep }}</td>
                <td class="route-flight-time">{{ p.arr }}</td>
                <td class="route-machine-list"><template v-for="(m, i) in [...p.machines]" :key="m"><br v-if="i" />{{ m }}</template></td>
                <td>
                  <div class="route-code-list">
                    <span v-for="code in [...p.codes].sort()" :key="code" class="route-code-label" :style="{ background: dayCodeColor(code) }">{{ code }}</span>
                  </div>
                </td>
                <td>{{ p.days.size.toLocaleString('ja-JP') }}便</td>
                <td class="route-seat-total">{{ seatText(seatTotals([...p.days.values()])) }}</td>
                <td>
                  <details @toggle="onToggle($event, p)">
                    <summary>
                      <b>{{ p.days.size }}日</b> ／ {{ patternDates(p).weekdays }}
                      <small>{{ patternDates(p).first }} 〜 {{ patternDates(p).last }}</small>
                    </summary>
                    <div v-if="opened.has(p.id)" class="route-operation-months">
                      <div v-for="cal in calendars" :key="cal.month" class="route-operation-month">
                        <strong>{{ cal.label }}</strong>
                        <div>
                          <span v-for="w in '日月火水木金土'" :key="w" class="route-month-weekday">{{ w }}</span>
                          <span v-for="n in cal.blanks" :key="`b${n}`"></span>
                          <template v-for="d in cal.days" :key="d.date">
                            <template v-if="p.days.has(d.date)">
                              <button
                                v-if="openable"
                                type="button"
                                :title="dayTitle(p, d.date)"
                                :aria-label="`${d.date} のダイヤを開く`"
                                @click="openDay(d.date)"
                              >{{ d.day }}</button>
                              <span v-else class="route-month-on" :title="dayTitle(p, d.date)">{{ d.day }}</span>
                            </template>
                            <span v-else class="route-month-off">{{ d.day }}</span>
                          </template>
                        </div>
                      </div>
                    </div>
                  </details>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th colspan="5">{{ byFlight ? '便別' : '路線別' }}合計</th>
                <td>{{ seatTotals(groupDays(group)).flights.toLocaleString('ja-JP') }}便</td>
                <td class="route-seat-total"><strong>{{ seatText(seatTotals(groupDays(group))) }}</strong></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </template>

    <section v-else class="panel route-timetable-card">
      <h2>{{ byFlight ? '便別' : '路線別' }} 提供座席数</h2>
      <p class="muted">{{ byFlight ? '便名ごとに集計。' : '出発地 → 到着地の片道ごとに集計。' }}座席ブロックは確認済みの席数です(座席数変更は未実装のため、今は常に0席)。</p>
      <div class="scroll">
        <table class="route-seat-table">
          <thead>
            <tr>
              <th>{{ byFlight ? '便名' : '路線' }}</th><th>運航便数</th><th>機材座席数</th><th>座席ブロック</th><th>期間提供座席数</th>
              <th v-for="m in months" :key="m">{{ monthLabel(m) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="group in groups" :key="group.key">
              <td><strong>{{ group.title }}</strong><small>{{ group.subtitle }}</small></td>
              <td>{{ seatTotals(groupDays(group)).flights.toLocaleString('ja-JP') }}便</td>
              <td>{{ seatText(seatTotals(groupDays(group)), true) }}</td>
              <td>{{ seatTotals(groupDays(group)).blocked.toLocaleString('ja-JP') }}席</td>
              <td class="route-seat-total">{{ seatText(seatTotals(groupDays(group))) }}</td>
              <td v-for="m in months" :key="m">
                {{ seatText(seatTotals(group.patterns.flatMap((p) => [...p.days.entries()]).filter(([d]) => d.startsWith(m)).map(([, v]) => v))) }}
                <small>{{ group.patterns.reduce((n, p) => n + [...p.days.keys()].filter((d) => d.startsWith(m)).length, 0) }}便</small>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th>合計</th>
              <td>{{ overall.flights.toLocaleString('ja-JP') }}便</td>
              <td>{{ seatText(overall, true) }}</td>
              <td>{{ overall.blocked.toLocaleString('ja-JP') }}席</td>
              <td class="route-seat-total">{{ seatText(overall) }}</td>
              <td v-for="m in months" :key="m">
                {{ seatText(seatTotals(filtered.flatMap((p) => [...p.days.entries()]).filter(([d]) => d.startsWith(m)).map(([, v]) => v))) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  </div>
</template>
