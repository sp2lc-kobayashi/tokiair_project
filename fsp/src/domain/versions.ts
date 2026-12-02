/**
 * 版管理。シーズンのダイヤを、ある時点の写し(版)として残す。画面にも保存先にも依存しない。
 *
 * - 版は作成後に編集しない。変えられるのは、削除(論理削除)と復元、書き出し日時の記録、中身の物理削除だけ。
 * - 中身は内容のハッシュで照合する。版のファイルを読み込むとき、ハッシュが合わなければ受け付けない。
 * - 便は ScheduleData.versionFlights に、内容ごとに1か所だけ保存する(版どうしで共有)。
 */
import { clone } from './clone.ts';
import { sha256Hex } from './hash.ts';
import { emptyScheduleData } from './types.ts';
import type { Aircraft, Airport, CalendarEntry, DayCode, Flight, Id, ScheduleData, ScheduleVersion, Season, VersionBody, WeekRule } from './types.ts';

/** キーの順序に依らない JSON。同じ内容なら、常に同じ文字列になる。 */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/** 版の中身を、参照ではなく便そのものを持つ形で表したもの。ハッシュ・ファイルの元になる。 */
export interface VersionContent {
  season: Season;
  flights: Flight[];
  dayCodes: DayCode[];
  weekRules: WeekRule[];
  calendar: CalendarEntry[];
  aircraft: Aircraft[];
  aircraftTypes: ScheduleData['aircraftTypes'];
  airports: Airport[];
}

const hashOfContent = (content: VersionContent): string => sha256Hex(canonical(content));
const flightKey = (flight: Flight): string => sha256Hex(canonical(flight)).slice(0, 24);

/** 作成中のシーズンから、版にする中身を作る。 */
export function contentOfSeason(data: ScheduleData, seasonKey: string): VersionContent {
  const season = data.seasons.find((s) => s.key === seasonKey);
  if (!season) throw new Error('シーズンが見つかりません。');
  const dayCodes = data.dayCodes.filter((d) => d.seasonKey === seasonKey);
  const byId = new Map(data.flights.map((f) => [f.id, f]));
  const seen = new Set<Id>();
  const flights: Flight[] = [];
  for (const code of dayCodes)
    for (const id of code.flightIds) {
      const flight = byId.get(id);
      if (flight && !seen.has(id)) {
        seen.add(id);
        flights.push(flight);
      }
    }
  const aircraftIds = new Set(flights.flatMap((f) => (f.aircraftId ? [f.aircraftId] : [])));
  const aircraft = data.aircraft.filter((a) => aircraftIds.has(a.id));
  const types = new Set(aircraft.map((a) => a.type));
  const codes = new Set(flights.flatMap((f) => [f.from, f.to]));
  const calendar = data.calendar.filter((c) => dayCodes.some((d) => d.id === c.dayCodeId));
  return clone({
    season,
    flights,
    dayCodes,
    weekRules: data.weekRules.filter((r) => r.seasonKey === seasonKey),
    calendar,
    aircraft,
    aircraftTypes: data.aircraftTypes.filter((t) => types.has(t.type)),
    airports: data.airports.filter((a) => codes.has(a.code)),
  });
}

/** 作成中のシーズンの内容のハッシュ(版の hash と比べて、変更の有無を判定する)。 */
export const hashOfSeason = (data: ScheduleData, seasonKey: string): string => hashOfContent(contentOfSeason(data, seasonKey));

/** 内容を、便を共有プールへ入れた形(版の body)にする。プールには無ければ追加する。 */
function toBody(content: VersionContent, pool: Record<string, Flight>): VersionBody {
  const flightRefs = content.flights.map((flight) => {
    const key = flightKey(flight);
    if (!pool[key]) pool[key] = clone(flight);
    return key;
  });
  const { flights: _flights, ...rest } = content;
  void _flights;
  return { ...rest, flightRefs };
}

/** 版の body を、便そのものを持つ形に戻す。便が見つからなければ例外。 */
function toContent(body: VersionBody, pool: Record<string, Flight>): VersionContent {
  const { flightRefs, ...rest } = body;
  const flights = flightRefs.map((key) => {
    const flight = pool[key];
    if (!flight) throw new Error('版が参照している便が見つかりません。データが壊れている可能性があります。');
    return flight;
  });
  return { ...rest, flights };
}

// ---- 名前・一覧 ----

const pad = (n: number): string => String(n).padStart(2, '0');
/** 作成日(端末の日付)。 */
export function createdDate(version: Pick<ScheduleVersion, 'createdAt'>): string {
  const d = new Date(version.createdAt);
  return Number.isNaN(d.getTime()) ? version.createdAt.slice(0, 10) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 「作成日_シーズン」。同じ日に同じシーズンの版が複数あれば、通し番号を付ける。 */
export function versionName(data: ScheduleData, version: ScheduleVersion): string {
  const base = `${createdDate(version)}_${version.seasonKey}`;
  const same = data.versions.filter((v) => v.seasonKey === version.seasonKey && createdDate(v) === createdDate(version));
  return same.length > 1 ? `${base} v${version.number}` : base;
}

/** 削除していない版(作成の新しい順)。 */
export const activeVersions = (data: ScheduleData, seasonKey?: string): ScheduleVersion[] =>
  data.versions
    .filter((v) => !v.deletedAt && (seasonKey === undefined || v.seasonKey === seasonKey))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.number - a.number));

/** シーズンの最新の版(削除したものを除く)。 */
export const latestVersion = (data: ScheduleData, seasonKey: string): ScheduleVersion | null =>
  data.versions
    .filter((v) => v.seasonKey === seasonKey && !v.deletedAt)
    .reduce<ScheduleVersion | null>((latest, v) => (!latest || v.number > latest.number ? v : latest), null);

/** 最新の版を作った後に、シーズンのデータが変わったか。 */
export function changedSinceVersion(data: ScheduleData, version: ScheduleVersion): boolean {
  return hashOfSeason(data, version.seasonKey) !== version.hash;
}

// ---- 操作 ----

function find(data: ScheduleData, id: Id): ScheduleVersion {
  const version = data.versions.find((v) => v.id === id);
  if (!version) throw new Error('版が見つかりません。');
  return version;
}

export const NOTE_LIMIT = 1000;

/** 版を作る。メモは作成時にだけ書ける。 */
export function createVersion(data: ScheduleData, seasonKey: string, note: string, newId: () => Id, now = new Date()): ScheduleVersion {
  const text = note.trim();
  if (text.length > NOTE_LIMIT) throw new Error(`メモは${NOTE_LIMIT}文字以内にしてください。`);
  const content = contentOfSeason(data, seasonKey);
  if (!content.dayCodes.length) throw new Error('このシーズンにはダイヤコードがないため、版を作れません。');
  const number = data.versions.filter((v) => v.seasonKey === seasonKey).reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const version: ScheduleVersion = {
    id: newId(),
    seasonKey,
    number,
    createdAt: now.toISOString(),
    note: text,
    deletedAt: null,
    exportedAt: null,
    hash: hashOfContent(content),
    flightCount: content.flights.length,
    body: toBody(content, data.versionFlights),
  };
  data.versions.push(version);
  return version;
}

/** 論理削除。一覧から隠れるだけで、中身は残り、復元できる。 */
export function removeVersion(data: ScheduleData, id: Id, now = new Date()): void {
  const version = find(data, id);
  if (version.deletedAt) throw new Error('すでに削除されています。');
  version.deletedAt = now.toISOString();
}

export function restoreVersion(data: ScheduleData, id: Id): void {
  const version = find(data, id);
  if (!version.deletedAt) throw new Error('削除されていません。');
  version.deletedAt = null;
}

/** 版のファイルを書き出したことを記録する。 */
export function markExported(data: ScheduleData, id: Id, now = new Date()): void {
  find(data, id).exportedAt = now.toISOString();
}

/** どの版からも参照されていない便を、共有プールから取り除く。 */
export function collectPool(data: ScheduleData): number {
  const used = new Set(data.versions.flatMap((v) => v.body?.flightRefs ?? []));
  let removed = 0;
  for (const key of Object.keys(data.versionFlights))
    if (!used.has(key)) {
      delete data.versionFlights[key];
      removed++;
    }
  return removed;
}

/** 削除済みで、ファイルを書き出し済みの版の中身を物理削除する(容量を空ける)。版の記録は残り、ファイルから戻せる。 */
export function purgeVersionBody(data: ScheduleData, id: Id): void {
  const version = find(data, id);
  if (!version.deletedAt) throw new Error('削除した版だけ、中身を物理削除できます。');
  if (!version.exportedAt) throw new Error('ファイルに書き出していない版は、中身を物理削除できません。先にファイルを書き出してください。');
  if (!version.body) throw new Error('すでに中身がありません。');
  version.body = null;
  collectPool(data);
}

/** 容量を空けられる版(削除済み・書き出し済み・中身あり)。 */
export const purgeableVersions = (data: ScheduleData): ScheduleVersion[] =>
  data.versions.filter((v) => v.deletedAt && v.exportedAt && v.body);

// ---- 版を ScheduleData として使う(確認・出力・差分) ----

/** 版の内容を ScheduleData として返す(そのシーズンだけ)。中身がなければ例外。 */
export function versionData(data: ScheduleData, version: ScheduleVersion): ScheduleData {
  if (!version.body) throw new Error('この版は中身がありません(ファイルから戻してください)。');
  const content = clone(toContent(version.body, data.versionFlights));
  return {
    ...emptyScheduleData(),
    airports: content.airports,
    aircraft: content.aircraft,
    aircraftTypes: content.aircraftTypes,
    turnSettings: clone(data.turnSettings),
    flights: content.flights,
    seasons: [content.season],
    dayCodes: content.dayCodes,
    weekRules: content.weekRules,
    calendar: content.calendar,
  };
}

/** 作成中のデータの、そのシーズンだけを取り出した ScheduleData。 */
export function seasonData(data: ScheduleData, seasonKey: string): ScheduleData {
  const content = contentOfSeason(data, seasonKey);
  return {
    ...emptyScheduleData(),
    airports: data.airports,
    aircraft: data.aircraft,
    aircraftTypes: data.aircraftTypes,
    flightDefaults: data.flightDefaults,
    turnSettings: data.turnSettings,
    flights: content.flights,
    seasons: [content.season],
    dayCodes: content.dayCodes,
    weekRules: content.weekRules,
    calendar: content.calendar,
    events: data.events,
  };
}

/** 版の中身が、作成時のハッシュと一致するか(壊れていないか)。 */
export function verifyVersion(data: ScheduleData, version: ScheduleVersion): boolean {
  if (!version.body) return false;
  try {
    return hashOfContent(toContent(version.body, data.versionFlights)) === version.hash;
  } catch {
    return false;
  }
}

// ---- ファイル ----

export const VERSION_FILE_FORMAT = 'fsp-version';

export interface VersionFile {
  format: typeof VERSION_FILE_FORMAT;
  schemaVersion: 1;
  exportedAt: string;
  version: Pick<ScheduleVersion, 'id' | 'seasonKey' | 'number' | 'createdAt' | 'note' | 'hash'>;
  content: VersionContent;
}

export const versionFileName = (data: ScheduleData, version: ScheduleVersion): string =>
  `${versionName(data, version).replace(/[\\/:*?"<>|\s]+/g, '_')}.json`;

/** 版を、1つで完結するJSONファイルの文字列にする。 */
export function exportVersionFile(data: ScheduleData, id: Id, now = new Date()): string {
  const version = find(data, id);
  if (!version.body) throw new Error('この版は中身がないため、書き出せません。');
  const file: VersionFile = {
    format: VERSION_FILE_FORMAT,
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    version: { id: version.id, seasonKey: version.seasonKey, number: version.number, createdAt: version.createdAt, note: version.note, hash: version.hash },
    content: clone(toContent(version.body, data.versionFlights)),
  };
  return JSON.stringify(file);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * 版のファイルを読み込む。ハッシュが合わなければ拒否する。
 * 記録がなければ追加し、記録はあって中身がなければ戻す(restored)。
 */
export function importVersionFile(data: ScheduleData, text: string): { version: ScheduleVersion; action: 'added' | 'restored' } {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('JSONとして読み込めません。版のファイルではないようです。');
  }
  if (!isObject(file) || file.format !== VERSION_FILE_FORMAT || file.schemaVersion !== 1 || !isObject(file.version) || !isObject(file.content))
    throw new Error('このアプリの版のファイルではありません。');
  const meta = file.version as unknown as VersionFile['version'];
  const content = file.content as unknown as VersionContent;
  for (const key of ['flights', 'dayCodes', 'weekRules', 'calendar', 'aircraft', 'aircraftTypes', 'airports'] as const)
    if (!Array.isArray(content[key])) throw new Error('版のファイルの内容が壊れています。');
  if (!isObject(content.season) || typeof meta.id !== 'string' || typeof meta.seasonKey !== 'string' || content.season.key !== meta.seasonKey)
    throw new Error('版のファイルの内容が壊れています。');
  if (hashOfContent(content) !== meta.hash)
    throw new Error('版のファイルの内容が、作成時と一致しません(書き換えられたか、壊れています)。');
  const flightIds = new Set(content.flights.map((f) => f.id));
  if (content.dayCodes.some((d) => d.flightIds.some((id) => !flightIds.has(id))))
    throw new Error('版のファイルの内容が壊れています(存在しない便を参照しています)。');

  const existing = data.versions.find((v) => v.id === meta.id);
  if (existing) {
    if (existing.hash !== meta.hash) throw new Error('同じ版の記録がありますが、内容が異なります。');
    if (existing.body) throw new Error('この版の中身は、すでにあります。');
    existing.body = toBody(clone(content), data.versionFlights);
    return { version: existing, action: 'restored' };
  }
  const taken = data.versions.some((v) => v.seasonKey === meta.seasonKey && v.number === meta.number);
  const number = taken
    ? data.versions.filter((v) => v.seasonKey === meta.seasonKey).reduce((max, v) => Math.max(max, v.number), 0) + 1
    : meta.number;
  const version: ScheduleVersion = {
    id: meta.id,
    seasonKey: meta.seasonKey,
    number,
    createdAt: meta.createdAt,
    note: typeof meta.note === 'string' ? meta.note : '',
    deletedAt: null,
    exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : new Date().toISOString(),
    hash: meta.hash,
    flightCount: content.flights.length,
    body: toBody(clone(content), data.versionFlights),
  };
  data.versions.push(version);
  return { version, action: 'added' };
}

// ---- 保存データの更新 ----

/**
 * 旧形式の版({ sharedAt, snapshot })を、今の形に変える。保存データ・バックアップの読み込み時に呼ぶ。
 * 旧形式にはなかった機材・空港名は、いまのデータから補う。
 */
export function upgradeVersions(data: ScheduleData): void {
  if (!isObject(data.versionFlights)) data.versionFlights = {};
  data.versions = data.versions.map((raw) => {
    const old = raw as unknown as Record<string, unknown>;
    if ('body' in old && 'createdAt' in old) return raw;
    const snapshot = old.snapshot as { flights: Flight[]; dayCodes: DayCode[]; weekRules: WeekRule[]; calendar: CalendarEntry[] } | undefined;
    const seasonKey = String(old.seasonKey ?? '');
    const season = data.seasons.find((s) => s.key === seasonKey);
    let body: VersionBody | null = null;
    let hash = '';
    let flightCount = 0;
    if (snapshot && season) {
      const aircraftIds = new Set(snapshot.flights.flatMap((f) => (f.aircraftId ? [f.aircraftId] : [])));
      const aircraft = data.aircraft.filter((a) => aircraftIds.has(a.id));
      const types = new Set(aircraft.map((a) => a.type));
      const codes = new Set(snapshot.flights.flatMap((f) => [f.from, f.to]));
      const content: VersionContent = clone({
        season,
        flights: snapshot.flights,
        dayCodes: snapshot.dayCodes,
        weekRules: snapshot.weekRules,
        calendar: snapshot.calendar,
        aircraft,
        aircraftTypes: data.aircraftTypes.filter((t) => types.has(t.type)),
        airports: data.airports.filter((a) => codes.has(a.code)),
      });
      hash = hashOfContent(content);
      flightCount = content.flights.length;
      body = toBody(content, data.versionFlights);
    }
    return {
      id: String(old.id),
      seasonKey,
      number: Number(old.number) || 1,
      createdAt: String(old.sharedAt ?? ''),
      note: String(old.note ?? ''),
      deletedAt: null,
      exportedAt: null,
      hash,
      flightCount,
      body,
    };
  });
}
