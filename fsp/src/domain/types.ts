/**
 * ダイヤ作成の中核となるデータ型。画面にも保存先にも依存しない。
 * 保存先(localStorage、将来はサーバーのDB)は repository/ が、画面は components/ が、この型だけを介して扱う。
 *
 * 関係:
 *   Season ─┬─ DayCode ── flightIds ──> Flight ── from/to ──> Airport
 *           │                              └── aircraftId ──> Aircraft
 *           ├─ WeekRule      「この期間のこの曜日は、このダイヤコードで運航する」
 *           ├─ CalendarEntry 「この日だけは、このダイヤコードで運航する」(白紙の日は WeekRule に従う)
 *           └─ ScheduleVersion 版(ある時点の写し。編集しない)
 *   Event ── aircraftId ──> Aircraft  (整備・AOGなどで機材が使えない期間)
 *   CrewSet / StaffShift ── dayCodeId ──> DayCode  (乗員セット・運航管理者/整備士の勤務枠)
 *
 * 運航が違う日は、別のダイヤコードで表す(チャーターの日、機材変更の日、AOGの復旧案など)。
 * 同じ便 id を複数のダイヤコードに載せれば、その便の変更は全てのコードに反映される。
 */

/** 実体を一意に識別する文字列(UUID)。便名・コード・機体名のような表示用の名前とは別物。 */
export type Id = string;
/** 'YYYY-MM-DD'(時刻・時差を持たない暦の日付)。 */
export type DateString = string;
/** 'HH:MM'(24時間表記)。 */
export type TimeString = string;
/** 0=日曜 〜 6=土曜。 */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** 空港。 */
export interface Airport {
  /** 'KIJ'のような空港コード。実体の識別にも使う(コード自体が一意で不変のため)。 */
  code: string;
  name: string;
}

/** 機材(機体)。 */
export interface Aircraft {
  id: Id;
  /** 'JA01QQ'のような登録記号。 */
  registration: string;
  /** 'ATR72'のような型式。 */
  type: string;
  /** 略称。未設定は空文字。 */
  shortName: string;
  /** 稼働開始日。この日より前は使えない。制限なしは空文字。 */
  serviceStart: DateString | '';
}

/** 型式ごとの座席数('ATR72'は72席など)。統合スケジュールや提供座席数の集計に使う。 */
export interface AircraftType {
  type: string;
  seats: number;
}

/**
 * 折り返し時間の設定(全ダイヤコード共通)。
 * minMinutes: 最短。これ未満の折り返しをするダイヤは組めない(エラーになる)。
 * defaultMinutes: 新しいダイヤコードを作るときの折り返し時間の初期値(最短以上)。
 * 各ダイヤコードの折り返し時間(DayCodeSettings.turnMinutes)は、最短以上の値にする。
 */
export interface TurnSettings {
  minMinutes: number;
  defaultMinutes: number;
}

/** 便名の既定値。便名を入れると、路線・ブロックタイム・バーの色の初期値になる。シーズンをまたいで共有する。 */
export interface FlightDefault {
  /** 'BV401'。 */
  flightNumber: string;
  from: string;
  to: string;
  /** ブロックタイム(分)。 */
  blockMinutes: number;
  color: string;
}

/** 便。ダイヤコードに属するが、所属はDayCode側が持つ。 */
export interface Flight {
  id: Id;
  /** 'BV401'のような便名。表示用であり、識別には使わない。 */
  flightNumber: string;
  from: string;
  to: string;
  dep: TimeString;
  arr: TimeString;
  /** 未割り当ては null。 */
  aircraftId: Id | null;
  /** regular: 定期便 / charter: チャーター(臨時便)。チャーターを含む日はカレンダーに印を付ける。 */
  kind: 'regular' | 'charter';
  /** バーの色('#rrggbb')。null なら路線などから自動で決める。 */
  color: string | null;
  /** color を利用者が手動で選んだか。 */
  colorManual: boolean;
  /** 旧データにあり、まだ型として整理していない項目。該当ページの移行時に型へ昇格させる。 */
  extra?: Record<string, unknown>;
}

/** 運航シーズン(夏ダイヤ/冬ダイヤ)。ダイヤはシーズン単位で作成・提出する。 */
export interface Season {
  /** 'S2026'・'W2026'。 */
  key: string;
  kind: 'S' | 'W';
  year: number;
  /** シーズンの初日・最終日(両端を含む)。 */
  start: DateString;
  end: DateString;
}

/** 運航の制約(空港の運用時間など)。 */
export interface Constraint {
  kind: 'airport' | 'contractor' | 'other';
  airport: string;
  start: TimeString;
  end: TimeString;
  name: string;
}

/** ダイヤコードごとの運航設定。 */
export interface DayCodeSettings {
  /** 折り返しに必要な最小時間(分)。 */
  turnMinutes: number;
  constraints: Constraint[];
  /** 機材ごとの、1日の始点・終点の空港。 */
  aircraftBases: Array<{ aircraftId: Id; start: string; end: string | null }>;
}

/** ダイヤコード('A'・'B1'など)。ある1日の便の組。 */
export interface DayCode {
  id: Id;
  seasonKey: string;
  /** 'A'・'B1'。同じシーズンの中では重複しない。 */
  code: string;
  /** 便の並び順を保つ。同じ便が複数のダイヤコードに載ることもある。 */
  flightIds: Id[];
  settings: DayCodeSettings;
}

/** 週ダイヤ。期間内の指定した曜日を、ダイヤコードで運航する。 */
export interface WeekRule {
  id: Id;
  seasonKey: string;
  start: DateString;
  end: DateString;
  weekdays: Weekday[];
  dayCodeId: Id;
}

/** カレンダー。特定の日を、週ダイヤより優先して指定のダイヤコードで運航する。 */
export interface CalendarEntry {
  date: DateString;
  dayCodeId: Id;
}

/** 機材イベント。整備・AOGなどで、機材が使えない(または注意が必要な)期間。 */
export interface FleetEvent {
  id: Id;
  title: string;
  aircraftId: Id;
  /** 期間(両端を含む)。 */
  start: DateString;
  end: DateString;
  /** その期間、機材を運航に使えないか。true なら、便が割り当てられていれば課題になる。 */
  blocksAircraft: boolean;
  note: string;
  /** null なら機材ごとの既定色。 */
  color: string | null;
}

/**
 * 乗員セット。ダイヤコードの便を、1組の乗員が続けて担当する便のまとまりに分ける。
 * セットの番号は、そのダイヤコードのセットの並び順(1から)。1つの便は、1つのセットにだけ入る。
 */
export interface CrewSet {
  id: Id;
  dayCodeId: Id;
  /** 担当する便。表示は出発時刻の順に並べる。 */
  flightIds: Id[];
}

/** 勤務枠で運航時間をカバーする職種。dispatch: 運航管理者 / mechanic: 整備士。 */
export type StaffRole = 'dispatch' | 'mechanic';

/**
 * 運航管理者・整備士の勤務枠。ダイヤコードの運航時間(最初の出発〜最後の到着)を、勤務枠で切れ目なくカバーする。
 * 担当者の番号は、同じダイヤコード・職種の枠の並び順(1から)。
 */
export interface StaffShift {
  id: Id;
  role: StaffRole;
  dayCodeId: Id;
  /** 勤務の開始(0時からの分)。 */
  start: number;
  /** 勤務時間(分)。start + duration は 1440(24:00)以下。 */
  duration: number;
  /** 担当する機材。null なら機材を決めない。 */
  aircraftId: Id | null;
}

/** 乗員セット・運航管理者セット・整備士セットの画面ごとのメモ。 */
export interface StaffMemos {
  crew: string;
  dispatch: string;
  mechanic: string;
}

/**
 * 版の中身。作成した時点のシーズンの写しで、後から書き換えない。
 * 便は、内容ごとに ScheduleData.versionFlights へ1か所だけ保存し、版は参照(flightRefs)だけを持つ。
 * 版どうしはほとんど同じ便なので、版が増えても、変わった便の分しか容量が増えない。
 */
export interface VersionBody {
  season: Season;
  /** versionFlights のキー。ダイヤコードの並び順に従う。 */
  flightRefs: string[];
  dayCodes: DayCode[];
  weekRules: WeekRule[];
  calendar: CalendarEntry[];
  /** 便が使う機材・型式(座席数)・空港名。後から設定を変えても、版の表示が変わらないよう写しを持つ。 */
  aircraft: Aircraft[];
  aircraftTypes: AircraftType[];
  airports: Airport[];
}

/**
 * 版。ダイヤの検討中のシーズンを、ある時点で写しとして保存したもの。
 * 版を作ることは、共有・提出を意味しない(共有先などは note に書く)。作成後は編集できない。
 * 削除は論理削除(deletedAt)で、復元できる。容量が足りなくなったら、削除済みで書き出し済みの版の中身(body)だけを物理削除できる。
 */
export interface ScheduleVersion {
  id: Id;
  seasonKey: string;
  /** シーズン内の通し番号(1から)。削除した版の番号も再利用しない。 */
  number: number;
  /** 作成日時(ISO)。 */
  createdAt: string;
  note: string;
  /** 削除した日時。削除していなければ null。 */
  deletedAt: string | null;
  /** 版のファイルを書き出した日時。書き出していなければ null。 */
  exportedAt: string | null;
  /** 中身(シーズン・便・ダイヤコードなど)の SHA-256。ファイルの照合と、変更の有無の判定に使う。 */
  hash: string;
  flightCount: number;
  /** 中身。物理削除した版は null(版のファイルから戻せる)。 */
  body: VersionBody | null;
}

/** 保存・読み込みの単位となる、全データ。 */
export interface ScheduleData {
  airports: Airport[];
  aircraft: Aircraft[];
  aircraftTypes: AircraftType[];
  flightDefaults: FlightDefault[];
  turnSettings: TurnSettings;
  flights: Flight[];
  seasons: Season[];
  dayCodes: DayCode[];
  weekRules: WeekRule[];
  calendar: CalendarEntry[];
  events: FleetEvent[];
  versions: ScheduleVersion[];
  /** 版が参照する便。キーは内容のハッシュ。 */
  versionFlights: Record<string, Flight>;
  /** 乗員セット(ダイヤコードごと)。 */
  crewSets: CrewSet[];
  /** 運航管理者・整備士の勤務枠(ダイヤコードごと)。 */
  staffShifts: StaffShift[];
  staffMemos: StaffMemos;
}

export const emptyScheduleData = (): ScheduleData => ({
  airports: [],
  aircraft: [],
  aircraftTypes: [],
  flightDefaults: [],
  turnSettings: { minMinutes: 30, defaultMinutes: 30 },
  flights: [],
  seasons: [],
  dayCodes: [],
  weekRules: [],
  calendar: [],
  events: [],
  versions: [],
  versionFlights: {},
  crewSets: [],
  staffShifts: [],
  staffMemos: { crew: '', dispatch: '', mechanic: '' },
});
