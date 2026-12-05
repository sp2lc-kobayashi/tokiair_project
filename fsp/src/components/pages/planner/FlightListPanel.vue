<!--
  運航便の一覧(編集テーブル)と、便の追加ボタン。
-->
<template>
  <div class="two">
    <div>
      <section class="panel">
        <div class="panel-title">
          <div>
            <h2>運航便の編集</h2>
            <div class="muted" id="period" style="margin-top:5px"></div>
          </div>
          <div class="actions">
            <button id="reset" hidden aria-hidden="true">当日を公表時刻に戻す</button>
            <button id="flight-defaults-open" hidden></button>
            <button id="add" class="primary">＋ 便を追加</button>
          </div>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>便名</th>
                <th>出発空港</th>
                <th>到着空港</th>
                <th>便間（分）</th>
                <th>出発</th>
                <th>ブロックタイム</th>
                <th>到着（自動）</th>
                <th>機材</th>
                <th>バー色</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="flights"></tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>
