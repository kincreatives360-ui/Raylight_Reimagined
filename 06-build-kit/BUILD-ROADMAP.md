# Raylight — 16 Standalone Build Stages & Pinpoint Roadmap (106 Atomic Cards)

Every stage below **stands completely alone** in its own dedicated build-book under `06-build-kit/stages/`, with explicit prerequisites, a standalone verification gate, and finely-grained atomic cards (`F-001`–`F-106`) so each component and engine can be built and verified with pinpoint accuracy.

---

## Standalone Stage Dependency DAG

```mermaid
flowchart TD
    S00["S00: Foundation & Primitives\n(F-001..F-008)"] --> S01["S01: Document & Stores\n(F-009..F-015)"]
    S01 --> S02["S02: Infinite Canvas & Shell\n(F-016..F-020)"]
    S02 --> S03["S03: 3D WebGL & 18 Shaders\n(F-021..F-028)"]
    S03 --> S04["S04: 3D Actors, Frames & Lights\n(F-029..F-037)"]
    S01 --> S05["S05: Layers, Assets, History & Comments\n(F-038..F-044)"]
    S04 --> S06["S06: Right Inspector Panels\n(F-045..F-052)"]
    S05 --> S07["S07: Dual-Level Timeline\n(F-053..F-059)"]
    S04 --> S08["S08: Animation, Bezier & Springs\n(F-060..F-066)"]
    S07 --> S08
    S03 --> S09["S09: Node Graph & 34 Post-FX\n(F-067..F-075)"]
    S07 --> S09
    S08 --> S10["S10: Export, Share, Cmd & Importers\n(F-076..F-083)"]
    S09 --> S10
    S05 --> S11["S11: Create (⌥2) AI Studio\n(F-084..F-088)"]
    S03 --> S12["S12: Audio (⌥3) Multi-Track DAW\n(F-089..F-093)"]
    S09 --> S13["S13: Video (⌥4) Grade & Scopes\n(F-094..F-098)"]
    S02 --> S14["S14: Projects Dashboard (/projects)\n(F-099..F-102)"]
    S10 --> S15["S15: Iris AI, Ghost Tab & MCP\n(F-103..F-106)"]
```

---

## Standalone Stage Directory (`S00`–`S15`)

| Stage | Standalone Build-Book | Cards | Count | Standalone Deliverable |
|---|---|---|---|---|
| **S00** | [S00-foundation-and-primitives.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S00-foundation-and-primitives.md) | `F-001`–`F-008` | 8 | Vite + React 19 + Tailwind v4, OKLCH tokens, Fonts, Masked Icons, Radix UI, Math `NumberField`, `ColorRow`, Resizable Shell |
| **S01** | [S01-document-and-stores.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S01-document-and-stores.md) | `F-009`–`F-015` | 7 | `ProjectDocument` schema/migration, Undo/Redo transactions, Selection/Tool/Playback/WebGL/Aux stores, IndexedDB autosave |
| **S02** | [S02-infinite-canvas-and-shell.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S02-infinite-canvas-and-shell.md) | `F-016`–`F-020` | 5 | Infinite Canvas pan/zoom/grids, Comp/Screen/Frame artboards, Floating Toolbar, Design vs Animate mode, Rulers/Safe zones |
| **S03** | [S03-webgl-3d-engine-and-shaders.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S03-webgl-3d-engine-and-shaders.md) | `F-021`–`F-028` | 8 | Three.js `WebGLCanvas` + `OffscreenRenderHost`, Camera `Lens F`, 3D Transforms/Plane Lock, 3D Gizmos, all 18 Background Shaders |
| **S04** | [S04-scene-actors-and-lighting.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S04-scene-actors-and-lighting.md) | `F-029`–`F-037` | 9 | Extruded Shapes, `opentype.js` 3D Text, Media, 8 Device Frames, 3 Staging presets, Room (6 HDRIs) + 4 Lights, 3D Models, Stroke/Mask/7 Blends, 14 Layer FX (`Liquid glass`) |
| **S05** | [S05-layers-sidebar-and-assets.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S05-layers-sidebar-and-assets.md) | `F-038`–`F-044` | 7 | Project Menu, Layers Tree + Search, 18/20 Context Menus, Insert Element (8 cats / 9 icon packs), Assets Library, Version History (`⌘⌥S`), Comments (`C`) |
| **S06** | [S06-right-inspector-panels.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S06-right-inspector-panels.md) | `F-045`–`F-052` | 8 | Inspector Router + individual cards for Comp, Transform/Tilt/Layout, Fill/Stroke/Mask, Typography, DeviceFrame/Staging, Room/Light/Spot, Effects & Animate tabs |
| **S07** | [S07-dual-level-timeline.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S07-dual-level-timeline.md) | `F-053`–`F-059` | 7 | Transport + J/K/L, Seconds/Frames Ruler, Comp Shot Blocks, Shot Drill-Down + Gutter, Clip/Anim Sub-Lanes, Camera/Room/Light Lanes, NLE Ops & Markers |
| **S08** | [S08-animation-and-easing-engine.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S08-animation-and-easing-engine.md) | `F-060`–`F-066` | 7 | Relative/Pinned Evaluator, Core Property Anims, Path/Wiggle/Morph, Text Anims (`Shimmer/Counter/Typewriter`), In/Out Presets, 17 Easings + Bezier `Cut`, Dual-Mode Spring |
| **S09** | [S09-effect-graph-and-postfx.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S09-effect-graph-and-postfx.md) | `F-067`–`F-075` | 9 | `@xyflow/react` Node View, Stack In/Out + `Where` Mask Sockets, Canonical Auto-Sort HDR FBO Composer, 34-Effect Picker & Popovers, all 34 GLSL Shaders (5 focused packs) |
| **S10** | [S10-export-share-and-system.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S10-export-share-and-system.md) | `F-076`–`F-083` | 8 | Export Modal, WebCodecs/WASM MP4+AAC Worker, VP9 10-bit & GIF, ImageExportCapture + Clipboard, Share Modal, Command Palette (37), Settings + Shortcuts, `.aep`/Figma Importers |
| **S11** | [S11-workspace-create-ai.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S11-workspace-create-ai.md) | `F-084`–`F-088` | 5 | Standalone `Create (⌥2)` AI Studio: Overlay Shell, Image (`Standard/Pro`), Video (`3s–15s`), SFX, Video-Synced Music, Eleven v4 Voiceover |
| **S12** | [S12-workspace-audio-daw.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S12-workspace-audio-daw.md) | `F-089`–`F-093` | 5 | Standalone `Audio (⌥3)` Multi-Track DAW: Web Audio BPM Clock, 27 SFX Packs Browser, Playlist + Tools, Floating Video Monitor, Master dB Mixer & Effect Chain |
| **S13** | [S13-workspace-video-grade.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S13-workspace-video-grade.md) | `F-094`–`F-098` | 5 | Standalone `Video (⌥4)` Color Grading Suite: `Graded` Tree + `Bypass (\)`, Primary Light/Color, Wheels & Curves, `.cube` 3D LUT + Tone Map, Real-Time Parade/Vectorscope/Histogram |
| **S14** | [S14-projects-dashboard.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S14-projects-dashboard.md) | `F-099`–`F-102` | 4 | Standalone `/projects` Dashboard: Areas (`Creative/Marketplace/API`), Folders, Project Grid/List, Empty Onboarding Canvas, Secondary Creator Routes |
| **S15** | [S15-iris-ai-and-mcp.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/stages/S15-iris-ai-and-mcp.md) | `F-103`–`F-106` | 4 | Standalone Iris AI & MCP: Sidebar Chat + Credits + Undoable Tools, Proactive `Tab` Ghost Wave Predictions, `/` Canvas Sidekick, External MCP Server & API |

---

## Universal Paste-Ready Agent Prompt Wrapper (Run 1 Card at a Time)

```text
You are implementing ONE atomic build card from the Raylight build kit.
Read these files first:
1. 00-INDEX.md
2. 03-docs/DESIGN-SYSTEM.md and 03-docs/design-tokens.json
3. The Stage file's cited Reference Docs
4. Card F-### inside 06-build-kit/stages/S##-*.md

Task: Implement ONLY card F-###.
Only create/modify the files listed in the card's "Files" field (plus minimal export/route wiring).
Match every measured OKLCH token, data-ui attribute, keyboard shortcut, default value, and state transition exactly.
Do not add unrelated features or touch files outside scope.
When finished: run typecheck + build + card acceptance checks, and report (1) files changed, (2) checks run & results, (3) any deviation and why.
```

Master CSV Tracker: [feature-matrix.csv](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/feature-matrix.csv)
