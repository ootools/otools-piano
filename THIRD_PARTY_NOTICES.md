# OTools Piano · Third-party notices / 第三方声明

## Salamander Grand Piano — Alexander Holm

The bundled Yamaha C5 samples are from **Salamander Grand Piano** by **Alexander Holm**,
licensed separately under [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/).
[Instrument and credits](https://sfzinstruments.github.io/pianos/salamander/) ·
[Original collection](https://archive.org/details/SalamanderGrandPianoV3) ·
[MP3 source at the pinned revision](https://github.com/tambien/Piano/tree/0cd2c034f820c53e83ab22f5c13bd490b9e4de85/audio).

OTools Piano selects 60 MP3s (velocity layers 6 and 12, 30 pitches each) from Tone Piano.
The selected files are redistributed byte-for-byte; web playback may pitch-shift them
and apply gain, reverb and limiting in real time. This is not an endorsement by the author.
See `dist/audio/samples.json` in the plugin for filenames, source revision and SHA-256 digests.
The MIT license for OTools Piano code does **not** replace the sample license.

音源录制：Alexander Holm。插件选用了 Tone Piano 提供的两层 MP3 采样，未重新编码，
播放时会按需移调、调节音量和添加混响。采样适用上述 CC BY 3.0 许可，不适用插件代码的 MIT 许可。

## Runtime code / 运行时代码

- Tone Piano (`@tonejs/piano`), Tone.js and `@tonejs/midi` — Yotam Mann and contributors, MIT.
- `midi-file`, `array-flatten`, `standardized-audio-context`, `automation-events`, `@babel/runtime`, Vue 3 and `otools-plugin-sdk` — MIT.
- `@tauri-apps/api` and `@tauri-apps/plugin-dialog` — MIT or Apache-2.0, used under MIT here.
- `tslib` — Microsoft, 0BSD.

The authors' license texts and copyright notices are in `dist/licenses/dependencies.txt`
(`public/licenses/dependencies.txt` in the source tree). `webmidi` is installed to satisfy
the upstream peer dependency but its MIDI input module is not bundled.
