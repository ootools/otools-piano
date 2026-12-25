import type { Clip, PianoEvent } from './clips.ts';
function melody(id: string, name: string, notes: number[], bpm: number): Clip {
  const beat = 60 / bpm;
  const events: PianoEvent[] = [];
  notes.forEach((midi, i) => {
    if (!midi) return;
    events.push({ type: 'on', midi, velocity: 0.66, time: i * beat }, { type: 'off', midi, time: (i + 0.85) * beat });
  });
  return { id, name, bpm, duration: notes.length * beat, createdAt: '2026-12-17T00:00:00Z', events };
}
export const DEMOS = [
  melody('demo-twinkle', 'twinkle', [60,60,67,67,69,69,67,0,65,65,64,64,62,62,60,0], 112),
  melody('demo-joy', 'joy', [64,64,65,67,67,65,64,62,60,60,62,64,64,62,62,0], 116),
  melody('demo-scale', 'scale', [48,50,52,53,55,57,59,60,62,64,65,67,69,71,72,0], 100),
];
