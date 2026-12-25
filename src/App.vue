<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { usePiano } from './usePiano.ts';
import Icon from './components/Icon.vue';
import PianoKeyboard from './components/PianoKeyboard.vue';
import { DEMOS } from './domain/demos.ts';
import { keysInRange, noteName } from './domain/music.ts';
import { formatDuration, type Clip } from './domain/clips.ts';
import { t, toggleLanguage } from './i18n/index.ts';
import { toggleTheme } from './theme.ts';

const keyboard = ref<InstanceType<typeof PianoKeyboard>>();
const { status, settings, notice, clips, savedIds, selected, selectedId, active, recording, playing,
  looping, elapsed, playhead, metronomeOn, currentBeat, pedalDown, base, rangeStart, rangeEnd,
  harmony, startAudio, press, release, toggleRecording, playClip, stopPlayback, toggleMetronome,
  panic, shiftOctave, navigate, togglePedal, choose, exportClip, importFile, renameClip,
  deleteClip, retrySave, setModalOpen, demoTitle } = usePiano(() => keyboard.value?.cancelGlides());
const overview = keysInRange(21,108).filter(k => !k.black);
const sliders = ['volume','velocity','reverb'] as const;
const loading = computed(() => status.value === 'loading');
const dialog = ref<HTMLDialogElement>();
const file = ref<HTMLInputElement>();
const mode = ref<'help'|'rename'|'delete'>('help');
const target = ref<Clip>();
const draft = ref('');
async function open(kind: typeof mode.value, clip?: Clip) {
  mode.value = kind; target.value = clip; draft.value = clip?.name ?? '';
  setModalOpen(true); await nextTick(); dialog.value?.showModal();
  dialog.value?.querySelector('input')?.select();
}
function submit() {
  const clip = target.value;
  if (clip && !(mode.value === 'delete' ? deleteClip(clip) : renameClip(clip,draft.value))) return;
  dialog.value?.close();
}
function fromFile() {
  const input = file.value;
  if (input) { void importFile(input.files?.[0]); input.value = ''; }
}
function play(clip: Clip) {
  if (playing.value && selectedId.value === clip.id) stopPlayback();
  else void playClip(clip);
}
// Mouse/touch clicks must not leave Space bound to the last transport button.
// Keyboard activation (detail === 0) retains normal tab and Space semantics.
function releaseButtonFocus(event: MouseEvent) {
  if (!event.detail || !(event.target instanceof Element) || event.target.closest('dialog')) return;
  event.target.closest('button')?.blur();
}
const timeline = computed(() => {
  const bins = Array<number>(64).fill(0), clip = selected.value;
  if (clip) for (const event of clip.events) if (event.type === 'on') {
    const index = Math.min(63, Math.floor(event.time / clip.duration * 64));
    bins[index] = Math.max(bins[index], event.velocity);
  }
  return bins;
});
</script>

<template>
  <main class="desk" @click="releaseButtonFocus">
    <header class="topbar">
      <div class="brand"><Icon name="piano" :size="27"/><h1>{{ t('app') }}</h1><span>OTools</span></div>
      <div class="actions">
        <span class="status" :class="status" role="status">{{ t(status === 'error' ? 'loadError' : status) }}</span>
        <button @click="toggleLanguage">{{ t('language') }}</button>
        <button :aria-label="t('theme')" :title="t('theme')" @click="toggleTheme"><Icon name="sun"/></button>
        <button :aria-label="t('help')" :title="t('help')" @click="open('help')"><Icon name="help"/></button>
      </div>
    </header>
    <div class="workbench">
      <section class="library panel">
        <div class="row"><h2>{{ t('library') }} <small>{{ clips.length }}</small></h2>
          <button :disabled="recording || loading" :title="t('import')" :aria-label="t('import')" @click="file?.click()"><Icon name="upload" :size="17"/></button>
          <input ref="file" hidden type="file" accept=".json,application/json" @change="fromFile"/>
        </div>
        <div class="takes">
          <div v-if="!clips.length" class="empty"><Icon name="folder" :size="27"/><strong>{{ t('noClips') }}</strong><span>{{ t('noClipsHint') }}</span></div>
          <div v-for="clip in clips" :key="clip.id" class="take" :class="{ picked: selectedId===clip.id }">
            <button class="take-name" :disabled="recording || loading" :title="clip.name" @click="choose(clip)">{{ clip.name }}</button>
            <div class="row"><small>{{ formatDuration(clip.duration) }} · {{ clip.bpm }} BPM</small>
              <button :aria-label="t('rename')" :disabled="recording" @click="open('rename',clip)"><Icon name="edit" :size="15"/></button>
              <button :aria-label="t('delete')" :disabled="recording" @click="open('delete',clip)"><Icon name="trash" :size="15"/></button>
            </div>
            <button v-if="!savedIds.has(clip.id)" class="warn" @click="retrySave">{{ t('unsaved') }} · {{ t('retrySave') }}</button>
          </div>
        </div>
        <h3>{{ t('demos') }}</h3>
        <button v-for="demo in DEMOS" :key="demo.id" class="demo" :class="{ picked: selectedId===demo.id }" :disabled="recording || loading" @click="play(demo)">
          <Icon :name="playing && selectedId === demo.id ? 'stop':'play'" :size="16"/>{{ demoTitle(demo) }}<small>{{ formatDuration(demo.duration) }}</small>
        </button>
      </section>
      <section class="center">
        <div class="display">
          <svg viewBox="0 0 540 190" preserveAspectRatio="none" aria-hidden="true">
            <path v-for="i in 23" :key="i" :d="`M-10 ${100+i*4} C135 ${5+i*7} 205 ${300-i*8} 375 ${94-i*2} S480 ${28+i*8} 550 ${58+i*6}`"/>
          </svg>
          <div class="row"><span class="eyebrow">{{ t('instrument') }}</span><span class="eyebrow">{{ recording ? t('recording') : playing ? t('playing') : t('practice') }}</span></div>
          <div v-if="status !== 'ready'" class="hero">
            <strong>{{ t('instrumentTitle') }}</strong><span>{{ t('instrumentDetail') }}</span>
            <button class="start" :disabled="loading" @click="startAudio"><Icon name="headphones" :size="18"/>{{ t(loading ? 'loading' : status === 'error' ? 'retry' : 'load') }}</button>
          </div>
          <div v-else class="hero"><span>{{ t('currentChord') }}</span><strong>{{ harmony || '—' }}</strong>
            <span>{{ active.length ? active.map(noteName).join('   ·   ') : t('chordHint') }}</span>
          </div>
        </div>
        <div class="transport panel">
          <div class="row">
            <button class="record" :class="{ live:recording }" :disabled="loading" :title="t('recordingLimit')" @click="toggleRecording"><Icon :name="recording?'stop':'record'" :size="17"/>{{ t(recording?'stopRecord':'record') }}</button>
            <button :disabled="!selected || recording || loading" :aria-label="t(playing?'stop':'play')" @click="selected && play(selected)"><Icon :name="playing?'stop':'play'"/></button>
            <button :aria-pressed="looping" :title="t('loop')" :aria-label="t('loop')" @click="looping = !looping"><Icon name="loop"/></button>
            <time>{{ formatDuration(recording ? elapsed : playhead) }}<template v-if="selected && !recording"> / {{ formatDuration(selected.duration) }}</template></time>
          </div>
          <div class="timeline" aria-hidden="true"><i v-for="(level,i) in timeline" :key="i" :class="{ passed:selected && !recording && i/64 < playhead/selected.duration }" :style="{height: `${3 + (recording ? 0 : level * 24)}px`}"/></div>
          <div class="row exports"><span class="title">{{ recording ? t('recording') : selected ? demoTitle(selected) : t('recordHint') }}</span>
            <button :disabled="!selected || recording" @click="exportClip('mid')"><Icon name="download" :size="15"/>{{ t('exportMidi') }}</button>
            <button :disabled="!selected || recording" @click="exportClip('json')">{{ t('exportJson') }}</button>
          </div>
        </div>
      </section>
      <section class="sound panel">
        <h2><Icon name="volume" :size="18"/>{{ t('sound') }}</h2>
        <label v-for="key in sliders" :key="key" class="slider"><span>{{ t(key) }}</span><output>{{ settings[key] }}%</output>
          <input v-model.number="settings[key]" type="range" :min="key==='velocity' ? 1 : 0" :max="key==='reverb'?65:100" :aria-label="t(key)"/>
        </label>
        <div class="row metro"><button :aria-pressed="metronomeOn" :disabled="loading" @click="toggleMetronome"><Icon name="metronome" :size="17"/>{{ t('metronome') }}</button>
          <div class="dots"><i v-for="beat in settings.beats" :key="beat" :class="{ flash: currentBeat===beat-1 }"/></div>
        </div>
        <div class="row tempo">
          <button :aria-label="t('tempo')+' −'" :disabled="settings.bpm<=40" @click="settings.bpm--"><Icon name="minus" :size="14"/></button>
          <b>{{ settings.bpm }} <small>BPM</small></b>
          <button :aria-label="t('tempo')+' +'" :disabled="settings.bpm>=240" @click="settings.bpm++"><Icon name="plus" :size="14"/></button>
          <select v-model.number="settings.beats" :aria-label="t('meter')"><option v-for="n in [2,3,4,6]" :key="n" :value="n">{{ n }}/4</option></select>
        </div>
        <input type="range" v-model.number="settings.bpm" min="40" max="240" :aria-label="t('tempo')"/>
      </section>
    </div>
    <section class="instrument panel">
      <div class="strip">
        <div class="actions">
          <button :disabled="base<=24" :title="t('lower')" :aria-label="t('lower')" @click="shiftOctave(-1)"><Icon name="chevron" class="back" :size="16"/></button>
          <b :title="t('octave')">{{ noteName(base) }}</b>
          <button :disabled="base>=96" :title="t('higher')" :aria-label="t('higher')" @click="shiftOctave(1)"><Icon name="chevron" :size="16"/></button>
        </div>
        <div class="overview" :aria-label="t('allKeys')" role="group">
          <button v-for="key in overview" :key="key.midi" :title="key.name" :aria-label="key.name" :class="{ inside:key.midi>=rangeStart && key.midi<=rangeEnd, sharp: ![4,11].includes(key.midi%12) && key.midi!==108, sounding: active.includes(key.midi) || (active.includes(key.midi+1) && ![4,11].includes(key.midi%12)) }" @click="navigate(key.midi)"/>
        </div>
        <div class="actions">
          <button :aria-pressed="settings.labels" @click="settings.labels=!settings.labels">{{ t('noteLabels') }}</button>
          <button :aria-pressed="pedalDown" :disabled="playing || status!=='ready'" :title="t('sustainHint')" @click="togglePedal"><Icon name="pedal" :size="17"/>{{ t('sustain') }}</button>
        </div>
      </div>
      <div class="key-frame">
        <PianoKeyboard ref="keyboard" :start="rangeStart" :end="rangeEnd" :base="base" :active="active" :labels="settings.labels" :enabled="status==='ready' && !playing" @press="press" @release="release"/>
        <button v-if="status!=='ready'" class="wake" :aria-label="t('load')" :disabled="loading" @click="startAudio"/>
      </div>
      <footer class="row"><span><Icon name="keyboard" :size="17"/>{{ t('keysHint') }}</span><button @click="panic" :title="t('panicHint')">{{ t('panic') }} <kbd>Esc</kbd></button></footer>
    </section>
    <aside v-if="notice" class="toast" role="status" :class="{ warn:notice.error }">{{ notice.text }}<button @click="notice=null" :aria-label="t('dismiss')"><Icon name="close" :size="16"/></button></aside>
    <dialog ref="dialog" @close="setModalOpen(false)" aria-labelledby="modal-title">
      <div class="row"><h2 id="modal-title">{{ t(mode==='help'?'shortcuts':mode==='rename'?'rename':'deleteTitle') }}</h2><button :aria-label="t('close')" @click="dialog?.close()"><Icon name="close"/></button></div>
      <template v-if="mode==='help'">
        <p>{{ t('keyboardHelp') }}</p>
        <p><kbd>Space</kbd> {{ t('shortcutSustain') }}</p><p><kbd>Z / X</kbd> {{ t('shortcutOctave') }}</p>
        <p><kbd>R</kbd> {{ t('shortcutRecord') }}</p><p><kbd>Esc</kbd> {{ t('shortcutPanic') }}</p>
        <p>{{ t('mouseHelp') }}</p><h3>{{ t('about') }}</h3><p>{{ t('aboutText') }}</p>
      </template>
      <form v-else @submit.prevent="submit">
        <input v-if="mode==='rename'" v-model="draft" :aria-label="t('takeName')" maxlength="80" required/>
        <p v-else>{{ target?.name }} · {{ t('deleteConfirm') }}</p>
        <p v-if="notice?.error" class="warn">{{ notice.text }}</p>
        <div class="actions"><button type="button" @click="dialog?.close()">{{ t('cancel') }}</button>
          <button class="picked" :disabled="mode==='rename' && !draft.trim()">{{ t(mode==='rename'?'save':'confirmDelete') }}</button></div>
      </form>
    </dialog>
  </main>
</template>
