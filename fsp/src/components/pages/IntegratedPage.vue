<!--
  統合スケジュールのページ。初期状態は非表示で、スクリプトが表示を切り替える。
-->
<template>
  <div id="integrated-page" hidden>
    <div class="panel-title">
      <h1>統合スケジュール</h1>
      <div class="actions">
        <button id="integrated-excel" class="primary">Excel出力</button>
      </div>
    </div>
    <div class="actions integrated-controls">
      <label>表示期間 <select id="integrated-period">
          <option value="season">選択中の夏・冬ダイヤ</option>
          <option value="year">選択年の夏・冬ダイヤ</option>
          <option value="custom">期間指定</option>
        </select></label>
      <input id="integrated-from" type="date" aria-label="表示開始日">
      <span>〜</span>
      <input id="integrated-to" type="date" aria-label="表示終了日">
      <label>ATR72 座席数 <input id="integrated-seats72" type="number" min="1" max="100" value="72"></label>
      <label>ATR42 座席数 <input id="integrated-seats42" type="number" min="1" max="100" value="46"></label>
    </div>
    <div id="integrated-summary"></div>
    <div id="integrated-note" class="muted"></div>
    <div id="integrated-grid" class="integrated-scroll"></div>
  </div>
</template>
