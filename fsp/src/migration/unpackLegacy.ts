/**
 * 旧アプリが保存時に使っていた圧縮形式(`FSPPACK1:`)を、元のJSON文字列へ戻す。
 * 旧アプリの legacy/storage/pack-codec.ts の読み出し側と同じ仕様。新アプリはこの形式では保存しない。
 */

const PREFIX = 'FSPPACK1:';

function checksum(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

type Node = [kind: 0, items: unknown[]] | [kind: 1, items: Array<[string, unknown]>];
interface Packed {
  root: unknown;
  nodes: Node[];
  length: number;
  hash: string;
}

/** 圧縮されていればJSON文字列へ戻し、そうでなければそのまま返す。壊れていれば例外を投げる。 */
export function unpackLegacy(raw: string): string {
  if (!raw.startsWith(PREFIX)) return raw;
  const data = JSON.parse(raw.slice(PREFIX.length)) as Packed;
  const cache = new Map<number, unknown>();
  const busy = new Set<number>();

  function decode(value: unknown): unknown {
    if (!Array.isArray(value)) return value;
    const id = value[0] as number;
    if (value.length !== 1 || !Number.isInteger(id) || !data.nodes[id] || busy.has(id))
      throw new Error('保存データの参照が正しくありません。');
    if (cache.has(id)) return cache.get(id);
    busy.add(id);
    const node = data.nodes[id];
    let result: unknown;
    if (node[0] === 0) result = node[1].map(decode);
    else if (node[0] === 1) result = Object.fromEntries(node[1].map(([k, v]) => [k, decode(v)]));
    else throw new Error('保存データの形式が正しくありません。');
    busy.delete(id);
    cache.set(id, result);
    return result;
  }

  const text = JSON.stringify(decode(data.root));
  if (text.length !== data.length || checksum(text) !== data.hash)
    throw new Error('保存データの整合性を確認できません。');
  return text;
}
