<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { KEY_BINDINGS, keysInRange } from '../domain/music.ts';
const props = defineProps<{ start: number; end: number; active: number[]; base: number; labels: boolean; enabled: boolean }>();
const emit = defineEmits<{ press: [source: string, midi: number, velocity: number]; release: [source: string] }>();
const keys = computed(() => keysInRange(props.start, props.end));
const whites = computed(() => keys.value.filter(k => !k.black));
const blacks = computed(() => keys.value.filter(k => k.black).map(k => ({ ...k, left: keys.value.filter(w => !w.black && w.midi < k.midi).length })));
const down = new Set<number>();
const surface = ref<HTMLElement>();
const held = computed(() => new Set(props.active));
function label(midi: number) { return KEY_BINDINGS[midi - props.base]?.[1] ?? ''; }
function noteAt(x: number, y: number): HTMLElement | null {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-midi]');
  return element && surface.value?.contains(element) ? element : null;
}
function move(event: PointerEvent) {
  if (!down.has(event.pointerId)) return;
  const key = noteAt(event.clientX, event.clientY);
  if (!key) { emit('release', `pointer:${event.pointerId}`); return; }
  const rect = key.getBoundingClientRect();
  emit('press', `pointer:${event.pointerId}`, Number(key.dataset.midi), event.pointerType === 'pen' && event.pressure ? event.pressure : 0.55 + Math.min(1, (event.clientY - rect.top) / rect.height) * 0.4);
}
function press(event: PointerEvent) {
  if (!props.enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
  event.preventDefault(); down.add(event.pointerId); surface.value?.setPointerCapture(event.pointerId); move(event);
}
function release(event: PointerEvent) { down.delete(event.pointerId); emit('release', `pointer:${event.pointerId}`); }
// The ledger releases the notes. Also forget fingers that may never send
// pointerup after a window switch, so a stale move cannot sound a new note.
function cancelGlides() {
  const element = surface.value;
  for (const id of down) if (element?.hasPointerCapture(id)) element.releasePointerCapture(id);
  down.clear();
}
defineExpose({ cancelGlides });
onBeforeUnmount(() => { for (const id of down) emit('release', `pointer:${id}`); });

function focusedKey(event: KeyboardEvent) {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  const midi = (event.target as HTMLElement).dataset.midi;
  if (!midi) return;
  event.preventDefault();
  if (event.type === 'keyup') emit('release', `accessible:${midi}`);
  else if (props.enabled && !event.repeat) emit('press', `accessible:${midi}`, Number(midi), 0.75);
}
</script>
<template>
  <div ref="surface" class="piano-keys" :class="{ disabled: !enabled }" :style="{ '--white-count': whites.length }" @keydown="focusedKey" @keyup="focusedKey" @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="release" @lostpointercapture="release" @contextmenu.prevent>
    <div class="white-keys">
      <div v-for="key in whites" :key="key.midi" class="piano-key white-key" :class="{ held: held.has(key.midi), mapped: !!label(key.midi), middle: key.midi === 60 }" :data-midi="key.midi" :aria-label="key.name" role="button" :aria-pressed="held.has(key.midi)" :tabindex="enabled ? 0 : -1" @blur="emit('release', `accessible:${key.midi}`)">
        <span v-if="labels" class="note-label" :class="{ tonic: key.midi % 12 === 0 }">{{ key.name }}</span><kbd v-if="label(key.midi)">{{ label(key.midi) }}</kbd>
      </div>
    </div>
    <div v-for="key in blacks" :key="key.midi" class="piano-key black-key" :class="{ held: held.has(key.midi) }" :style="{ left: `calc(${key.left} * 100% / var(--white-count) - 31% / var(--white-count))` }" :data-midi="key.midi" :aria-label="key.name" role="button" :aria-pressed="held.has(key.midi)" :tabindex="enabled ? 0 : -1" @blur="emit('release', `accessible:${key.midi}`)"><span v-if="labels" class="note-label">{{ key.name }}</span><kbd v-if="label(key.midi)">{{ label(key.midi) }}</kbd></div>
  </div>
</template>
