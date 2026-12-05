/**
 * ブラウザーの保存容量の概算。localStorage は、このアプリの分だけでなく、同じ場所の全データで約5MBを分け合う。
 * 文字は2バイトとして数える(概算)。
 */
export const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024;
/** この割合を超えたら、容量を空けるよう案内する。 */
export const STORAGE_WARN_RATIO = 0.8;

export interface StorageUsage {
  usedBytes: number;
  limitBytes: number;
  ratio: number;
}

export function storageUsage(storage: Pick<Storage, 'length' | 'key' | 'getItem'> = localStorage): StorageUsage {
  let chars = 0;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key !== null) chars += key.length + (storage.getItem(key) ?? '').length;
  }
  const usedBytes = chars * 2;
  return { usedBytes, limitBytes: STORAGE_LIMIT_BYTES, ratio: usedBytes / STORAGE_LIMIT_BYTES };
}
