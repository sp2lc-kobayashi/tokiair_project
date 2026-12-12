/**
 * 乗員セット・運航管理者セット・整備士セットの画面で使う、ダイヤコード1つ分のタイムラインの配置計算。
 * 横軸は分を固定の幅(PX_PER_MINUTE)で並べ、横スクロールで見る。座標を計算で決めるので、つなぎ線も DOM を測らずに描ける。
 */
import { computed, ref, watch } from 'vue';
import type { Ref } from 'vue';
import { resolveDay } from '../../domain/resolve.ts';
import { toMinutes } from '../../domain/time.ts';
import type { Aircraft, Flight, Id, ScheduleData } from '../../domain/types.ts';
import { useApp } from '../../app/appContext.ts';

export const PX_PER_MINUTE = 1.2;
/** 機材名の列の幅。 */
export const LABEL_WIDTH = 120;
export const BAR_HEIGHT = 40;
export const LAYER_HEIGHT = 48;
export const LANE_PADDING = 8;

export interface FlightLane {
  /** 機材 id。未割り当ての便の行は ''。 */
  id: Id;
  label: string;
  flights: Array<{ flight: Flight; layer: number }>;
  layers: number;
}

/** 機材ごとの行。重なる便は別の段に置く。便の無い機材は出さない。 */
export function flightLanes(flights: Flight[], aircraft: Aircraft[]): FlightLane[] {
  const lanes: FlightLane[] = [];
  const rows: Array<{ id: Id; label: string }> = [...aircraft.map((a) => ({ id: a.id, label: a.registration })), { id: '', label: '未割り当て' }];
  for (const row of rows) {
    const list = flights.filter((f) => (f.aircraftId ?? '') === row.id).sort((a, b) => toMinutes(a.dep) - toMinutes(b.dep));
    if (!list.length) continue;
    const ends: number[] = [];
    const placed = list.map((flight) => {
      let layer = ends.findIndex((end) => end <= toMinutes(flight.dep));
      if (layer < 0) layer = ends.length;
      ends[layer] = Math.max(toMinutes(flight.arr), toMinutes(flight.dep) + 1);
      return { flight, layer };
    });
    lanes.push({ ...row, flights: placed, layers: ends.length });
  }
  return lanes;
}

/** 表示する時間帯(1時間単位に丸める)。 */
export function axisRange(minStart: number, minEnd: number, times: number[][]): { start: number; end: number } {
  const starts = times.map((t) => t[0]);
  const ends = times.map((t) => t[1]);
  return {
    start: Math.max(0, Math.floor(Math.min(minStart, ...starts) / 60) * 60),
    end: Math.min(1440, Math.ceil(Math.max(minEnd, ...ends) / 60) * 60),
  };
}

export const hoursBetween = (start: number, end: number): number[] =>
  Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);

/** 画面で選ぶシーズンと、そのシーズンのダイヤコード(コード順)。運航日数も添える。 */
export function useSeasonDayCodes() {
  const { store, ui } = useApp();
  const seasonKey: Ref<string> = ref(ui.seasonKey);
  watch(
    () => ui.seasonKey,
    (key) => (seasonKey.value = key)
  );
  const seasons = computed(() => [...store.data.seasons].sort((a, b) => a.start.localeCompare(b.start)));
  const dayCodes = computed(() =>
    store.data.dayCodes
      .filter((d) => d.seasonKey === seasonKey.value)
      .sort((a, b) => a.code.localeCompare(b.code, 'ja', { numeric: true }))
  );
  /** ダイヤコードごとの運航日数(週ダイヤ・カレンダーの指定から)。 */
  const operatingDays = computed(() => {
    void store.version.value;
    return countOperatingDays(store.raw(), seasonKey.value);
  });
  return { seasonKey, seasons, dayCodes, operatingDays };
}

function countOperatingDays(data: ScheduleData, key: string): Map<Id, number> {
  const counts = new Map<Id, number>();
  const season = data.seasons.find((s) => s.key === key);
  if (!season) return counts;
  for (let t = Date.parse(`${season.start}T00:00:00Z`); t <= Date.parse(`${season.end}T00:00:00Z`); t += 86400000) {
    const id = resolveDay(data, new Date(t).toISOString().slice(0, 10))?.dayCode.id;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
