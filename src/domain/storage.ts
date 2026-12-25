import { MAX_CLIPS, validateClip, type Clip } from './clips.ts';
const LIBRARY_KEY = 'otools-piano:library:v1';
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
export function loadLibrary(storage: StorageLike): Clip[] {
  const text = storage.getItem(LIBRARY_KEY);
  if (text === null) return [];
  const value = JSON.parse(text);
  if (!Array.isArray(value) || value.length > MAX_CLIPS) throw new Error('Invalid library');
  const clips = value.map(validateClip);
  if (new Set(clips.map(c => c.id)).size !== clips.length) throw new Error('Duplicate clip id');
  return clips;
}
export function saveLibrary(storage: StorageLike, clips: Clip[]) {
  if (clips.length > MAX_CLIPS) throw new Error('Library is full');
  const checked = clips.map(validateClip);
  if (new Set(checked.map(c => c.id)).size !== checked.length) throw new Error('Duplicate clip id');
  storage.setItem(LIBRARY_KEY, JSON.stringify(checked));
}
