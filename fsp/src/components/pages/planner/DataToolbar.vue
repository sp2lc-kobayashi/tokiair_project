<!--
  ダイヤの保存・読み込み、Excel/CSV出力などを行うツールバー。
-->
<template>
  <div class="toolbar">
    <div class="actions">
      <button id="download" hidden aria-hidden="true">検討案を保存</button>
      <button id="upload" hidden aria-hidden="true">検討案を開く</button>
      <button id="excel" hidden aria-hidden="true" class="primary">Excel出力（表示月）</button>
      <button id="csv" hidden aria-hidden="true">月間CSV</button>
      <input id="file" type="file" accept=".json,application/json" hidden>
    </div>
  </div>
</template>
