import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { legacyScripts } from './build/legacy-scripts';

export default defineConfig({
  plugins: [
    vue(),
    // src/legacy 配下のTypeScriptを、元のHTMLと同じ「通常スクリプト」として実行できる形に変換する。
    legacyScripts(),
    // ビルド結果を1つのHTMLにまとめる。元のアプリと同じく、ファイルを開くだけで動く。
    viteSingleFile(),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // 元のCSSの重なり順を変えないよう、CSSの最適化(ルールの統合など)は行わない。
    cssMinify: false,
  },
});
