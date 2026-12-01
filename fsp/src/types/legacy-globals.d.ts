/**
 * legacyスクリプトが定義するグローバルのうち、型付きコードから参照するものの型定義。
 * 定義元は src/legacy/storage/restore-journal.ts である。
 */

/** フル復元の途中中断に備える退避ジャーナルの公開API(必要な部分のみ)。 */
interface FspBackupStorageApi {
  /** 退避ジャーナルを保存するlocalStorageのキー。 */
  readonly journalKey: string;
  /** 退避原本をIndexedDBに置いているときに、journalKeyへ書く目印。 */
  readonly externalMarker: string;
  /** IndexedDBの退避原本から保存データを巻き戻す。 */
  recoverExternal(): Promise<void>;
  /** 起動時に復元の巻き戻しを行ったかどうか。 */
  recovered: boolean;
}

declare const FspBackupStorage: FspBackupStorageApi;
