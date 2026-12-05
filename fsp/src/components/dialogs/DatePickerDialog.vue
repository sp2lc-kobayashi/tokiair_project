<!--
  日付ピッカーのダイアログ。
-->
<template>
  <dialog id="date-picker-dialog" class="date-picker-dialog" aria-label="日付を選択">
    <div class="picker-controls">
      <button id="picker-prev" aria-label="前月">‹</button>
      <select id="picker-year" aria-label="年"></select>
      <select id="picker-month" aria-label="月"></select>
      <button id="picker-next" aria-label="翌月">›</button>
      <button id="picker-close" aria-label="閉じる">×</button>
    </div>
    <div id="picker-days" class="picker-days"></div>
  </dialog>
</template>
