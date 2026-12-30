# Stage S10 — Export Pipeline, Share Modal, Command Palette, Settings & Importers

**Standalone Deliverable:** Full local & cloud-ready export pipeline (MP4 + 7 codecs, VP9 10-bit WebM, GIF, 1x–3x PNG/JPG/WebP to File/Clipboard, auto thumbnails), Share modal, 37-command fuzzy Command Palette, 4-tab Editor Settings, 12-category Keyboard Shortcuts + global keymap, and `.aep` / Figma importers.  
**Prerequisites:** Stage `S03` (`F-021`), Stage `S08` (`F-060`), Stage `S09` (`F-069`).  
**Reference Docs:** `05-engines/EFFECT-GRAPH-AND-EXPORT-ENGINES.md` §2, `03-docs/USER-FLOWS-AND-FEATURES.md`.

---

## Atomic Build Cards (`F-076`–`F-083`)

### [S10] F-076 Export Modal UI (`MP4 + 7 Codecs`, `GIF`, `Image`, Badge & Share Links)
- **Depends on:** F-004, F-012 | **Priority:** P0 | **Files:** `src/components/modals/ExportModal.tsx`
- **Goal:** Build `export.open` dialog with `MP4` (`Pro formats` 7 codecs, `24/25/30/50/60 fps`, `720p/1080p/4K`, `Studio/Social Media/Web/Web (Low)` compression), `GIF` (`15/30fps`, `480p–1080p`, `High quality 256-color`, `Disable loop`), `Image` (`1x/2x/3x`, `PNG/JPG/WebP`, `File/Clipboard`), `Made in Raylight` badge credit options (`500`/`100` credits), and shareable export link controls (`Anyone/Only me`, `New link/No link`).
- **Accept:** `[ ] Design mode "Export image" opens directly to Image tab` · `[ ] Live pixel readout updates with resolution/scale`
- **Out of scope:** Encoding workers (`F-077`–`F-079`).

### [S10] F-077 In-Browser WebCodecs / WASM MP4 + AAC Encoder Worker
- **Depends on:** F-021, F-060, F-069, F-076 | **Priority:** P0 | **Files:** `src/engine/export/export-worker.ts`, `src/engine/export/mp4-muxer.ts`, `src/engine/export/aac-encoder.ts`
- **Goal:** Render offline frames deterministically from `OffscreenRenderHost` into WebCodecs `VideoEncoder` (H.264) + WASM AAC fallback (`ensure-aac-encoder`) + MP4 muxer inside a Blob Web Worker, with `navigator.wakeLock` and `retryable-export-error` handling.
- **Accept:** `[ ] Exporting a 5s 1080p 30fps Comp yields a valid playable 150-frame .mp4 with 0 dropped frames`
- **Out of scope:** VP9/GIF (`F-078`).

### [S10] F-078 In-Browser `VP9 10-bit` WebM, `GIF` Palette Encoder & Cloud Pro-Codec Dispatch
- **Depends on:** F-077 | **Priority:** P1 | **Files:** `src/engine/export/vp9-encoder.ts`, `src/engine/export/gif-encoder.ts`, `src/services/cloud-render.ts`
- **Goal:** Implement local `VP9 10-bit` WebM encoding, optimized 256-color `GIF` encoding (`High quality`, `Disable loop`), and clean-room cloud render dispatch adapter for `ProRes 422 HQ/4444`, `DNxHR HQX`, `HEVC/H.264 10-bit`, and `4K`.
- **Accept:** `[ ] Local VP9 .webm and GIF exports download valid media files`
- **Out of scope:** Cloud FFmpeg cluster ops.

### [S10] F-079 `ImageExportCapture` (`1x–3x PNG/JPG/WebP` + Clipboard) & `ThumbnailCaptureDriver`
- **Depends on:** F-021, F-076 | **Priority:** P0 | **Files:** `src/engine/export/ImageExportCapture.ts`, `src/engine/export/ThumbnailCaptureDriver.ts`
- **Goal:** Capture exact playhead frame at `1x/2x/3x` to `PNG/JPG/WebP`, saving to File or Clipboard (`navigator.clipboard.write`), and automatically minting project posters on save.
- **Accept:** `[ ] "Export to: Clipboard" copies a crisp 1920×1080 PNG pasteable into external apps`
- **Out of scope:** Video muxing.

### [S10] F-080 Share Modal (`Invites`, `Visibility`, `Edit/Remix Links`, `Publish Template`)
- **Depends on:** F-004, F-015 | **Priority:** P1 | **Files:** `src/components/modals/ShareModal.tsx`
- **Goal:** Build `Share this file` dialog (`share.open`) with comma-separated email invites, `can edit` role dropdown, visibility (`Anyone / no access`), `Copy link`, `Copy edit link`, `Copy remix link`, and `Publish as template`.
- **Accept:** `[ ] Copy buttons write URL to clipboard and show Sonner confirmation toast`
- **Out of scope:** Email delivery backend.

### [S10] F-081 Command Menu Palette (`37 Commands` + Fuzzy Search)
- **Depends on:** F-004, F-010, F-011 | **Priority:** P0 | **Files:** `src/components/modals/CommandMenu.tsx`, `src/data/commands.ts`
- **Goal:** Build `toolbar.command-menu` with fuzzy search over all **37 observed commands** across 9 groups (`Project, Canvas, Playback, Timeline, Tools, Edit, Add, View, Theme, Help`) and exact shortcut badges.
- **Accept:** `[ ] Every command executes its exact action via keyboard Enter`
- **Out of scope:** User-defined macros.

### [S10] F-082 Editor Settings (`4 Tabs`), Keyboard Shortcuts Dialog & Global Keymap
- **Depends on:** F-004, F-013, F-014 | **Priority:** P0 | **Files:** `src/components/modals/EditorSettingsDialog.tsx`, `src/components/modals/KeyboardShortcutsDialog.tsx`, `src/lib/keymap.ts`
- **Goal:** Implement the 4-tab `Editor Settings` dialog (`Canvas, Timeline, Panels, Iris`), the 12-category `Keyboard Shortcuts` dialog, and centralized global keymap dispatcher suppressing shortcuts inside text inputs.
- **Accept:** `[ ] All 12 shortcut categories work cleanly and never hijack text typing`
- **Out of scope:** Custom key remapping.

### [S10] F-083 After Effects (`.aep` Beta) & Figma Importers
- **Depends on:** F-009, F-029, F-030 | **Priority:** P2 | **Files:** `src/importers/aep-importer.ts`, `src/importers/figma-importer.ts`, `src/components/modals/AepImportDialog.tsx`
- **Goal:** Build `Open an After Effects project Beta` dialog (`Drop a .aep, its project folder, or a zip`, `Choose folder`, `Choose file`) + `.aep` comp/layer parser and Figma JSON importer creating matching Raylight `Comp`/`Screen` trees.
- **Accept:** `[ ] Importing a sample Figma frame generates accurate Rectangles + Text layers`
- **Out of scope:** AE JS expressions runtime.

---

## Stage S10 Standalone Verification Gate
- [ ] Export a live animated 3D Comp to MP4, VP9 10-bit WebM, GIF, and Clipboard PNG; invoke 5+ commands via Command Palette; toggle all Editor Settings; verify global keyboard shortcuts.
