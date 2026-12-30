# Stage S01 — Document Schema, Undo/Redo History & Core Stores

**Standalone Deliverable:** Complete, unit-tested client state architecture: normalized `ProjectDocument` schema with coercion/migration, grouped Immer-patch Undo/Redo + Version Snapshots, Selection/Tool/Mode store, drift-free Playback Clock (`J/K/L`), WebGL health store, auxiliary UI stores, and IndexedDB/API autosave.  
**Prerequisites:** Stage `S00` (`F-001`).  
**Reference Docs:** `03-docs/DATA-MODEL-AND-API-CONTRACT.md`, `03-docs/ARCHITECTURE.md`, `05-engines/TIMELINE-AND-ANIMATION-ENGINE.md`.

---

## Atomic Build Cards (`F-009`–`F-015`)

### [S01] F-009 `ProjectDocument` Schema, Coercion & Migration Engine
- **Depends on:** F-001 | **Priority:** P0 | **Files:** `src/model/project-document.ts`, `src/model/coerce.ts`, `src/model/migrations.ts`, `src/model/factories.ts`
- **Goal:** Define canonical TypeScript types (`ProjectDocument → Comp/Screen/Frame → Shot → Layer → AnimationBlock → EffectNode → Light → Room → Camera → Comment`) plus `coerceProjectDocument()` and versioned migrations.
- **Pinpoint Spec:** Match `03-docs/DATA-MODEL-AND-API-CONTRACT.md` §1. Include default factories: `createEmptyProject()`, `createDefaultComp()` (`1920×1080`, `30fps`, `Lens 39mm`, `#000102`), `createShot()`, `createLayer(type)`.
- **Accept:** `[ ] Unit tests pass for round-trip JSON, missing-field coercion, and schema v1->v2 migration`
- **Out of scope:** Persistence I/O (`F-015`).

### [S01] F-010 Undo/Redo Command History & Transaction Engine
- **Depends on:** F-009 | **Priority:** P0 | **Files:** `src/stores/document-store.ts`, `src/lib/history.ts`
- **Goal:** Implement Zustand + Immer-patch Undo/Redo (`⌘Z` / `⌘⇧Z`) with grouped drag/scrub transactions (`beginTransaction / commitTransaction / abortTransaction`) and named Version History snapshots (`⌘⌥S`).
- **Accept:** `[ ] 60 pointermove scrub updates collapse into 1 undo entry` · `[ ] abortTransaction() rolls back with 0 history pollution`
- **Out of scope:** Remote sync.

### [S01] F-011 Selection, Active Tool & Canvas Mode Store
- **Depends on:** F-009 | **Priority:** P0 | **Files:** `src/stores/editor-ui-store.ts`
- **Goal:** Track `activeWorkspace` (`canvas|generate|audio|footage`), `activeCompId`, `activeShotId`, `selectedLayerIds[]`, `selectedBlockIds[]`, `activeTool`, `canvasMode` (`design|animate`), `bottomPanel` (`timeline|node-view`), `sidebarTab` (`file|assets|agent|insert`), and `rightPanelMode` (`inspector|version-history|comments`).
- **Pinpoint Spec:** `escapeSelection()` cleanly unwinds `AnimationBlock -> Layer -> Shot -> Comp -> Canvas`.
- **Accept:** `[ ] Multi-select (⌘ Click), range-select (⇧ Click), and Esc unwind pass unit tests`
- **Out of scope:** DOM keyboard bindings (`S10`).

### [S01] F-012 Playback Transport & Drift-Free Clock Store
- **Depends on:** F-009 | **Priority:** P0 | **Files:** `src/stores/playback-store.ts`
- **Goal:** Build a `requestAnimationFrame` clock supporting `Play/Pause`, `J/K/L` shuttle (`-8x..-1x, 0, 1x..8x`), `K+J/L` frame step, `loop`, `currentTime`, and `formatTime(t, 'seconds'|'frames', fps)`.
- **Pinpoint Spec:** Provide imperative `subscribeTime(fn)` so WebGL and Playhead update at 60fps without triggering React tree re-renders.
- **Accept:** `[ ] Frame-accurate math at 24/25/30/50/60fps` · `[ ] Repeated L presses step 1x -> 2x -> 4x -> 8x`
- **Out of scope:** Web Audio BPM clock (`S12`).

### [S01] F-013 WebGL Availability & Renderer Preferences Store
- **Depends on:** F-009 | **Priority:** P0 | **Files:** `src/stores/webgl-store.ts`
- **Goal:** Manage `webglAvailable`, `contextLost`, `rendererEngine` (`current|new-engine`), `previewResolution` (`full|half|quarter`), `toolbarPosition` (`bottom|left`), `showRulers`, `showPixelGrid`, `snapToPixelGrid`, `showLayoutGuides`, `showSafeZones`.
- **Accept:** `[ ] Preferences persist to localStorage and restore on boot`
- **Out of scope:** Three.js canvas (`S03`).

### [S01] F-014 Eyedropper, Media View, Projects View & Editor Settings Stores
- **Depends on:** F-009 | **Priority:** P0 | **Files:** `src/stores/auxiliary-stores.ts`
- **Goal:** Implement stores for `eyedropper-store` (`I`), `media-library-view-store` (search/usage/grid/list/tileSize/sort), `projects-view-store` (type/owner/starred/sort/view), `editor-settings-store` (`timeFormat`, `blockLabels`, `blockCurves`, `followPlayhead`, `fieldLabels`, `jumpToLayer`, `irisFrequency`), and `share-publish-store`.
- **Accept:** `[ ] All persisted preferences survive reload`
- **Out of scope:** UI dialogs.

### [S01] F-015 Persistence Adapter (IndexedDB + REST/WS Sync + Autosave)
- **Depends on:** F-009, F-010 | **Priority:** P1 | **Files:** `src/services/storage-idb.ts`, `src/services/api-client.ts`, `src/services/autosave.ts`
- **Goal:** Persist projects locally in IndexedDB with debounced 1.5s autosave snapshots (feeding Version History) and pluggable REST/WS adapter matching `api.raylight.app` endpoints.
- **Accept:** `[ ] Edits auto-save to IndexedDB and reload identically offline` · `[ ] Autosave creates version snapshot entries`
- **Out of scope:** Supabase Auth UI.

---

## Stage S01 Standalone Verification Gate
- [ ] `npm test` runs full unit suite for `ProjectDocument` coercion, Immer Undo/Redo transactions, `Esc` selection unwind, J/K/L clock math, and IndexedDB round-trip persistence with 100% pass rate.
