import midiPackage from '@tonejs/midi';
const { Midi } = midiPackage;
import { validateClip, type Clip } from './clips.ts';
export function clipToMidi(clip: Clip): Uint8Array {
  const c = validateClip(clip);
  // midi-file writes one byte per character; preserve non-ASCII titles as UTF-8.
  const title = String.fromCharCode(...new TextEncoder().encode(c.name));
  const midi = new Midi(); midi.name = title; midi.header.setTempo(c.bpm);
  const track = midi.addTrack(); track.name = title; track.instrument.number = 0;
  const held = new Map<number, { time: number; velocity: number }>();
  for (const event of c.events) {
    if (event.type === 'pedal') track.addCC({ number: 64, value: event.down ? 1 : 0, time: event.time });
    else if (event.type === 'on') held.set(event.midi, event);
    else {
      const start = held.get(event.midi);
      if (start) track.addNote({ midi: event.midi, time: start.time, duration: Math.max(0.01, event.time - start.time), velocity: Math.max(1 / 127, start.velocity) });
      held.delete(event.midi);
    }
  }
  return midi.toArray();
}
