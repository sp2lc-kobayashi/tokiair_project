<!--
  適用期間(開始日・終了日・曜日)を編集するパネル。
-->
<template>
  <section class="panel period-panel" style="margin:0 0 18px">
    <div class="panel-title">
      <select id="period-select" hidden aria-hidden="true"></select>
      <button id="period-new" hidden aria-hidden="true"></button>
    </div>
    <div class="actions primary-period-range">
      <input id="period-name" type="hidden" value="検討ダイヤ">
      <span class="period-range-label">適用期間 1</span>
      <label class="primary-range-date">
        <input aria-label="適用期間1の開始日" id="period-start" type="date" min="2026-03-29" max="2036-03-31" value="2026-04-01">
      </label>
      <span class="period-range-separator">〜</span>
      <label class="primary-range-date">
        <input aria-label="適用期間1の終了日" id="period-end" type="date" min="2026-03-29" max="2036-03-31" value="2026-04-30">
      </label>
      <button id="period-remove-first" disabled>削除</button>
      <div class="actions period-inline-controls">
        <span>運航曜日</span>
        <span id="period-weekdays">
          <label style="margin-right:12px">
            <input type="checkbox" value="1" checked> 月</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="2" checked> 火</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="3" checked> 水</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="4" checked> 木</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="5" checked> 金</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="6" checked> 土</label>
          <label style="margin-right:12px">
            <input type="checkbox" value="0" checked> 日</label>
        </span>
        <button id="period-save" class="primary">適用</button>
        <button id="period-revert" disabled>適用済ダイヤに戻す</button>
        <button id="period-stop" disabled hidden>期間編集を終了</button>
      </div>
    </div>
    <div id="period-extra-ranges"></div>
    <button id="period-add-range" class="add-range-button">＋ 適用期間を追加</button>
    <p id="period-mode" class="notice" style="margin:0" role="status"></p>
    <span id="issue-count" hidden></span>
    <div id="issues" class="period-issues" aria-live="polite"></div>
  </section>
</template>
