import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeClip, encodeClip, MAX_IMPORT_BYTES } from './clips.ts';
import { PerformanceRecorder } from './performance.ts';

function record() {
  const r = new PerformanceRecorder();
  r.start(0, 100, false);
  r.append({ type: 'on', midi: 64, velocity: 0.4 }, 100);
  return r.stop(500, '练习');
}

test('recording and importing get distinct IDs on custom origins without randomUUID', t => {
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
  t.after(() => { Reflect.deleteProperty(crypto, 'randomUUID'); });
  const original = record();
  const copy = decodeClip(encodeClip(original));
  assert.notEqual(copy.id, original.id);
  assert.deepEqual({ ...copy, id: original.id }, original);
});

test('foreign or oversized JSON backups and negative timestamps are not imported', () => {
  const data = JSON.parse(encodeClip(record()));
  assert.throws(() => decodeClip(JSON.stringify({ ...data, version: 2 })), /Unknown format/);
  assert.throws(() => decodeClip('钢'.repeat(MAX_IMPORT_BYTES / 2)), /too large/);
  data.clip.events[0].time = -0.01;
  assert.throws(() => decodeClip(JSON.stringify(data)), /event time/);
});
