<!--
  チャーター便の入力ダイアログ。
-->
<template>
  <dialog id="charter-dialog" class="events-dialog">
    <div class="panel-title">
      <h2>チャーター設定</h2>
      <button id="charter-close">閉じる</button>
    </div>
    <div class="event-form">
      <label>表示名<input id="charter-name" maxlength="24" placeholder="便名未公表の場合は仮識別名"></label>
      <label>運航日<input id="charter-day" type="date"></label>
      <label>機材<select id="charter-aircraft"></select></label>
      <label>出発空港<select id="charter-from"></select></label>
      <label>到着空港<select id="charter-to"></select></label>
      <label>出発<input id="charter-dep" type="time"></label>
      <label>ブロックタイム<input id="charter-block" placeholder="1+20"></label>
    </div>
    <div class="actions">
      <button id="charter-clear">新規入力</button>
      <button id="charter-save" class="primary">登録・更新</button>
    </div>
    <div id="charter-list"></div>
  </dialog>
</template>
