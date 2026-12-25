import { test } from 'node:test';
import assert from 'node:assert/strict';
import midiPackage from '@tonejs/midi';
const { Midi } = midiPackage;
import { clipToMidi } from './midi.ts';

test('exports exact key duration, dynamics, tempo and independent sustain CC64', () => {
 const data=clipToMidi({id:'take',name:'Practice',bpm:96,duration:2,createdAt:'2026-12-17T00:00:00Z',events:[{type:'on',midi:60,velocity:0.8,time:0},{type:'pedal',down:true,time:0.2},{type:'off',midi:60,time:0.5},{type:'pedal',down:false,time:1.5}]});
 const midi=new Midi(data);assert.equal(midi.tracks[0].notes[0].midi,60);
 assert.ok(Math.abs(midi.tracks[0].notes[0].duration-0.5)<0.003);
 assert.ok(Math.abs(midi.header.tempos[0].bpm-96)<0.01);
 assert.deepEqual(midi.tracks[0].controlChanges[64].map(c=>c.value),[1,0]);
});

test('MIDI names use UTF-8 bytes and a very soft imported attack is never encoded as note-off', () => {
  const name = '即兴片段 🎹';
  const data = clipToMidi({ id: 'soft', name, bpm: 120, duration: 1, createdAt: '2026-12-17', events: [
    { type: 'on', midi: 60, velocity: 0.001, time: 0 }, { type: 'off', midi: 60, time: 0.25 },
  ] });
  const midi = new Midi(data);
  assert.ok(Buffer.from(data).includes(Buffer.from(name, 'utf8')));
  assert.equal(midi.tracks[0].notes.length, 1);
  assert.ok(midi.tracks[0].notes[0].velocity > 0);
});
