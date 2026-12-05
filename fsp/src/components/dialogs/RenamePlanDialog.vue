<!--
  ダイヤコードの名称変更ダイアログ。
-->
<template>
  <dialog id="rename-plan-dialog" class="create-plan-dialog">
    <h2>ダイヤコードを変更</h2>
    <input id="rename-plan-code" aria-label="ダイヤコード" list="rename-plan-options" maxlength="4" placeholder="A、A1、A2" style="text-transform:uppercase">
    <datalist id="rename-plan-options"></datalist>
    <div class="actions">
      <button id="rename-plan-cancel">キャンセル</button>
      <button id="rename-plan-save" class="primary">変更</button>
    </div>
  </dialog>
</template>
