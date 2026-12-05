<!--
  便を時間軸上に並べるタイムライン。取り消し・やり直しの操作とメモ欄を含む。
-->
<template>
  <section class="panel timeline-panel">
    <div class="panel-title">
      <div>
        <div class="timeline-heading">
          <span id="timeline-page-label" class="planner-page-label">定期便</span>
          <input id="timeline-memo" class="timeline-memo" type="text" maxlength="500" placeholder="タイトル" aria-label="ダイヤのメモ">
          <div class="edit-history-controls" role="group" aria-label="編集の取り消しとやり直し">
            <button id="edit-undo" title="編集を元に戻す" aria-label="戻る" disabled>↶</button>
            <button id="edit-redo" title="取り消した編集をやり直す" aria-label="進む" disabled>↷</button>
          </div>
        </div>
      </div>
    </div>
    <div class="actions" style="margin-bottom:12px">
      <span id="drag-status" class="muted" role="status"></span>
      <button id="undo-drag" disabled hidden aria-hidden="true"></button>
    </div>
    <div class="scroll">
      <div class="timeline" id="timeline"></div>
    </div>
  </section>
</template>
