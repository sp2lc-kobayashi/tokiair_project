import { appScripts, earlyScripts } from 'virtual:legacy-scripts';
import type { LegacyScript } from 'virtual:legacy-scripts';

/**
 * legacyスクリプト1本を、通常(クラシック)スクリプトとして<body>の末尾に追加して実行する。
 * 元のHTMLと同じ方法であり、トップレベルの宣言がスクリプト間でグローバルに共有される。
 */
function runClassicScript(script: LegacyScript): void {
  const element = document.createElement('script');
  element.textContent = script.code;
  document.body.appendChild(element);
}

/**
 * 外部ジャーナル(IndexedDB)に退避した復元前データがあれば、先に巻き戻す。
 * 巻き戻せなかった場合は画面にエラーを表示し、false を返す。
 */
async function recoverInterruptedRestore(): Promise<boolean> {
  if (localStorage.getItem(FspBackupStorage.journalKey) !== FspBackupStorage.externalMarker) {
    return true;
  }
  try {
    await FspBackupStorage.recoverExternal();
    FspBackupStorage.recovered = true;
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    document.body.textContent = `復元前データの復旧を完了できません。再読み込みしてください。 ${message}`;
    return false;
  }
}

/**
 * アプリのスクリプト群を、元のHTMLと同じ順序で起動する。
 * 1. 保存データの圧縮と、復元ジャーナルを準備する(earlyScripts)。
 * 2. 中断された復元があれば巻き戻す。
 * 3. アプリ本体のスクリプトを、load-order.ts の順に実行する(appScripts)。
 */
export async function startLegacyApp(): Promise<void> {
  earlyScripts.forEach(runClassicScript);
  if (!(await recoverInterruptedRestore())) return;
  appScripts.forEach(runClassicScript);
}
