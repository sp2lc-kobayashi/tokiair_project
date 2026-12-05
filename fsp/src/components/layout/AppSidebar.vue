<!--
  左側のサイドバー。ロゴ、年度・シーズンの選択、ダイヤコード一覧、イベント一覧、運航カレンダーを配置する。
  一覧やカレンダーの中身はスクリプトが描画する。
-->
<script setup lang="ts">
import brandLogo from '@/assets/brand-logo.png';
</script>

<template>
  <nav id="plan-sidebar" aria-label="作成したダイヤ">
    <div class="sidebar-brand">
      <img class="brand-logo" :src="brandLogo" alt="TOKI AIR">
      <span class="brand-caption app-wordmark">
        <span>FLIGHT SCHEDULE</span> <strong>PLANNER</strong>
      </span>
    </div>
    <section class="season-picker">
      <div class="season-heading">
        <h2>年度</h2>
        <select id="season-year" aria-label="ダイヤの年"></select>
      </div>
      <h2 class="season-step-label">シーズン</h2>
      <div class="season-buttons">
        <button id="season-S" aria-pressed="false"></button>
        <button id="season-W" aria-pressed="false"></button>
      </div>
      <div class="sidebar-planning-menu">
        <button id="create-plan" class="primary season-create" disabled>定期便</button>
        <button id="charters-open" class="season-create">チャーター</button>
        <button id="events-open" class="season-create">イベント</button>
        <button id="integrated-open" class="season-create">統合スケジュール</button>
      </div>
      <div class="sidebar-settings-footer">
        <button id="settings-open" class="season-create">設定</button>
      </div>
      <p id="season-note" class="note" style="white-space:pre-line"></p>
    </section>
    <h2 style="margin:26px 0 12px">作成したダイヤコード</h2>
    <div id="plan-list" class="plan-list"></div>
    <section class="sidebar-event-section">
      <h2>作成したイベント</h2>
      <div id="sidebar-event-list"></div>
    </section>
    <p id="library-status" class="note" role="status"></p>
    <section class="sidebar-calendar">
      <div class="panel-title">
        <h2>運航カレンダー</h2>
        <span id="calendar-range" class="tag"></span>
      </div>
      <div id="calendar-grid" class="calendar-grid season-calendar"></div>
    </section>
  </nav>
</template>
