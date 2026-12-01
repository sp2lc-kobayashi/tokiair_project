import { createApp } from 'vue';
import App from './App.vue';
import './styles/index.css';
import { startLegacyApp } from './startup/startLegacyApp';

// 静的なマークアップを先に描画し、その上でlegacyスクリプトを起動する。
// 以降の画面更新は、legacyスクリプトがDOMを直接操作して行う。
createApp(App).mount('#app');
void startLegacyApp();
