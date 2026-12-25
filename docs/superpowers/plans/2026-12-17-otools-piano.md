# OTools Piano Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Deliver a self-contained offline sampled piano OTools plugin and a verified `.oplg`.

**Architecture:** Vue UI drives a pure event/input domain and a Tone Piano audio adapter. Sample files and attribution ship with the frontend; no host source imports or runtime CDN.

**Tech Stack:** Vue 3, TypeScript, Vite, @tonejs/piano 0.2.1, Tone 14, @tonejs/midi, npm otools-plugin-sdk.

**Spec:** ../specs/2026-12-17-otools-piano-design.md

## Global Constraints

- Independent `otools-piano` repository on main; no parent gitlink commits or host modifications.
- 88 keys MIDI 21–108, two sample layers 6/12; dev 6685 / preview 6686.
- Package version 0.1.0; flat ZIP with production manifest, logo and dist.
- Entire instrument works without network after installation.

## Review Focus

- Multiple sources holding one note: only the last release silences it.
- Lost window focus or octave change: no stuck notes or timers.
- Pedal held at record stop: final note-offs/CC64 up make playback finite.
- Invalid imported clips and storage quota: useful error and existing data preserved.
- Samples under relative custom-protocol URLs: all 60 samples packaged and load with no CDN requests.

### Task 1: Playable event domain and repository skeleton

Files: package.json, plugin.json, vite.config.ts, src/domain/{music,performance,clips,midi,demos}.ts, corresponding `.test.ts`.
Interfaces: `InputLedger.press(source,midi)`, `release(source)`, `clear()` return note transitions; `PerformanceRecorder.start/append/stop`; `validateClip(unknown): Clip`; `clipToMidi(clip): Uint8Array`.

- [x] Write behavioral tests for overlapping holds, keyboard bounds, chord names, monotonic recording and pedal stop closure; run and observe missing implementation failures.
- [x] Implement pure domain, validated local clip format and MIDI export/import boundary.
- [x] Run domain tests and TypeScript checks.

### Task 2: Offline instrument and performance UI

Files: src/audio/{engine,playback}.ts, src/{App.vue,main,theme,host,styles}, src/components/*, i18n/*, public/audio/*, scripts/sync-samples.mjs.
Interfaces: engine `load/start/noteOn/noteOff/pedal/panic/settings`; playback callback reports event and playhead.

- [x] Pin and download the 60 sample assets, create SHA256 manifest and preserve license texts.
- [x] Build sampled instrument with retryable loading; implement keyboard/multitouch ownership and panic lifecycle.
- [x] Implement practice controls, metronome, recorder, clip library, loop and export; save user settings and clips locally with visible storage errors.
- [ ] Validate actual sample decode, input, recording, playback, offline operation, themes and narrow viewport in browser. No browser connected; package decode, DOM, bridge and HTTP checks are recorded separately in [VERIFICATION.md](../../VERIFICATION.md).

### Task 3: Distribution and independent review

Files: scripts/{pack-plugin,verify-plugin,serve-dist}.mjs, tests for verifier, README.md, UPSTREAM.md, THIRD_PARTY_NOTICES.md, LICENSE, docs/VERIFICATION.md.

- [x] Adapt hardened standalone packaging scripts and test duplicate manifest aliases and package integrity boundaries.
- [x] Run npm test, npm run build, npm run pack; inspect production ZIP for audio and licenses.
- [x] Conduct fresh review, fix material findings and repeat affected checks.
- [x] Record evidence and limitations. Leave local main ready for user review with `.oplg` path; remote publish is a later request.
