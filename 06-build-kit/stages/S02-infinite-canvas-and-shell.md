# Stage S02 — Infinite Canvas, Comp Artboards, Floating Toolbar & Mode Shell

**Standalone Deliverable:** A working Figma-like Infinite Canvas (`--canvas: #1e1e1e`) where users can pan/zoom, toggle pixel/layout grids, draw & open `Comp (F)`, `Screen (⌥F)`, and `Frame (⇧F)` boards, drag layers onto comps, use the full Floating Canvas Toolbar, and switch cleanly between `Design mode` and `Animate mode`.  
**Prerequisites:** Stage `S00` (`F-003`, `F-004`, `F-007`), Stage `S01` (`F-009`, `F-011`, `F-013`).  
**Reference Docs:** `05-engines/CANVAS-AND-3D-ENGINE.md`, `03-docs/USER-FLOWS-AND-FEATURES.md`.

---

## Atomic Build Cards (`F-016`–`F-020`)

### [S02] F-016 Infinite Canvas Pan, Zoom & Pixel/Layout Grids
- **Depends on:** F-007, F-011, F-013 | **Priority:** P0 | **Files:** `src/components/canvas/InfiniteCanvas.tsx`, `src/lib/canvas-camera.ts`
- **Goal:** Build the infinite 2D workspace supporting wheel/pinch zoom (cursor-anchored), spacebar/Hand (`H`) pan, `⌘+/−`, `⇧1` fit all, `⇧2` fit selection, `⌘0` 100%, Hold `Z` zoom tool, `Pixel grid (⇧')`, `Snap to pixel grid (⇧⌘')`, and `Layout guides (⇧G, Grid 10px)`.
- **Accept:** `[ ] Cursor-anchored zoom feels smooth at 60fps` · `[ ] Right-inspector zoom pill (20 %) syncs bidirectionally`
- **Out of scope:** Three.js 3D rendering (`S03`).

### [S02] F-017 Comp (`F`), Screen (`⌥F`) & Frame (`⇧F`) Artboards + Floating Header
- **Depends on:** F-016, F-009 | **Priority:** P0 | **Files:** `src/components/canvas/ArtboardCard.tsx`, `src/components/canvas/ArtboardHeader.tsx`
- **Goal:** Render `Comp`, `Screen`, and `Frame` artboards on the infinite canvas with floating `toolbar.box.header` (`Comp 1 · 1920 × 1080`, `Open Comp 1`, `Ask the sidekick /`), plus drag-to-draw creation and drag-layer-onto-comp reparenting.
- **Accept:** `[ ] Double-click or Enter opens Comp 1 (Canvas / Comp 1); Esc returns to Canvas overview` · `[ ] Dragging a loose canvas layer onto Comp reparents it`
- **Out of scope:** Comp internal 3D scene (`S03`).

### [S02] F-018 Floating Canvas Toolbar & Split Tool Menus
- **Depends on:** F-003, F-004, F-011 | **Priority:** P0 | **Files:** `src/components/canvas/FloatingToolbar.tsx`, `src/components/canvas/ToolSplitMenu.tsx`
- **Goal:** Build the `40px` floating toolbar (`Bottom` or `Left` position) with exact `data-ui` IDs, `38×32` tool buttons, `16×24` split-menu carets, and `?` Help dropdown (`help.open`).
- **Pinpoint Spec:**
  - Inside Comp: `Pointer tools` (8: `V, K, H, ⇧F, Y, G, ⇧C, X`), `Animate (⇧A)`, `Shape tools` (8: `R, O, Polygon, L, ⇧L, Media, 3D Model, Audio ⇧I`), `Text (T)`, `Pen (P)`, `Comment (C)`, `Frame (⇧F)`, `Effects & Lights` (5: `E, Spot, Point, Area, Sun`), `Command menu`, `Design | Animate` switch.
  - On Canvas Overview: replaces Animate/Frame/Effects/Mode with `Comp, Screen & Frame` (`F, ⌥F, ⇧F`).
- **Accept:** `[ ] Active tool uses --primary fill` · `[ ] Toolbar adapts cleanly between Canvas overview, Comp Animate, and Comp Design`
- **Out of scope:** Tool canvas handlers (`S03`).

### [S02] F-019 Design Mode vs. Animate Mode Orchestrator
- **Depends on:** F-007, F-011, F-018 | **Priority:** P0 | **Files:** `src/components/canvas/ModeController.tsx`
- **Goal:** Enforce all 6 observed differences between `Design mode` (`toolbar.mode.design`) and `Animate mode` (`toolbar.mode.animate`): unmount Bottom Dock, expand canvas to `100%` height, enable ghosted off-frame layer preview, hide `Animate tool`, hide `Frame Rate` & `Animate` inspector tab & keyframe diamonds, switch Export CTA to `"Export image"`.
- **Accept:** `[ ] Toggling modes preserves selection and updates all 6 UI/viewport behaviors with 0 flicker`
- **Out of scope:** Export modal internals (`S10`).

### [S02] F-020 Rulers, Safe Zones (`9:16`) & Measurement Guides (`--measure`)
- **Depends on:** F-013, F-016 | **Priority:** P1 | **Files:** `src/components/canvas/ViewportOverlays.tsx`
- **Goal:** Render toggleable top/left pixel `Rulers`, `9:16 Safe zones` (`--safe-zone-ui`, `--safe-zone-scrim`), and smart alignment/distance measurement guides (`--measure: oklch(68% .25 5.5)`).
- **Accept:** `[ ] Safe zones activate when Comp preset is 9:16 Story/Portrait` · `[ ] Rulers track pan/zoom accurately`
- **Out of scope:** 3D gizmos (`S03`).

---

## Stage S02 Standalone Verification Gate
- [ ] User can draw a `1920×1080` Comp on the Infinite Canvas, pan/zoom smoothly, double-click into `Canvas / Comp 1`, switch `Design ↔ Animate` modes, and press `Esc` back to Canvas overview.
