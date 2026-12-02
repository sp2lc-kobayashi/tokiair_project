import { createApp } from 'vue';
import legacyCss from './styles/index.css?inline';
import LegacyApp from './LegacyApp.vue';
import { startLegacyApp } from './startup/startLegacyApp';

/**
 * 旧画面を起動する(移行が終わるまでの間、`?legacy` で開く)。
 * 旧画面のCSSは新画面と衝突するため、旧画面のときだけ読み込む。
 */
export function startLegacy(): void {
  const style = document.createElement('style');
  style.textContent = legacyCss;
  document.head.append(style);
  // 静的なマークアップを先に描画し、その上でlegacyスクリプトを起動する。
  createApp(LegacyApp).mount('#app');
  void startLegacyApp();
}
