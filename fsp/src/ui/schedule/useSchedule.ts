/**
 * ダイヤ作成画面の部品が共通で使う、選択中のシーズン・日付・ダイヤコードと、カレンダーの計算結果。
 * 計算は computed にまとめ、データが変わったときだけ再計算する。
 */
import { computed, inject, provide, toRaw } from 'vue';
import type { InjectionKey } from 'vue';
import { useApp } from '../../app/appContext.ts';
import type { Issue } from '../../domain/checks.ts';
import { resolveDay } from '../../domain/resolve.ts';
import { seasonCalendar, seasonTotals } from '../../domain/seasonView.ts';
import type { DateString } from '../../domain/types.ts';

export interface IssueGroup {
  key: string;
  severity: Issue['severity'];
  message: string;
  dates: DateString[];
}

/** 同じ内容の課題を同じ行にまとめるための鍵。 */
export const issueGroupKey = (issue: Issue): string => `${issue.severity}|${issue.message}`;

function createScheduleView() {
  const { store, ui } = useApp();
  const data = store.data;

  const season = computed(() => data.seasons.find((s) => s.key === ui.seasonKey) ?? null);
  // 一覧・プルダウンでは名前順(A, B, C… / A2 は A10 より前)に並べる。保存データの順は変えない。
  const dayCodes = computed(() =>
    data.dayCodes
      .filter((d) => d.seasonKey === ui.seasonKey)
      .sort((a, b) => a.code.localeCompare(b.code, 'ja', { numeric: true }))
  );
  const weekRules = computed(() => data.weekRules.filter((r) => r.seasonKey === ui.seasonKey));
  const seasonEvents = computed(() => {
    const s = season.value;
    return s ? data.events.filter((e) => e.end >= s.start && e.start <= s.end) : [];
  });
  // カレンダーはシーズンの全日付を計算するので、変更の追跡を通さず生データで計算し、
  // データが変わったこと(store.version)だけを再計算の合図にする。
  const calendar = computed(() => {
    void store.version.value;
    return season.value ? seasonCalendar(store.raw(), toRaw(season.value)) : [];
  });
  const totals = computed(() => seasonTotals(calendar.value));
  const resolution = computed(() => (ui.date ? resolveDay(data, ui.date) : null));

  /** ダイヤコードごとの運航日数(シーズン内)。 */
  const usage = computed(() => {
    const counts = new Map<string, number>();
    for (const day of calendar.value)
      if (day.resolution)
        counts.set(day.resolution.dayCode.id, (counts.get(day.resolution.dayCode.id) ?? 0) + 1);
    return counts;
  });

  /** 一覧で選んだ対象に当たる日。 */
  const highlightedDates = computed(() => {
    const h = ui.highlight;
    const dates = new Set<DateString>();
    if (!h) return dates;
    for (const day of calendar.value) {
      const hit =
        (h.kind === 'dayCode' && day.resolution?.dayCode.id === h.id) ||
        (h.kind === 'weekRule' &&
          day.resolution?.source === 'weekRule' &&
          data.weekRules.some(
            (r) =>
              r.id === h.id &&
              day.date >= r.start &&
              day.date <= r.end &&
              r.weekdays.includes(day.weekday)
          )) ||
        (h.kind === 'issue' && day.issues.some((i) => issueGroupKey(i) === h.key)) ||
        (h.kind === 'event' && day.events.some((e) => e.id === h.id)) ||
        (h.kind === 'charter' && day.charters.length > 0 && (!h.date || h.date === day.date));
      if (hit) dates.add(day.date);
    }
    return dates;
  });

  /** シーズン内の課題を、同じ内容ごとにまとめたもの(重大なものから、日付の早い順)。 */
  const issueGroups = computed(() => {
    const groups = new Map<string, IssueGroup>();
    for (const day of calendar.value)
      for (const issue of day.issues) {
        const key = issueGroupKey(issue);
        const group = groups.get(key) ?? { key, severity: issue.severity, message: issue.message, dates: [] };
        group.dates.push(day.date);
        groups.set(key, group);
      }
    return [...groups.values()].sort(
      (a, b) => Number(b.severity === 'error') - Number(a.severity === 'error') || a.dates[0].localeCompare(b.dates[0])
    );
  });

  return { data, season, dayCodes, weekRules, seasonEvents, calendar, totals, resolution, usage, highlightedDates, issueGroups };
}

type ScheduleView = ReturnType<typeof createScheduleView>;
const scheduleViewKey: InjectionKey<ScheduleView> = Symbol('scheduleView');

/** ダイヤ作成画面で一度だけ呼び、計算結果を画面内の部品で共有する。 */
export function provideSchedule(): ScheduleView {
  const view = createScheduleView();
  provide(scheduleViewKey, view);
  return view;
}

/** provideSchedule() で用意した計算結果を受け取る。 */
export function useSchedule(): ScheduleView {
  const view = inject(scheduleViewKey);
  if (!view) throw new Error('provideSchedule() が呼ばれていません。');
  return view;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
export const weekdayLabel = (weekday: number): string => WEEKDAY_LABELS[weekday];

/** '2026-11-24' → '11/24(火)' */
export function formatDay(date: DateString): string {
  const [, m, d] = date.split('-').map(Number);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return `${m}/${d}(${WEEKDAY_LABELS[weekday]})`;
}

/** 曜日の並び(日曜始まり)を「日月金土」のように。 */
export const formatWeekdays = (weekdays: number[]): string =>
  [...weekdays]
    .sort((a, b) => a - b)
    .map(weekdayLabel)
    .join('');
