import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { PianoEngine } from './audio/engine.ts';
import { ClipPlayback, Metronome } from './audio/playback.ts';
import { InputLedger, keyboardNote, noteName, chordName, type NoteTransition } from './domain/music.ts';
import { PerformanceRecorder } from './domain/performance.ts';
import { MAX_CLIPS, MAX_DURATION, MAX_IMPORT_BYTES, decodeClip, encodeClip, type Clip, type EventInput, type PianoEvent } from './domain/clips.ts';
import { loadLibrary, saveLibrary } from './domain/storage.ts';
import { DEMOS } from './domain/demos.ts';
import { clipToMidi } from './domain/midi.ts';
import { saveArtifact } from './host.ts';
import { locale, t, type MessageKey } from './i18n/index.ts';

export function usePiano(cancelGlides: () => void) {
  const engine = new PianoEngine();
  const ledger = new InputLedger(), recorder = new PerformanceRecorder(), playback = new ClipPlayback(), metronome = new Metronome();
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const settings = reactive({ volume: 72, reverb: 18, velocity: 75, bpm: 96, beats: 4, labels: true });
  const notice = ref<{ text: string; error: boolean } | null>(null);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function notify(key: MessageKey, error = false) {
    clearTimeout(noticeTimer); notice.value = { text: t(key), error };
    if (!error) noticeTimer = setTimeout(() => { notice.value = null; }, 4500);
  }
  try {
    const saved = JSON.parse(localStorage.getItem('otools-piano:settings:v1') ?? 'null');
    if (saved && typeof saved === 'object') {
      for (const [key, min, max] of [['volume',0,100],['reverb',0,65],['velocity',1,100],['bpm',40,240]] as const) {
        if (typeof saved[key] === 'number' && Number.isFinite(saved[key])) settings[key] = Math.max(min, Math.min(max, saved[key]));
      }
      if ([2,3,4,6].includes(saved.beats)) settings.beats = saved.beats;
      if (typeof saved.labels === 'boolean') settings.labels = saved.labels;
    }
  } catch { notify('settingsError', true); }
  const clips = ref<Clip[]>([]), savedIds = ref(new Set<string>()), libraryReadable = ref(true);
  try { clips.value = loadLibrary(localStorage); savedIds.value = new Set(clips.value.map(c => c.id)); }
  catch { libraryReadable.value = false; notify('readError', true); }
  function persist(next: Clip[], retainOnFailure = false): boolean {
    try {
      if (!libraryReadable.value) throw new Error('Unreadable library must be preserved');
      saveLibrary(localStorage, next); clips.value = next; savedIds.value = new Set(next.map(c => c.id)); return true;
    } catch {
      if (retainOnFailure) clips.value = next;
      notify(libraryReadable.value ? 'storageError' : 'readError', true); return false;
    }
  }
  const selectedId = ref('');
  const selected = computed(() => clips.value.find(c => c.id === selectedId.value) ?? DEMOS.find(c => c.id === selectedId.value) ?? null);
  const demoTitle = (clip: Clip) => clip.id.startsWith('demo-') ? t(clip.name as MessageKey) : clip.name;
  const active = ref<number[]>([]), recording = ref(false), playing = ref(false), looping = ref(false);
  const elapsed = ref(0), playhead = ref(0), metronomeOn = ref(false), currentBeat = ref(-1);
  const latchedPedal = ref(false), spacePedal = ref(false), playbackPedal = ref(false);
  const pedalDown = computed(() => latchedPedal.value || spacePedal.value || playbackPedal.value);
  const base = ref(60), rangeStart = ref(48);
  const rangeEnd = computed(() => Math.min(108, rangeStart.value + 36));
  const harmony = computed(() => chordName(active.value));
  let recordStart = 0, elapsedTimer: ReturnType<typeof setInterval> | undefined, generation = 0;
  let appliedPedal = false;
  let audioPending: Promise<boolean> | undefined;
  async function startAudio(): Promise<boolean> {
    if (audioPending) return audioPending;
    if (status.value === 'error') notice.value = null;
    status.value = engine.ready ? 'ready' : 'loading';
    audioPending = (async () => {
      try {
        engine.setVolume(settings.volume / 100); engine.setReverb(settings.reverb / 100);
        await engine.load(); status.value = 'ready'; syncPedal(false); return true;
      } catch { panic(); status.value = 'error'; notify('loadError', true); return false; }
      finally { audioPending = undefined; }
    })();
    return audioPending;
  }
  function append(event: EventInput) {
    try { recorder.append(event, performance.now()); }
    catch { if (recording.value) stopRecording(); notify('recordLimit', true); }
  }
  function transition(events: NoteTransition[], velocity = settings.velocity / 100, capture = true) {
    const next = new Set(active.value);
    for (const event of events) {
      if (event.type === 'on') { engine.noteOn(event.midi, velocity); next.add(event.midi); if (capture) append({ ...event, velocity }); }
      else { engine.noteOff(event.midi); next.delete(event.midi); if (capture) append({ type: 'off', midi: event.midi }); }
    }
    active.value = [...next];
  }
  function syncPedal(capture = true) {
    if (!engine.ready || pedalDown.value === appliedPedal) return;
    appliedPedal = pedalDown.value; engine.pedal(appliedPedal);
    if (capture) append({ type: 'pedal', down: appliedPedal });
  }
  function press(source: string, midi: number, strength = 0.75) {
    if (status.value !== 'ready' || playing.value) return;
    if (!engine.running) void startAudio();
    const velocity = source.startsWith('pointer:') ? Math.min(1, Math.max(0.05, strength * settings.velocity / 75)) : settings.velocity / 100;
    transition(ledger.press(source, midi), velocity);
  }
  function release(source: string) { transition(ledger.release(source)); }
  function stopMetronome() { metronome.stop(); metronomeOn.value = false; currentBeat.value = -1; }
  function releaseInputs(capture = true) {
    cancelGlides();
    transition(ledger.clear(), settings.velocity / 100, capture);
  }
  function clearNotes(capture = true) {
    releaseInputs(capture);
    latchedPedal.value = false; spacePedal.value = false; playbackPedal.value = false;
    syncPedal(capture); engine.panic(); active.value = [];
  }
  function stopPlayback() { generation++; playback.stop(); playing.value = false; playhead.value = 0; clearNotes(false); }
  function addClip(clip: Clip): boolean {
    if (clips.value.length >= MAX_CLIPS) { notify('full', true); return false; }
    const saved = persist([clip, ...clips.value], true); selectedId.value = clip.id;
    if (saved) notify('saved'); return true;
  }
  function stopRecording() {
    if (!recording.value) return;
    clearInterval(elapsedTimer); elapsedTimer = undefined;
    const title = `${t('newTake')} ${new Date().toLocaleString(locale.value === 'zh' ? 'zh-CN' : 'en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
    const clip = recorder.stop(performance.now(), title);
    recording.value = false; elapsed.value = 0; clearNotes(false);
    if (!clip.events.some(e => e.type === 'on')) { notify('empty'); return; }
    addClip(clip);
  }
  async function toggleRecording() {
    if (recording.value) { stopRecording(); return; }
    if (clips.value.length >= MAX_CLIPS) { notify('full', true); return; }
    if (playing.value) stopPlayback();
    const token = ++generation;
    if (!await startAudio() || token !== generation) return;
    // Release pre-take keys without clearing a manually held or latched pedal.
    releaseInputs(false);
    recordStart = performance.now();
    recorder.start(recordStart, settings.bpm, pedalDown.value);
    recording.value = true; elapsed.value = 0; playhead.value = 0;
    elapsedTimer = setInterval(() => {
      elapsed.value = (performance.now() - recordStart) / 1000;
      if (elapsed.value >= MAX_DURATION) { stopRecording(); notify('recordLimit'); }
    }, 50);
  }
  function applyPlaybackEvent(event: PianoEvent) {
    if (event.type === 'pedal') { playbackPedal.value = event.down; syncPedal(false); }
    else transition(event.type === 'on' ? ledger.press(`play:${event.midi}`, event.midi) : ledger.release(`play:${event.midi}`), event.type === 'on' ? event.velocity : 1, false);
  }
  async function playClip(clip: Clip) {
    if (recording.value) return;
    stopPlayback(); stopMetronome(); selectedId.value = clip.id; const token = generation;
    if (!await startAudio() || token !== generation) return;
    playing.value = true;
    const begin = () => playback.start(clip, applyPlaybackEvent, seconds => { playhead.value = seconds; }, () => {
      clearNotes(false);
      if (looping.value && playing.value) begin(); else { playing.value = false; playhead.value = clip.duration; }
    });
    begin();
  }
  function startMetronome() {
    metronome.start(settings.bpm, settings.beats, () => engine.time, (accent, time) => engine.metronomeBeat(accent, time), beat => { currentBeat.value = beat; });
  }
  async function toggleMetronome() {
    if (metronomeOn.value) { stopMetronome(); return; }
    const token = generation;
    if (!await startAudio() || token !== generation) return;
    metronomeOn.value = true; startMetronome();
  }
  function panic() {
    if (recording.value) stopRecording();
    stopPlayback(); stopMetronome();
  }
  function shiftOctave(direction: number) {
    navigate(base.value + direction * 12);
  }
  function navigate(midi: number) {
    if (!playing.value) releaseInputs();
    base.value = Math.max(24, Math.min(96, Math.floor(midi / 12) * 12));
    rangeStart.value = Math.max(21, Math.min(72, base.value - 12));
  }
  function togglePedal() { if (!playing.value) { latchedPedal.value = !latchedPedal.value; syncPedal(); } }
  function choose(clip: Clip) { if (recording.value) return; stopPlayback(); selectedId.value = clip.id; }
  async function exportClip(format: 'mid' | 'json') {
    const clip = selected.value; if (!clip) return;
    try {
      const name = demoTitle(clip).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
      const result = await saveArtifact(`${name}.${format}`, format === 'mid' ? clipToMidi(clip) : encodeClip({ ...clip, name: demoTitle(clip) }), format === 'mid' ? 'audio/midi' : 'application/json');
      if (result === 'saved') notify('exported');
    } catch { notify('exportError', true); }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error('Oversized');
      const clip = decodeClip(await file.text());
      if (addClip(clip) && savedIds.value.has(clip.id)) notify('imported');
    } catch { notify('importError', true); }
  }
  function renameClip(clip: Clip, name: string): boolean {
    const trimmed = name.trim(); if (!trimmed || trimmed.length > 80) { notify('nameRequired', true); return false; }
    return persist(clips.value.map(c => c.id === clip.id ? { ...c, name: trimmed } : c));
  }
  function deleteClip(clip: Clip): boolean {
    if (!persist(clips.value.filter(c => c.id !== clip.id))) return false;
    if (selectedId.value === clip.id) { stopPlayback(); selectedId.value = ''; }
    return true;
  }
  function retrySave() { if (persist([...clips.value])) notify('saved'); }
  let modalOpen = false;
  function setModalOpen(value: boolean) { modalOpen = value; if (value) panic(); }
  function keydown(event: KeyboardEvent) {
    if (event.code === 'Escape' && !modalOpen) { panic(); return; }
    const target = event.target as HTMLElement | null;
    if (modalOpen || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey || target?.closest('input:not([type=range]),select,textarea,[contenteditable="true"]')) return;
    if (event.code === 'Space') {
      if (target?.closest('button,[role="button"]')) return;
      event.preventDefault(); if (!playing.value) { spacePedal.value = true; syncPedal(); } return;
    }
    if (event.code === 'KeyR') { event.preventDefault(); void toggleRecording(); return; }
    if (event.code === 'KeyZ' || event.code === 'KeyX') { event.preventDefault(); shiftOctave(event.code === 'KeyZ' ? -1 : 1); return; }
    const midi = keyboardNote(event.code, base.value);
    if (midi !== null) {
      event.preventDefault(); if (status.value !== 'ready') { void startAudio(); return; }
      press(`keyboard:${event.code}`, midi);
    }
  }
  function keyup(event: KeyboardEvent) {
    release(`keyboard:${event.code}`);
    if (event.code === 'Space') { spacePedal.value = false; syncPedal(); }
  }
  function visibility() { if (document.hidden) panic(); }
  watch(() => settings.volume, value => engine.setVolume(value / 100));
  watch(() => settings.reverb, value => engine.setReverb(value / 100));
  watch(() => [settings.bpm, settings.beats], () => { if (metronomeOn.value) startMetronome(); });
  watch(settings, () => { try { localStorage.setItem('otools-piano:settings:v1', JSON.stringify(settings)); } catch { notify('settingsError', true); } });
  onMounted(() => {
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup);
    window.addEventListener('blur', panic); window.addEventListener('pagehide', panic); document.addEventListener('visibilitychange', visibility);
  });
  onBeforeUnmount(() => {
    panic(); clearTimeout(noticeTimer); engine.dispose();
    window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', panic); window.removeEventListener('pagehide', panic); document.removeEventListener('visibilitychange', visibility);
  });
  return { status, settings, notice, clips, savedIds, libraryReadable, selectedId, selected, active, recording, playing, looping, elapsed, playhead, metronomeOn, currentBeat, pedalDown, base, rangeStart, rangeEnd, harmony, startAudio, press, release, toggleRecording, playClip, stopPlayback, toggleMetronome, panic, shiftOctave, navigate, togglePedal, choose, exportClip, importFile, renameClip, deleteClip, retrySave, setModalOpen, demoTitle, noteName };
}
