<!--
  イベント(機材の運用不可期間)の入力ダイアログ。
-->
<template>
  <dialog id="events-dialog" class="events-dialog" aria-labelledby="events-title">
    <div class="panel-title">
      <h2 id="events-title">イベント設定</h2>
      <button id="events-close">閉じる</button>
    </div>
    <div class="event-form">
      <label>イベント名<input id="event-title" maxlength="80" value=""></label>
      <label>対象機体<select id="event-aircraft"></select></label>
      <label>開始日<input id="event-start" type="date" min="2026-03-29" max="2036-03-31"></label>
      <label>終了日<input id="event-end" type="date" min="2026-03-29" max="2036-03-31"></label>
      <label>枠の色<input id="event-color" type="color" value="#ba6b21" aria-label="イベントの枠の色" style="width:64px;height:30px;padding:2px;cursor:pointer"></label>
      <label class="event-block-label">
        <input id="event-block" type="checkbox" checked>この期間は運航不可（全日）</label>
      <label class="event-note-label">メモ<input id="event-note" maxlength="500"></label>
    </div>
    <div class="actions">
      <button id="event-save" class="primary">登録・更新</button>
      <button id="event-clear">入力をクリア</button>
      <span class="muted">選択シーズンの全ダイヤ共通</span>
    </div>
    <div id="event-list"></div>
  </dialog>
</template>
