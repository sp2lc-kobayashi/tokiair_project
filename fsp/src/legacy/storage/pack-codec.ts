// @ts-nocheck
/**
 * 保存データ(キーが`toki-`で始まるlocalStorage項目)の、重複したJSONスナップショットを可逆的に圧縮する。
 * 読み出す側は、通常のJSONとして扱える。
 */

(function (root) {
  'use strict';
  const prefix = 'FSPPACK1:';
  const hash = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  };
  function pack(raw) {
    if (typeof raw !== 'string' || raw.length < 4096) return raw;
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return raw;
    }
    if (JSON.stringify(data) !== raw) return raw;
    const nodes = [],
      seen = new Map();
    function encode(value) {
      if (value === null || typeof value !== 'object') return value;
      const key = JSON.stringify(value);
      if (seen.has(key)) return [seen.get(key)];
      const id = nodes.length;
      seen.set(key, id);
      nodes.push(null);
      nodes[id] = Array.isArray(value)
        ? [0, value.map(encode)]
        : [1, Object.entries(value).map(([k, v]) => [k, encode(v)])];
      return [id];
    }
    const start = encode(data),
      result = prefix + JSON.stringify({ root: start, nodes, length: raw.length, hash: hash(raw) });
    return result.length < raw.length * 0.9 ? result : raw;
  }
  function unpack(raw) {
    if (typeof raw !== 'string' || !raw.startsWith(prefix)) return raw;
    const data = JSON.parse(raw.slice(prefix.length)),
      cache = new Map(),
      busy = new Set();
    function decode(value) {
      if (!Array.isArray(value)) return value;
      const id = value[0];
      if (value.length !== 1 || !Number.isInteger(id) || !data.nodes[id] || busy.has(id))
        throw Error('保存データの参照が正しくありません。');
      if (cache.has(id)) return cache.get(id);
      busy.add(id);
      const [kind, items] = data.nodes[id];
      let node;
      if (kind === 0) node = items.map(decode);
      else if (kind === 1) node = Object.fromEntries(items.map(([k, v]) => [k, decode(v)]));
      else throw Error('保存データの形式が正しくありません。');
      busy.delete(id);
      cache.set(id, node);
      return node;
    }
    const result = JSON.stringify(decode(data.root));
    if (result.length !== data.length || hash(result) !== data.hash)
      throw Error('保存データの整合性を確認できません。');
    return result;
  }
  const codec = { pack, unpack };
  if (typeof module !== 'undefined') module.exports = codec;
  if (typeof Storage === 'undefined') return;
  const nativeGet = Storage.prototype.getItem,
    nativeSet = Storage.prototype.setItem;
  const managed = (key) => String(key).startsWith('toki-');
  Storage.prototype.getItem = function (key) {
    const raw = nativeGet.call(this, key);
    return this === root.localStorage && managed(key) ? unpack(raw) : raw;
  };
  Storage.prototype.setItem = function (key, value) {
    const raw = String(value);
    return nativeSet.call(this, key, this === root.localStorage && managed(key) ? pack(raw) : raw);
  };
  // Replace each legacy item atomically only after verifying an exact round trip.
  for (let i = 0; i < root.localStorage.length; i++) {
    const key = root.localStorage.key(i);
    if (!managed(key)) continue;
    try {
      const raw = nativeGet.call(root.localStorage, key);
      if (raw?.startsWith(prefix)) continue;
      const compressed = pack(raw);
      if (compressed !== raw && unpack(compressed) === raw)
        nativeSet.call(root.localStorage, key, compressed);
    } catch (error) {
      /* Preserve the original item if conversion or saving fails. */
    }
  }
})(globalThis);
