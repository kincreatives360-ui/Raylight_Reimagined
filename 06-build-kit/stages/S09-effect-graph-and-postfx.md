# Stage S09 — Node-Based Effect Graph (`@xyflow/react`) & All 34 Post-FX Shaders

**Standalone Deliverable:** Complete bottom-dock `Node view` (`@xyflow/react` with Raylight's exact `--xy-*` dark tokens), `Stack Input → Effect Nodes (with Where: Everywhere mask sockets) → Stack Output`, canonical auto-sort HDR FBO composer, searchable 34-effect picker + schema-driven settings popovers, and **all 34 GLSL post-processing shaders** split into 5 focused, testable shader cards.  
**Prerequisites:** Stage `S00` (`F-002`, `F-005`, `F-006`), Stage `S03` (`F-021`), Stage `S07` (`F-053`).  
**Reference Docs:** `05-engines/EFFECT-GRAPH-AND-EXPORT-ENGINES.md` §1, `05-engines/EFFECTS-AND-SHADERS-CATALOG.md` §1.

---

## Atomic Build Cards (`F-067`–`F-075`)

### [S09] F-067 `@xyflow/react` Effect Graph Canvas & Toolbar (`Fit`, `Add effects layer`)
- **Depends on:** F-002, F-007, F-053 | **Priority:** P0 | **Files:** `src/components/effect-graph/EffectGraphCanvas.tsx`
- **Goal:** Mount React Flow inside `<div data-effect-graph>` / `.effect-graph-canvas` styled with exact `--xy-*` tokens (`#141414` bg, `#555` dots, `#1e1e1e` nodes, `#3e3e3e` Bezier edges) + top-right `Add effects layer` (`effect-graph.add-effects-layer`) and `Fit the graph` (`effect-graph.fit`).
- **Accept:** `[ ] Switching Timeline <-> Node view preserves pan/zoom and syncs live with Inspector`
- **Out of scope:** Custom node renderers (`F-068`).

### [S09] F-068 Custom Nodes (`StackInput`, `EffectNode` + `Where` Mask Socket, `StackOutput`)
- **Depends on:** F-067 | **Priority:** P0 | **Files:** `src/components/effect-graph/nodes/{StackInputNode,EffectNode,StackOutputNode}.tsx`
- **Goal:** Build `effect-graph.stack-input-node` (`Below · N layers + background`), `effect-graph.effect-node` (title, visibility eye `effect-graph.effect-node.visibility`, `effect-graph.socket.source` `Where: Everywhere` dropdown), and `effect-graph.stack-output-node` (`Effects · 100 %` + `+ Add effect`).
- **Accept:** `[ ] Toggling eye or changing Where mask updates WebGL output and Inspector simultaneously`
- **Out of scope:** FBO shader execution (`F-069`).

### [S09] F-069 Canonical Auto-Sort HDR FBO Post-FX Composer & Mask Router
- **Depends on:** F-021, F-068 | **Priority:** P0 | **Files:** `src/engine/postfx/PostFXComposer.ts`, `src/engine/postfx/canonical-order.ts`
- **Goal:** Implement ping-pong HalfFloat HDR `WebGLRenderTarget` pipeline with Raylight's canonical effect auto-sort order (e.g., `Motion blur` between `Bloom` and `Vignette`), per-effect `Mix (%)`, master `Effects Strength (%)`, and `Where` layer-matte alpha mask sampling.
- **Accept:** `[ ] Mix: 0% cleanly bypasses pass; canonical order matches observed Shot 1 insertion positions`
- **Out of scope:** Individual shader fragments.

### [S09] F-070 34-Effect Searchable Picker & Schema-Driven Settings Popover
- **Depends on:** F-005, F-006, F-069 | **Priority:** P0 | **Files:** `src/components/inspector/EffectPicker.tsx`, `src/components/inspector/EffectSettingsPopover.tsx`, `src/engine/postfx/effect-schemas.ts`
- **Goal:** Build the searchable 34-effect picker (`Search effects` + `Suggestions`) and schema-driven settings popover rendering exact parameters, defaults, units, animatable diamonds, and mask buttons from `05-engines/EFFECTS-AND-SHADERS-CATALOG.md`.
- **Accept:** `[ ] Every one of the 34 effects opens its exact documented parameter popover with valid defaults`
- **Out of scope:** GLSL shader code.

### [S09] F-071 Optical Shaders — Core (`Depth of field`, `Bloom`, `Motion blur`, `Vignette`)
- **Depends on:** F-069 | **Priority:** P0 | **Files:** `src/engine/postfx/shaders/optical/{dof,bloom,motion-blur,vignette}.glsl.ts`
- **Goal:** Implement depth-buffer `Depth of field` (`Focus on: A point`, `Aperture f/0.7`, `Bokeh: Spherical`, `X/Y/Depth D` + `Snap to <Layer>`), `Bloom` (`Classic`/`Deep`, `Intensity`, `Threshold`), `Motion blur` (`Shutter 180°`, `Samples 16`), and `Vignette` (`Intensity 83%`).
- **Accept:** `[ ] Shot 1 DOF + Bloom + Vignette stack renders smoothly at 60fps in HDR`
- **Out of scope:** Other shaders.

### [S09] F-072 Optical Shaders — Lens & Edges (`Color split`, `Edge fade`, `Lens distortion`, `Fisheye`, `Glow`, `Blur`, `Streak blur`)
- **Depends on:** F-069 | **Priority:** P0 | **Files:** `src/engine/postfx/shaders/optical/{color-split,edge-fade,lens-distortion,fisheye,glow,blur,streak-blur}.glsl.ts`
- **Goal:** Implement `Color split` (`Lens/Split`, `Amount`, `Softness`), `Edge fade` (`Color`, 4 `Insets`), `Lens distortion` (`Pinch/Barrel`, `Strength 90°`), `Fisheye` (`45%`), `Glow` (`Threshold 60%`, `Radius 40px`, `Intensity 1×`), `Blur` (`Radius 12px` + `Amount source`), and `Streak blur` (`Length 24px`, `Direction 0°`, `Flow source`).
- **Accept:** `[ ] All 7 shaders compile cleanly and respond to animatable uniforms`
- **Out of scope:** Color grading shaders.

### [S09] F-073 Color Shaders — Advanced (`Color grade`, `Levels`, `Gradient map`, `Tint`, `Fill`, `Channels`)
- **Depends on:** F-069 | **Priority:** P0 | **Files:** `src/engine/postfx/shaders/color/{color-grade,levels,gradient-map,tint,fill,channels}.glsl.ts`, `src/components/inspector/GradientStopsEditor.tsx`
- **Goal:** Implement `Color grade` (`Exposure, Saturation, Look` + deep-link button to Video Grade), `Levels` (`Black/White/Midtones`), `Gradient map` (5 presets `Sunwash..Moss`, 8-stop editor + `Flip/Shift/Spread` -> 256×1 LUT), `Tint` (`Darks/Lights/Amount`), `Fill`, and `Channels` (RGBA swizzle).
- **Accept:** `[ ] Gradient map 8-stop editor updates live LUT texture with 0 frame drops`
- **Out of scope:** Basic color adjustments (`F-074`).

### [S09] F-074 Color Shaders — Adjustments (`Brightness`, `Contrast`, `Grayscale`, `Hue rotate`, `Invert`, `Saturate`, `Sepia`)
- **Depends on:** F-069 | **Priority:** P1 | **Files:** `src/engine/postfx/shaders/color/adjustments.glsl.ts`
- **Goal:** Implement all 7 standard color adjustment passes with exact defaults (`Brightness 125%`, `Contrast 125%`, `Grayscale 100%`, `Hue rotate 90°`, `Invert 100%`, `Saturate 200%`, `Sepia 100%`).
- **Accept:** `[ ] All 7 passes compile cleanly and respect Mix % & mask sockets`
- **Out of scope:** Stylize/distort shaders.

### [S09] F-075 Stylize & Distort Shaders (10 Effects: `Film grain` through `Gradient wipe`)
- **Depends on:** F-069 | **Priority:** P1 | **Files:** `src/engine/postfx/shaders/stylize/{film-grain,atmosphere,glitch,ghost,stop-motion,displace,glass,transform,rgb-split,gradient-wipe}.glsl.ts`
- **Goal:** Implement `Film grain` (`Tungsten 500`, `35%`, `Size 1.75`), `Atmosphere` (`Fog/Mist/Haze` depth-fog + `Depth Show`), `Glitch` (`50%`, `Speed 1`), `Ghost` (frame trail `Opacity 8%, Offset 6, Blur 3`), `Stop motion` (`On 3s 10fps`), `Displace` (`40px`, `Noise` map), `Glass` (`Bend 30px`, `Softness 6px`, `Shine 0.35×`), `Transform` (`X/Y/Scale/Rot`), `RGB split` (`6px`), and `Gradient wipe` (`Completion`, `Softness`, `Bright first`, `Order`).
- **Accept:** `[ ] Automated WebGL2 test compiles and renders all 34 post-FX shaders with 0 errors`
- **Out of scope:** Per-layer `Liquid glass` (`S04`).

---

## Stage S09 Standalone Verification Gate
- [ ] Replicate Shot 1's exact 6-node chain (`Color grade → Depth of field → Bloom → Vignette → Color split → Edge fade`) in both Right Inspector and Node View, toggle masks/visibility, and verify all 34 effects pass automated compile tests.
