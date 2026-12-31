# Raylight Studio — Consolidated Deep Audit Fix List

Consolidated from all three `/ponytail` deep audit runs (48 findings total: **25 Must Fix**, **16 Should Fix**, **7 Nice to Have**).
No source code was modified during any audit pass.

> **Assumed load:** Single user per browser tab editing multi-shot projects with uploaded images, videos, audio clips, and 3D models over long sessions. Projects and media persist locally in IndexedDB; video/GIF exports run client-side via WebCodecs or `MediaRecorder`.

---

## Summary Table

| Priority | Count | IDs | Focus |
| :--- | :---: | :---: | :--- |
| **Must Fix** | 25 | #1–#20, #42–#46 | Broken playback/hotkeys, duplicate IDs, data loss, silent UI/preset/spring/curve bugs, WebGPU/WebCodecs/shader corruption, misaligned vector/scope math |
| **Should Fix** | 16 | #21–#34, #47–#48 | Storage/memory leaks, 60fps React re-renders, undo/listener bugs, blur/color/UI state glitches, touch/a11y wheel drag, shortcut collisions |
| **Nice to Have** | 7 | #35–#41 | Deduplication, per-frame GC reductions, missing block value editors, minor MediaRecorder/audio edge cases |

**Estimated lean savings:** ~65+ lines removable (plus trimming any unimplemented Video Grade controls chosen in #18), **0 new dependencies required**.

---

## Must Fix (25)

### Audio, Transport & Shot Lifecycle

#### 1. Spacebar toggles playback twice (appears dead) in Audio and Video workspaces
- **Source:** Run 1 (#1)
- **Files:**
  - [TransportBar.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/TransportBar.tsx#L59)
  - [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L125)
  - [VideoWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/VideoWorkspace.tsx#L85)
- **Problem:** When `Audio (⌥3)` or `Video (⌥4)` opens as a full-screen overlay, `TransportBar` stays mounted underneath and keeps its `window` `keydown` listener active. Pressing `Space` invokes `togglePlay()` twice in the same tick, flipping playback on and immediately back off.
- **Solution:**
  1. Gate `TransportBar`'s shortcut listener on `useEditorUIStore.getState().activeWorkspace === 'canvas'` (or pass `isActive` prop from `TimelineDock`).
  2. Ignore `e.repeat` and `target?.isContentEditable` in all three listeners, or consolidate `Space` into `useEditorHotkeys.ts`.
- **Impact if skipped:** Pressing `Space` to play/pause fails in both Audio and Video workspaces.

#### 2. Splitting or duplicating a shot leaves duplicate IDs inside both shots
- **Source:** Run 1 (#2)
- **Files:** [timeline-ops.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/timeline/timeline-ops.ts#L19-L49)
- **Problem:** `splitShotAtTime` and `duplicateShot` call `structuredClone(target)` and only replace the top-level `shot.id`. Every cloned layer, child layer, light, effect, animation block, and camera move keeps the exact same `id` as the original shot. Selecting highlights both shots together, and `removeLayerById` deletes from Shot 1 first.
- **Solution:**
  Add a small local `reIdShotContents(shot: ShotNode)` helper in `timeline-ops.ts` (reusing `createId` from `@/model/factories` and mirroring `cloneWithFreshIds` in `layer-tree-ops.ts` — ideally extract/reuse `cloneLayerWithFreshIds` from `layer-tree-ops.ts`):
  - Re-ID every layer and nested `children` recursively (`createId('layer')`), plus `layerEffects` (`createId('lfx')`), `adjustmentEffects` (`createId('afx')`), and `animations` (`createId('anim')`).
  - Re-ID `shot.lights` (`createId('light')`).
  - Re-ID `shot.camera.moves` (`createId('cam')`) and `shot.camera.animations`.
  - Update any `maskSource` / internal references inside the cloned shot if they pointed to a remapped layer ID.
- **Impact if skipped:** Editing, selecting, or deleting anything in a split or duplicated shot corrupts the original shot.

#### 3. Audio clips at `0.00s` (and right after loop wrap) are silently skipped
- **Source:** Run 1 (#3)
- **Files:** [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L90-L112)
- **Problem:** The playback scheduler checks `if (prevT === null || t < prevT) return;` before inspecting clips. On the opening tick (`prevT === null`) and on every loop wrap (`t < prevT`), it returns early without triggering clips positioned at `0.00s`.
- **Solution:**
  - When `isPlaying` flips `true`, initialize `lastTimeRef.current = usePlaybackStore.getState().currentTime` and trigger clips matching `clip.startSec === lastTimeRef.current` (for `t === 0` or seeking onto a clip start).
  - On subsequent ticks where `t < prevT` (loop wrap), treat the check window as `[0, t)` so clips at `0.00s` fire on every loop.
- **Impact if skipped:** Sound effects or music aligned to the start of a project never play.

#### 4. Removing a DAW effect leaves it permanently stuck ON in Web Audio
- **Source:** Run 1 (#4)
- **Files:** [daw-store.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/stores/daw-store.ts#L278-L279)
- **Problem:** `removeEffect(effectId)` filters the node out of `state.effects` without notifying `dawAudioEngine`. Deleting an active `Reverb`, `EQ`, `Compressor`, or `+12 dB Gain` node leaves that Web Audio DSP node permanently processing audio until a new effect of the same type is added and turned off.
- **Solution:**
  Extract a small `syncEffectTypeToEngine(effects, type)` helper inside `daw-store.ts` (shared by `toggleEffect`, `updateEffectParams`, and `removeEffect`):
  - Find the remaining enabled effect of `type`; if found, push its params.
  - Otherwise call `setEqParams(1200, 0, false)` / `setCompressorParams(-18, 4, false)` / `setReverbMix(0, false)` / `setInsertGainDb(0, false)`.
- **Impact if skipped:** Users cannot cleanly undo an audio effect they added and deleted.

#### 5. Slicing an audio clip restarts the second half from `0:00`, and DAW tracks are never saved
- **Source:** Run 1 (#5)
- **Files:**
  - [daw-store.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/stores/daw-store.ts#L12-L16)
  - [daw-store.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/stores/daw-store.ts#L199-L215)
  - [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L104)
- **Problem:**
  1. `DawAudioClip` has no `offsetSec` field, so `sliceClipAtTime` creates a right-hand clip that replays the audio file from `0.00s` instead of continuing from the cut point.
  2. `useDawStore` lives solely in memory: refreshing wipes every track/clip, and switching projects leaks tracks from the previous project into the new one.
- **Solution:**
  1. Add `offsetSec?: number` to `DawAudioClip`.
  2. In `sliceClipAtTime`, set `offsetSec: (clip.offsetSec ?? 0) + leftDur` on `rightClip`.
  3. Pass `clip.offsetSec ?? 0` into `dawAudioEngine.playBuffer(clip.url, trackGain, clip.offsetSec ?? 0, clip.durationSec)` and `src.start(clip.startTime, clip.offsetSec ?? 0, clip.durationSec)` in `video-exporter.ts`'s `renderOfflineAudioMix`.
  4. Persist DAW tracks/effects keyed by `projectId` inside `ProjectDocument` (optional field in schema + migration default) or an IndexedDB `daw` key synced via `autosave.ts`, and hydrate/reset when `projectId` changes.
- **Impact if skipped:** Sliced audio replays the wrong part of the file, and all audio arrangements vanish on reload.

#### 6. Duplicating a shot does not update timeline `duration`
- **Source:** Run 1 (#10)
- **Files:**
  - [LayersTree.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/sidebar/LayersTree.tsx#L224-L228)
  - [ShotBlock.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/ShotBlock.tsx#L212-L218)
- **Problem:** Context-menu `Duplicate` on a shot calls `duplicateShot(comp, shot.id)` (which ripples start times) but never updates `usePlaybackStore.getState().setDuration(...)` with the new total length.
- **Solution:** Return or compute total duration from `rippleShotStartTimes(comp)` inside the mutation, then call `usePlaybackStore.getState().setDuration(Math.max(1, total))` immediately after `mutate(...)`. Also verify deleting a shot updates `duration` the same way.
- **Impact if skipped:** Duplicated shots extend past the timeline end and cannot be scrubbed or played.

---

### WebGPU, WebGL2 & Export Pipeline

#### 7. "New engine" (WebGPU/TSL) wipes out the background whenever any Post-FX or Color Grade is active
- **Source:** Run 1 (#6)
- **Files:** [WebGPUEngineHost.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/webgpu/WebGPUEngineHost.ts#L177-L189)
- **Problem:** When `needsPostFX` is `true`, `renderFrame()` invokes `this.postFX.render(...)` and skips `this.bgHost.render(...)` completely. Enabling even a subtle Bloom or Color Grade makes the solid, image, or procedural shader background disappear.
- **Solution:**
  - Either attach the active TSL background node directly to `scene.backgroundNode` (or render `this.bgHost` into a render target / background pass consumed by `this.postFX.render(...)`) so both scene and background pass through Post-FX together.
  - Also log a one-time console warning (or toast) when a shot has Room PMREM IBL enabled under `WebGPUEngineHost`, since `buildShotScene(comp, timeSec, assets)` is called without a `WebGLRenderer`.
- **Impact if skipped:** Turning on any effect or grade breaks backgrounds under `New engine`.

#### 8. WebCodecs export declares an audio track before checking codec support, and throws inside async callbacks
- **Source:** Run 1 (#7)
- **Files:** [video-exporter.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L125-L129), [L195-L227](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L195-L227), [L294-L299](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L294-L299)
- **Problem:**
  1. `exportWithWebCodecs` configures `Muxer` with an `audio` track (`A_OPUS` / `aac`) **before** checking `AudioEncoder.isConfigSupported(...)`. On browsers lacking AAC encoding (common on Linux/Firefox), it writes a corrupt empty audio track.
  2. Throwing inside `VideoEncoder`'s `error` callback triggers an unhandled exception instead of rejecting the export promise cleanly, leaking the encoder session.
  3. `AudioEncoder`'s `error: () => {}` silently swallows audio encoding failures.
- **Solution:**
  1. Probe `AudioEncoder.isConfigSupported(audioConfig)` **before** creating `new Muxer(...)`; only add the `audio` track config if `support.supported` is `true`.
  2. Store any `error` event from `VideoEncoder` / `AudioEncoder` in a local `let encoderError: Error | null = null`, check it inside the encode loop and after `flush()`, and reject cleanly.
  3. Close `videoEncoder` and `audioEncoder` inside `try { ... } finally { ... }` guards (checking `encoder.state !== 'closed'`).
- **Impact if skipped:** Exported MP4s with audio can fail playback in QuickTime/iOS and leak GPU encoder sessions on error.

#### 9. Combining `Layer blur` / `Mask` with `Warp` or `Fabric` shrinks the quad and warps the blur
- **Source:** Run 2 (#3)
- **Files:** [LayerEffectsApplier.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L320-L330), [L569-L591](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L569-L591)
- **Problem:** Surface shader effects expand `primaryMesh.geometry` to `(quadW, quadH)` and set `uQuadSize = (quadW, quadH)`. Immediately afterward, `applyVertexDeformation` disposes that geometry and replaces it with `new PlaneGeometry(w, h, 24, 24)`, shrinking it back down while `uQuadSize` stays enlarged.
- **Solution:** Track `let activeQuadW = w; let activeQuadH = h;` when surface FX padding is applied, and pass `(activeQuadW, activeQuadH)` into `applyVertexDeformation(...)` so the subdivided 24×24 grid preserves the padded bounds. (Compute deformation using `uContentSize` / `(w, h)` so falloff math remains anchored to the layer edges.)
- **Impact if skipped:** Blurred or feathered-mask layers with `Warp`/`Fabric` clip at hard rectangular edges and render at the wrong scale.

#### 10. Polygon layers turn into rectangles, ignore fill opacity, and drop `Backdrop blur` under surface effects
- **Source:** Run 2 (#10)
- **Files:** [LayerEffectsApplier.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L138-L145), [L547](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L547), [L576-L581](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L576-L581)
- **Problem:**
  1. `uOpacity` checks only `layer.type === 'rectangle' || layer.type === 'ellipse'`, ignoring `layer.fill.enabled` and `layer.fill.opacity` on `polygon` layers.
  2. `sampleLayerAt` only implements `sdRoundedBox` and ellipse SDFs, turning polygons into opaque rectangles when any surface effect or mask is active.
  3. `Backdrop blur` sits inside `else if (backdropBlurFx ...)`, so it is silently skipped whenever `Layer blur`, `Filters`, `Color grade`, `Screen`, `Spectrum`, or `Mask` is also enabled.
- **Solution:**
  1. Check `layer.type === 'rectangle' || layer.type === 'ellipse' || layer.type === 'polygon'` for fill enable/opacity.
  2. Add a regular N-gon SDF (`uPolygonSides`) inside `sampleLayerAt` for `polygon` layers (or keep polygon vertex alpha/mask).
  3. Apply `Backdrop blur` opacity/roughness or frosted glass tint independently rather than in an `else if` branch.
- **Impact if skipped:** Adding a mask or filter to a polygon turns it into a square, and `Backdrop blur` disappears when combined with `Filters` or `Mask`.

---

### Layer Tree, Canvas Drawing & Importers

#### 11. `ungroupLayerInShot` silently fails on nested groups
- **Source:** Run 1 (#8)
- **Files:** [layer-tree-ops.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/lib/layer-tree-ops.ts#L79-L85)
- **Problem:** Only searches `shot.layers.findIndex(...)` at the top level. A group nested inside another group cannot be ungrouped via `⇧⌘G`, context menu, or Split tool (`X`).
- **Solution:** Write a small recursive helper `ungroupInList(list: LayerNode[], groupId: string): boolean` that checks `list` and recurses into each item's `children`.
- **Impact if skipped:** Nested groups are permanently stuck grouped.

#### 12. `importFigmaFrame` shifts every layer up-left by half its size and drops nested `FRAME` children
- **Source:** Run 1 (#9)
- **Files:** [figma-importer.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/importers/figma-importer.ts#L29-L54)
- **Problem:** Figma coordinates specify top-left corners, while Raylight centers layers. Subtracting `comp.width / 2` without adding `nodeWidth / 2` shifts every layer left and up by half its size. Also, nested `FRAME` nodes fall through to plain rectangles and lose their `children`.
- **Solution:**
  - Set `t.transform.x = (node.x ?? 0) + w / 2 - comp.width / 2` and `t.transform.y = (node.y ?? 0) + h / 2 - comp.height / 2` for both text and shape nodes.
  - Treat `(node.type === 'GROUP' || node.type === 'FRAME') && node.children` as group containers and recurse into `children`.
- **Impact if skipped:** Every imported Figma layout lands misaligned and missing nested frames.

#### 13. Shape/Pen drawing is misaligned on every non-16:9 comp (9:16, 1:1, 4:5)
- **Source:** Run 2 (#6)
- **Files:** [VectorDrawingOverlay.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/VectorDrawingOverlay.tsx#L45-L52), [L128-L131](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/VectorDrawingOverlay.tsx#L128-L131), [L204-L212](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/VectorDrawingOverlay.tsx#L204-L212)
- **Problem:** The SVG hardcodes `viewBox="0 0 1000 562"` (16:9) while `toCompCoords` divides pointer coordinates by the full `svg` bounding rect instead of the fitted comp frame. On vertical/square comps or full-bleed viewports with matte margins, drawn shapes and vector edit handles do not line up with the cursor or rendered 3D layer.
- **Solution:**
  - Set `viewBox={`0 0 ${comp.width} ${comp.height}`}` and derive SVG coordinates directly from `(x + comp.width / 2, y + comp.height / 2)`.
  - Compute the fitted inner comp rect using `computeCompMatteRect(rect.width, rect.height, comp.width, comp.height, 12)` (already in `CameraController.ts`) when mapping pointer `clientX/clientY` to comp coordinates.
- **Impact if skipped:** Drawing shapes or dragging vector vertices on vertical/square comps lands in the wrong place.

---

### Animation & Easing Inspector

#### 14. All `Wiggle` controls (`Target`, `Amt`, `Hz`) do nothing
- **Source:** Run 2 (#1)
- **Files:**
  - [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L585-L614)
  - [procedural.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/procedural.ts#L27-L35)
- **Problem:** The UI writes `values.amount`, `values.hz`, and `values.target`. `applyProceduralBlock` reads `values.amplitude`, `values.frequency`, and `values.seed`, and always shakes `transform.x`/`transform.y` at hardcoded `18px / 3Hz`.
- **Solution:**
  - Align `procedural.ts` to read `amount` (fallback `amplitude` -> `21`), `hz` (fallback `frequency` -> `2`), and `seed` (derived from `block.id` hash if missing).
  - Switch on `String(v.target ?? 'Position')`:
    - `'Position'`: shake `transform.x` / `transform.y`
    - `'Rotation'`: shake `transform.rotation`
    - `'Scale'`: shake `transform.scale`
    - `'Opacity'`: shake `opacity` (clamped `0..100`)
    - `<Effect> mix`: modulate matching `adjustmentEffects[i].mix` (clamped `0..100`).
- **Impact if skipped:** Dragging `Amt`, `Hz`, or changing `Target` (including on Effects layers) has zero visible effect.

#### 15. Picking `Custom bezier` or `Custom spring` from the Easing dropdown silently turns into Linear
- **Source:** Run 2 (#2)
- **Files:**
  - [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L354-L360)
  - [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L745-L755)
  - [easing.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/easing.ts#L115-L123)
- **Problem:** Selecting `'Custom bezier'` or `'Custom spring'` stores `{ kind: 'preset', name: 'Custom bezier' }` / `'Custom spring'`. Neither key exists in `PRESET_BEZIERS` or `PRESET_SPRINGS`, so `evaluateEasing` falls through to `return t` (flat linear).
- **Solution:** Write a small helper `selectEasingByName(name: EasingPresetName): EasingConfig`:
  - `'Custom bezier'` → `{ kind: 'bezier', x1: 0.33, y1: 1, x2: 0.68, y2: 1, cut: 1 }`
  - `'Custom spring'` → `{ kind: 'spring-physics', ...DEFAULT_PHYSICS_SPRING }`
  - Otherwise → `{ kind: 'preset', name }`
  Call it in both `renderPresetSection` and the block easing selector in `AnimateTabInspector.tsx`.
- **Impact if skipped:** Selecting either custom easing option produces plain linear motion.

#### 16. Dragging Bezier handles in `EasingValuesDialog` offsets handles ~21% below the cursor
- **Source:** Run 2 (#4)
- **Files:** [EasingValuesDialog.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/EasingValuesDialog.tsx#L165-L174), [L183-L185](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/EasingValuesDialog.tsx#L183-L185)
- **Problem:** The curve maps `y = 1.0` to `gy = 56` and `y = 0.0` to `gy = 176` (span `120` in the `200×200` viewBox). `onGraphMove` maps vertical pointer coordinates using `top = 24` and `height = rect.height - 48` (span `152`), causing dragged handles to drift below the mouse.
- **Solution:** Convert pointer coordinates into `200×200` viewBox space first:
  ```ts
  const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 200;
  const svgY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 200;
  const nx = (svgX - 16) / 168;
  const ny = (176 - svgY) / 120;
  ```
- **Impact if skipped:** Dragging Bezier control handles never tracks the cursor accurately.

#### 17. Clicking `Where` (`Start | End | Both`) in Physics spring mode wipes out all physics settings
- **Source:** Run 2 (#5)
- **Files:** [EasingValuesDialog.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/EasingValuesDialog.tsx#L547-L559)
- **Problem:** All three `Where` buttons unconditionally execute `onChangeEasing({ ...simple, where })`. Clicking one while in `Physics` mode silently converts the easing to `spring-simple`, erasing `stiffness`, `damping`, `mass`, and `velocity`.
- **Solution:** Support `where` only on `spring-simple` (hiding or disabling the `Where` row when `easing.kind === 'spring-physics'`), **or** add optional `where?: 'start' | 'end' | 'both'` to `spring-physics` and preserve the active variant (`easing.kind === 'spring-physics' ? { ...physics, where } : { ...simple, where }`).
- **Impact if skipped:** Adjusting `Where` destroys custom physics spring settings.

---

### Video Color Grading & Scopes

#### 18. Most `Mask`, `Denoise`, `Adjustments`, `Camera`, and `Film` controls in Video Grade are UI-only
- **Source:** Run 2 (#8)
- **Files:**
  - [LutAndFinishSection.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/LutAndFinishSection.tsx#L80-L465)
  - [GradeInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L98-L107), [L157-L196](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L157-L196), [L255-L352](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L255-L352)
- **Problem:** Zero engine code reads `maskColorEnabled`, `maskShapes`, `maskShrinkGrow`, `denoiseLuma`, `denoiseColor`, `denoiseKeepDetail`, `denoiseAcrossFrames`, `adjustments`, or `cameraColorSpace`. Under `Film`, only `halation > 0` and `amount > 0` are checked as booleans — `stock`, `print`, `red`/`green`/`blue`, `density`, `exposure`, and `bleach` are never applied.
- **Solution:**
  - **Recommended path:** Wire the highest-value real grading controls into `primary-grade.glsl.ts` + `PostFXComposer.ts` (`filmConfig` print timing RGB/density/exposure/bleach + basic `denoise` bilateral blur + `maskColorEnabled` HSL keyer), and **hide or remove** controls with no shader backend (`maskSpecks`, `maskHoles`, `denoiseAcrossFrames`, `adjustments` stack, or mark them explicitly as coming soon) so no visible slider lies to the user.
- **Impact if skipped:** Dozens of visible color-grading sliders and dropdowns appear frozen or broken.

#### 19. Switching `Looks` back to `None` leaves the old look's adjustments baked in
- **Source:** Run 2 (#7)
- **Files:** [GradeInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L218), [L238](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L238)
- **Problem:** Picking a look applies `patch({ look, ...(LOOK_PRESETS[look] ?? {}) })`, overwriting `exposure`, `contrast`, `temp`, `tint`, and `saturation`. Picking `None` only patches `{ look: 'None' }`, leaving the previous look's numbers permanently active.
- **Solution:** Reset the look-controlled primary sliders when selecting `None`:
  ```ts
  patch({ look: 'None', exposure: 0, contrast: 100, temp: 0, tint: 0, saturation: 100 })
  ```
- **Impact if skipped:** Users cannot clear a look preset without resetting five sliders manually.

#### 20. Vectorscope stretches into an oval and plots target boxes at wrong BT.709 coordinates
- **Source:** Run 2 (#9)
- **Files:** [ColorScopes.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ColorScopes.tsx#L20-L27), [L439-L443](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ColorScopes.tsx#L439-L443)
- **Problem:**
  1. Hardcoded canvas backing resolutions (`340×180`, `220×180`, `220×180`) with `className="h-full w-full"` stretch the circular vectorscope into an oval whenever the panel resizes and render blurry on HiDPI displays.
  2. `VECTORSCOPE_TARGETS` has inaccurate BT.709 75% coordinates (e.g., `R` at `(-0.115, 0.385)` instead of `(-0.086, 0.375)`, `B` at `(0.385, -0.055)` instead of `(0.375, -0.034)`, `G` at `(-0.255, -0.325)` instead of `(-0.289, -0.341)`).
- **Solution:**
  1. Compute exact 75% BT.709 `(Cb, Cr)` targets using the same BT.709 matrix already used in the scatter loop (`cb = -0.1146*r - 0.3854*g + 0.5*b`, `cr = 0.5*r - 0.4542*g - 0.0458*b` for 0.75-amplitude primaries/secondaries) so dots land dead-center inside every target box.
  2. Size all three scope canvases via `ResizeObserver` × `Math.min(window.devicePixelRatio || 1, 2)`, and keep the Vectorscope plot square (`aspect-square` or computing `rad` in CSS-aspect-corrected pixels).
- **Impact if skipped:** Colorists see stretched circles and inaccurate saturation targets.

---

## Should Fix (16)

#### 21. Deleting a project leaks uploaded blobs in IndexedDB forever & `revokeHydratedAssetUrls` is unused
- **Source:** Run 1 (#11)
- **Files:** [storage-idb.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/services/storage-idb.ts#L58-L63), [L151-L165](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/services/storage-idb.ts#L151-L165)
- **Problem:** `deleteProjectFromIDB` deletes project records and snapshots, leaving uploaded blobs orphaned in `ASSETS_STORE`. `revokeHydratedAssetUrls()` is exported but never called anywhere in `src/`.
- **Solution:** Before deleting a project, collect its `document.assets` IDs and delete any IDs not referenced by other projects in `PROJECTS_STORE` from `ASSETS_STORE`. Call `revokeHydratedAssetUrls()` inside `EditorRoute`'s `[projectId]` cleanup effect.
- **Impact if skipped:** Browser disk storage and blob memory grow permanently as users upload and delete projects.

#### 22. `saveSnapshotToIDB` loads 50+ full project documents into RAM just to prune old ones
- **Source:** Run 1 (#12)
- **Files:** [storage-idb.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/services/storage-idb.ts#L176-L187)
- **Problem:** `idx.getAll(projectId)` deserializes every full snapshot document in IndexedDB just to read `id` and `createdAt` for pruning beyond `MAX_SNAPSHOTS_PER_PROJECT = 50`.
- **Solution:** Add a compound index `['projectId', 'createdAt']` (DB v3) or iterate with `idx.openCursor(projectId)` collecting only `{ key, createdAt }`, deleting entries beyond index 49 without cloning full documents. (Avoid storing unused blobs inline in snapshots.)
- **Impact if skipped:** Saving snapshots causes memory spikes on large projects.

#### 23. 8 React components still subscribe to 60fps `currentTime`
- **Source:** Run 1 (#13)
- **Files:**
  - [CameraHandlesOverlay.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/CameraHandlesOverlay.tsx#L44)
  - [LightHandlesOverlay.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/LightHandlesOverlay.tsx#L33)
  - [SelectionOverlay.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/SelectionOverlay.tsx#L114)
  - [EffectGraphCanvas.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/effect-graph/EffectGraphCanvas.tsx#L36)
  - [DepthOfFieldEditor.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/DepthOfFieldEditor.tsx#L35)
  - [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L66)
  - [DawPlaylist.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/DawPlaylist.tsx#L38)
  - [FloatingMonitor.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/FloatingMonitor.tsx#L23)
- **Problem:** Calling `usePlaybackStore((s) => s.currentTime)` triggers full React re-renders 60 times a second during playback, violating `AGENTS.md` §3.
- **Solution:**
  - For overlays/inspector/node graph (`CameraHandlesOverlay`, `LightHandlesOverlay`, `SelectionOverlay`, `EffectGraphCanvas`, `DepthOfFieldEditor`): select only the active `shotId` (e.g., `usePlaybackStore((s) => findActiveShot(comp, s.currentTime)?.id ?? null)`), so React re-renders only on shot boundaries.
  - For `AudioWorkspace`, `DawPlaylist`, and `FloatingMonitor`: convert playhead lines and timecode readouts to imperative refs updated via `subscribeTime()`.
- **Impact if skipped:** Playback stutters on heavy scenes, especially with overlays or Audio DAW open.

#### 24. `usePlaybackStore.tick()` has no `dt` cap and a negative-modulo wrap bug
- **Source:** Run 1 (#14)
- **Files:** [playback-store.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/stores/playback-store.ts#L76-L96)
- **Problem:** Returning from a background tab passes a huge `dt` spike that jumps to the end and stops playback. Also, when reverse-looping (`playbackRate < 0`, `loop = true`) and `next === -duration`, `duration + (next % duration)` returns `duration` instead of `0`.
- **Solution:**
  ```ts
  const dt = lastFrameMs === 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
  // wrap both directions safely:
  next = ((next % state.duration) + state.duration) % state.duration;
  ```
- **Impact if skipped:** Tab switching stops playback abruptly and reverse-looping can stall at the end frame.

#### 25. `escapeSelection` never closes `vectorEditLayerId` or `editingDofEffectId`
- **Source:** Run 1 (#15)
- **Files:** [editor-ui-store.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/stores/editor-ui-store.ts#L261-L277)
- **Problem:** The `Escape` unwind hierarchy clears tools, blocks, layers, shot, free orbit, group focus, and comp — but skips `vectorEditLayerId` and `editingDofEffectId`.
- **Solution:** At the top of `escapeSelection()` (after `activeTool !== 'select'`), add:
  ```ts
  if (state.vectorEditLayerId) return { vectorEditLayerId: null };
  if (state.editingDofEffectId) return { editingDofEffectId: null };
  ```
- **Impact if skipped:** Pressing `Esc` leaves vector vertex editing or DoF reticle mode stuck on screen.

#### 26. `SoundsRoute` leaks a second `AudioContext` and `DawAudioEngine` never frees decoded buffers
- **Source:** Run 1 (#16)
- **Files:**
  - [SoundsRoute.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/routes/SoundsRoute.tsx#L15-L20)
  - [DawAudioEngine.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/audio/DawAudioEngine.ts#L52)
- **Problem:** `SoundsRoute` creates `new DawAudioEngine()` instead of reusing the singleton `dawAudioEngine` and never closes its `AudioContext` on unmount. `decodedBuffers` grows indefinitely across sessions/projects.
- **Solution:** Import and reuse `dawAudioEngine` in `SoundsRoute`. Add `clearBuffers()` (called on project switch alongside `disposeMediaTexturePool()`).
- **Impact if skipped:** Repeated visits to `/sounds` hit browser `AudioContext` limits and leak decoded PCM memory.

#### 27. `DawAudioEngine.playBuffer` refuses to mute to `0`, and `getPeakLevel` allocates every tick
- **Source:** Run 1 (#17)
- **Files:** [DawAudioEngine.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/audio/DawAudioEngine.ts#L204), [L256](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/audio/DawAudioEngine.ts#L256)
- **Problem:** `Math.max(0.001, gainLinear)` plays muted/`-60 dB` clips quietly instead of silently, and `new Uint8Array(this.analyser.frequencyBinCount)` is allocated on every meter poll.
- **Solution:** If `gainLinear <= 0`, return `false` immediately without spawning a buffer source (or clamp min to `0`). Cache `private meterBuf: Uint8Array | null = null` on the class and reuse it inside `getPeakLevel()`.
- **Impact if skipped:** `-60 dB` tracks leak faint audio and peak metering creates steady GC churn.

#### 28. Toolbar shortcut labels collide (`⇧F` for `Orbit` & `Frame`, `L` for `Line` & shuttle forward)
- **Source:** Run 1 (#18)
- **Files:**
  - [FloatingToolbar.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/FloatingToolbar.tsx#L90), [L112](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/FloatingToolbar.tsx#L112), [L152](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/FloatingToolbar.tsx#L152)
  - [TransportBar.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/TransportBar.tsx#L67)
- **Problem:** Both `Orbit` and `Frame` advertise `⇧F` (only `orbit` is bound). `Line` advertises `L`, while `TransportBar` maps `L` to shuttle forward.
- **Solution:** Align tooltip shortcut strings with actual non-conflicting bindings (e.g., `Frame` uses `F` in-comp or `⇧R`, and remove/reassign `L` from `Line` or gate `J/K/L` shuttle away from drawing shortcuts).
- **Impact if skipped:** Advertised toolbar shortcuts trigger the wrong action.

#### 29. `VectorDrawingOverlay` re-attaches a `window` `keydown` listener on every mouse move & skips undo transactions
- **Source:** Run 2 (#11)
- **Files:** [VectorDrawingOverlay.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/VectorDrawingOverlay.tsx#L101-L121), [L140-L156](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/canvas/VectorDrawingOverlay.tsx#L140-L156)
- **Problem:**
  1. `useEffect` omits its dependency array, re-subscribing to `window` `keydown` on every render (every pointer move while drawing).
  2. Dragging a vector vertex calls `mutate(...)` directly without `beginTransaction` / `commitTransaction` / `abortTransaction`, flooding history with 60+ undo entries per drag.
  3. Vertex drag and shape drag miss `onPointerCancel` and `releasePointerCapture`.
- **Solution:** Add a ref/dependency array to the `keydown` `useEffect`, wrap vertex dragging in `beginTransaction` / `commitTransaction` / `abortTransaction` (with `onPointerUp`, `onPointerCancel`, and `releasePointerCapture`).
- **Impact if skipped:** Pen drawing thrashes event listeners and one vertex drag pollutes the undo stack.

#### 30. `SEPARABLE_GAUSSIAN_FRAG` weights sum to `1.002`, brightening images across multi-pass blur
- **Source:** Run 2 (#12)
- **Files:** [blur-engine.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/postfx/blur-engine.ts#L43-L59)
- **Problem:** `0.14676 + 2 * (0.22653 + 0.13049 + 0.05279 + 0.01483 + 0.00298) = 1.002`. Across 3 H+V passes (`1.002^6`), brightness creeps up ~1.2%.
- **Solution:** Change center weight from `0.14676` to `0.14476` (or return `acc / 1.002`) so weights sum to exactly `1.0`.
- **Impact if skipped:** Large Gaussian blurs subtly lift image exposure.

#### 31. `KAWASE_DOWN_FRAG` ignores `Fade out` edge mode
- **Source:** Run 2 (#13)
- **Files:** [blur-engine.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/postfx/blur-engine.ts#L65-L95), [L350-L358](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/postfx/blur-engine.ts#L350-L358)
- **Problem:** `KAWASE_DOWN_FRAG` always clamps UVs (`clamp(..., 0.0005, 0.9995)`) regardless of `edgeMode`. Setting `Blur` edge handling to `Fade out` still smears clamped edge pixels at radii above `12px`.
- **Solution:** Include `${GLSL_EDGE_SAMPLER}` and a `uEdgeMode` uniform in `downMat`, replacing direct `texture2D(tDiffuse, clamp(...))` calls with `sampleEdge(tDiffuse, ..., uEdgeMode)`. Pass `edgeMode` in `renderGaussianBlur` (keep `0` for `renderBloomOrGlow`).
- **Impact if skipped:** `Fade out` edge mode stops working at medium/large blur radii.

#### 32. `LayerEffectsApplier` builds `new THREE.Color('#...')` without `normalizeBgHex`
- **Source:** Run 2 (#14)
- **Files:** [LayerEffectsApplier.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L303), [L546](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L546), [L611](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/shaders/layer-effects/LayerEffectsApplier.ts#L611)
- **Problem:** Uses raw `` `#${hex.replace(/^#/, '')}` `` instead of the shared `normalizeBgHex` helper in `src/engine/shaders/backgrounds/types.ts`. Empty or partial hex strings emit Three.js warnings.
- **Solution:** Import `normalizeBgHex` from `@/engine/shaders/backgrounds/types` and replace all three raw conversions.
- **Impact if skipped:** Clearing a layer shadow/glow/fill hex input logs invalid color warnings.

#### 33. `GradeInspector` `Actions` menu can turn grade off but never back on
- **Source:** Run 2 (#15)
- **Files:** [GradeInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/GradeInspector.tsx#L138-L145)
- **Problem:** Unconditionally calls `setBypassGrade(true)` with static label `Turn grade off`.
- **Solution:** Subscribe to `bypassGrade` and toggle `setBypassGrade(!bypassGrade)` with dynamic label `bypassGrade ? 'Turn grade on' : 'Turn grade off'`.
- **Impact if skipped:** Users must use the `\` hotkey or toolbar toggle to re-enable grading.

#### 34. `EasingValuesDialog` saved curves vanish on close
- **Source:** Run 2 (#16)
- **Files:** [EasingValuesDialog.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/timeline/EasingValuesDialog.tsx#L109)
- **Problem:** `savedCurves` is stored in component-local `useState([])` and resets every time the dialog unmounts.
- **Solution:** Hydrate and persist `savedCurves` under a `localStorage` key (e.g., `raylight:saved-easings`) wrapped in `try/catch` JSON parsing.
- **Impact if skipped:** `+ Save` feels broken once the dialog closes.

---

## Nice to Have (7)

#### 35. `exportWithWebCodecs` duplicates the 45-line frame-encode loop for WebM and MP4
- **Source:** Run 1 (#19)
- **Files:** [video-exporter.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L236-L267) vs [L308-L339](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L308-L339)
- **Problem:** Both muxer branches duplicate the exact same `VideoEncoder` setup, render loop, queue backpressure wait, and progress reporting.
- **Solution:** Extract a single `encodeVideoFrames(...)` helper shared by both branches (do this alongside #8 so encoder error handling is fixed once).

#### 36. `evaluateLayerAtTime` runs `structuredClone(layer)` every frame for every layer
- **Source:** Run 1 (#20)
- **Files:** [evaluator.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/evaluator.ts#L16)
- **Problem:** Deep-clones even completely static layers with no entrance, exit, or animation blocks on every frame.
- **Solution:** Fast-path return `layer` (or `{ ...layer, visible: false }` if outside clip window) when `!layer.entrance && !layer.exit && layer.animations.length === 0 && !layer.children?.length`.

#### 37. `AnimateTabInspector` offers `Follow path`, `Mask sweep`, `Morph into`, and `Text style` with zero value inputs
- **Source:** Run 2 (#17)
- **Files:** [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L64-L83), [L487-L668](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L487-L668)
- **Problem:** Those four block types only display Direction/Mode/Easing with no editable fields for their parameters (`radiusX`/`radiusY`, `targetCornerRadius`, etc.).
- **Solution:** Add compact `NumberField` pairs matching the existing `size` and `wiggle` branches.

#### 38. `AnimateTabInspector` container `onClick` clears multi-block selection when editing an input
- **Source:** Run 2 (#18)
- **Files:** [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L443)
- **Problem:** Clicking any `NumberField`, `Select`, `Input`, or `ColorRow` inside a block card bubbles to the outer card `onClick={() => selectBlock(block.id)}`, collapsing multi-selection.
- **Solution:** Move `onClick={() => selectBlock(block.id)}` onto the block header button instead of the outer card div.

#### 39. `MediaRecorder` fallback leaks capture stream tracks on stop/error
- **Source:** Run 1 (smaller note)
- **Files:** [video-exporter.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/export/video-exporter.ts#L349-L396)
- **Problem:** Calls `canvas.captureStream(0)` and conditionally opens a second `canvas.captureStream(opts.fps)` without stopping tracks on the first stream, and never calls `track.stop()` when `MediaRecorder` stops or errors.
- **Solution:** Only call the fallback `captureStream(opts.fps)` after stopping the first stream's tracks, and stop all `captureStream.getTracks()` in a `finally` block.

#### 40. `AudioWorkspace` async `decodeAudioUrl` can start playing after the user pauses
- **Source:** Run 1 (smaller note)
- **Files:** [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L103-L112)
- **Problem:** When a clip isn't decoded yet, `.then((buf) => ...)` calls `dawAudioEngine.playBuffer(...)` or `auditionSfx(...)` unconditionally — even if playback has already stopped before the fetch/decode resolves.
- **Solution:** Guard the `.then` callback with `if (!usePlaybackStore.getState().isPlaying) return;`.

#### 41. DAW audio tracks don't play when playback is triggered outside the Audio workspace
- **Source:** Run 1 (smaller note)
- **Files:** [AudioWorkspace.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/audio/AudioWorkspace.tsx#L76-L116)
- **Problem:** The clip-playback scheduler lives inside `AudioWorkspace.tsx`, which is only mounted while `Audio (⌥3)` is active. Playing the project in `Canvas (⌥1)` or `Video (⌥4)` plays silent video.
- **Solution:** Extract the scheduler into a lightweight headless hook (e.g., `useDawPlaybackScheduler`) mounted once in `EditorRoute.tsx` so audio stays synchronized across all workspaces.

---

## Pass 3 Findings — Animation Engine & Video Grade Controls (#42–#48)

### Must Fix (+5)

#### 42. `PresetAnimation` ignores `enabled`, `delay`, `direction`, `distance`, `scale`, `blur`, `speed`, and `duration`
- **Source:** Run 3
- **Files:** [presets.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/presets.ts#L8-L59)
- **Problem:**
  1. `preset.enabled === false` is never checked — hiding an `In`/`Out` preset via the eye icon strikes through its label in `AnimateTabInspector`, **but the animation keeps running on the canvas**.
  2. `preset.delay` is never applied for `in` presets (`rawT = (localTimeSec - clipStart) / dur`).
  3. `evaluateEasing(preset.easing, ...)` omits `dur`, so spring presets on `In`/`Out` always evaluate as if duration were `1.0s` instead of `preset.duration`.
  4. `direction` (`Slide up/down/left/right`, `Wipe`), `distance`, `scale`, `blur`, and `speed` (`Typewriter`) are all ignored — `Slide` always moves `+120` in Y, `Wipe` is just a faster fade, `Rack Focus`/`Blur`/`Focus` push `z -= 180 * inv` with zero blur, and `Typewriter` ignores `speed`.
- **Solution:**
  1. Early-return `if (preset.enabled === false) return;` at the top of `applyPresetAnimation`.
  2. Apply `const start = clipStart + (kind === 'in' ? (preset.delay ?? 0) : 0);` and guard `if (localTimeSec < start) { rawT = 0; }`.
  3. Pass `dur` as the third argument to `evaluateEasing(preset.easing, ..., dur)`.
  4. Drive `Slide` X/Y from `preset.direction` and `(preset.distance ?? 1) * 120`, `Scale`/`Focus` from `(preset.scale ?? 92) / 100`, and `Typewriter` reveal pacing from `preset.speed` (or trim/remove controls for unsupported `Wipe`/`Blur` options so UI matches engine behavior).
- **Impact if skipped:** Hiding an `In`/`Out` preset or adjusting its delay, direction, distance, scale, blur, or speed has no effect.

#### 43. `applyCorePropertyBlock` ignores `pinned` mode for `tilt` and `size`
- **Source:** Run 3
- **Files:** [core-properties.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/core-properties.ts#L40-L44), [L64-L69](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/core-properties.ts#L64-L69)
- **Problem:** `AnimateTabInspector` renders the `Relative | Pinned` toggle for `position`, `tilt`, `rotation`, `scale`, and `size`. `applyCorePropertyBlock` implements `block.mode === 'pinned'` for `position`, `rotation`, `scale`, and `opacity`, but **ignores `block.mode` for `tilt` and `size`**, always treating them as relative deltas.
- **Solution:** Match the `position`/`rotation` pattern for `tilt` (`tiltX = tx * factor + tiltX * (1 - factor)`) and `size` (`width = Math.max(4, w * factor + width * (1 - factor))`, likewise for `height`/`depth`) when `block.mode === 'pinned'`.
- **Impact if skipped:** Toggling `Pinned` on a `Tilt` or `Size` animation block does nothing.

#### 44. `applyTextAnimationBlock` ignores `shimmer` & `emphasis` controls, `counter` lacks a `To` input, and `changeText`/`text` ignore `direction`
- **Source:** Run 3
- **Files:**
  - [text-animations.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/text-animations.ts#L15-L48)
  - [AnimateTabInspector.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/components/inspector/AnimateTabInspector.tsx#L615-L668)
- **Problem:**
  1. `emphasis` ignores `values.style` (`Shake | Pulse | Bounce | Flash`) and `values.strength` — it always applies a fixed `+14%` scale pulse.
  2. `shimmer` ignores `values.color`, `values.intensity`, and `values.width` — it only boosts `target.opacity` by `+15`.
  3. `counter` reads `values.to` (default `100`), but `AnimateTabInspector` only renders a `From` field with no `To` field.
  4. `changeText` and `text` ignore `block.direction` (`settle-into-rest` vs `move-away-from-rest`), and combining `text` with a `Typewriter` entrance preset double-slices `target.typography.text`.
- **Solution:**
  1. Branch `emphasis` on `style` (`Shake` → X jitter, `Pulse` → scale, `Bounce` → Y hop, `Flash` → opacity dip) scaled by `(strength ?? 100) / 100`.
  2. Add a `To` `NumberField` next to `From` for `counter` in `AnimateTabInspector.tsx`.
  3. Use `intensity` on `shimmer` (or trim `color`/`width` until a true text-highlight shader sweep is wired).
  4. Pass `factor` / `direction` into `changeText` and `text` so `Into rest` reveals/settles consistently.
- **Impact if skipped:** Changing `Emphasis` style/strength, `Shimmer` color/intensity/width, or `Counter` target value appears broken.

#### 45. `ToneCurvesControl` curve path ignores `highlights` handle completely and mismatches `evalCurveChannel` (+ hue curve pointer offset)
- **Source:** Run 3
- **Files:**
  - [ToneCurvesControl.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ToneCurvesControl.tsx#L55-L64), [L183-L199](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ToneCurvesControl.tsx#L183-L199)
  - [primary-grade.glsl.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/postfx/shaders/grading/primary-grade.glsl.ts#L221-L226)
- **Problem:**
  1. The SVG renders `M 10 110 Q 35 ${sy(shadows)}, 60 ${sy(midtones)} T 110 10`. SVG's `T` command automatically reflects `shadows` across `midtones` and **never reads `curves[channel].highlights`**. Dragging the `highlights` dot moves the circle while the curve ignores it (and dragging `shadows` up bends the highlights down in the UI, opposite of the actual LUT).
  2. `evalCurveChannel` in `primary-grade.glsl.ts` is actually piecewise-linear through `(0, 0) → (0.25, shadows) → (0.5, midtones) → (0.75, highlights) → (1, 1)`, so the UI curve doesn't match what the GPU renders.
  3. On the `colors` tab (`viewBox="0 0 180 110"`, curve plotted `y=98..12`), `onMove` maps pointer coordinates with `top = 10, height = rect.height - 20` (span `90`), slightly offsetting dragged hue points from the cursor.
- **Solution:**
  1. Draw the Luma/R/G/B curve path straight through all 5 points using `<polyline>` (or a smooth spline that actually passes through `shadows`, `midtones`, and `highlights`) matching `evalCurveChannel` (`M 10 110 L 35 ${sy(shadows)} L 60 ${sy(midtones)} L 85 ${sy(highlights)} L 110 10`).
  2. On the `colors` tab, convert `clientY` to viewBox space (`svgY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 110; normY = (98 - svgY) / 86;`).
- **Impact if skipped:** Adjusting `Highlights` appears disconnected from the curve, and the curve preview lies about the applied grade.

#### 46. `evaluateSimpleSpring` snaps discontinuously on final frame when `travel !== 100%` (and loses `where`/`travel` on round-trip)
- **Source:** Run 3
- **Files:**
  - [easing.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/easing.ts#L96)
  - [spring.ts](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/spring.ts#L48-L55), [L105-L123](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/engine/animation/spring.ts#L105-L123)
- **Problem:**
  1. `evaluateEasing` has `if (t >= 1) return 1;` **before** dispatching to `evaluateSimpleSpring(t, config, durationSec)`. When `travel` is anything other than `100%` (e.g. `150%` or `50%`), progress `0.99` evaluates near `1.5` (or `0.5`) and then **snaps abruptly to `1.0` on the final frame `t = 1`**.
  2. `physicsToSimpleSpring` hardcodes `travel: 100` and `where: 'end'`, dropping any prior values when toggling `Simple ↔ Physics`.
- **Solution:** Move the `if (t >= 1) return 1;` short-circuit below the `config.kind === 'spring-simple'` branch (or return `config.travel / 100` when `t >= 1` for `spring-simple`). Preserve `where`/`travel` in the dialog when switching between `Simple` and `Physics`.
- **Impact if skipped:** Any Simple spring with `Travel !== 100%` visibly pops on its last frame.

### Should Fix (+2)

#### 47. `ColorWheelsControl` relies on `e.buttons === 1` (breaks touch/pen drag), lacks `onPointerCancel`, and has no ARIA/keyboard access
- **Source:** Run 3
- **Files:** [ColorWheelsControl.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ColorWheelsControl.tsx#L49-L57)
- **Problem:** `onPointerMove` checks `if (e.buttons === 1)` instead of a `draggingRef` boolean, which can drop drags on touch/pen/trackpad inputs where `e.buttons` is `0`. It also lacks `onPointerUp`/`onPointerCancel` + `releasePointerCapture`, and the interactive wheel `<div>` has no `role`/`aria-label`.
- **Solution:** Track dragging with a `draggingRef`, handle `onPointerUp`/`onPointerCancel` with `releasePointerCapture`, and add `role="application"` + `aria-label={`${label} color wheel`}`.
- **Impact if skipped:** Dragging color wheels fails or sticks on touch/pen devices and is invisible to screen readers.

#### 48. `ToneCurvesControl` `colors` tab hardcodes `2x` / `Grey` labels for all 5 hue curve modes
- **Source:** Run 3
- **Files:** [ToneCurvesControl.tsx](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/src/workspaces/video/ToneCurvesControl.tsx#L172-L173)
- **Problem:** The top/bottom axis labels always read `2x` and `Grey` (saturation labels), even when the mode is `Shift one color` (hue rotation) or `Brighten one color` (luminance shift).
- **Solution:** Switch labels by `hueCurveMode` (`Shift one color` → `+180°` / `-180°`; `Brighten one color` → `Light` / `Dark`; saturation modes → `2x` / `Grey`).
- **Impact if skipped:** Misleading axis labels on 2 of the 5 color-curve modes.

---

## Suggested Fix Order (Minimal Batches)

1. **Batch A — Playback, Audio & Shot Integrity:** `#1`, `#2`, `#3`, `#4`, `#5`, `#6`, `#24`, `#26`, `#27`, `#40`, `#41`
2. **Batch B — WebGPU, Export & Layer Effects:** `#7`, `#8`, `#9`, `#10`, `#30`, `#31`, `#32`, `#35`, `#39`
3. **Batch C — Animation, Easing & Drawing:** `#11`, `#12`, `#13`, `#14`, `#15`, `#16`, `#17`, `#25`, `#28`, `#29`, `#34`, `#36`, `#37`, `#38`, `#42`, `#43`, `#44`, `#46`
4. **Batch D — Color Grading & Scopes:** `#18`, `#19`, `#20`, `#33`, `#45`, `#47`, `#48`
5. **Batch E — Storage & 60fps Performance:** `#21`, `#22`, `#23`

---

## Verification & Gaps

- **Automated checks (`AGENTS.md`):** `npm run typecheck`, `npm run lint`, `npm test` (`S00`–`S14`), and `npm run build`.
- **Add targeted tests when fixing:**
  - `S07`: `splitShotAtTime` / `duplicateShot` fresh nested IDs + `duration` sync.
  - `S05`: nested `ungroupLayerInShot` + `importFigmaFrame` centering & nested `FRAME` children.
  - `S02` / `S03`: `Wiggle` target/amount/hz + `Custom bezier`/`Custom spring` easing evaluation + `PresetAnimation` `enabled`/`delay`/`dur` + `tilt`/`size` pinned mode + `Simple` spring `travel !== 100%`.
  - `S12`: `sliceClipAtTime` `offsetSec` + `removeEffect` DSP bypass reset.
  - `S01`: `usePlaybackStore` `dt` cap & negative modulo wrap + `escapeSelection` clearing `vectorEditLayerId` / `editingDofEffectId`.
- **Manual browser verification required (not covered by Node/SSR `npm test`):**
  - Spacebar play/pause in Audio (`⌥3`) and Video (`⌥4`).
  - `New engine` (WebGPU/TSL) backgrounds with Bloom / Color Grade active.
  - WebCodecs MP4/WebM export with and without audio track support.
  - Bezier handle drag alignment, Physics spring `Where` toggle, and non-16:9 shape/pen drawing.
  - Tone curve `Highlights` visual bend parity, color wheel touch/pen drag, and Vectorscope circularity / BT.709 target box alignment on dock resize / Retina DPR.
- **Coverage:** All 6 previously unchecked files (`core-properties.ts`, `presets.ts`, `text-animations.ts`, `spring.ts`, `ToneCurvesControl.tsx`, `ColorWheelsControl.tsx`) have now been audited line by line and added above as `#42`–`#48`.
