# Stage S12 — `Audio (⌥3)` Multi-Track DAW Workspace

**Standalone Deliverable:** Complete standalone browser DAW synchronized to the active Comp's video: Web Audio engine, `128 BPM` / `bar:beat:tick` transport, 5 DAW tools (`Select/Draw/Slice/Delete/Mute`), snap grid (`Bar, 1/1, 1/2, 1/4`), Metronome, Left Sound Browser (`Library` with 27 SFX packs + `Generate`), waveform playlist, resizable floating Video `Monitor`, bottom `Master` dB Mixer, and Audio Effect Chain.  
**Prerequisites:** Stage `S00` (`F-004`, `F-008`), Stage `S01` (`F-012`), Stage `S03` (`F-021`).  
**Reference Docs:** `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md` §2.

---

## Atomic Build Cards (`F-089`–`F-093`)

### [S12] F-089 Web Audio Multi-Track Engine, BPM Clock & `SoundWaveform` Renderer
- **Depends on:** F-012 | **Priority:** P1 | **Files:** `src/engine/audio/DawAudioEngine.ts`, `src/engine/audio/SoundWaveform.tsx`, `src/engine/audio/id3-reader.ts`
- **Goal:** Build the `AudioContext` scheduler synced to `playback-store` with `Project BPM (128)`, `bar:beat:tick (1:1:00)` conversion, `Loop`, `Metronome` click synthesizer, ID3 metadata parsing, and cached Canvas2D waveform rendering.
- **Accept:** `[ ] Multiple layered audio clips play in sample-accurate sync with Comp video playback`
- **Out of scope:** Mixer DSP effects (`F-093`).

### [S12] F-090 DAW Left Browser (`Library` + 27 SFX Packs & `Generate` Tab)
- **Depends on:** F-004, F-089 | **Priority:** P1 | **Files:** `src/workspaces/audio/SoundBrowser.tsx`, `src/data/sfx-packs.ts`
- **Goal:** Build the Audio sidebar (`Project menu "Audio"`, `Library | Generate` tabs): `Search sounds...`, `Upload audio`, 27 categorized SFX packs (`Motion sounds 1/2, UI Essentials, Whooshes, Typing, Clicks, Impacts, Pops, Glitches, Ambience, Risers, Slides...`) with audition playback, and inline `Generate (SFX | Music | Voice)` tab.
- **Accept:** `[ ] Dragging any SFX item from browser onto playlist drops an audio clip at cursor time`
- **Out of scope:** Playlist editing (`F-091`).

### [S12] F-091 DAW Top Toolbar & Multi-Track Playlist (`Select, Draw, Slice, Delete, Mute`)
- **Depends on:** F-008, F-089, F-090 | **Priority:** P1 | **Files:** `src/workspaces/audio/AudioWorkspace.tsx`, `src/workspaces/audio/DawPlaylist.tsx`
- **Goal:** Build the DAW toolbar (`Select, Draw, Slice, Delete, Mute`, `Play`, `1:1:00`, `Loop`, `128 bpm`, `Snap to grid`, `Snap division: Bar / 1/1 / 1/2 / 1/4`, `Metronome`, `Shorter / Taller lanes`) and multi-track timeline (`0..14` ruler, `Video` reference lane, audio lanes).
- **Accept:** `[ ] Slice tool cuts clips cleanly on grid; Mute tool toggles clip gain; lane height buttons resize smoothly`
- **Out of scope:** Floating monitor (`F-092`).

### [S12] F-092 Floating Resizable Video `Monitor` (`Minimize`, `Hide`, `Resize`)
- **Depends on:** F-021, F-091 | **Priority:** P1 | **Files:** `src/workspaces/audio/FloatingMonitor.tsx`
- **Goal:** Embed a draggable/resizable/minimizable floating video `Monitor` (`1:1:00` readout, `Minimize monitor`, `Hide monitor`, `Resize monitor` separator) rendering live Comp frames via `WebGLCanvas` synced to DAW playback.
- **Accept:** `[ ] Scrubbing DAW ruler updates Floating Monitor video frame instantaneously`
- **Out of scope:** Mixer dock (`F-093`).

### [S12] F-093 Bottom Mixer (`Current` / `Master` dB Faders) & Audio Effect Chain
- **Depends on:** F-089, F-091 | **Priority:** P1 | **Files:** `src/workspaces/audio/MixerDock.tsx`, `src/workspaces/audio/AudioEffectChain.tsx`
- **Goal:** Build resizable bottom Mixer (`Resize mixer`, `C` Current & `M · Master` channel with `0.0 dB` fader + live peak meter + per-track strips) and right `<aside>` Web Audio Effect Chain (`BiquadFilter` EQ, `DynamicsCompressor`, Convolution Reverb, Gain).
- **Accept:** `[ ] Dragging Master fader smoothly attenuates Web Audio output; adding EQ filters live playback`
- **Out of scope:** Third-party AudioWorklet VSTs.

---

## Stage S12 Standalone Verification Gate
- [ ] Switch to `Audio (⌥3)`, drop 2 SFX clips on `1/4` snap grid, slice & mute one, enable Metronome at `128 BPM`, play with Floating Video Monitor synced, and adjust Master dB + EQ live.
