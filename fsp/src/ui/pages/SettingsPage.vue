<!--
  設定画面。旧画面の設定ページ(#settings-page)と同じマークアップ・見た目で、旧画面のスタイルがそのまま効く。
  空港の登録 / 便名登録 / 機材 / 機種別座席数 を、折りたたみで並べる。
  旧画面との違い: 折り返し時間は「ダイヤコードの設定」へ移った(ダイヤコードごとの値のため)。
  機材は「検討機数」の選択ではなく、追加・削除のボタンで増減する。
-->
<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { BAR_PALETTE } from '../../domain/display.ts';
import {
  addAircraft,
  deleteAircraft,
  deleteFlightDefault,
  saveAirport,
  saveFlightDefault,
  setAircraftTypeSeats,
  updateAircraft,
} from '../../domain/operations.ts';
import { formatBlock } from '../../domain/time.ts';
import type { Aircraft } from '../../domain/types.ts';

const { store, notify, newId } = useApp();
const run = useAction();
const data = store.data;

const TYPES = ['ATR72', 'ATR42'];
const airportName = (code: string) => data.airports.find((a) => a.code === code)?.name ?? code;
/** 路線ごとのバー色の初期値(旧画面と同じ)。 */
const routeColor = (from: string, to: string) =>
  ({ UKB: '#739b35', NGO: '#e4c13b', OKD: '#5373af' } as Record<string, string>)[from === 'KIJ' ? to : from] ?? '#5373af';

// 折りたたみの開閉は旧画面と同じキーに保存する。
const FOLD_KEY = 'toki-settings-folds-v1';
const folds = reactive<Record<string, boolean>>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}');
    } catch {
      return {};
    }
  })()
);
function toggleFold(key: string, event: Event) {
  folds[key] = (event.target as HTMLDetailsElement).open;
  try {
    localStorage.setItem(FOLD_KEY, JSON.stringify(folds));
  } catch {
    /* 保存できなくても、開閉の記憶が残らないだけ */
  }
}
const isOpen = (key: string) => folds[key] !== false;

// ---- 空港の登録 ----
const airport = reactive({ code: '', name: '' });
function saveAirportForm() {
  const saved = run((d) => saveAirport(d, airport.code, airport.name));
  if (!saved) return;
  airport.code = '';
  airport.name = '';
  notify(`${saved.code} ${saved.name} を登録しました。`);
}
function editAirport(code: string) {
  airport.code = code;
  airport.name = airportName(code);
}

// ---- 便名登録 ----
const draft = reactive({ number: '', from: 'KIJ', to: 'NGO', block: '1+20', color: routeColor('KIJ', 'NGO') });
const defaults = computed(() =>
  [...data.flightDefaults].sort((a, b) => a.flightNumber.localeCompare(b.flightNumber, undefined, { numeric: true }))
);
function onRouteChange() {
  draft.color = routeColor(draft.from, draft.to);
}
function saveDefault() {
  const saved = run((d) => saveFlightDefault(d, { ...draft }));
  if (saved) notify(`${saved} の初期値を保存しました。`);
}
function editDefault(flightNumber: string) {
  const d = data.flightDefaults.find((x) => x.flightNumber === flightNumber);
  if (!d) return;
  Object.assign(draft, { number: d.flightNumber.slice(2), from: d.from, to: d.to, block: formatBlock(d.blockMinutes), color: d.color });
}

// ---- 機材 ----
const newAircraft = ref('');
function addAircraftFromForm() {
  if (run((d) => addAircraft(d, { registration: newAircraft.value, type: '' }, newId))) newAircraft.value = '';
}
function update(a: Aircraft, patch: Partial<Aircraft>, input?: HTMLInputElement | HTMLSelectElement) {
  const before = input ? String(a[input.dataset.field as keyof Aircraft] ?? '') : '';
  if (!run.ok((d) => updateAircraft(d, a.id, patch)) && input) input.value = before;
}
function removeAircraft(a: Aircraft) {
  const used = data.flights.filter((f) => f.aircraftId === a.id).length;
  const message = used
    ? `${a.registration} を削除します。この機材の ${used} 便は、全てのダイヤコードで未割り当てになります。続けますか？`
    : `${a.registration} を削除します。`;
  if (!confirm(message)) return;
  const unassigned = run((d) => deleteAircraft(d, a.id));
  if (unassigned !== undefined) notify(`${a.registration} を削除しました。`);
}

// ---- 機種別座席数 ----
const seatsOf = (type: string) => data.aircraftTypes.find((t) => t.type === type)?.seats ?? '';
function setSeats(type: string, event: Event) {
  const input = event.target as HTMLInputElement;
  if (!run.ok((d) => setAircraftTypeSeats(d, type, Number(input.value)))) input.value = String(seatsOf(type));
}
</script>

<template>
  <header class="editing-header">
    <div><span class="planner-page-label">設定</span></div>
  </header>
  <main>
    <div id="settings-page">
      <div class="panel-title">
        <h1>設定</h1>
      </div>

      <details class="settings-fold" :open="isOpen('airports')" @toggle="toggleFold('airports', $event)">
        <summary>空港の登録</summary>
        <section class="panel">
          <h2>空港の登録</h2>
          <form class="actions airport-register-form" @submit.prevent="saveAirportForm">
            <label>空港コード <input v-model="airport.code" maxlength="3" placeholder="例：SDJ" style="text-transform: uppercase; width: 80px" /></label>
            <label>空港名 <input v-model="airport.name" maxlength="60" placeholder="例：仙台" /></label>
            <button type="submit" class="primary">登録・更新</button>
          </form>
          <div id="airport-master-list">
            <button v-for="a in data.airports" :key="a.code" class="airport-master-item" @click="editAirport(a.code)">
              <b>{{ a.code }}</b><span>{{ a.name }}</span>
            </button>
          </div>
        </section>
      </details>

      <details class="settings-fold" :open="isOpen('defaults')" @toggle="toggleFold('defaults', $event)">
        <summary>便名登録</summary>
        <section id="flight-defaults-dialog" class="panel" aria-labelledby="flight-defaults-title">
          <div class="panel-title">
            <h2 id="flight-defaults-title">便名登録</h2>
          </div>
          <form class="defaults-form" @submit.prevent="saveDefault">
            <label>便名<span class="flight-number-field">
                <span>BV</span>
                <input v-model="draft.number" inputmode="numeric" maxlength="6" aria-label="便名の数字" />
              </span></label>
            <label>出発空港
              <select v-model="draft.from" @change="onRouteChange">
                <option v-for="a in data.airports" :key="a.code" :value="a.code">{{ a.name }}</option>
              </select></label>
            <label>到着空港
              <select v-model="draft.to" @change="onRouteChange">
                <option v-for="a in data.airports" :key="a.code" :value="a.code">{{ a.name }}</option>
              </select></label>
            <label>ブロックタイム<input v-model="draft.block" placeholder="1+20" /></label>
            <div class="default-palette-field">
              <span>バー色</span>
              <div id="default-color-palette" role="group" aria-label="初期設定のバー色">
                <button
                  v-for="[value, name] in BAR_PALETTE"
                  :key="value"
                  type="button"
                  class="default-color-swatch"
                  :class="{ selected: value === draft.color.toLowerCase() }"
                  :style="{ background: value }"
                  :title="name"
                  :aria-label="name"
                  :aria-pressed="value === draft.color.toLowerCase()"
                  @click="draft.color = value"
                ></button>
              </div>
            </div>
            <button type="submit" class="primary">保存</button>
          </form>
          <div class="scroll">
            <table>
              <thead>
                <tr><th>便名</th><th>路線</th><th>ブロックタイム</th><th>バー色</th><th></th></tr>
              </thead>
              <tbody id="flight-defaults-list">
                <tr v-for="d in defaults" :key="d.flightNumber">
                  <td><strong>{{ d.flightNumber }}</strong></td>
                  <td>{{ airportName(d.from) }} → {{ airportName(d.to) }}</td>
                  <td>{{ formatBlock(d.blockMinutes) }}</td>
                  <td><i :style="{ display: 'inline-block', width: '16px', height: '16px', borderRadius: '3px', background: d.color }" aria-label="バー色"></i></td>
                  <td>
                    <button @click="editDefault(d.flightNumber)">編集</button>
                    <button @click="run((x) => deleteFlightDefault(x, d.flightNumber))">削除</button>
                  </td>
                </tr>
                <tr v-if="!defaults.length"><td colspan="5" class="muted">便名の既定値はまだありません。</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </details>

      <details class="settings-fold" :open="isOpen('machines')" @toggle="toggleFold('machines', $event)">
        <summary>機材</summary>
        <div class="settings">
          <div id="machines">
            <div v-for="a in data.aircraft" :key="a.id" class="machine" style="margin: 8px 0">
              <input data-field="registration" :value="a.registration" aria-label="機材名" maxlength="40"
                @change="update(a, { registration: ($event.target as HTMLInputElement).value }, $event.target as HTMLInputElement)" />
              <select data-field="type" :value="a.type" aria-label="機種" @change="update(a, { type: ($event.target as HTMLSelectElement).value })">
                <option value="">未設定</option>
                <option v-for="t in TYPES" :key="t" :value="t">{{ t }}</option>
              </select>
              <label>稼働開始日
                <input data-field="serviceStart" type="date" :value="a.serviceStart" :aria-label="`${a.registration}の稼働開始日`"
                  @change="update(a, { serviceStart: ($event.target as HTMLInputElement).value }, $event.target as HTMLInputElement)" />
              </label>
              <button @click="removeAircraft(a)">削除</button>
            </div>
          </div>
          <form class="actions" @submit.prevent="addAircraftFromForm">
            <input v-model="newAircraft" maxlength="40" placeholder="機材名 例：JA04QQ" aria-label="追加する機材名" />
            <button type="submit" :disabled="!newAircraft.trim()">＋ 機材を追加</button>
          </form>
        </div>
      </details>

      <details class="settings-fold" :open="isOpen('aircraft-capacity')" @toggle="toggleFold('aircraft-capacity', $event)">
        <summary>機種別座席数</summary>
        <section class="panel">
          <label v-for="t in TYPES" :key="t">{{ t }} 座席数 <input type="number" min="1" max="100" :value="seatsOf(t)" @change="setSeats(t, $event)" /></label>
        </section>
      </details>
    </div>
  </main>
</template>
