# Stage S13 — `Video (⌥4)` Color Grading & Live Scopes Workspace

**Standalone Deliverable:** Complete standalone DaVinci Resolve-style color grading workspace (`topbar.workspace.footage`) with `Graded` shot tree, `Bypass grade (\)` toggle, real-time **`Parade · Vectorscope · Histogram`** GPU/canvas scopes, and full `Layer | Shot` Grade Inspector (`Looks`, `Denoise`, `Light`, `Color`, `Color wheels`, `Curves`, `Mask`, `.cube` `LUT`, `Tone mapping`).  
**Prerequisites:** Stage `S00` (`F-004`, `F-005`, `F-008`), Stage `S03` (`F-021`), Stage `S09` (`F-069`).  
**Reference Docs:** `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md` §3.

---

## Atomic Build Cards (`F-094`–`F-098`)

### [S13] F-094 `Video` Workspace Shell, `Graded` Layer Tree & Shot Timeline (`Bypass grade \`)
- **Depends on:** F-004, F-008, F-021 | **Priority:** P1 | **Files:** `src/workspaces/video/VideoWorkspace.tsx`, `src/workspaces/video/GradeTimeline.tsx`
- **Goal:** Build the `Video (⌥4)` workspace: Left `Layers` tree (`footage.browser.search-toggle`) displaying `Shot 1..5` with `Graded` badges, center WebGL viewport, and bottom transport (`Play`, `Timeline zoom`, `Bypass grade (\)` `footage.transport.bypass-grade`, `footage.timeline.shot` blocks, `0.00s`).
- **Accept:** `[ ] Holding \ bypasses all color grading passes instantaneously and restores on keyup`
- **Out of scope:** Grade shader math (`F-095`–`F-097`).

### [S13] F-095 Grade Inspector — `Looks`, `Denoise`, `Light` & `Color` Controls
- **Depends on:** F-005, F-069, F-094 | **Priority:** P1 | **Files:** `src/workspaces/video/GradeInspector.tsx`, `src/engine/postfx/shaders/grading/primary-grade.glsl.ts`
- **Goal:** Build right `complementary "Grade"` inspector (`Layer | Shot` tabs, `footage.grade.actions`) with `Looks`, `Denoise`, `Light` (`Contrast midpoint`, `Exposure`, `Contrast`, animatable), and `Color` (`Temp`, `Tint`, `Saturation`, `Vibrance`, animatable) wired to real-time GLSL primary grading shader.
- **Accept:** `[ ] Adjusting Exposure/Temp/Saturation updates viewport at 60fps and marks Shot with Graded badge`
- **Out of scope:** Wheels/Curves/LUT (`F-096`).

### [S13] F-096 Grade Inspector — `Color wheels` (Lift/Gamma/Gain) & `Curves` (RGB/Luma)
- **Depends on:** F-095 | **Priority:** P1 | **Files:** `src/workspaces/video/ColorWheelsControl.tsx`, `src/workspaces/video/ToneCurvesControl.tsx`
- **Goal:** Implement interactive 3-way `Color wheels` (Lift, Gamma, Gain chromatic offset + luminance rings) and spline `Curves` (Master Luma, Red, Green, Blue -> 256×1 RGB LUT texture).
- **Accept:** `[ ] Dragging Lift/Gamma/Gain wheels shifts shadows/midtones/highlights accurately in WebGL`
- **Out of scope:** LUT & Tone Mapping (`F-097`).

### [S13] F-097 Grade Inspector — `Mask`, `.cube` 3D `LUT` Loader & `Finish (Tone mapping)`
- **Depends on:** F-095 | **Priority:** P1 | **Files:** `src/workspaces/video/LutAndFinishSection.tsx`, `src/engine/postfx/lut-parser.ts`
- **Goal:** Implement secondary grade `Mask`, `.cube` 3D LUT file parser (`Data3DTexture` tetrahedral/trilinear sampling in WebGL2), and `Finish` (`Tone mapping`: ACES/Filmic/AgX/Linear + `Add to the finish`).
- **Accept:** `[ ] Uploading a standard 33×33×33 .cube LUT applies accurate 3D color transform in WebGL2`
- **Out of scope:** Scopes (`F-098`).

### [S13] F-098 Real-Time Color Scopes (`Parade`, `Vectorscope`, `Histogram`)
- **Depends on:** F-021, F-094 | **Priority:** P1 | **Files:** `src/workspaces/video/ColorScopes.tsx`, `src/engine/video/scope-analyzer.ts`
- **Goal:** Build resizable bottom `Scopes` panel (`Resize scopes`) sampling downscaled WebGL viewport pixels to render live **RGB Parade**, **Vectorscope** (with skin-tone line & R/Y/G/C/B/M targets), and **Histogram** at 30–60fps.
- **Accept:** `[ ] Holding \ (Bypass grade) visibly shifts all 3 scopes live with <4ms frame overhead`
- **Out of scope:** External hardware scopes.

---

## Stage S13 Standalone Verification Gate
- [ ] Switch to `Video (⌥4)`, grade `Shot 1` with Exposure + Color Wheels + `.cube` LUT + Tone Mapping, observe real-time changes in `Parade · Vectorscope · Histogram`, and verify `Bypass grade (\)` toggles cleanly.
