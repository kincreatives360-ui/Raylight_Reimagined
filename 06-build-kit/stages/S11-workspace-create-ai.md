# Stage S11 — `Create (⌥2)` Generative AI Studio Workspace

**Standalone Deliverable:** Complete, standalone `Create (⌥2)` (`?view=generate`) overlay workspace supporting Image & Video generation, Sound Effects, Video-Synced Music, and Eleven v4 Voiceover, with searchable generation gallery and one-click insertion into the active Canvas Comp.  
**Prerequisites:** Stage `S00` (`F-004`, `F-008`), Stage `S05` (`F-042`).  
**Reference Docs:** `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md` §1.

---

## Atomic Build Cards (`F-084`–`F-088`)

### [S11] F-084 `Create` Workspace Overlay Shell, Left Nav & Searchable Gallery
- **Depends on:** F-004, F-008 | **Priority:** P1 | **Files:** `src/workspaces/create/CreateWorkspace.tsx`, `src/workspaces/create/GenerationGallery.tsx`
- **Goal:** Build the full-screen `?view=generate` overlay keeping Canvas WebGL alive underneath, with Left Nav (`Project menu "Create"`, `Visual: Image & Video`, `Audio: Sound effects / Music / Voiceover`), `Search generations...`, `Type` filter (`Image | Video`), and empty state.
- **Accept:** `[ ] Switching ⌥1 <-> ⌥2 preserves Canvas WebGL context and all gallery filters`
- **Out of scope:** Individual generators (`F-085`–`F-088`).

### [S11] F-085 Image Generator (`Image refs`, `Standard/Pro`, 9 Aspect Ratios, `20 credits`)
- **Depends on:** F-042, F-084 | **Priority:** P1 | **Files:** `src/workspaces/create/ImageGeneratorBar.tsx`
- **Goal:** Build `Image` mode composer (`Image refs` attachment picker, `Describe your image...`, `Model: Standard | Pro`, `Shape` 9 aspect ratios `16:9..4:5`, `20 credits` badge, `Generate image`) with pluggable generation API adapter + insert-to-Canvas action.
- **Accept:** `[ ] Generated image appears in gallery, adds to project Assets, and inserts into active Shot on click`
- **Out of scope:** Model weights.

### [S11] F-086 Video Generator (`Start frame`, `Shape`, `3s–15s`, `Sound Off/On`, `140 credits`)
- **Depends on:** F-084 | **Priority:** P1 | **Files:** `src/workspaces/create/VideoGeneratorBar.tsx`
- **Goal:** Build `Video` mode composer (`Start frame` picker, `generate.video.shape`, `generate.video.length` `3s`–`15s` in 1s steps, `generate.video.sound` `Off/On`, `140 credits`, `Generate video`) with async job polling & preview card.
- **Accept:** `[ ] All 13 duration options (3s–15s) and Start frame upload wire cleanly into generation request payload`
- **Out of scope:** Server video inference.

### [S11] F-087 Audio SFX (`10 credits`) & Video-Synced Music (`100 credits`) Generators
- **Depends on:** F-012, F-084 | **Priority:** P1 | **Files:** `src/workspaces/create/AudioGenerators.tsx`
- **Goal:** Build `Sound effects` (`Prompt`, `10 credits`, `Newest first` history) and `Music` (`Prompt`, `Video` toggle *"Composes to this project's video"* reading active Comp duration e.g. `0:19`, `100 credits`, history) with inline waveform preview.
- **Accept:** `[ ] Toggling Video sync binds target duration dynamically to active Comp length`
- **Out of scope:** Voiceover (`F-088`).

### [S11] F-088 Voiceover Studio (`Eleven v4`, `5,000 chars`, `Stability/Similarity`, `MP3 44.1kHz`)
- **Depends on:** F-084 | **Priority:** P1 | **Files:** `src/workspaces/create/VoiceoverStudio.tsx`
- **Goal:** Build `Audio -> Voiceover` with `0 / 5,000 characters` counter, `Generate speech`, `Settings / History` tabs, `Voice` selector, `Model: Eleven v4`, `Stability` & `Similarity` sliders, `Output Format: MP3 44.1 kHz (128kbps)`, and `Reset values`.
- **Accept:** `[ ] Reset values restores defaults cleanly; character counter enforces 5,000-char limit`
- **Out of scope:** ElevenLabs API keys.

---

## Stage S11 Standalone Verification Gate
- [ ] Switch to `Create (⌥2)`, navigate all 4 sub-views (`Image`, `Video`, `SFX`, `Music`, `Voiceover`), run mocked/live generation jobs, and verify generated assets insert directly into `Canvas (⌥1)`.
