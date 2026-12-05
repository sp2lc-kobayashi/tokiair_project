/**
 * 画面とデータをつなぐストア。
 * - データはメモリ上の reactive なオブジェクトを正とし、画面は必要な部分だけを再計算する。
 * - 変更は mutate() を通して行う。保存は少し遅らせ、連続した変更をまとめて書く。
 * - 取り消し・やり直しのため、変更前の状態を控える。
 */
import { reactive, ref, toRaw } from 'vue';
import type { ScheduleData } from '../domain/types.ts';
import type { ScheduleRepository } from '../repository/scheduleRepository.ts';

const SAVE_DELAY_MS = 300;
const HISTORY_LIMIT = 50;

export type SaveState = 'saved' | 'pending' | 'error';

export function createScheduleStore(repository: ScheduleRepository, initial: ScheduleData) {
  const data = reactive(initial) as ScheduleData;
  const saveState = ref<SaveState>('saved');
  const saveError = ref('');
  const undoStack: string[] = [];
  const redoStack: string[] = [];
  const canUndo = ref(false);
  const canRedo = ref(false);
  /** データが変わるたびに増える番号。重い計算を、追跡なしの生データで行うときの再計算の合図に使う。 */
  const version = ref(0);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const snapshot = () => JSON.stringify(toRaw(data));
  const restore = (text: string) => Object.assign(data, JSON.parse(text) as ScheduleData);
  const syncHistoryFlags = () => {
    version.value++;
    canUndo.value = undoStack.length > 0;
    canRedo.value = redoStack.length > 0;
  };

  async function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    try {
      await repository.save(toRaw(data));
      saveState.value = 'saved';
      saveError.value = '';
    } catch (error) {
      saveState.value = 'error';
      saveError.value =
        (error as Error).name === 'QuotaExceededError'
          ? 'ブラウザーの保存容量が不足しています。'
          : (error as Error).message;
    }
  }

  function scheduleSave(): void {
    saveState.value = 'pending';
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }

  /**
   * データを変更する。fn が例外を投げた場合は、変更前の状態に戻してから例外を投げ直す。
   * 戻り値は fn の戻り値。
   */
  function mutate<T>(fn: (data: ScheduleData) => T): T {
    const before = snapshot();
    let result: T;
    try {
      result = fn(data);
    } catch (error) {
      restore(before);
      throw error;
    }
    undoStack.push(before);
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
    syncHistoryFlags();
    scheduleSave();
    return result;
  }

  function undo(): void {
    const previous = undoStack.pop();
    if (previous === undefined) return;
    redoStack.push(snapshot());
    restore(previous);
    syncHistoryFlags();
    scheduleSave();
  }

  function redo(): void {
    const next = redoStack.pop();
    if (next === undefined) return;
    undoStack.push(snapshot());
    restore(next);
    syncHistoryFlags();
    scheduleSave();
  }

  /** 追跡なしの生データ。version と組み合わせて、重い計算に使う。 */
  const raw = () => toRaw(data);

  return { data, raw, version, saveState, saveError, canUndo, canRedo, mutate, undo, redo, flush };
}

export type ScheduleStore = ReturnType<typeof createScheduleStore>;
