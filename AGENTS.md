# AGENTS.md — Raylight Studio Engineering Guide

This file is the authoritative engineering guide for AI agents and contributors working in the **Raylight Studio** (`raylight-studio`) repository. Every version, script, file path, and rule below reflects the actual codebase as verified from disk.

---

## 1. Project Overview & Exact Stack

Raylight Studio is a browser-based 3D motion design, visual effects, audio DAW, and color grading studio built with React, TypeScript, pure imperative Three.js (WebGL2), and Zustand.

### Exact Dependencies (`package.json`)
| Category | Package | Version |
| :--- | :--- | :--- |
| **UI Framework** | `react` / `react-dom` | `^19.1.0` |
| **Language** | `typescript` | `^5.8.3` |
| **Bundler / Dev Server** | `vite` / `@vitejs/plugin-react` | `^6.3.5` / `^4.4.1` |
| **3D / WebGL2 Engine** | `three` / `@types/three` | `^0.176.0` (**no React Three Fiber** — pure imperative Three.js) |
| **State Management** | `zustand` / `immer` | `^5.0.4` / `^10.1.1` |
| **Styling** | `tailwindcss` / `@tailwindcss/vite` / `clsx` / `tailwind-merge` | `^4.1.6` / `^4.1.6` / `^2.1.1` / `^3.2.0` |
| **UI Primitives** | `@radix-ui/react-*` (12 packages: collapsible, context-menu, dialog, dropdown-menu, popover, radio-group, scroll-area, slider, slot, switch, tabs, tooltip) | `^1.1.x` – `^2.1.15` |
| **Node Graph** | `@xyflow/react` | `^12.6.0` |
| **Typography & Fonts** | `opentype.js`, `@fontsource-variable/manrope`, `@fontsource-variable/montserrat` | `^1.3.4`, `^5.2.5`, `^5.2.5` |
| **Notifications** | `sonner` | `^2.0.3` |
| **Video / Image Export** | Native browser WebGL2 + `CanvasRenderingContext2D` + `MediaRecorder` (`src/engine/export/`) | No FFmpeg.wasm or external video SDK |

### NPM Scripts (`package.json`)
- `npm run dev` — Starts Vite dev server on `http://localhost:5173` (`vite`).
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`).
- `npm run lint` — Strict TypeScript check + repo guardrail check (`scripts/lint-check.mjs`: enforces zero native `<select>`, zero `@ts-ignore`/`@ts-nocheck`, zero `resources/` imports).
- `npm test` — Runs all 15 Vite SSR stage verification suites (`S00`–`S14`) via `scripts/verify-all.mjs`.
- `npm run build` — Full typecheck + production bundle (`tsc -b && vite build`).
- `npm run preview` — Serves production `dist/` bundle (`vite preview`).

---

## 2. Architecture & Folder Map

```text
src/
├── assets/icons/              # SVG mask icon registry (registry.ts)
├── components/
│   ├── canvas/                # InfiniteCanvas, FloatingToolbar, ToolSplitMenu, SelectionOverlay,
│   │                          # CameraOverlay, LightHandlesOverlay, VectorPenOverlay, ShapeDrawOverlay
│   ├── dashboard/             # Projects dashboard sidebar & ProjectGrid
│   ├── effect-graph/          # React Flow Node View (EffectGraphCanvas.tsx, nodes/EffectNode.tsx)
│   ├── inspector/             # InspectorShell, InspectorRouter, CompInspectorPanel, AnimateTabInspector,
│   │   └── sections/          # RoomLightInspector, RoomLightAnimateTab, CameraMoveInspector,
│   │                          # EffectsLayerInspector, EffectSettingsPopover, DepthOfFieldEditor,
│   │                          # GradientMapEditor, EasingCurveDialog, SpringDialog, sections/*
│   ├── menus/                 # CommandPalette (⌘K), context menus
│   ├── modals/                # ExportModal, ShareModal, EditorSettingsDialog, VersionHistory, etc.
│   ├── shell/                 # ResizeHandle, layout splitters
│   ├── sidebar/               # ProjectMenu, LeftSidebar, LayerTree, AssetsPanel, InsertPanel, CommentsPanel
│   ├── timeline/              # TimelineDock, TransportBar, TimelineRuler, Playhead, HoverScrubGuide,
│   │                          # ShotTrack, ShotBlock, ShotTimelineView, TrackGutter, ClipBlock,
│   │                          # AnimationLane, CameraLane, LightLane, timeline-scroll-sync.ts
│   └── ui/                    # Shared primitives: Button, Input, NumberField, Select, DropdownMenu,
│                              # Popover, Dialog, ScrollArea, Slider, Switch, Tabs, Tooltip, ColorRow
├── data/                      # Command registry, static presets
├── engine/
│   ├── actors/                # ShapeActor, MediaActor, TextActor, DeviceFrameActor, StagingActor, ModelActor
│   ├── animation/             # Declarative animation evaluator & easing/spring math
│   ├── assets/devices/        # 8 device frame specs
│   ├── audio/                 # DawAudioEngine (Web Audio API synthesis, playback, DSP chain)
│   ├── export/                # video-exporter.ts, ImageExportCapture.ts, ThumbnailCaptureDriver.ts
│   ├── lighting/              # LightActor.ts (Spot/Point/Area/Sun + Kelvin), RoomEnvironment.ts (6 HDRIs)
│   ├── media/                 # VideoTexturePool.ts (cached Image/Video textures)
│   ├── postfx/                # PostFXComposer.ts (HalfFloat ping-pong + DepthTexture), blur-engine.ts
│   │   └── shaders/           # (MultiPassBlurEngine), dof-math.ts, gradient-map.ts, lut-parser.ts,
│   │       └── grading/       # canonical-order.ts, effect-schemas.ts, optical-core.ts, optical-lens.ts,
│   │                          # stylize-distort.ts, color-adjustments.ts, color-advanced.ts, primary-grade.glsl.ts
│   ├── shaders/
│   │   ├── backgrounds/       # BackgroundHost.ts + 18 procedural GLSL background shaders
│   │   └── layer-effects/     # LayerEffectsApplier.ts (all 15 per-layer effects), LiquidGlass.ts, registry.ts
│   ├── text/                  # TextLayoutEngine.ts (Canvas2D + opentype.js text textures)
│   ├── timeline/              # timeline-ops.ts (ripple, split, duplicate, markers)
│   ├── video/                 # scope-analyzer.ts (Parade, Vectorscope, Histogram pixel analyzer)
│   └── webgl/                 # WebGLCanvas.tsx, SceneGraphBuilder.ts, CameraController.ts,
│                              # GizmoController.ts, TransformEngine.ts, BlendModes.ts, MaskRenderer.ts, StrokeRenderer.ts
├── importers/                 # figma-importer.ts
├── lib/                       # cn.ts, color-utils.ts, layer-tree-ops.ts, math-eval.ts
├── model/                     # project-document.ts (canonical schema), factories.ts, migrations.ts
├── routes/                    # EditorRoute, ProjectsDashboard, VideosRoute, TemplatesRoute, SoundsRoute, PointsRoute, ReferralsRoute
├── services/                  # storage-idb.ts (IndexedDB), autosave.ts, cloud-render.ts, api-client.ts
├── stores/                    # 13 focused Zustand stores (see §3)
├── tests/                     # verify-s00.ts .. verify-s14.ts (15 standalone stage verification suites)
└── workspaces/
    ├── audio/                 # AudioWorkspace (⌥3), DawPlaylist, SoundBrowser, AudioEffectChain
    ├── create/                # CreateWorkspace (⌥2), ImageGeneratorBar, VideoGeneratorBar, AudioGenerators, VoiceoverStudio
    └── video/                 # VideoWorkspace (⌥4), GradeInspector, ColorWheelsControl, ToneCurvesControl,
                               # LutAndFinishSection, GradeTimeline, ColorScopes
```

---

## 3. State Management Rules (Zustand)

The app uses **13 single-responsibility Zustand stores** in `src/stores/` (do not merge unrelated domains into a monolith):
- `document-store.ts` — Canonical `ProjectDocument` with Immer mutations (`mutate`), undo/redo history, and drag transactions (`beginTransaction` / `commitTransaction` / `abortTransaction`).
- `playback-store.ts` — `isPlaying`, `currentTime`, `hoverTime`, `duration`, `fps`, `playbackRate`, `loop`, `timelineZoom`, plus imperative pub/sub listeners (`subscribeTime`, `subscribePreviewTime`).
- `editor-ui-store.ts` — Active workspace (`canvas` | `generate` | `audio` | `footage`), `activeCompId`, `activeShotId`, selections (`selectedLayerIds`, `selectedBlockIds`, `selectedLightId`, `selectedRoom`, `selectedCameraMoveId`), `activeTool`, `canvasMode`, `bottomPanel`, `inspectorTab`, `freeOrbit`, `vectorEditLayerId`, `editingDofEffectId`.
- `video-grade-store.ts` — Per-shot/layer `ColorGradeState`, `bypassGrade`, `showMask`, keyframes, clipboard copy/paste.
- `webgl-store.ts` — `previewResolution`, `rendererEngine`, `toolbarPosition`, `showRulers`, `webglAvailable`, `contextLost`.
- `editor-settings-store.ts`, `daw-store.ts`, `create-studio-store.ts`, `dashboard-store.ts`, `projects-view-store.ts`, `media-library-view-store.ts`, `share-publish-store.ts`, `eyedropper-store.ts`.

### Critical Performance Rules for Zustand
1. **Use atomic selectors**: Always write `useEditorUIStore((s) => s.activeTool)` — never subscribe to the whole store object.
2. **Zero React re-renders during 60fps playback & hover-scrubbing**:
   - Components that update at 60fps (`Playhead.tsx`, `WebGLCanvas.tsx`) MUST subscribe imperatively via `usePlaybackStore.getState().subscribeTime(fn)` or `subscribePreviewTime(fn)` and mutate DOM/WebGL directly inside refs rather than calling `usePlaybackStore((s) => s.currentTime)` in React render.
   - Hover scrubbing updates `hoverTime` (`setHoverTime`) and emits via `subscribePreviewTime` **without** mutating `currentTime`, so the blue playhead stays fixed while the canvas previews `getPreviewTime()`.
3. **Wrap continuous drags in transactions**: Always call `beginTransaction(label)` on `pointerDown`, `mutate(...)` on `pointerMove`, and `commitTransaction()` / `abortTransaction()` on `pointerUp` / `pointerCancel` / `Escape` so drag gestures collapse into a single Undo step.
4. **On-Demand Rendering & Triggering Updates While Paused**:
   - `WebGLCanvas.tsx` runs a continuous `requestAnimationFrame` loop **only** while `isPlaying` is `true` or when rendering a live procedural shader background (`comp.background.type === 'shader' && hoverTime === null`).
   - When paused on solid/image backgrounds, `WebGLCanvas.tsx` renders on demand via `scheduleRender()` whenever `comp`, `gradeOverride`, `previewResolution`, `freeOrbit`, `pan`, `ResizeObserver`, `subscribePreviewTime`, `useVideoGradeStore`, `editingDofEffectId`, or async media textures (`subscribeMediaTextureReady`) update.

---

## 4. Rendering, Lighting & Performance Rules

1. **Separate User Lights from Neutral Fallback Studio Lighting (MANDATORY)**:
   - User-editable lights live in `shot.lights` and `shot.room` inside `document-store.ts`.
   - In `src/engine/webgl/SceneGraphBuilder.ts`, compute `hasCustomLighting = (shot.room.enabled && shot.room.ambience > 0) || shot.lights.some((l) => l.visible && l.intensity > 0)`.
   - When `!hasCustomLighting`, automatically attach the hidden neutral studio fallback rig (`AmbientLight(0xffffff, 1.15)` + `HemisphereLight(0xffffff, 0xe4e4e7, 0.35)`, tagged `userData.isNeutralFallback = true`) and use unlit `MeshBasicMaterial` for flat 2D media cards, 2D text, and flat 2D shapes so their colors remain 100% accurate and never turn pitch black.
   - When `hasCustomLighting` is `true`, omit the neutral fallback rig, attach only enabled user lights/room, use `MeshStandardMaterial` on layers and on the 3D background backdrop plane (`z = -240`, `receiveShadow = true`) so lights illuminate and cast shadows onto the background.
   - The neutral fallback rig MUST NEVER appear in `shot.lights`, the timeline, or the inspector, and must never be selectable or deletable.
   - Call `RectAreaLightUniformsLib.init()` lazily before creating `THREE.RectAreaLight` (`Area` lights).
2. **Strict GPU Resource Disposal (MANDATORY)**:
   - Every `THREE.BufferGeometry`, `THREE.Material`, `THREE.Texture`, `THREE.DataTexture`, `THREE.Data3DTexture`, and `THREE.WebGLRenderTarget` created during scene builds, post-FX, or temporary overlays (such as `createDofReticleGuide`) MUST be disposed on scene rebuild (`disposeScene()`), resize (`ensureTargets()` / `ensureMips()`), or component unmount (`PostFXComposer.dispose()`, `MultiPassBlurEngine.dispose()`, `BackgroundHost.dispose()`, `renderer.dispose()`).
   - Never recreate the `THREE.WebGLRenderer` context on document edits or preview resolution changes — mount once in `WebGLCanvas.tsx` and update `setPixelRatio` / `setSize` in place.
3. **Smooth Blur & Edge Handling (MANDATORY)**:
   - Never implement Gaussian blur, Bloom, or Glow with 4–5 cardinal taps or coarse grid strides. Use `MultiPassBlurEngine` (`src/engine/postfx/blur-engine.ts`) with 13-tap separable Gaussian + 5-level Dual-Kawase pyramid for `Blur`, `Bloom`, and `Glow`, and 16–32-tap IGN-rotated Vogel-disk kernels for `Depth of field`, `Ghost`, `Glass`, and per-layer blur.
   - Always clamp or apply `sampleEdge` (`Keep edge pixels` / `Fade out` / `Mirror` / `Repeat`) and pad per-layer shadow/blur/glow quads (`LayerEffectsApplier.ts`) so no rectangular bounding-box edges appear.
4. **No Full-Resolution `getImageData()` in `requestAnimationFrame` (MANDATORY)**:
   - Never call `getImageData()` at full canvas resolution inside a `requestAnimationFrame` loop. Downscale to a small offscreen scratch canvas first (see §5).

---

## 5. Video & Color Grading Studio Rules

- **Single Downscaled Readback Shared Across All Scopes**:
  - In `src/workspaces/video/ColorScopes.tsx`, sample the post-grade WebGL viewport `<canvas>` **once** per throttled tick (~25fps, `40ms` interval) onto a single reusable offscreen scratch canvas (`144×81`, or up to `160×90` / `256×144`) and share that single `Uint8ClampedArray` pixel buffer across **Parade** (2D density waveform), **Vectorscope** (per-pixel RGB chroma scatter), and **Histogram** (smooth Luma + RGB area curves).
  - Pre-allocate `Float32Array` / `Uint32Array` density and histogram buffers outside the `requestAnimationFrame` callback to avoid per-frame GC churn.
- **Skip Readback When Scopes Are Hidden**:
  - When scopes are hidden/unmounted (or when `sourceCanvas` has `width === 0 || height === 0`), skip `drawImage()` and `getImageData()` completely and stop/pause the scope RAF loop.
- **Bidirectional Grade Sync**:
  - Entering `Video (⌥4)` from `Effects → Color grade → Wheels, curves, keys and scopes >` syncs `exposure`, `saturation`, and `look` into `useVideoGradeStore`; editing in `VideoWorkspace.tsx` syncs those primary values back into the shot's `Effects` layer `Color grade` node in `useDocumentStore`.
- **Layout Order**:
  - In `VideoWorkspace.tsx`, the center column order is: Live Graded Viewport (top) → `GradeTimeline` (middle, with colored `shot.colorToken` pills and top-right blue graded dots) → `ColorScopes` (bottom).

---

## 6. Coding Conventions & Guardrails

- **One Feature per File**: Keep each distinct engine subsystem, inspector editor, or UI primitive in its own focused file (e.g., `blur-engine.ts`, `dof-math.ts`, `gradient-map.ts`, `LayerEffectsApplier.ts`, `DepthOfFieldEditor.tsx`, `GradientMapEditor.tsx`).
- **Unified UI Controls**:
  - **Never use native `<select>` elements** — always use the reusable dark-styled `Select` component from `@/components/ui/Select`.
  - Use `ScrollArea` (`@/components/ui/ScrollArea`) for scrollable lists inside popovers/panels (its viewport includes `max-h-[inherit]` so `max-h-*` popovers scroll cleanly).
  - Use `@/*` path aliases (configured in `tsconfig.json` and `vite.config.ts`).
- **TypeScript Strictness**: `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`. Do not suppress errors with `@ts-ignore` or `any`.
- **Keep Changes Scoped**: Avoid refactoring unrelated files when fixing a targeted bug. Clean up dead/duplicate code in files you touch.
- **Required Verification Before Finishing Any Task**:
  1. `npm run typecheck` (must exit `0`)
  2. `npm run lint` (must exit `0`)
  3. `npm test` — runs all 15 stage verification suites `S00`–`S14` (must exit `0`)
  4. `npm run build` (must exit `0`)
- **Ignored Local Resources**: Reverse-engineering docs and evidence live in `resources/` (gitignored). Do not import from `resources/` in `src/`.
