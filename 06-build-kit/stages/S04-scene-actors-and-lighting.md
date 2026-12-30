# Stage S04 — 3D Scene Actors, 8 Device Frames, Room/Lights & Per-Layer Effects

**Standalone Deliverable:** Every visual actor inside a Raylight 3D Comp renders accurately in Three.js: extruded Shapes, `opentype.js` 3D Text, Image/Video media, all **8 3D Device Frames** (`iPhone`–`Billboard`) with Gloss/Reflection, **3 Staging presets**, **Room (6 HDRIs) + 4 Light types**, 3D Models, Stroke/Mask/7 Blend Modes, and **14 per-layer effects** including real-time refractive **`Liquid glass`**.  
**Prerequisites:** Stage `S03` (`F-021`, `F-023`).  
**Reference Docs:** `05-engines/CANVAS-AND-3D-ENGINE.md`, `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md`, `05-engines/EFFECTS-AND-SHADERS-CATALOG.md` §2.

---

## Atomic Build Cards (`F-029`–`F-037`)

### [S04] F-029 Shape Actors (`Rectangle`, `Ellipse`, `Polygon`, `Line`, `Arrow` + `Depth D`)
- **Depends on:** F-023 | **Priority:** P0 | **Files:** `src/engine/actors/ShapeActor.ts`, `src/engine/actors/shape-geometry.ts`
- **Goal:** Generate 2D/3D Three.js geometry for all 5 shape primitives with per-corner radius (`Individual corners`), Fill (color + opacity), and true 3D bevel/extrusion when `Depth D > 0`.
- **Accept:** `[ ] Rounded rectangle (radius 100%) with Depth D = 20 renders as a smooth 3D lit cylinder/pill`
- **Out of scope:** Stroke/Mask/Liquid Glass (`F-036`, `F-037`).

### [S04] F-030 Text Actor + `opentype.js` 3D Extrusion + Full Typography Engine
- **Depends on:** F-023 | **Priority:** P0 | **Files:** `src/engine/actors/TextActor.ts`, `src/engine/text/FontGlyphLoader.ts`, `src/engine/text/TextLayoutEngine.ts`
- **Goal:** Render crisp SDF/vector/3D-extruded (`Depth D`) text via `opentype.js` + `BufferGeometryUtils`, supporting Font, Weight, Size, Tracking, Leading, H/V Align, `Resize (Auto | Auto height | Fixed)`, `Case`, `Decoration (Underline/Strike)`, `List style`, `Vertical trim`, `Paragraph spacing`, `Truncate`, `Wrap style (Auto/Pretty/Balance)`, and OpenType features.
- **Accept:** `[ ] "Made in Raylight" in Poppins Medium 86.4, line-height 1.3, center/middle matches reference layout`
- **Out of scope:** Text animations (`S08`).

### [S04] F-031 Image & Video Media Actors + Crop / Swap / Expand
- **Depends on:** F-023 | **Priority:** P0 | **Files:** `src/engine/actors/MediaActor.ts`, `src/engine/media/VideoTexturePool.ts`
- **Goal:** Render high-DPI image and frame-accurate video textures (`video-sources`, `video-audio-buffer`) with corner radius, UV crop rect, `Swap source`, and floating media action bar (`Crop`, `Expand`, `Boost resolution`).
- **Accept:** `[ ] Seeking timeline to any frame updates video texture accurately without flicker`
- **Out of scope:** Device frames (`F-032`).

### [S04] F-032 8 3D Device Frames + `Screen settings` + `Gloss & reflection`
- **Depends on:** F-031 | **Priority:** P0 | **Files:** `src/engine/actors/DeviceFrameActor.ts`, `src/engine/assets/devices/index.ts`
- **Goal:** Build all **8 3D Device Frames** (`iPhone`, `Galaxy`, `iPad`, `MacBook`, `Display`, `Browser`, `Subway lightbox`, `Billboard`) with customizable body color (`--device-*` PBR metallic/glass materials), `Screen settings` (`Stretch to the screen`, `Fill the screen`, `Fit on a wallpaper`, `Status bar` overlay, `Home bar` overlay), and `Gloss & reflection` (`50%`, `100%`).
- **Accept:** `[ ] iPhone frame reflects live Spot light speculars and toggles Status/Home bar cleanly`
- **Out of scope:** Staging (`F-033`).

### [S04] F-033 3D Staging Presets (`Desk`, `Studio`, `Hand`)
- **Depends on:** F-023 | **Priority:** P1 | **Files:** `src/engine/actors/StagingActor.ts`
- **Goal:** Implement toggleable 3D staging setups (`Desk`, `Studio`, `Hand`) with shadow-receiving floor/backdrop meshes aligned to the shot plane.
- **Accept:** `[ ] Adding Studio staging catches soft shadows cast by active Spot lights`
- **Out of scope:** HDRI Room (`F-034`).

### [S04] F-034 3D `Room` (6 HDRIs) & 4 Light Types (`Spot`, `Point`, `Area`, `Sun`)
- **Depends on:** F-021, F-023 | **Priority:** P0 | **Files:** `src/engine/lighting/RoomEnvironment.ts`, `src/engine/lighting/LightActor.ts`
- **Goal:** Implement PMREM `Room` lighting (`Ambience %`, 6 HDRIs: `Studio, Softbox, Strip light, Daylight, Night city, Warehouse`) and 4 lights (`Spot` with `Aim at X/Y/Z`, `Cone Angle °/Soft %`, `Range Reach`; `Point`; `Area`; `Sun`) with `Intensity`, Kelvin `Temperature (6500 K)`, `Color`, and `Shadows (Strength %, Soft %)`.
- **Accept:** `[ ] Spot light (Intensity 4.9, 6500K, Angle 30°, Soft 60%, Shadows 70%/50%) illuminates tilted iPhone cleanly`
- **Out of scope:** Light timeline lanes (`S07`).

### [S04] F-035 3D Model Importer (`GLTF / GLB / OBJ`)
- **Depends on:** F-023 | **Priority:** P1 | **Files:** `src/engine/actors/ModelActor.ts`
- **Goal:** Load `.glb`, `.gltf`, and `.obj` 3D meshes (`model-formats`) with normalized bounding box, centered pivot, and full shadow casting/receiving.
- **Accept:** `[ ] Imported .glb responds to 3D transform, tilt, Room HDRI, and Spot shadows`
- **Out of scope:** Skeletal rig editor.

### [S04] F-036 `Stroke`, `Mask` (`Rect/Ellipse/Nodes/Invert`) & 7 Blend Modes
- **Depends on:** F-029, F-030, F-031 | **Priority:** P0 | **Files:** `src/engine/webgl/StrokeRenderer.ts`, `src/engine/webgl/MaskRenderer.ts`, `src/engine/webgl/BlendModes.ts`
- **Goal:** Implement `Stroke` (`Inside/Center/Outside`, width, color, opacity, `Individual strokes`, `Style`, `Join`), `Mask` (`Rectangle`, `Ellipse`, `Edit mask nodes`, `Invert`, `Feather px`, `Opacity %`, `Grow px`), and all **7 Blend Modes** (`Normal, Darken, Multiply, Lighten, Screen, Add, Difference`).
- **Accept:** `[ ] Inverted feathered ellipse mask cleanly clips shapes, text, and images`
- **Out of scope:** Adjustment layer masks (`S09`).

### [S04] F-037 14 Per-Layer Effects (incl. `Liquid glass`) & `Effect styles`
- **Depends on:** F-021, F-029 | **Priority:** P0 | **Files:** `src/engine/shaders/layer-effects/LiquidGlass.ts`, `src/engine/shaders/layer-effects/index.ts`, `src/components/inspector/EffectStylesDialog.tsx`
- **Goal:** Implement **`Liquid glass`** (`Frost 27, Refract 50%, Disperse 40%, Shine 100%` — real-time screen-space chromatic refraction of underlying layers) plus `Shadow, Glow, Bloom, Backdrop blur, Backdrop filters, Layer blur, Warp, Fabric, Screen, Agent glow, Filters, Spectrum, Trails`, and reusable `Effect styles` dialog.
- **Accept:** `[ ] Transparent Rectangle with Liquid glass refracts tilted iPhone UI underneath at 60fps`
- **Out of scope:** 34 adjustment-layer effects (`S09`).

---

## Stage S04 Standalone Verification Gate
- [ ] Reconstruct a test scene matching Raylight's `Shot 1` (tilted `iPhone` frame + `Liquid glass` rounded rectangle + `Spot` light + `Room` Studio HDRI + `Made in Raylight` text) and verify real-time 60fps rendering.
