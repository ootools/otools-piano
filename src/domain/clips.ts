export type PianoEvent = { time: number } & (
  { type: 'on'; midi: number; velocity: number } | { type: 'off'; midi: number } | { type: 'pedal'; down: boolean }
);
export type EventInput = { type: 'on'; midi: number; velocity: number } | { type: 'off'; midi: number } | { type: 'pedal'; down: boolean };
export interface Clip { id: string; name: string; bpm: number; duration: number; createdAt: string; events: PianoEvent[] }
export const MAX_DURATION = 1800;
export const MAX_EVENTS = 20000;
export const MAX_CLIPS = 50;
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// Some custom-scheme WebViews have getRandomValues but no secure-context randomUUID.
export function newClipId(): string {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
}
export function validateClip(value: unknown): Clip {
  if (!value || typeof value !== 'object') throw new Error('Invalid clip');
  const c = value as Partial<Clip>;
  if (typeof c.id !== 'string' || !c.id || c.id.length > 200 || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 80) throw new Error('Invalid clip name');
  if (!finite(c.bpm) || c.bpm < 40 || c.bpm > 240 || !finite(c.duration) || c.duration <= 0 || c.duration > MAX_DURATION) throw new Error('Invalid tempo or duration');
  if (typeof c.createdAt !== 'string' || !Number.isFinite(Date.parse(c.createdAt))) throw new Error('Invalid date');
  if (!Array.isArray(c.events) || !c.events.length || c.events.length > MAX_EVENTS) throw new Error('Invalid event count');
  let last = 0, noteCount = 0, pedal = false;
  const held = new Set<number>();
  const events: PianoEvent[] = c.events.map((event: unknown) => {
    if (!event || typeof event !== 'object') throw new Error('Invalid event');
    const e = event as PianoEvent;
    if (!finite(e.time) || e.time < last || e.time > c.duration!) throw new Error('Invalid event time');
    last = e.time;
    if (e.type === 'pedal' && typeof e.down === 'boolean') { pedal = e.down; return { type: 'pedal', down: e.down, time: e.time }; }
    if ((e.type !== 'on' && e.type !== 'off') || !Number.isInteger(e.midi) || e.midi < 21 || e.midi > 108) throw new Error('Invalid note');
    if (e.type === 'on') {
      if (!finite(e.velocity) || e.velocity <= 0 || e.velocity > 1 || held.has(e.midi)) throw new Error('Invalid note-on');
      held.add(e.midi); noteCount++; return { type: 'on', midi: e.midi, velocity: e.velocity, time: e.time };
    }
    if (!held.delete(e.midi)) throw new Error('Unmatched note-off');
    return { type: 'off', midi: e.midi, time: e.time };
  });
  if (!noteCount || held.size || pedal) throw new Error('Unfinished or empty clip');
  return { id: c.id, name: c.name.trim(), bpm: c.bpm, duration: c.duration, createdAt: c.createdAt, events };
}
export function encodeClip(clip: Clip): string { return JSON.stringify({ format: 'otools-piano', version: 1, clip: validateClip(clip) }, null, 2); }
export function decodeClip(text: string): Clip {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) throw new Error('File too large');
  const data = JSON.parse(text);
  if (data?.format !== 'otools-piano' || data.version !== 1) throw new Error('Unknown format');
  return { ...validateClip(data.clip), id: newClipId() };
}
export function formatDuration(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
