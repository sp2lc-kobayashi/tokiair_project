<!--
  ヘッダー。編集中のダイヤ名・シーズン・適用期間と、日付の移動操作を表示する。
-->
<template>
  <header class="editing-header">
    <div>
      <span class="planner-page-label header-regular-label">定期便</span>
      <div id="editing-season" class="editing-season">シーズン未指定</div>
      <h1 id="active-plan-name"></h1>
      <button id="plan-lock-toggle" class="plan-lock-toggle" aria-pressed="false">🔓 ロック</button>
    </div>
    <div class="actions header-date-controls">
      <div id="editing-range" class="editing-range"></div>
      <span id="selected-holiday" class="sun"></span>
      <button id="prev" aria-label="前日">←</button>
      <input class="date" id="date" type="date" min="2026-03-29" max="2036-03-31" value="2026-04-01" aria-label="検討日">
      <button id="next" aria-label="翌日">→</button>
      <span id="weekday" class="tag"></span>
      <div id="season-totals" class="season-totals" aria-label="シーズン期間全体の集計"></div>
    </div>
  </header>
</template>
