<!--
  ダイヤコードの新規作成ダイアログ。
-->
<template>
  <dialog id="create-plan-dialog" class="create-plan-dialog" aria-labelledby="create-dialog-title">
    <h2 id="create-dialog-title">ダイヤを作成</h2>
    <p id="create-dialog-season"></p>
    <label for="new-plan-name">ダイヤコード</label>
    <input id="new-plan-name" aria-label="ダイヤコード" list="new-plan-options" maxlength="4" placeholder="A、A1、A2" style="text-transform:uppercase">
    <datalist id="new-plan-options"></datalist>
    <select id="new-plan-source" hidden>
      <option value="blank">空のダイヤ</option>
    </select>
    <div class="actions">
      <button id="cancel-create-plan">キャンセル</button>
      <button id="confirm-create-plan" class="primary">作成して編集</button>
    </div>
  </dialog>
</template>
