/**
 * 確認・出力の画面一覧。
 *
 * 表で見せるレポートは build を1つ書いて登録するだけで、画面とExcelの両方に出る。
 * 表にならない画面(届出書など)は component で専用の画面を持つ。
 * 【拡張点】要件が決まっていない画面は pending を付けて空のまま登録する。
 *   実装するときは pending を外し、build を書く。
 */
import {
  aircraftData,
  airportData,
  scheduleList,
} from '../../domain/reports/reports.ts';
import { buildIntegrated, integratedTables } from '../../domain/reports/integrated.ts';
import { routeTables } from '../../domain/reports/route.ts';
import type { DateRange, ReportTable } from '../../domain/reports/common.ts';
import type { ScheduleData } from '../../domain/types.ts';

export type ReviewPageId =
  | 'integrated'
  | 'airport'
  | 'aircraft'
  | 'route'
  | 'scheduleList'
  | 'crew'
  | 'dispatch'
  | 'mechanic'
  | 'notice'
  | 'excel';

export interface ReviewPageDef {
  id: ReviewPageId;
  label: string;
  description: string;
  /** 表で見せるレポート。Excel出力の対象にもなる。 */
  build?: (data: ScheduleData, range: DateRange) => ReportTable[];
  /** 表示期間の指定が要らない画面。 */
  noRange?: boolean;
  /** 要件がまだ決まっていない画面。 */
  pending?: string;
}

export const reviewPages: ReviewPageDef[] = [
  { id: 'integrated', label: '統合スケジュール', description: '日ごとの運航を機材別に並べる', build: (data, range) => integratedTables(buildIntegrated(data, range)) },
  { id: 'airport', label: '空港別データ', description: '空港ごとの月別便数と発着一覧', build: airportData },
  { id: 'aircraft', label: '機材別データ', description: '機材ごとの便数・ブロックタイム、エンジン整備', build: aircraftData },
  { id: 'route', label: '路線別データ', description: '路線・便ごとの時刻、便数、提供座席数', build: (data, range) => routeTables(data, range) },
  { id: 'scheduleList', label: 'ダイヤ一覧', description: 'ダイヤコードと便の一覧', build: scheduleList },
  { id: 'crew', label: '乗員セット', description: 'ダイヤコードごとに、乗員が続けて担当する便をまとめる', noRange: true },
  { id: 'dispatch', label: '運航管理者セット', description: '運航時間を運航管理者の勤務枠でカバーする', noRange: true },
  { id: 'mechanic', label: '整備士セット', description: '運航時間を整備士の勤務枠でカバーする', noRange: true },
  { id: 'notice', label: '運航計画変更届出書', description: '現行と変更後を比べて届出書を作る', noRange: true },
  { id: 'excel', label: 'Excel出力', description: '確認画面の全データを1つのブックに', noRange: false },
];

/** Excelに出力するレポート(表を持つ画面すべて)。 */
export const excelReports = reviewPages.filter((p) => p.build);
