export const MIN_NOTE = 21;
export const MAX_NOTE = 108;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export function noteName(midi: number): string { return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`; }
export function isBlack(midi: number): boolean { return [1, 3, 6, 8, 10].includes(midi % 12); }
export function keysInRange(min: number, max: number) {
  return Array.from({ length: Math.max(0, Math.min(MAX_NOTE, max) - Math.max(MIN_NOTE, min) + 1) }, (_, i) => {
    const midi = Math.max(MIN_NOTE, min) + i;
    return { midi, name: noteName(midi), black: isBlack(midi) };
  });
}
export const KEY_BINDINGS = [
  ['KeyA', 'A'], ['KeyW', 'W'], ['KeyS', 'S'], ['KeyE', 'E'], ['KeyD', 'D'], ['KeyF', 'F'],
  ['KeyT', 'T'], ['KeyG', 'G'], ['KeyY', 'Y'], ['KeyH', 'H'], ['KeyU', 'U'], ['KeyJ', 'J'],
  ['KeyK', 'K'], ['KeyO', 'O'], ['KeyL', 'L'], ['KeyP', 'P'], ['Semicolon', ';'], ['Quote', "'"],
] as const;
export function keyboardNote(code: string, base: number): number | null {
  const index = KEY_BINDINGS.findIndex(binding => binding[0] === code);
  const midi = base + index;
  return index < 0 || midi < MIN_NOTE || midi > MAX_NOTE ? null : midi;
}
export interface NoteTransition { type: 'on' | 'off'; midi: number }
export class InputLedger {
  private owners = new Map<string, number>();
  press(source: string, midi: number): NoteTransition[] {
    if (!Number.isInteger(midi) || midi < MIN_NOTE || midi > MAX_NOTE || this.owners.get(source) === midi) return [];
    const changes = this.release(source);
    const held = [...this.owners.values()].includes(midi);
    this.owners.set(source, midi);
    if (!held) changes.push({ type: 'on', midi });
    return changes;
  }
  release(source: string): NoteTransition[] {
    const midi = this.owners.get(source);
    if (midi === undefined) return [];
    this.owners.delete(source);
    return [...this.owners.values()].includes(midi) ? [] : [{ type: 'off', midi }];
  }
  clear(): NoteTransition[] {
    const changes = [...new Set(this.owners.values())].map(midi => ({ type: 'off' as const, midi }));
    this.owners.clear(); return changes;
  }
}
const CHORDS: [number[], string][] = [
  [[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 4, 7, 10], '7'], [[0, 4, 7, 11], 'maj7'],
  [[0, 3, 7, 10], 'm7'], [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug'], [[0, 2, 7], 'sus2'], [[0, 5, 7], 'sus4'],
];
export function chordName(notes: number[]): string {
  if (!notes.length) return '';
  const classes = [...new Set(notes.map(n => n % 12))].sort((a, b) => a - b);
  if (classes.length === 1) return noteName(Math.min(...notes));
  for (const root of classes) {
    const intervals = classes.map(n => (n - root + 12) % 12).sort((a, b) => a - b);
    const chord = CHORDS.find(([pattern]) => pattern.length === intervals.length && pattern.every((n, i) => n === intervals[i]));
    if (chord) return NAMES[root] + chord[1];
  }
  return classes.map(n => NAMES[n]).join(' · ');
}
