// The package barrel also pulls in the optional Node EventEmitter MIDI input.
import { Piano } from '@tonejs/piano/build/piano/Piano.js';
import { Gain, Limiter, Reverb, Synth, getContext, now, start } from 'tone';

async function withTimeout<T>(operation: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    })]);
  } finally { clearTimeout(timer); }
}

/** Tone Piano with the offline compatibility fixes in vite.config.ts. */
export class PianoEngine {
  private piano?: Piano;
  private reverb?: Reverb;
  private master?: Gain;
  private limiter?: Limiter;
  private click?: Synth;
  private pending?: Promise<void>;
  ready = false;
  volume = 0.72;
  wet = 0.18;
  async load(): Promise<void> {
    // Must resume within the initiating keyboard/pointer gesture (WebKit autoplay policy).
    await withTimeout(start(), 8000, 'Audio context resume');
    if (!this.running) throw new Error('Audio context unavailable');
    if (this.ready) return;
    if (this.pending) return this.pending;
    this.pending = this.loadInstrument().finally(() => { this.pending = undefined; });
    return this.pending;
  }
  private async loadInstrument() {
    const piano = new Piano({ url: new URL(`${import.meta.env.BASE_URL}audio/`, document.baseURI).href, velocities: 2, pedal: false, release: false, minNote: 21, maxNote: 108, maxPolyphony: 256 });
    const master = new Gain(this.volume);
    const reverb = new Reverb({ decay: 2.1, preDelay: 0.015, wet: this.wet });
    const limiter = new Limiter(-1).toDestination();
    piano.connect(reverb); reverb.connect(master); master.connect(limiter);
    this.piano = piano; this.master = master; this.reverb = reverb; this.limiter = limiter;
    try {
      await withTimeout(Promise.all([piano.load(), reverb.ready]), 45000, 'Sample loading');
      this.click = new Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.025, sustain: 0, release: 0.015 }, volume: -21 }).connect(master);
      this.ready = true;
    } catch (error) {
      piano.disconnect(); piano.dispose(); reverb.dispose(); master.dispose(); limiter.dispose();
      this.piano = undefined; this.master = undefined; this.reverb = undefined; this.limiter = undefined;
      throw error;
    }
  }
  setVolume(value: number) { this.volume = Math.max(0, Math.min(1, value)); this.master?.gain.rampTo(this.volume, 0.03); }
  setReverb(value: number) { this.wet = Math.max(0, Math.min(0.65, value)); this.reverb?.wet.rampTo(this.wet, 0.08); }
  noteOn(midi: number, velocity: number) { if (this.ready) this.piano?.keyDown({ midi, velocity }); }
  noteOff(midi: number) { if (this.ready) this.piano?.keyUp({ midi }); }
  pedal(down: boolean) { if (this.ready) down ? this.piano?.pedalDown() : this.piano?.pedalUp(); }
  panic() { if (this.ready) this.piano?.stopAll(); }
  metronomeBeat(accent: boolean, time: number) { this.click?.triggerAttackRelease(accent ? 1200 : 850, 0.025, time); }
  get time() { return now(); }
  get running() { return getContext().state === 'running'; }
  dispose() {
    this.panic(); this.click?.dispose(); this.piano?.disconnect(); this.piano?.dispose();
    this.reverb?.dispose(); this.master?.dispose(); this.limiter?.dispose(); this.ready = false;
  }
}
