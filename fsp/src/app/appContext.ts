/**
 * 画面全体で共有する状態(選択中のシーズン・日付・強調表示など)と、ストアの受け渡し。
 * 画面の状態はデータ(ScheduleData)とは別で、保存しない。
 */
import { inject, reactive, ref } from 'vue';
import type { InjectionKey, Ref } from 'vue';
import type { Id, ScheduleData } from '../domain/types.ts';
import type { ScheduleStore } from './scheduleStore.ts';
import type { ReviewPageId } from '../ui/review/registry.ts';

export type PageId = 'schedule' | 'aog' | 'review' | 'versions' | 'settings' | 'help' | 'backup';

/** 一覧で選び、カレンダーで該当日を強調する対象。 */
export type Highlight =
  | { kind: 'dayCode'; id: Id }
  | { kind: 'weekRule'; id: Id }
  | { kind: 'event'; id: Id }
  | { kind: 'charter'; date?: string }
  /** エラー一覧の1行(同じ内容の課題)。key は issueGroupKey の値。 */
  | { kind: 'issue'; key: string }
  | null;

export function createUiState() {
  return reactive({
    page: 'schedule' as PageId,
    seasonKey: '',
    date: '',
    highlight: null as Highlight,
    /** 便の表とタイムラインで選んでいる便。 */
    selectedFlightId: '' as Id,
    /** 確認・出力画面で開いている項目と、表示期間(空なら選択中のシーズン全体)。 */
    reviewPage: 'integrated' as ReviewPageId,
    reviewFrom: '' as string,
    reviewTo: '' as string,
    /** 確認・出力の対象。空なら作成中のシーズン、そうでなければ版の id。 */
    reviewVersionId: '' as string,
    /** 版管理を開いたとき、最初に「最後の版以降の変更」を表示するシーズン。 */
    versionDiffSeason: '' as string,
  });
}

export type UiState = ReturnType<typeof createUiState>;

/**
 * 編集するダイヤコード。一覧で選んだダイヤコードがあればそれ、なければ選んだ日のダイヤコード。
 * (ダイヤコードを選ぶと、日付に関わらずそのコードを編集できる。日付を選ぶと、その日のコードの編集に戻る。)
 */
export const selectedDayCodeId = (ui: UiState): Id | '' =>
  ui.highlight?.kind === 'dayCode' ? ui.highlight.id : '';

/** 日付を選ぶ。ダイヤコードの選択は外れ、その日のダイヤコードの編集になる。 */
export function selectDate(ui: UiState, date: string): void {
  ui.date = date;
  if (ui.highlight?.kind === 'dayCode') ui.highlight = null;
}

export function createNotifier() {
  const message = ref('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    message,
    show(text: string) {
      message.value = text;
      clearTimeout(timer);
      timer = setTimeout(() => (message.value = ''), 4000);
    },
  };
}

export interface AppContext {
  store: ScheduleStore;
  ui: UiState;
  notify: (text: string) => void;
  /** 通知中のメッセージ(空なら非表示)。 */
  toastMessage: Ref<string>;
  newId: () => Id;
}

export const appContextKey: InjectionKey<AppContext> = Symbol('appContext');

export function useApp(): AppContext {
  const context = inject(appContextKey);
  if (!context) throw new Error('AppContext が提供されていません。');
  return context;
}

/**
 * データの変更を実行し、失敗したら利用者に知らせる。成功すれば戻り値、失敗すれば undefined。
 */
export function useAction() {
  const { store, notify } = useApp();
  function run<T>(fn: (data: ScheduleData) => T): T | undefined {
    try {
      return store.mutate(fn);
    } catch (error) {
      notify((error as Error).message);
      return undefined;
    }
  }
  /** 戻り値のない操作の成否を、true/false で返す。 */
  run.ok = (fn: (data: ScheduleData) => unknown): boolean => {
    try {
      store.mutate(fn);
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  };
  return run;
}
