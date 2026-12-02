/**
 * 画面全体で共有する状態(選択中のシーズン・日付・強調表示など)と、ストアの受け渡し。
 * 画面の状態はデータ(ScheduleData)とは別で、保存しない。
 */
import { inject, reactive, ref } from 'vue';
import type { InjectionKey, Ref } from 'vue';
import type { Id, ScheduleData } from '../domain/types.ts';
import type { ScheduleStore } from './scheduleStore.ts';

export type PageId = 'schedule' | 'aog' | 'review' | 'export' | 'versions' | 'settings';

/** 一覧で選び、カレンダーで該当日を強調する対象。 */
export type Highlight =
  | { kind: 'dayCode'; id: Id }
  | { kind: 'weekRule'; id: Id }
  | { kind: 'event'; id: Id }
  | { kind: 'charter' }
  | null;

export function createUiState() {
  return reactive({
    page: 'schedule' as PageId,
    seasonKey: '',
    date: '',
    highlight: null as Highlight,
    /** 一覧から明示的に選んで編集しているダイヤコード。空なら選んだ日のダイヤコードを編集する。 */
    editingDayCodeId: '' as Id,
    /** 便の表とタイムラインで選んでいる便。 */
    selectedFlightId: '' as Id,
  });
}

export type UiState = ReturnType<typeof createUiState>;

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
  return function run<T>(fn: (data: ScheduleData) => T): T | undefined {
    try {
      return store.mutate(fn);
    } catch (error) {
      notify((error as Error).message);
      return undefined;
    }
  };
}
