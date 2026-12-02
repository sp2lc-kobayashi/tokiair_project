<!--
  選んだ日。日付の移動、その日のダイヤコードと決まり方(週ダイヤかカレンダーの指定か)、
  その日のダイヤコードの指定、「この日だけ別のコードにする」を行う。
-->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useAction, useApp } from '../../app/appContext.ts';
import { addDays, weekdayOf } from '../../domain/dates.ts';
import { dayCodeColor } from '../../domain/display.ts';
import { holidayName } from '../../domain/holidays.ts';
import { isolateDay, setCalendarEntry } from '../../domain/operations.ts';
import { formatDay, formatWeekdays, useSchedule } from './useSchedule.ts';

const { ui, newId } = useApp();
const run = useAction();
const { data, season, dayCodes, resolution } = useSchedule();

const weekday = computed(() => weekdayOf(ui.date));
const holiday = computed(() => holidayName(ui.date));
const weekdayText = computed(() => ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'][weekday.value]);

/** 週ダイヤだけで決めた場合の週ダイヤ。 */
const ruleForDay = computed(
  () =>
    data.weekRules.find(
      (r) => r.seasonKey === ui.seasonKey && ui.date >= r.start && ui.date <= r.end && r.weekdays.includes(weekday.value)
    ) ?? null
);
const codeName = (id: string) => data.dayCodes.find((d) => d.id === id)?.code ?? '?';

const isolateName = ref('');
const isolateMode = ref<'share' | 'copy'>('copy');
watch(
  () => [ui.date, resolution.value?.dayCode.code] as const,
  ([date, code]) => {
    isolateName.value = code ? `${code}/${date.slice(5).replace('-', '')}` : '';
  },
  { immediate: true }
);

function go(date: string) {
  if (season.value && date >= season.value.start && date <= season.value.end) {
    ui.date = date;
    ui.editingDayCodeId = '';
  }
}

function pin(dayCodeId: string) {
  run((d) => setCalendarEntry(d, ui.date, dayCodeId || null));
  ui.editingDayCodeId = '';
}

function isolate() {
  if (run((d) => isolateDay(d, ui.date, isolateName.value, isolateMode.value, newId))) ui.editingDayCodeId = '';
}
</script>

<template>
  <section class="panel day-panel">
    <div class="panel-title">
      <div class="actions">
        <button aria-label="前日" :disabled="!season || ui.date <= season.start" @click="go(addDays(ui.date, -1))">←</button>
        <input class="date" type="date" :value="ui.date" :min="season?.start" :max="season?.end" aria-label="日付" @change="go(($event.target as HTMLInputElement).value)" />
        <button aria-label="翌日" :disabled="!season || ui.date >= season.end" @click="go(addDays(ui.date, 1))">→</button>
        <span class="tag" :class="{ 'weekday-red': weekday === 0 || !!holiday, 'weekday-blue': weekday === 6 && !holiday }">{{ weekdayText }}</span>
        <span v-if="holiday" class="sun">{{ holiday }}</span>
      </div>
    </div>

    <div class="actions day-resolution">
      <h2>{{ formatDay(ui.date) }} のダイヤ</h2>
      <template v-if="resolution">
        <span class="cal-letter day-code-letter" :class="{ 'cal-letter-pinned': resolution.source === 'calendar' }" :style="{ background: dayCodeColor(resolution.dayCode.code) }">{{ resolution.dayCode.code }}</span>
        <span v-if="resolution.source === 'calendar'"><strong>カレンダーで指定</strong>
          <span class="muted">（指定を外すと{{ ruleForDay ? `週ダイヤにより「${codeName(ruleForDay.dayCodeId)}」` : '運航なし' }}）</span></span>
        <span v-else-if="ruleForDay">週ダイヤ {{ formatDay(ruleForDay.start) }}〜{{ formatDay(ruleForDay.end) }} {{ formatWeekdays(ruleForDay.weekdays) }} により</span>
      </template>
      <span v-else class="muted">運航なし(週ダイヤ・カレンダーの指定がありません)</span>
    </div>

    <div class="actions">
      <label>この日のダイヤコード
        <select :value="resolution?.source === 'calendar' ? resolution.dayCode.id : ''" @change="pin(($event.target as HTMLSelectElement).value)">
          <option value="">週ダイヤに従う{{ ruleForDay ? `（${codeName(ruleForDay.dayCodeId)}）` : '（運航なし）' }}</option>
          <option v-for="code in dayCodes" :key="code.id" :value="code.id">{{ code.code }} を指定</option>
        </select>
      </label>
    </div>

    <form v-if="resolution" class="actions" @submit.prevent="isolate">
      <span>この日だけ別のコードにする</span>
      <input v-model="isolateName" maxlength="20" aria-label="新しいコードの名前" />
      <label><input v-model="isolateMode" type="radio" value="copy" /> 便を複製</label>
      <label><input v-model="isolateMode" type="radio" value="share" /> 便を共有</label>
      <button type="submit" :disabled="!isolateName.trim()">作成して指定</button>
      <span class="muted">
        {{ isolateMode === 'share'
          ? `便の変更は「${resolution.dayCode.code}」と共有されます(チャーターの日などに)。`
          : `便の変更は「${resolution.dayCode.code}」と共有されません(機材変更・AOGの日などに)。` }}
      </span>
    </form>
  </section>
</template>
