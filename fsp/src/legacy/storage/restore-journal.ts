// @ts-nocheck
/**
 * フル復元が途中で中断された場合に備えた退避ジャーナル(`FspBackupStorage`)を提供する。
 * 他のどのスクリプトよりも先に実行し、中断された復元があれば最初に巻き戻す。
 */

const FspBackupStorage = (() => {
  const journalKey = 'fsp-full-restore-journal-v1';
  function read() {
    const values = {};
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith('toki-')) values[key] = localStorage.getItem(key);
    }
    return values;
  }
  function checksum(values) {
    const text = JSON.stringify(
      Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    );
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }
  function validateValues(values) {
    if (!values || typeof values !== 'object' || Array.isArray(values))
      throw Error('保存データの形式を確認してください。');
    for (const [key, value] of Object.entries(values))
      if (!key.startsWith('toki-') || typeof value !== 'string')
        throw Error('FSP以外の保存項目が含まれています。');
  }
  function replace(values) {
    validateValues(values);
    for (const key of Object.keys(read())) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }
  function recover() {
    const raw = localStorage.getItem(journalKey);
    if (!raw) return false;
    const journal = JSON.parse(raw);
    validateValues(journal.before);
    if (journal.version !== 1 || checksum(journal.before) !== journal.checksum)
      throw Error('復元前の退避データを確認してください。');
    replace(journal.before);
    localStorage.removeItem(journalKey);
    return true;
  }
  const externalMarker = 'indexed-db-v1';
  async function journalDatabase(mode, value) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('fsp-restore-' + location.pathname, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('restore');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('restore', mode === 'read' ? 'readonly' : 'readwrite');
        const store = tx.objectStore('restore');
        const request =
          mode === 'read'
            ? store.get('before')
            : mode === 'write'
              ? store.put(value, 'before')
              : store.delete('before');
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error || Error('退避領域にアクセスできません。'));
      });
    } finally {
      db.close();
    }
  }
  async function recoverExternal() {
    const journal = await journalDatabase('read');
    if (!journal || checksum(journal.before) !== journal.checksum)
      throw Error('退避原本の内容を確認できません。');
    replace(journal.before);
    if (checksum(read()) !== journal.checksum) throw Error('退避原本を復元できません。');
    localStorage.removeItem(journalKey);
    await journalDatabase('clear').catch(() => {});
  }
  const result = {
    externalMarker,
    journalDatabase,
    recoverExternal,
    journalKey,
    read,
    checksum,
    validateValues,
    replace,
    recover,
    recovered: false,
    error: '',
  };
  try {
    if (localStorage.getItem(journalKey) !== externalMarker) result.recovered = recover();
  } catch (error) {
    result.error = error.message;
  }
  return result;
})();
