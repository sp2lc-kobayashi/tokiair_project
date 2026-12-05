/**
 * 表示に使う値(色・座席数)の規則。旧アプリと同じ値を使う。
 */
import type { Aircraft, AircraftType, FleetEvent } from './types.ts';

/** ダイヤコードの文字の色。'A'〜'Z'で始まるコードは頭文字ごとに決まる。 */
export function dayCodeColor(code: string): string {
  const palette = [
    '#bd3045', '#356db0', '#2b8463', '#8058a5', '#b26b2a', '#317f91', '#ad4f88',
    '#666f32', '#5361a5', '#a14c38', '#39795d', '#945f9e', '#397f9d', '#94732f',
    '#675da0', '#a94466', '#3c7883', '#7b763a', '#8a5f48', '#5c7296', '#967093',
    '#4e7c5c', '#a76042', '#727c9c', '#54817c', '#876a83',
  ];
  return /^[A-Z]/.test(code) ? palette[code.charCodeAt(0) - 65] : '#536b89';
}

/** 便のバーで選べる色と名前。 */
export const BAR_PALETTE: ReadonlyArray<readonly [string, string]> = [
  ['#c81827', '赤'], ['#df6b31', 'オレンジ'], ['#b8860b', '黄土'], ['#e4c13b', '黄'],
  ['#739b35', '黄緑'], ['#378251', '緑'], ['#2e8b82', '青緑'], ['#356f80', 'ティール'],
  ['#419dc1', '水色'], ['#5373af', '青'], ['#283b72', '紺'], ['#7654a4', '紫'],
  ['#b3558b', 'ピンク'], ['#a8743e', '茶'], ['#6c7888', 'グレー'], ['#f08a91', 'ライトレッド'],
  ['#ef9d65', 'アプリコット'], ['#e1b874', 'サンド'], ['#f4db75', 'ライトイエロー'], ['#b3cf70', 'ライト黄緑'],
  ['#78b88b', 'ライトグリーン'], ['#78c8b6', 'ミント'], ['#70a5b6', 'ライトティール'], ['#8bcbe1', 'スカイブルー'],
  ['#8fa9d6', 'ライトブルー'], ['#596a9b', 'ブルーグレー'], ['#b09bcf', 'ラベンダー'], ['#db94b6', 'ローズ'],
  ['#c39d82', 'ベージュ'], ['#a8b1bd', 'ライトグレー'], ['#881337', 'ワイン'], ['#be123c', 'ルビー'],
  ['#fb7185', 'コーラル'], ['#9a3412', 'レンガ'], ['#f97316', '鮮橙'], ['#fbbf24', 'アンバー'],
  ['#a3a635', 'オリーブ'], ['#365314', '深緑'], ['#10b981', 'エメラルド'], ['#065f46', 'ボトルグリーン'],
  ['#06b6d4', 'シアン'], ['#155e75', '深青緑'], ['#2563eb', 'ロイヤルブルー'], ['#1e3a8a', '藍'],
  ['#4f46e5', 'インディゴ'], ['#7c3aed', 'バイオレット'], ['#a21caf', 'マゼンタ'], ['#ec4899', '鮮桃'],
  ['#713f12', 'こげ茶'], ['#374151', 'チャコール'],
];

export const colorName = (color: string): string =>
  BAR_PALETTE.find(([c]) => c === color.toLowerCase())?.[1] ?? '色';

/** 機材イベントの色。指定がなければ機材ごとの既定色。 */
export function eventColor(event: FleetEvent, aircraft: Aircraft[]): string {
  if (event.color) return event.color;
  const registration = aircraft.find((a) => a.id === event.aircraftId)?.registration ?? '';
  return ({ JA01QQ: '#ba6b21', JA02QQ: '#8455ac', JA03QQ: '#258b88' } as Record<string, string>)[registration] ?? '#ba6b21';
}

/** 機材の座席数。型式ごとの座席数(設定画面で変更できる)から求める。型式が未設定・未登録なら null。 */
export const seatsOf = (aircraft: Aircraft | undefined, types: AircraftType[]): number | null =>
  (aircraft && types.find((t) => t.type === aircraft.type)?.seats) ?? null;

/** 型式ごとの座席数の初期値。旧アプリの統合スケジュールの既定値と同じ。 */
export const DEFAULT_AIRCRAFT_TYPES: ReadonlyArray<AircraftType> = [
  { type: 'ATR72', seats: 72 },
  { type: 'ATR42', seats: 46 },
];
