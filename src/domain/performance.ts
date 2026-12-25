import { MAX_DURATION, MAX_EVENTS, newClipId, type Clip, type EventInput, type PianoEvent } from './clips.ts';
export class PerformanceRecorder {
  private started = 0;
  private bpm = 96;
  private events: PianoEvent[] = [];
  private held = new Set<number>();
  private pedal = false;
  active = false;
  start(now: number, bpm: number, pedal: boolean) {
    this.started = now; this.bpm = bpm; this.events = []; this.held.clear(); this.pedal = pedal; this.active = true;
    if (pedal) this.events.push({ type: 'pedal', down: true, time: 0 });
  }
  append(event: EventInput, now: number) {
    if (!this.active) return;
    if (this.events.length > MAX_EVENTS - 100) throw new Error('Recording event limit');
    const time = Math.min(MAX_DURATION, Math.max(0, (now - this.started) / 1000, this.events.at(-1)?.time ?? 0));
    if (event.type === 'on') this.held.add(event.midi);
    else if (event.type === 'off') this.held.delete(event.midi);
    else this.pedal = event.down;
    this.events.push({ ...event, time });
  }
  stop(now: number, name: string): Clip {
    const duration = Math.min(MAX_DURATION, Math.max(0.05, (now - this.started) / 1000, this.events.at(-1)?.time ?? 0));
    for (const midi of this.held) this.events.push({ type: 'off', midi, time: duration });
    if (this.pedal) this.events.push({ type: 'pedal', down: false, time: duration });
    this.active = false; this.held.clear();
    return { id: newClipId(), name, bpm: this.bpm, duration, createdAt: new Date().toISOString(), events: [...this.events] };
  }
}
