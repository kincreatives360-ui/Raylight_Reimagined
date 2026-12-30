# Stage S03 — Three.js 3D WebGL Engine, Camera, Gizmos & 18 Procedural Shaders

**Standalone Deliverable:** A 60fps Three.js WebGL2 viewport (`WebGLCanvas`) + deterministic headless `OffscreenRenderHost` supporting `Lens (F 39mm)` perspective camera, `Full/Half/Quarter` preview resolution, 3D transforms/tilt/pivot/`Flat|3D` stacking/`Lock to plane`, interactive on-canvas 3D gizmos (`V, G, K, Y, ⇧F, ⇧C`), and all **18 procedural WebGL background shaders**.  
**Prerequisites:** Stage `S01` (`F-009`, `F-012`, `F-013`), Stage `S02` (`F-018`).  
**Reference Docs:** `05-engines/CANVAS-AND-3D-ENGINE.md`, `05-engines/EFFECTS-AND-SHADERS-CATALOG.md` §3.

---

## Atomic Build Cards (`F-021`–`F-028`)

### [S03] F-021 Three.js `WebGLCanvas` & Headless `OffscreenRenderHost`
- **Depends on:** F-009, F-012, F-013 | **Priority:** P0 | **Files:** `src/engine/webgl/WebGLCanvas.tsx`, `src/engine/webgl/OffscreenRenderHost.ts`, `src/engine/webgl/SceneGraphBuilder.ts`
- **Goal:** Build the interactive Three.js WebGL2 `<canvas>` host and headless `OffscreenRenderHost` sharing one pure `renderFrame(doc, compId, timeSec, target)` entry point.
- **Pinpoint Spec:** Imperative subscription to `playback-store` (0 React re-renders per frame); HalfFloat HDR render target support; clean GPU resource disposal on unmount; `webglcontextlost` recovery hook.
- **Accept:** `[ ] Renders 60fps with 0 memory leaks across 100 mount/unmount cycles` · `[ ] OffscreenRenderHost.capturePNG(t) matches live viewport`
- **Out of scope:** Post-FX composer (`S09`).

### [S03] F-022 `PerspectiveCamera` Lens (`F mm`) & Dynamic Preview Resolution
- **Depends on:** F-021 | **Priority:** P0 | **Files:** `src/engine/webgl/CameraController.ts`
- **Goal:** Map `Comp.lensMm` (default `39mm`) to vertical FOV (`2 * atan(24 / (2 * lensMm))`) and scale framebuffer resolution by `Full (1.0)`, `Half (0.5)`, or `Quarter (0.25)` independently of CSS size.
- **Accept:** `[ ] Scrubbing F 39mm smoothly changes perspective foreshortening` · `[ ] Quarter mode reduces internal pixel count by 16×`
- **Out of scope:** Animated camera track (`S07`).

### [S03] F-023 3D Transform, Tilt, Pivot, `Flat | 3D` Stacking & Plane Locking (`⌥P`)
- **Depends on:** F-021, F-022 | **Priority:** P0 | **Files:** `src/engine/webgl/TransformEngine.ts`
- **Goal:** Compute world matrices for `X, Y, Z`, `Rotation (°)`, `Pivot`, `Tilt X/Y (°)` (`Reset`, `Mirror`, `Align to plane`), `Flip H/V`, `Stacking: 3D` (Z-buffer depth test) vs `Flat` (strict layer-order painter's sort), and `Lock to plane` / `Move onto one plane (⌥P)`.
- **Accept:** `[ ] Flat mode obeys tree order even when Z differs` · `[ ] 3D mode occludes naturally on Z intersection`
- **Out of scope:** Interactive drag handles (`F-024`).

### [S03] F-024 On-Canvas 3D Gizmos (`Select V`, `Move G`, `Scale K`, `Tilt Y`, `Orbit ⇧F`, `Cut ⇧C`)
- **Depends on:** F-011, F-023 | **Priority:** P0 | **Files:** `src/engine/webgl/GizmoController.ts`, `src/components/canvas/SelectionOverlay.tsx`
- **Goal:** Implement raycast-based 3D manipulation: `V` drags along the layer's tilted plane, `G` drags in screen space, `K` scales proportionally, `Y` tilts X/Y interactively, `⇧F` orbits viewport camera, `⇧C` cuts layers. Wrap every drag in one `F-010` transaction.
- **Accept:** `[ ] Dragging a layer tilted (-38°, 20°) with V moves strictly along its tilted plane` · `[ ] Pressing Esc mid-drag reverts cleanly`
- **Out of scope:** Pen tool vector nodes.

### [S03] F-025 Comp Background Host (`Color | Image | Shader`) & Shader Uniform Framework
- **Depends on:** F-021 | **Priority:** P0 | **Files:** `src/engine/shaders/backgrounds/BackgroundHost.ts`, `src/engine/shaders/backgrounds/types.ts`
- **Goal:** Render a fullscreen background pass behind the 3D scene supporting solid `Color` (`#000102`), `Image`, and time-driven `Shader` (`uTime = t * Speed`) with shared `Palette` (4–5 swatches + Add), `Look` presets, and `Angle (°)` uniforms.
- **Accept:** `[ ] Switching Color/Image/Shader updates instantaneously without rebuilding 3D scene meshes`
- **Out of scope:** Individual shader GLSL files (`F-026`–`F-028`).

### [S03] F-026 Background Shaders Pack 1 — Organic & Flowing (6 Shaders)
- **Depends on:** F-025 | **Priority:** P1 | **Files:** `src/engine/shaders/backgrounds/{silk,mesh-gradient,warp,grain-gradient,watercolor,flow-light}.glsl.ts`
- **Goal:** Implement GLSL fragment shaders with exact defaults from `05-engines/EFFECTS-AND-SHADERS-CATALOG.md`: `Silk`, `Mesh Gradient`, `Warp`, `Grain Gradient`, `Watercolor`, and `Flow Light` (10 Looks: `Violet..Dawn`).
- **Accept:** `[ ] All 6 shaders compile with 0 WebGL warnings and respond to every documented uniform`
- **Out of scope:** Other 12 shaders.

### [S03] F-027 Background Shaders Pack 2 — Optical & Light (6 Shaders)
- **Depends on:** F-025 | **Priority:** P1 | **Files:** `src/engine/shaders/backgrounds/{undertones,prism,halo,veil,acrylic,geode}.glsl.ts`
- **Goal:** Implement GLSL shaders: `Undertones`, `Prism`, `Halo`, `Veil` (4 Looks: `Dusk/Ember/Jade/Silver`), `Acrylic` (5 Looks: `Ember..Umber`, `Scale 25%`), and `Geode`.
- **Accept:** `[ ] All 6 shaders compile cleanly and animate smoothly at 60fps`
- **Out of scope:** Graphic/grid shaders (`F-028`).

### [S03] F-028 Background Shaders Pack 3 — Geometric & Halftone (6 Shaders)
- **Depends on:** F-025 | **Priority:** P1 | **Files:** `src/engine/shaders/backgrounds/{mosaic,shift,line-screen,dot-matrix,voxels,stipple}.glsl.ts`
- **Goal:** Implement GLSL shaders: `Mosaic`, `Shift`, `Line Screen`, `Dot Matrix`, `Voxels`, and `Stipple` (3 Looks: `Blush/Moss/Citrus`).
- **Accept:** `[ ] All 18 background shaders pass automated WebGL2 compile & render smoke tests`
- **Out of scope:** Post-FX adjustment shaders (`S09`).

---

## Stage S03 Standalone Verification Gate
- [ ] A test Comp renders a tilted 3D plane at `F 39mm` over any of the 18 animated background shaders, responds to `V/G/K/Y/⇧F` gizmos, and captures identical frames from `OffscreenRenderHost`.
