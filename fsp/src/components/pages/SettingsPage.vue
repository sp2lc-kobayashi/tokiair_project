<!--
  設定ページ(空港の登録、便名の既定値、新規便の空港、機材・制約の設定)。
  初期状態は非表示で、スクリプトが表示を切り替える。
-->
<template>
  <div id="settings-page" hidden>
    <div class="panel-title">
      <h1>設定</h1>
      <button id="settings-back">ダイヤ編集に戻る</button>
    </div>
    <section class="panel">
      <h2>空港の登録</h2>
      <div class="actions airport-register-form">
        <label>空港コード <input id="airport-code" maxlength="3" placeholder="例：SDJ" style="text-transform:uppercase;width:80px"></label>
        <label>空港名 <input id="airport-name" maxlength="60" placeholder="例：仙台"></label>
        <button id="airport-save" class="primary">登録・更新</button>
      </div>
      <div id="airport-master-list"></div>
    </section>
    <section id="flight-defaults-dialog" class="panel" aria-labelledby="flight-defaults-title">
      <div class="panel-title">
        <h2 id="flight-defaults-title">便名登録</h2>
        <button id="flight-defaults-close" hidden></button>
      </div>
      <div class="defaults-form">
        <label>便名<span class="flight-number-field">
            <span>BV</span>
            <input id="default-number" inputmode="numeric" maxlength="6" aria-label="便名の数字">
          </span></label>
        <label>出発空港<select id="default-from"></select></label>
        <label>到着空港<select id="default-to"></select></label>
        <label>ブロックタイム<input id="default-block" value="1+20" placeholder="1+20"></label>
        <div class="default-palette-field">
          <span>バー色</span>
          <input id="default-color" type="hidden" value="#e4c13b">
          <div id="default-color-palette" role="group" aria-label="初期設定のバー色"></div>
        </div>
        <button id="default-save" class="primary">保存</button>
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>便名</th>
              <th>路線</th>
              <th>ブロックタイム</th>
              <th>バー色</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="flight-defaults-list"></tbody>
        </table>
      </div>
    </section>
    <section class="panel settings-bottom">
      <div class="panel-title">
        <h2>設定</h2>
        <span class="tag">全日に適用</span>
      </div>
      <div class="new-flight-airport-settings">
        <h3>便を追加するときの初期空港</h3>
        <label>出発空港 <select id="new-flight-from" aria-label="新規便の初期出発空港"></select></label>
        <label>到着空港 <select id="new-flight-to" aria-label="新規便の初期到着空港"></select></label>
      </div>
      <div class="constraint-section">
        <div class="panel-title">
          <h3>空港・委託先の時間制約</h3>
          <button id="constraint-add">＋ 制約を追加</button>
        </div>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>区分</th>
                <th>空港</th>
                <th>開始</th>
                <th>終了</th>
                <th>名称・メモ</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="constraint-rows"></tbody>
          </table>
        </div>
      </div>
      <div class="settings">
        <label>最低折り返し時間 <input type="number" id="turn" min="0" max="240" style="width:70px"> 分</label>
        <label>検討機数 <select id="count" aria-label="検討機数"></select></label>
        <div id="machines"></div>
        <button class="primary" id="auto" hidden aria-hidden="true"></button>
      </div>
    </section>
  </div>
</template>
