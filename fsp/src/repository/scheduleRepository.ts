import type { ScheduleData } from '../domain/types.ts';

/**
 * ダイヤデータの保存先。画面とサービスはこのインターフェースだけを知る。
 * 現在はlocalStorage(localStorageScheduleRepository)。将来サーバーのDBにする場合は、
 * 同じインターフェースの実装を差し替えるだけでよいよう、最初から非同期にしてある。
 */
export interface ScheduleRepository {
  /** 保存済みのデータを返す。まだ何も保存されていなければ null。 */
  load(): Promise<ScheduleData | null>;
  /** 全データを保存する。保存できなければ例外を投げ、保存済みの内容は壊さない。 */
  save(data: ScheduleData): Promise<void>;
}
