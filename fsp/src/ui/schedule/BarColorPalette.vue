<!--
  便バーの色を選ぶパレット。旧画面の #bar-color-palette と同じマークアップ。
-->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { BAR_PALETTE } from '../../domain/display.ts';
import { textColorOn } from '../../domain/flightColor.ts';

const props = defineProps<{ current: string; anchor: DOMRect }>();
const emit = defineEmits<{ pick: [color: string]; close: [] }>();
const root = ref<HTMLElement>();

const current = computed(() => props.current.toLowerCase());
const choices = computed(() => {
  const list = [...BAR_PALETTE];
  if (!list.some(([c]) => c === current.value)) list.push([current.value, '保存済み']);
  return list;
});
const position = ref({ left: '0px', top: '0px' });

function onDocumentPointer(event: PointerEvent) {
  if (root.value && !root.value.contains(event.target as Node)) emit('close');
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}

onMounted(async () => {
  await nextTick();
  const height = root.value?.getBoundingClientRect().height ?? 0;
  position.value = {
    left: `${Math.max(8, Math.min(props.anchor.left, window.innerWidth - 308))}px`,
    top: `${Math.max(8, Math.min(props.anchor.bottom + 6, window.innerHeight - height - 8))}px`,
  };
  (root.value?.querySelector('[aria-pressed="true"]') as HTMLElement | null)?.focus();
  document.addEventListener('pointerdown', onDocumentPointer);
  document.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointer);
  document.removeEventListener('keydown', onKey);
});
</script>

<template>
  <div id="bar-color-palette" ref="root" class="bar-color-palette" role="dialog" aria-label="バーの色を選択" :style="position">
    <div class="palette-heading">バーの色</div>
    <div id="bar-color-options" class="bar-color-options">
      <button
        v-for="[color, name] in choices"
        :key="color"
        type="button"
        :title="`${name} ${color}`"
        :aria-label="name"
        :aria-pressed="current === color"
        @click="emit('pick', color)"
      >
        <i :style="{ background: color, color: textColorOn(color) }">{{ current === color ? '✓' : '' }}</i><span>{{ name }}</span>
      </button>
    </div>
  </div>
</template>
