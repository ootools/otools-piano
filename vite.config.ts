import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

// Local port of @tonejs/piano 0.2.1. Keep node_modules intact and fail on
// incompatible upstream changes instead of silently dropping a runtime fix.
const pianoPort: Plugin = {
  name: 'offline-tone-piano',
  enforce: 'pre',
  transform(code, id) {
    const file = id.match(/\/@tonejs\/piano\/build\/piano\/(Salamander|String|Pedal)\.js(?:\?|$)/)?.[1];
    if (!file) return;
    const replace = (source: string, target: string) => {
      if (!code.includes(source)) this.error(`Unexpected Tone Piano ${file}.js; review offline adapter`);
      code = code.replaceAll(source, target);
    };
    if (file === 'Salamander') {
      // Some WebViews recognize audio/mpeg but not audio/mp3 and would pick OGG.
      replace('.[mp3|ogg]', '.mp3');
    } else if (file === 'String') {
      // Propagate fetch/decode errors from Tone.Sampler to Piano.load().
      replace('new Promise(onload =>', 'new Promise((onload, onerror) =>');
      replace('onload,\n', 'onload, onerror,\n');
    } else {
      // Sequential events in one audio quantum share the same currentTime.
      replace('time > this._downTime', 'time >= this._downTime');
    }
    return { code, map: null };
  },
};

export default defineConfig({
  base: './',
  plugins: [pianoPort, vue()],
  optimizeDeps: { exclude: ['@tonejs/piano'] },
  define: { __OTOOLS_PLUGIN_UUID__: JSON.stringify('otools-piano') },
  server: { host: '127.0.0.1', port: 6685, strictPort: true },
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
});
