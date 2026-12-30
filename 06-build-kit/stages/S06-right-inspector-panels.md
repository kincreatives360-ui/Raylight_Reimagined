# Stage S06 — Right Inspector (Per-Selection Property Panels)

**Standalone Deliverable:** Complete `256px` Right Inspector (`Design | Animate` tabs + topbar `Account`, `Share`, `Export`) with **every single selection type broken into its own dedicated, pinpoint-accurate panel** — zero missing controls, exact presets, and full undoable scrubbing.  
**Prerequisites:** Stage `S00` (`F-005`, `F-006`), Stage `S01` (`F-010`, `F-011`), Stage `S04` (`F-029`–`F-037`).  
**Reference Docs:** `05-engines/LAYERS-AND-INSPECTOR-SYSTEM.md` §3, `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md` §4.

---

## Atomic Build Cards (`F-045`–`F-052`)

### [S06] F-045 Inspector Shell, Topbar (`Account / Share / Export`) & Selection Router
- **Depends on:** F-004, F-011 | **Priority:** P0 | **Files:** `src/components/inspector/InspectorShell.tsx`, `src/components/inspector/InspectorRouter.tsx`
- **Goal:** Build the `256px` right sidebar shell with `40px` header (`topbar.user-menu.open` Account menu, `share.open`, `export.open` switching `"Export"` / `"Export image"`), `Design | Animate` tabs (hidden in Design mode & Canvas overview), and dynamic router switching across all 12 selection targets.
- **Accept:** `[ ] Selecting any entity mounts its exact inspector with 0 layout jump`
- **Out of scope:** Modal contents (`S10`).

### [S06] F-046 Comp & Canvas Overview Inspector Panel
- **Depends on:** F-005, F-006, F-045 | **Priority:** P0 | **Files:** `src/components/inspector/CompInspectorPanel.tsx`
- **Goal:** Build Comp settings: `Name` (`sidebar.project-settings.comp-name`), `Preset` (all **14 presets**: `Square 1:1, Landscape, Portrait, HD, 4K, Social card, Instagram post/portrait, Story, X post/header, YouTube thumbnail, Product Hunt gallery, App Store screenshot`), `Size W/H` + `Lock aspect ratio`, `Frame Rate` (`24, 25, 30, 50, 60 fps`, hidden in Design mode), `Lens (F 39mm)`, `Background` (`Color | Image | Shader` with 18 shader uniform controls), plus Canvas-overview extras (`Zoom 20%`, `Position X/Y`, `Layout guide: Grid 10px`, `Export`, `Bring agents to Raylight` MCP card).
- **Accept:** `[ ] Picking any of the 14 presets updates W/H; switching Background -> Shader renders that shader's exact uniforms`
- **Out of scope:** Layer panels.

### [S06] F-047 Shared Transform, 3D Tilt, Layout & Appearance Inspector Sections
- **Depends on:** F-005, F-045 | **Priority:** P0 | **Files:** `src/components/inspector/sections/{PositionSection,TiltSection,LayoutSection,AppearanceSection}.tsx`
- **Goal:** Build reusable inspector sections: `Position` (6 Alignment buttons, `X, Y, Z`, `Lock to plane`, `Rotation °`, `Rotate 90°`, `Flip H/V`, `Pivot`, `Stacking: Flat | 3D`, optional `Why is it here?`), `Tilt` (`X°, Y°, Reset, Mirror, Align to plane`), `Layout` (`W, H`, resizing modes, `Lock aspect ratio`, `Depth D` / Group `Scale %`), and `Appearance` (`Layer blend mode` 7 options, `Opacity %`, `Corner radius %`, `Individual corners`).
- **Accept:** `[ ] Every animatable field displays its sidebar.field.key diamond in Animate mode and hides it in Design mode`
- **Out of scope:** Fill/Stroke/Typography.

### [S06] F-048 Shape, Fill, Stroke, Mask & Selection Colors Sections
- **Depends on:** F-005, F-006, F-047 | **Priority:** P0 | **Files:** `src/components/inspector/sections/{FillSection,StrokeSection,MaskSection,SelectionColorsSection}.tsx`
- **Goal:** Build `Fill` (`ColorRow`, opacity, hide/remove), `Stroke` (`Enable/Disable`, color, opacity, alignment `Inside/Center/Outside`, `Width px`, `Individual strokes`, `Stroke settings` dialog `Style/Join`), `Mask` (`Rectangle/Ellipse/Edit nodes/Invert`, `Feather px`, `Opacity %`, `Grow px`), and Group `Selection colors`.
- **Accept:** `[ ] Toggling Stroke/Mask expands full controls and updates 3D actor live`
- **Out of scope:** WebGL mask shaders (`S04`).

### [S06] F-049 Typography & `Type settings` Dialog Panel
- **Depends on:** F-005, F-006, F-047 | **Priority:** P0 | **Files:** `src/components/inspector/sections/TypographySection.tsx`, `src/components/inspector/TypeSettingsDialog.tsx`
- **Goal:** Build Text `Content` textarea (`sidebar.content-text`), `Typography` (`Font` combobox, `Weight`, `Size` + unit, `Letter spacing`, `Line height`, 6 H/V align buttons, `Resize: Auto/Auto height/Fixed`, `Width resizing`), and `Type settings` dialog (`Basics` tab: Decoration, Case, Vertical trim, List style, Paragraph spacing, Truncate, Wrap style; `Details` tab: OpenType features).
- **Accept:** `[ ] Editing text or any Type settings option updates 3D TextActor live`
- **Out of scope:** Text animations (`S08`).

### [S06] F-050 Image, 8 Device Frames (`Screen settings` + `Gloss`) & Staging Sections
- **Depends on:** F-005, F-006, F-047 | **Priority:** P0 | **Files:** `src/components/inspector/sections/{ImageSection,DeviceFrameSection,StagingSection}.tsx`
- **Goal:** Build `Image` (`Swap source`, `More swap sources`), `Frame` (`Enable/Disable`, 8-model combobox `iPhone..Billboard`, `Edit/Reset frame color`, `Screen settings` popover `Stretch/Fill/Fit on a wallpaper` + `Status bar` + `Home bar`, `Gloss & reflection` dual scrubs), `Staging` (`Desk, Studio, Hand`), and `Export shot`.
- **Accept:** `[ ] Switching iPhone -> MacBook updates 3D frame live and enables Screen settings`
- **Out of scope:** 3D frame meshes (`S04`).

### [S06] F-051 3D `Room`, `Light` & `Spot` Inspector Panels
- **Depends on:** F-005, F-006, F-045 | **Priority:** P0 | **Files:** `src/components/inspector/RoomLightInspector.tsx`
- **Goal:** Build `Room` inspector (`Ambience %`, 6 HDRI Environments `Studio..Warehouse`, `Remove room`), `Light` inspector (`Position X/Y/Z`, `Angle °`, `Intensity`, `Temperature K`, `Color`, `Shadows Strength/Soft`, `Add light: Spot/Point/Area/Sun`), and `Spot` inspector (adds `Type`, `Aim at X/Y/Z`, `Cone Angle/Soft`, `Range Reach`).
- **Accept:** `[ ] Scrubbing Spot Aim at X/Y/Z aims the 3D spotlight cone live in WebGL`
- **Out of scope:** Three.js light actors (`S04`).

### [S06] F-052 `Effects` Layer Stack & `Animate` Tab Inspector Panels
- **Depends on:** F-005, F-045 | **Priority:** P0 | **Files:** `src/components/inspector/EffectsLayerInspector.tsx`, `src/components/inspector/AnimateTabInspector.tsx`
- **Goal:** Build (a) `Effects` layer inspector (`Strength %`, `Effect styles`, `Add effect` 34-effect picker, stacked rows with settings/change/visibility/remove) + per-layer `Layer effects` list (14 effects incl. `Liquid glass`); and (b) `Animate` tab (`Add animation` 10–13 items, `In` 5–7 presets, `Out` 5–6 presets, active AnimationBlock cards with `Settle/Away`, `Relative/Pinned`, `Easing` combobox + curve trigger).
- **Accept:** `[ ] Clicking any AnimationBlock in timeline focuses its exact card in the Animate tab`
- **Out of scope:** Curve dialogs (`S08`) & effect popovers (`S09`).

---

## Stage S06 Standalone Verification Gate
- [ ] Click every entity type (`Canvas`, `Comp`, `Shot/Device Image`, `Effects`, `Group`, `Rectangle`, `Image`, `Text`, `Room`, `Light`, `Spot`, `AnimationBlock`) and verify 100% of observed sections, presets, units, and undoable scrubs match `05-engines/LAYERS-AND-INSPECTOR-SYSTEM.md`.
