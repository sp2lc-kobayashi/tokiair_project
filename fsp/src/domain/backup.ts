/**
 * バックアップファイル(JSON)の作成と検証。画面にも保存先にも依存しない。
 *
 * ファイルの形:
 *   { "format": "fsp-backup", "schemaVersion": 2, "createdAt": "ISO日時", "data": ScheduleData }
 * data は保存先(localStorage)に書くものと同じ。復元時は、中身を検証してから全データを置き換える。
 */
import { fillNewerFields } from './normalize.ts';
import { emptyScheduleData } from './types.ts';
import type { ScheduleData } from './types.ts';

export const BACKUP_FORMAT = 'fsp-backup';
/** repository の SCHEMA_VERSION と同じ値にしておく(データの形が変わったら両方上げる)。 */
export const BACKUP_SCHEMA_VERSION = 6;
/** 読み込める古い版。後から加えた項目が無い版は、読み込み時に初期値を補う。 */
const READABLE_VERSIONS = [2, 3, 4, 5, BACKUP_SCHEMA_VERSION];
/** 件数で数える項目(turnSettings は設定値なので含めない)。 */
type ListKey = Exclude<keyof ScheduleData, 'turnSettings' | 'versionFlights' | 'staffMemos'>;
/** 後から加えた項目と、それを加えた版。 */
const ADDED_IN: Partial<Record<ListKey, number>> = { aircraftTypes: 3, flightDefaults: 3, crewSets: 6, staffShifts: 6 };

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  createdAt: string;
  data: ScheduleData;
}

export function createBackup(data: ScheduleData, now = new Date()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: now.toISOString(),
    data: JSON.parse(JSON.stringify(data)) as ScheduleData,
  };
}

/** 'fsp-backup-20261202-153000.json'(日本時間でなく、端末の時刻)。 */
export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `fsp-backup-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.json`;
}

export interface BackupSummary {
  createdAt: string;
  counts: Array<{ label: string; count: number }>;
}

const LABELS: Record<ListKey, string> = {
  airports: '空港',
  aircraft: '機材',
  aircraftTypes: '型式の座席数',
  flightDefaults: '便名の既定値',
  flights: '便',
  seasons: 'シーズン',
  dayCodes: 'ダイヤコード',
  weekRules: '週ダイヤ',
  calendar: 'カレンダー指定',
  events: 'イベント',
  versions: '版',
  crewSets: '乗員セット',
  staffShifts: '運航管理者・整備士の勤務枠',
};

export const summarize = (data: ScheduleData, createdAt = ''): BackupSummary => ({
  createdAt,
  counts: (Object.keys(LABELS) as ListKey[]).map((k) => ({ label: LABELS[k], count: data[k].length })),
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * バックアップファイルの文字列を検証して、データを返す。問題があれば、利用者に見せられる文面の例外を投げる。
 * 見るのは、形式・版・各コレクションが配列であること・id の重複・参照先の存在。
 */
export function parseBackup(text: string): { data: ScheduleData; createdAt: string } {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('JSONとして読み込めません。バックアップのファイルではないようです。');
  }
  if (!isObject(file) || file.format !== BACKUP_FORMAT) throw new Error('このアプリのバックアップファイルではありません。');
  if (typeof file.schemaVersion !== 'number' || !READABLE_VERSIONS.includes(file.schemaVersion))
    throw new Error(`未対応のバックアップ形式です(version ${String(file.schemaVersion)}。対応しているのは version ${READABLE_VERSIONS.join('・')})。`);
  if (!isObject(file.data)) throw new Error('バックアップに data がありません。');

  const data = emptyScheduleData();
  for (const name of Object.keys(LABELS) as ListKey[]) {
    const value = file.data[name];
    if (!Array.isArray(value) && (file.schemaVersion as number) < (ADDED_IN[name] ?? 0)) continue;
    if (!Array.isArray(value)) throw new Error(`バックアップの内容が壊れています(${LABELS[name]}がありません)。`);
    (data[name] as unknown) = value;
  }

  const ids = (list: Array<{ id: string }>, label: string) => {
    const set = new Set<string>();
    for (const item of list) {
      if (!isObject(item) || typeof item.id !== 'string' || !item.id) throw new Error(`バックアップの内容が壊れています(${label}にidのないものがあります)。`);
      if (set.has(item.id)) throw new Error(`バックアップの内容が壊れています(${label}のidが重複しています)。`);
      set.add(item.id);
    }
    return set;
  };
  const flightIds = ids(data.flights, '便');
  const dayCodeIds = ids(data.dayCodes, 'ダイヤコード');
  ids(data.aircraft, '機材');
  ids(data.weekRules, '週ダイヤ');
  ids(data.events, 'イベント');
  ids(data.versions, '版');
  ids(data.crewSets, '乗員セット');
  ids(data.staffShifts, '勤務枠');
  const seasonKeys = new Set(data.seasons.map((s) => s.key));

  for (const code of data.dayCodes) {
    if (!seasonKeys.has(code.seasonKey)) throw new Error(`ダイヤコード ${code.code} のシーズン(${code.seasonKey})がありません。`);
    if (!Array.isArray(code.flightIds) || code.flightIds.some((id) => !flightIds.has(id)))
      throw new Error(`ダイヤコード ${code.code} が、存在しない便を参照しています。`);
  }
  if (data.weekRules.some((r) => !dayCodeIds.has(r.dayCodeId) || !seasonKeys.has(r.seasonKey)))
    throw new Error('週ダイヤが、存在しないダイヤコードまたはシーズンを参照しています。');
  if (data.calendar.some((c) => !dayCodeIds.has(c.dayCodeId)))
    throw new Error('カレンダーの指定が、存在しないダイヤコードを参照しています。');

  if (isObject(file.data.versionFlights)) data.versionFlights = file.data.versionFlights as unknown as ScheduleData['versionFlights'];
  if (isObject(file.data.staffMemos)) data.staffMemos = file.data.staffMemos as unknown as ScheduleData['staffMemos'];
  if (isObject(file.data.turnSettings)) data.turnSettings = file.data.turnSettings as unknown as ScheduleData['turnSettings'];
  fillNewerFields(data);
  for (const v of data.versions)
    if (v.body && v.body.flightRefs.some((key) => !data.versionFlights[key]))
      throw new Error('バックアップの内容が壊れています(版が参照する便がありません)。');
  return { data, createdAt: typeof file.createdAt === 'string' ? file.createdAt : '' };
}
