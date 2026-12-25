// Exercise the pinned upstream classes after the same transforms as a release build.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'vite';

let api;
before(async () => {
  const [result] = await build({
    logLevel: 'error',
    plugins: [{
      name: 'instrument-test', enforce: 'pre',
      resolveId(id, importer) {
        if (id.endsWith('virtual:instrument-test')) return '\0virtual:instrument-test';
        if (id === 'tone' && importer?.endsWith('/@tonejs/piano/build/piano/String.js')) return '\0broken-sampler';
      },
      load(id) {
        if (id === '\0broken-sampler') return `
          export { ToneAudioNode } from 'tone';
          export class Sampler {
            constructor(options) { queueMicrotask(() => options.onerror?.(new Error('bad sample'))); }
          }`;
        if (id === '\0virtual:instrument-test') return `
          export { getContext } from 'tone';
          export { PianoEngine } from '/src/audio/engine.ts';
          export { PianoString } from '@tonejs/piano/build/piano/String.js';
          export { Pedal } from '@tonejs/piano/build/piano/Pedal.js';
          export { Piano } from '@tonejs/piano/build/piano/Piano.js';
          export { getNotesInRange, getNotesUrl, velocitiesMap } from '@tonejs/piano/build/piano/Salamander.js';`;
      },
    }],
    build: { write: false, lib: { entry: 'virtual:instrument-test', formats: ['es'] } },
  });
  const code = result.output.find(item => item.type === 'chunk').code;
  api = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
});

test('every upstream sample URL resolves to an installed MP3 without format negotiation', () => {
  const lock = JSON.parse(readFileSync(new URL('../public/audio/samples.json', import.meta.url)));
  const notes = api.getNotesInRange(21, 108);
  const files = api.velocitiesMap[2].flatMap(velocity => notes.map(note => api.getNotesUrl(note, velocity)));
  assert.deepEqual(files.sort(), lock.files.map(file => file.name).sort());
});

test('one failed sample rejects the upstream load promptly instead of waiting for the watchdog', async () => {
  const result = api.PianoString.prototype.load.call({ samples: './audio/', _urls: {} });
  let handle;
  const deadline = new Promise((_, reject) => { handle = setTimeout(() => reject(new Error('still pending')), 100); });
  try { await assert.rejects(Promise.race([result, deadline]), /bad sample/); }
  finally { clearTimeout(handle); }
});

test('same audio tick: pedal-down sustains a release and stopAll always resets it', () => {
  // Use the real upstream pedal/Piano methods with a frozen audio clock, no device.
  const pedal = Object.create(api.Pedal.prototype);
  pedal.up(1);
  const released = [];
  const piano = Object.create(api.Piano.prototype);
  Object.assign(piano, {
    _loaded: true, _pedal: pedal, _heldNotes: new Map([[60, { time: 0, velocity: 0.8 }]]),
    _sustainedNotes: new Map(), _strings: { triggerRelease: midi => released.push(midi) },
    _keybed: { start() {} }, _harmonics: { triggerAttack() {} }, immediate: () => 1, toSeconds: t => t,
  });
  piano.pedalDown(); piano.keyUp({ midi: 60 });
  assert.deepEqual(released, []);
  piano.stopAll();
  assert.deepEqual(released, [60]);
  assert.equal(pedal.isDown(2), false);
});

test('a stalled audio resume times out and the next gesture can retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const context = api.getContext();
  const resume = t.mock.method(context, 'resume', () => new Promise(() => {}));
  const instrument = new api.PianoEngine();
  const outcome = instrument.load().then(() => 'ready', e => e.message);
  t.mock.timers.tick(46000);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(await Promise.race([outcome, 'still pending']), /timed out/);
  resume.mock.mockImplementation(() => Promise.reject(new Error('second attempt')));
  await assert.rejects(instrument.load(), /second attempt/);
});
