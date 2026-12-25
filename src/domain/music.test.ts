import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputLedger, keysInRange, noteName, keyboardNote, chordName } from './music.ts';

test('88 keys cover A0 through C8 and middle C is MIDI60', () => {
  const keys = keysInRange(21, 108);
  assert.equal(keys.length, 88); assert.equal(keys.filter(k => !k.black).length, 52);
  assert.equal(noteName(21), 'A0'); assert.equal(noteName(60), 'C4'); assert.equal(noteName(108), 'C8');
});
test('physical keyboard maps semitones and ignores unrelated keys', () => {
  assert.equal(keyboardNote('KeyA', 48), 48); assert.equal(keyboardNote('KeyW', 48), 49);
  assert.equal(keyboardNote('Quote', 48), 65); assert.equal(keyboardNote('KeyA', 108), 108);
  assert.equal(keyboardNote('KeyW', 108), null); assert.equal(keyboardNote('Escape', 48), null);
});
test('two owners hold one key until the last owner releases it', () => {
  const ledger = new InputLedger();
  assert.deepEqual(ledger.press('key:a', 60), [{ type: 'on', midi: 60 }]);
  assert.deepEqual(ledger.press('pointer:1', 60), []);
  assert.deepEqual(ledger.press('key:a', 60), []);
  assert.deepEqual(ledger.release('key:a'), []);
  assert.deepEqual(ledger.release('pointer:1'), [{ type: 'off', midi: 60 }]);
  assert.deepEqual(ledger.release('pointer:1'), []);
});
test('moving one pointer releases its previous key, panic clears all owners', () => {
  const ledger = new InputLedger();ledger.press('p:1', 60);
  assert.deepEqual(ledger.press('p:1', 62), [{ type: 'off', midi: 60 }, { type: 'on', midi: 62 }]);
  ledger.press('k:a',64);
  assert.deepEqual(ledger.clear().map(e=>e.midi).sort(),[62,64]); assert.deepEqual(ledger.clear(),[]);
});
test('recognizes common chords including inversions and removes octave duplicates', () => {
  assert.equal(chordName([60,64,67]), 'C'); assert.equal(chordName([64,67,72]), 'C');
  assert.equal(chordName([57,60,64,69]), 'Am'); assert.equal(chordName([55,59,62,65]), 'G7');
  assert.equal(chordName([]), ''); assert.equal(chordName([60]), 'C4');
});
