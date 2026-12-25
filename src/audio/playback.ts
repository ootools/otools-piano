import type { Clip, PianoEvent } from '../domain/clips.ts';
export class ClipPlayback {
  private timer?: ReturnType<typeof setInterval>;
  start(clip: Clip, event: (event: PianoEvent) => void, progress: (seconds: number) => void, done: () => void) {
    this.stop(); let index = 0; const began = performance.now();
    const tick = (elapsed: number) => {
      while (index < clip.events.length && clip.events[index].time <= elapsed) event(clip.events[index++]);
      progress(elapsed);
      if (elapsed >= clip.duration) { this.stop(); done(); }
    };
    this.timer = setInterval(() => tick(Math.min(clip.duration, (performance.now() - began) / 1000)), 8);
    tick(0); // Trigger downbeats immediately, but never restart a loop in this stack.
  }
  stop() { clearInterval(this.timer); this.timer = undefined; }
}
export class Metronome {
  private timer?: ReturnType<typeof setInterval>;
  start(bpm: number, beats: number, clock: () => number, play: (accent: boolean, time: number) => void, beat: (n: number) => void) {
    this.stop(); let next = clock() + 0.03, index = 0;
    const period = 60 / bpm;
    const tick = () => {
      const time = clock();
      if (next < time) {
        const skipped = Math.ceil((time - next) / period);
        index += skipped; next += skipped * period;
      }
      if (next < time + 0.08) {
        play(index % beats === 0, next); beat(index % beats); index++; next += period;
      }
    };
    this.timer = setInterval(tick, 25); tick();
  }
  stop() { clearInterval(this.timer); this.timer = undefined; }
}
