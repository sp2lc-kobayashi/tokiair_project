/** build/legacy-scripts.ts が提供する仮想モジュールの型定義。 */
declare module 'virtual:legacy-scripts' {
  /** 通常スクリプトとして実行できる形に変換済みの、legacyスクリプト1本分。 */
  export interface LegacyScript {
    /** load-order.ts に書いたパス(拡張子なし)。 */
    readonly name: string;
    /** TypeScriptから型を取り除いたJavaScript。 */
    readonly code: string;
  }
  /** アプリ本体より先に実行するスクリプト(保存データの圧縮と復元ジャーナル)。 */
  export const earlyScripts: readonly LegacyScript[];
  /** アプリ本体のスクリプト。配列の順に実行する。 */
  export const appScripts: readonly LegacyScript[];
}
