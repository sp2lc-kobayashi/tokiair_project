<!--
  運航便の編集。旧画面の「運航便の編集」と同じマークアップ(機材ごとの見出し・BV固定の便名・⇄・便間・バー色)。
  旧画面にない列は末尾の2つ: 種別(定期便・チャーター)と、他のコード(この便を共有しているダイヤコード)。
  便の変更は、その便を載せている全てのダイヤコードに反映される。
-->
<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { colorName } from '../../domain/display.ts';
import { flightColor } from '../../domain/flightColor.ts';
import { addFlight, attachFlight, detachFlight, renameFlight, updateFlight } from '../../domain/operations.ts';
import { arrivalTime, formatBlock, parseBlock, toClock, toMinutes } from '../../domain/time.ts';
import type { DayCode, Flight, Id } from '../../domain/types.ts';
import BarColorPalette from './BarColorPalette.vue';

const props = defineProps<{ dayCode: DayCode; flights: Flight[]; issueFlightIds: Set<Id> }>();
const { ui, newId, notify } = useApp();
const run = useAction();
const { data } = useApp().store;

const UNASSIGNED = 'unassigned';
const collapsed = reactive(new Set<string>());
const minutesOf = (f: Flight) => toMinutes(f.arr) - toMinutes(f.dep);

/** 機材ごとのまとまり(機材の並び順、未割り当ては最後)。 */
const groups = computed(() => {
  const order = data.aircraft.map((a) => a.id as string);
  const map = new Map<string, Flight[]>();
  for (const f of props.flights) {
    const key = f.aircraftId ?? UNASSIGNED;
    map.set(key, [...(map.get(key) ?? []), f]);
  }
  return [...map]
    .sort(([a], [b]) => (a === UNASSIGNED ? 999 : order.indexOf(a)) - (b === UNASSIGNED ? 999 : order.indexOf(b)))
    .map(([key, list]) => {
      const aircraft = data.aircraft.find((a) => a.id === key);
      const sorted = [...list].sort((x, y) => toMinutes(x.dep) - toMinutes(y.dep));
      return {
        key,
        label: aircraft ? `${aircraft.registration}${aircraft.type ? ' ／ ' + aircraft.type : ''}` : '未割り当て',
        rows: sorted.map((f, i) => ({ f, next: aircraft ? sorted[i + 1] : undefined })),
      };
    });
});

/** 便ごとの、このコード以外で載っているダイヤコード。 */
const otherCodes = computed(() => {
  const map = new Map<Id, DayCode[]>();
  for (const code of data.dayCodes)
    if (code.id !== props.dayCode.id)
      for (const id of code.flightIds) map.set(id, [...(map.get(id) ?? []), code]);
  return map;
});
const seasonCodes = computed(() =>
  data.dayCodes.filter((d) => d.seasonKey === props.dayCode.seasonKey && d.id !== props.dayCode.id)
);

function edit(flight: Flight, patch: Partial<Flight>, input?: HTMLInputElement | HTMLSelectElement, restore?: string) {
  if (!run.ok((d) => updateFlight(d, flight.id, patch)) && input && restore !== undefined) input.value = restore;
}

/**
 * 便名を入力する。定期便は「BV」+数字1〜6桁(BVは固定表示)。チャーター便は決まった形がなく、自由に入力できる
 * (例: CHT20261124A。BVは付けない)。便名が便名登録にあれば、路線・ブロックタイム・バー色が自動で入る。
 */
function editNumber(flight: Flight, input: HTMLInputElement) {
  const value = input.value.normalize('NFKC').trim().toUpperCase();
  let flightNumber = value;
  if (flight.kind !== 'charter') {
    const number = value.replace(/^BV/, '');
    if (!/^\d{1,6}$/.test(number)) {
      notify('便名は数字1〜6桁で入力してください。');
      input.value = flight.flightNumber.replace(/^BV/i, '');
      return;
    }
    flightNumber = `BV${number}`;
  }
  const applied = run((d) => renameFlight(d, flight.id, flightNumber));
  if (applied === undefined) input.value = flight.kind === 'charter' ? flight.flightNumber : flight.flightNumber.replace(/^BV/i, '');
  else if (applied) notify(`${flightNumber} の登録内容(路線・ブロックタイム・バー色)を反映しました。`);
}

function editDep(flight: Flight, input: HTMLInputElement) {
  // 出発時刻を変えても、ブロックタイムは保つ。
  if (!run.ok((d) => updateFlight(d, flight.id, { dep: input.value, arr: arrivalTime(input.value, minutesOf(flight)) }))) input.value = flight.dep;
}

function editBlock(flight: Flight, input: HTMLInputElement) {
  if (!run.ok((d) => updateFlight(d, flight.id, { arr: arrivalTime(flight.dep, parseBlock(input.value)) }))) input.value = formatBlock(minutesOf(flight));
}

function editGap(flight: Flight, next: Flight, input: HTMLInputElement) {
  const ok = run.ok((d) => {
    if (!/^-?\d{1,4}$/.test(input.value.trim())) throw new Error('便間は分単位の整数で入力してください。');
    const dep = toMinutes(flight.arr) + Number(input.value);
    const arr = dep + minutesOf(next);
    if (dep < 0 || arr >= 1440) throw new Error('同日内に収まる便間を入力してください。');
    updateFlight(d, next.id, { dep: toClock(dep), arr: toClock(arr) });
  });
  if (!ok) input.value = String(toMinutes(next.dep) - toMinutes(flight.arr));
}

function swapRoute(flight: Flight) {
  edit(flight, { from: flight.to, to: flight.from });
}

function remove(flight: Flight) {
  const others = otherCodes.value.get(flight.id) ?? [];
  const message = others.length
    ? `${flight.flightNumber} を「${props.dayCode.code}」から削除します(${others.map((c) => c.code).join('・')} には残ります)。`
    : `${flight.flightNumber} を削除します。`;
  if (confirm(message)) run((d) => detachFlight(d, props.dayCode.id, flight.id));
}

/** 旧画面と同じく、便名が未入力の便を1つ追加する。 */
function add() {
  if (props.flights.some((f) => f.flightNumber === 'BV')) {
    notify('追加済みの便に便名の数字を入力してください。');
    return;
  }
  const created = run((d) =>
    addFlight(d, props.dayCode.id, { flightNumber: 'BV', from: 'KIJ', to: 'NGO', dep: '12:00', arr: '13:20', aircraftId: null, kind: 'regular' }, newId)
  );
  if (created) ui.selectedFlightId = created.id;
}

function shareTo(flight: Flight, select: HTMLSelectElement) {
  const target = select.value;
  select.value = '';
  if (target) run((d) => attachFlight(d, target, flight.id));
}

// ---- 他のコードの便を載せる(共有) ----
const attachId = ref('');
const attachable = computed(() => {
  const own = new Set(props.dayCode.flightIds);
  const ids = new Set(seasonCodes.value.flatMap((c) => c.flightIds));
  return data.flights.filter((f) => ids.has(f.id) && !own.has(f.id)).sort((a, b) => a.dep.localeCompare(b.dep));
});
function attach() {
  if (run.ok((d) => attachFlight(d, props.dayCode.id, attachId.value))) attachId.value = '';
}

// ---- バー色のパレット ----
const palette = ref<{ flight: Flight; anchor: DOMRect } | null>(null);
function openPalette(flight: Flight, event: MouseEvent) {
  palette.value = { flight, anchor: (event.currentTarget as HTMLElement).getBoundingClientRect() };
}
function pickColor(color: string) {
  if (palette.value) edit(palette.value.flight, { color, colorManual: true });
  palette.value = null;
}
</script>

<template>
  <div class="two">
    <div>
      <section class="panel">
        <div class="panel-title">
          <div>
            <h2>運航便の編集</h2>
            <div id="period" class="muted" style="margin-top: 5px">ダイヤコード「{{ dayCode.code }}」の便</div>
          </div>
          <div class="actions">
            <button id="add" class="primary" @click="add">＋ 便を追加</button>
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
                <th>種別</th>
                <th>他のコード</th>
              </tr>
            </thead>
            <tbody id="flights">
              <template v-for="group in groups" :key="group.key">
                <tr class="flight-route-heading">
                  <td colspan="12">
                    <button
                      type="button"
                      :aria-expanded="!collapsed.has(group.key)"
                      @click="collapsed.has(group.key) ? collapsed.delete(group.key) : collapsed.add(group.key)"
                    >
                      <span class="route-chevron">{{ collapsed.has(group.key) ? '▸' : '▾' }}</span><strong>{{ group.label }}</strong><span class="route-flight-count">{{ group.rows.length }}便</span>
                    </button>
                  </td>
                </tr>
                <tr
                  v-for="{ f, next } in group.rows"
                  :key="f.id"
                  :hidden="collapsed.has(group.key)"
                  :class="{ 'flight-row-selected': ui.selectedFlightId === f.id, 'flight-row-bad': issueFlightIds.has(f.id) }"
                  @click="ui.selectedFlightId = f.id"
                >
                  <td>
                    <span v-if="f.kind !== 'charter'" class="flight-number-field">
                      <span class="flight-number-prefix" aria-hidden="true">BV</span>
                      <input class="code" :value="f.flightNumber.replace(/^BV/i, '')" aria-label="便名の数字（BVは固定）" inputmode="numeric" maxlength="6" @change="editNumber(f, $event.target as HTMLInputElement)" />
                    </span>
                    <input v-else class="code" :value="f.flightNumber" aria-label="チャーター便名（自由記述）" maxlength="24" placeholder="例：CHT20261124A" @change="editNumber(f, $event.target as HTMLInputElement)" />
                  </td>
                  <td class="route-swap-cell">
                    <div class="route-swap-field">
                      <select :value="f.from" aria-label="出発空港" @change="edit(f, { from: ($event.target as HTMLSelectElement).value }, $event.target as HTMLSelectElement, f.from)">
                        <option v-for="a in data.airports" :key="a.code" :value="a.code">{{ a.name }}</option>
                      </select>
                      <button type="button" class="route-swap-button" aria-label="出発空港と到着空港を入れ替え" title="出発空港と到着空港を入れ替え" @click="swapRoute(f)">⇄</button>
                    </div>
                  </td>
                  <td>
                    <select :value="f.to" aria-label="到着空港" @change="edit(f, { to: ($event.target as HTMLSelectElement).value }, $event.target as HTMLSelectElement, f.to)">
                      <option v-for="a in data.airports" :key="a.code" :value="a.code">{{ a.name }}</option>
                    </select>
                  </td>
                  <td>
                    <input v-if="next" class="table-flight-gap" type="text" inputmode="numeric" maxlength="5" :value="toMinutes(next.dep) - toMinutes(f.arr)" :aria-label="`${f.flightNumber}の次便までの便間（分）`" @change="editGap(f, next, $event.target as HTMLInputElement)" />
                    <template v-else>—</template>
                  </td>
                  <td><input type="time" :value="f.dep" aria-label="出発時刻" @change="editDep(f, $event.target as HTMLInputElement)" /></td>
                  <td><input type="text" :value="formatBlock(minutesOf(f))" maxlength="8" aria-label="ブロックタイム（時間＋分）" class="block-time" @change="editBlock(f, $event.target as HTMLInputElement)" /></td>
                  <td><output aria-label="到着時刻（自動計算）">{{ f.arr }}</output></td>
                  <td>
                    <select :value="f.aircraftId ?? ''" aria-label="使用機材" @change="edit(f, { aircraftId: ($event.target as HTMLSelectElement).value || null })">
                      <option value="">未割り当て</option>
                      <option v-for="a in data.aircraft" :key="a.id" :value="a.id">{{ a.registration }}{{ a.type ? ` ／ ${a.type}` : '' }}</option>
                    </select>
                  </td>
                  <td>
                    <button type="button" class="bar-color-select" :aria-label="`${f.flightNumber}のバー色：${colorName(flightColor(f))}`" aria-haspopup="dialog" @click.stop="openPalette(f, $event)">
                      <i :style="{ background: flightColor(f) }"></i>{{ colorName(flightColor(f)) }}<span>▾</span>
                    </button>
                  </td>
                  <td><button :aria-label="`${f.flightNumber}を削除`" @click.stop="remove(f)">削除</button></td>
                  <td>
                    <select :value="f.kind" aria-label="種別" @change="edit(f, { kind: ($event.target as HTMLSelectElement).value as Flight['kind'] })">
                      <option value="regular">定期便</option>
                      <option value="charter">チャーター</option>
                    </select>
                  </td>
                  <td class="shared-codes">
                    <span v-for="code in otherCodes.get(f.id) ?? []" :key="code.id" class="shared-code-tag" title="この便の変更は、このコードにも反映されます">{{ code.code }}</span>
                    <select v-if="seasonCodes.some((c) => !c.flightIds.includes(f.id))" aria-label="この便を他のコードにも載せる" @change="shareTo(f, $event.target as HTMLSelectElement)">
                      <option value="">＋ 共有</option>
                      <option v-for="c in seasonCodes.filter((c) => !c.flightIds.includes(f.id))" :key="c.id" :value="c.id">{{ c.code }}</option>
                    </select>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <form v-if="attachable.length" class="actions attach-flight" @submit.prevent="attach">
          <span>他のコードの便を載せる</span>
          <select v-model="attachId" aria-label="載せる便">
            <option value="" disabled>便を選ぶ</option>
            <option v-for="f in attachable" :key="f.id" :value="f.id">
              {{ f.flightNumber }} {{ f.from }}→{{ f.to }} {{ f.dep }}（{{ (otherCodes.get(f.id) ?? []).map((c) => c.code).join('・') }}）
            </option>
          </select>
          <button type="submit" :disabled="!attachId">載せる</button>
          <span class="muted">便は共有され、変更は載せている全てのコードに反映されます。</span>
        </form>
      </section>
    </div>
  </div>
  <BarColorPalette v-if="palette" :current="flightColor(palette.flight)" :anchor="palette.anchor" @pick="pickColor" @close="palette = null" />
</template>
