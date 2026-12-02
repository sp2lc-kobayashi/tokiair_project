/**
 * 入口。通常は新しいアプリを起動する。
 * 移行が終わるまでの間、URLに `?legacy` を付けると旧画面を開ける(旧画面は旧データ `toki-*` を使う)。
 */
const legacy = new URLSearchParams(location.search).has('legacy');

if (legacy) void import('./legacyEntry').then(({ startLegacy }) => startLegacy());
else void import('./app/startApp').then(({ startApp }) => startApp());
