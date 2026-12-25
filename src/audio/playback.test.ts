import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClipPlayback, Metronome } from './playback.ts';
import type { Clip } from '../domain/clips.ts';

const clip: Clip = {
  id: 'take', name: 'Short', createdAt: '2026-12-25', bpm: 96, duration: 1e-9,
  events: [{ type: 'on', midi: 60, velocity: 0.5, time: 0 }, { type: 'off', midi: 60, time: 1e-9 }],
};

test('even a sub-tick imported loop cannot complete recursively inside start()', t => {
  const playback = new ClipPlayback();
  t.after(() => playback.stop());
  const log: string[] = [];
  playback.start(clip, e => log.push(e.type), () => {}, () => log.push('end'));
  assert.deepEqual(log, ['on']);
});

test('stalled metronome skips past beats rather than dispatching a burst', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let clock = 0;
  const times: number[] = [];
  const metro = new Metronome();
  metro.start(120, 4, () => clock, (_, time) => times.push(time), () => {});
  clock = 5;
  t.mock.timers.tick(25);
  metro.stop();
  assert.equal(times.length, 2);
  assert.ok(Math.abs(times[1] - 5.03) < 0.001);
  clock = 6;
  t.mock.timers.tick(100);
  assert.equal(times.length, 2);
});
