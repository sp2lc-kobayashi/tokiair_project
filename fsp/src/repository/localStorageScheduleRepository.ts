import { emptyScheduleData } from '../domain/types.ts';
import type { ScheduleData } from '../domain/types.ts';
import type { ScheduleRepository } from './scheduleRepository.ts';

/** localStorageのうち、このリポジトリが使う部分。 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 新データのキーの接頭辞。旧アプリの'toki-'とは別の名前空間で、旧データには触れない。 */
export const KEY_PREFIX = 'fsp2:';
export const SCHEMA_VERSION = 2;

const COLLECTIONS = [
  'airports',
  'aircraft',
  'flights',
  'seasons',
  'dayCodes',
  'weekRules',
  'calendar',
  'events',
  'versions',
] as const satisfies ReadonlyArray<keyof ScheduleData>;

export interface Meta {
  schemaVersion: number;
  savedAt: string;
}

export class LocalStorageScheduleRepository implements ScheduleRepository {
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  /** 新形式のデータが保存済みか。旧データから変換するかどうかの判断に使う。 */
  isInitialized(): boolean {
    return this.storage.getItem(`${KEY_PREFIX}meta`) !== null;
  }

  async load(): Promise<ScheduleData | null> {
    const metaRaw = this.storage.getItem(`${KEY_PREFIX}meta`);
    if (metaRaw === null) return null;
    const meta = JSON.parse(metaRaw) as Meta;
    if (meta.schemaVersion !== SCHEMA_VERSION)
      throw new Error(`未対応のデータ形式です(version ${meta.schemaVersion})。`);
    const data = emptyScheduleData();
    for (const name of COLLECTIONS) {
      const raw = this.storage.getItem(`${KEY_PREFIX}${name}`);
      if (raw === null) throw new Error(`保存データ(${name})が見つかりません。`);
      (data[name] as unknown) = JSON.parse(raw);
    }
    return data;
  }

  async save(data: ScheduleData): Promise<void> {
    // 書き込み前の値を控え、途中で失敗したら元に戻す。meta は最後に書くので、
    // 途中で止まっても「初期化済み」とは見なされない。
    const keys = [...COLLECTIONS, 'meta'].map((name) => `${KEY_PREFIX}${name}`);
    const previous = new Map(keys.map((key) => [key, this.storage.getItem(key)]));
    try {
      for (const name of COLLECTIONS)
        this.storage.setItem(`${KEY_PREFIX}${name}`, JSON.stringify(data[name]));
      const meta: Meta = { schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString() };
      this.storage.setItem(`${KEY_PREFIX}meta`, JSON.stringify(meta));
    } catch (error) {
      for (const [key, value] of previous) {
        if (value === null) this.storage.removeItem(key);
        else this.storage.setItem(key, value);
      }
      throw error;
    }
  }
}
