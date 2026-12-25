// Mount the compiled Vue app in a DOM. Only the Web Audio device is replaced.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import midiPackage from '@tonejs/midi';

let bundle;
before(async () => {
  const built = await build({
    configFile: false, logLevel: 'error',
    plugins: [vue(), {
      name: 'test-audio-device', enforce: 'pre',
      resolveId(id) { if (id === './audio/engine.ts') return '\0device'; },
      load(id) {
        if (id === '\0device') return `export class PianoEngine {
          async load() {
            if (window.audioFails) throw new Error('audio unavailable');
            this.ready = true; window.audioSuspended = false;
          }
          get running() { return this.ready && !window.audioSuspended; }
          pedal(value) { if (this.ready) window.audioPedal = value; }
          setVolume() {} setReverb() {} noteOn() {} noteOff() {} panic() {}
          get time() { return performance.now() / 1000; } metronomeBeat() {} dispose() {}
        }`;
      },
    }],
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, minify: false, lib: { entry: 'src/main.ts', formats: ['iife'], name: 'Piano' } },
  });
  bundle = built[0].output.find(file => file.type === 'chunk').code;
});

async function open(t, start = true) {
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://plugin.local/piano/dist/', runScripts: 'outside-only' });
  const { window: w } = dom;
  t.after(() => w.close());
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.TextEncoder = TextEncoder;
  w.localStorage.setItem('otools-piano:language', 'zh');
  w.eval(bundle);
  const find = selector => w.document.querySelector(selector);
  async function click(selector) { find(selector).click(); await settle(); }
  async function key(code, type = 'keydown') {
    w.document.activeElement.dispatchEvent(new w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
    await settle();
  }
  if (start) {
    await click('.start');
    assert.equal(find('.status').textContent, '准备就绪');
  }
  return { w, find, click, key };
}

const pedal = '.strip button[title="按住空格临时延音"]';
const library = 'otools-piano:library:v1';

test('a latched pedal is captured at record start, blur closes the note and pedal', async t => {
  const { w, find, click, key } = await open(t);
  await click(pedal);
  await click('.record');
  await key('KeyA');
  assert.ok(find('[data-midi="60"].held'));
  w.dispatchEvent(new w.Event('blur'));
  await settle();
  const [clip] = JSON.parse(w.localStorage.getItem(library));
  assert.deepEqual(clip.events.map(e => e.type), ['pedal', 'on', 'off', 'pedal']);
  assert.equal(clip.events[0].time, 0);
  assert.equal(clip.events[3].down, false);
  assert.equal(find('.held'), null);
  assert.equal(find(pedal).getAttribute('aria-pressed'), 'false');
});

test('octave navigation during replay does not cut off the recorded note; Esc stops playback', async t => {
  const { find, click, key } = await open(t);
  await click('.demo');
  const held = find('.held')?.dataset.midi;
  assert.ok(held);
  await key('KeyX');
  assert.equal(find('.held')?.dataset.midi, held);
  await key('Escape');
  assert.equal(find('.held'), null);
  assert.equal(find('.eyebrow + .eyebrow').textContent, '自由演奏');
});

test('host save dialog exports the recording and cancellation never writes or downloads', async t => {
  const { w, click, key } = await open(t);
  await key('KeyR'); await key('KeyA'); await key('KeyA', 'keyup'); await key('KeyR');
  const writes = [];
  let dialogs = 0;
  w.otools = {
    saveFile: async opts => ++dialogs === 1 ? `/exports/${opts.defaultPath}` : null,
    writeHostFile: async file => writes.push(file),
  };
  let downloads = 0;
  w.HTMLAnchorElement.prototype.click = () => downloads++;
  await click('.exports button');
  await click('.exports button:last-child');
  assert.equal(dialogs, 2);
  assert.equal(writes.length, 1);
  assert.match(writes[0].path, /^\/exports\/.+\.mid$/);
  const midi = new midiPackage.Midi(Buffer.from(writes[0].dataBase64, 'base64'));
  assert.equal(midi.tracks[0].notes[0].midi, 60);
  assert.equal(downloads, 0);
});

test('keyboard octave shifts release live holds, theme and language update in place', async t => {
  const { w, find, key, click } = await open(t);
  await key('KeyA'); await key('KeyD'); await key('KeyG');
  assert.equal(find('.hero strong').textContent, 'C');
  await key('KeyZ');
  assert.equal(find('.held'), null);
  await click('[aria-label="切换明暗主题"]');
  assert.ok(w.document.documentElement.classList.contains('dark'));
  await click('.topbar button');
  assert.equal(w.document.documentElement.lang, 'en');
  assert.equal(find('.status').textContent, 'Ready to play');
});

test('native OTools theme events and iframe theme messages both refresh local color tokens', async t => {
  const { w } = await open(t);
  const root = w.document.documentElement;
  const original = root.style.getPropertyValue('--accent');
  w.dispatchEvent(new w.CustomEvent('otools-theme-changed', {
    detail: { resolvedTheme: 'dark', themeAccent: 'violet' },
  }));
  assert.ok(root.classList.contains('dark'));
  assert.notEqual(root.style.getPropertyValue('--accent'), original);
  w.dispatchEvent(new w.MessageEvent('message', {
    source: w, data: { type: 'otools:theme-sync', themeMode: 'light', themeAccent: 'classic' },
  }));
  assert.ok(root.classList.contains('light'));
});

test('space operates the pedal after a pointer click on Record, not a second click on Record', async t => {
  const { w, find, key } = await open(t);
  const record = find('.record');
  record.focus();
  record.dispatchEvent(new w.MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
  await key('Space');
  assert.equal(find(pedal).getAttribute('aria-pressed'), 'true');
  await key('Space', 'keyup');
  assert.equal(find(pedal).getAttribute('aria-pressed'), 'false');
  assert.ok(find('.record.live'));
});

function touchSurface(w, find) {
  const surface = find('.piano-keys');
  const captured = new Set();
  surface.setPointerCapture = id => captured.add(id);
  surface.hasPointerCapture = id => captured.has(id);
  surface.releasePointerCapture = id => captured.delete(id);
  w.document.elementFromPoint = x => find(`[data-midi="${x}"]`);
  return async (type, x) => {
    const event = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10 });
    Object.assign(event, { pointerType: 'touch', pointerId: 3 });
    surface.dispatchEvent(event);
    await settle();
  };
}

test('a pointer glide and a physical key share ownership without cutting either input short', async t => {
  const { w, find, key } = await open(t);
  const send = touchSurface(w, find);
  await key('KeyA');
  await send('pointerdown', 60);
  await send('pointermove', 61);
  assert.equal(w.document.querySelectorAll('.held').length, 2);
  await send('pointercancel', 61);
  assert.equal(find('.held')?.dataset.midi, '60');
  await key('KeyA', 'keyup');
  assert.equal(find('.held'), null);
});

test('embedded bridge writes both export formats using the Rust command request envelope', async t => {
  const { w, click, key } = await open(t);
  await key('KeyR'); await key('KeyA'); await key('KeyA', 'keyup'); await key('KeyR');
  const calls = [];
  w.otools = {
    saveFile: async opts => `/exports/${opts.defaultPath}`,
    writeHostFile: async payload => calls.push(['flat', payload]),
    invoke: async (command, args) => calls.push([command, args]),
  };
  await click('.exports button');
  await click('.exports button:last-child');
  assert.equal(calls.length, 2);
  for (const [command, args] of calls) {
    assert.equal(command, 'tools_webview_write_file');
    assert.match(args.request.path, /^\/exports\//);
  }
  assert.equal(Buffer.from(calls[0][1].request.dataBase64, 'base64').subarray(0, 4).toString(), 'MThd');
  const json = JSON.parse(Buffer.from(calls[1][1].request.dataBase64, 'base64'));
  assert.equal(json.clip.events[0].midi, 60);
});

test('Space held during startup reaches the device as well as the recorder', async t => {
  const { w, key } = await open(t, false);
  await key('Space'); await key('KeyR'); await key('KeyA');
  assert.equal(w.audioPedal, true);
  await key('Space', 'keyup'); await key('KeyR');
  assert.equal(w.audioPedal, false);
  assert.equal(JSON.parse(w.localStorage.getItem(library))[0].events[0].down, true);
});

test('a retry clears the load error and a live key resumes a suspended device', async t => {
  const { w, key, click, find } = await open(t, false);
  w.audioFails = true;
  await click('.start'); assert.ok(find('.status.error'));
  w.audioFails = false;
  await click('.start'); assert.ok(find('.status.ready'));
  assert.equal(find('.toast.warn'), null);
  w.audioSuspended = true; await key('KeyA');
  assert.equal(w.audioSuspended, false);
});

test('Esc and window blur invalidate an unfinished glide until a new pointerdown', async t => {
  const { w, find, key } = await open(t);
  const send = touchSurface(w, find);
  for (const stop of [() => key('Escape'), () => w.dispatchEvent(new w.Event('blur'))]) {
    await send('pointerdown', 60);
    assert.equal(find('.held')?.dataset.midi, '60');
    await stop(); await settle();
    assert.equal(find('.held'), null);
    await send('pointermove', 61);
    assert.equal(find('.held')?.dataset.midi, undefined);
  }
});

test('a focused volume slider still allows live keyboard notes and the sustain pedal', async t => {
  const { find, key } = await open(t);
  find('.slider input').focus();
  await key('KeyA');
  assert.equal(find('.held')?.dataset.midi, '60');
  await key('Space');
  assert.equal(find(pedal).getAttribute('aria-pressed'), 'true');
  await key('KeyA', 'keyup'); await key('Space', 'keyup');
  assert.equal(find('.held'), null);
  assert.equal(find(pedal).getAttribute('aria-pressed'), 'false');
});

test('focused black keys play with Space just like white keys, without latching the pedal', async t => {
  const { w, find } = await open(t);
  for (const midi of [60, 61]) {
    const button = find(`[data-midi="${midi}"]`);
    button.focus();
    const send = type => button.dispatchEvent(new w.KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    send('keydown'); await settle();
    assert.equal(find('.held')?.dataset.midi, String(midi));
    assert.equal(find(pedal).getAttribute('aria-pressed'), 'false');
    send('keyup'); await settle();
    assert.equal(find('.held'), null);
  }
});
