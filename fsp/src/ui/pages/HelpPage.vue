<!--
  使い方。はじめての手順、気づきにくい操作、画面ごとの操作を1ページに並べる(ブラウザーの検索でも探せるように、畳まない)。
  内容は help/helpContent.ts にある。
-->
<script setup lang="ts">
import { firstSteps, hiddenTips, sections } from '../help/helpContent.ts';

const toc = [
  { id: 'first', title: 'はじめての手順' },
  { id: 'tips', title: '知っておくと便利な操作' },
  ...sections,
];
const jump = (id: string) => document.getElementById(`help-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
</script>

<template>
  <header class="editing-header">
    <div><span class="planner-page-label">使い方</span></div>
  </header>
  <main class="help-page">
    <nav class="panel help-toc actions" aria-label="目次">
      <button v-for="item in toc" :key="item.id" type="button" @click="jump(item.id)">{{ item.title }}</button>
    </nav>

    <section id="help-first" class="panel">
      <div class="panel-title"><h2>はじめての手順</h2></div>
      <ol class="help-steps">
        <li v-for="step in firstSteps" :key="step.title"><strong>{{ step.title }}</strong><span>{{ step.text }}</span></li>
      </ol>
    </section>

    <section id="help-tips" class="panel">
      <div class="panel-title"><h2>知っておくと便利な操作</h2></div>
      <ul class="help-tips">
        <li v-for="tip in hiddenTips" :key="tip.title"><strong>{{ tip.title }}</strong><span>{{ tip.text }}</span></li>
      </ul>
    </section>

    <section v-for="section in sections" :id="`help-${section.id}`" :key="section.id" class="panel">
      <div class="panel-title"><h2>{{ section.title }}</h2></div>
      <p class="muted">{{ section.summary }}</p>
      <template v-for="group in section.groups" :key="group.title">
        <h3>{{ group.title }}</h3>
        <table class="help-table">
          <tbody>
            <tr v-for="topic in group.topics" :key="topic.goal">
              <th scope="row">{{ topic.goal }}</th>
              <td>{{ topic.how }}</td>
            </tr>
          </tbody>
        </table>
      </template>
    </section>
  </main>
</template>
