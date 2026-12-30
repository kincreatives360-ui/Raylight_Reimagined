# Stage S08 — Declarative Animation Engine, Presets, Bezier & Dual-Mode Springs

**Standalone Deliverable:** Complete declarative motion engine evaluating `Settle into rest (offset → rest)` vs `Move away from rest (rest → offset)` and `Relative` vs `Pinned` blocks across all 10–13 animatable properties, all `In`/`Out` presets, 17 easings, interactive Cubic Bezier (`X1, Y1, X2, Y2, Cut`) editor, and dual-mode `Simple / Physics` Spring solver.  
**Prerequisites:** Stage `S03` (`F-023`), Stage `S04` (`F-029`, `F-030`), Stage `S07` (`F-057`).  
**Reference Docs:** `05-engines/TIMELINE-AND-ANIMATION-ENGINE.md` §2–3.

---

## Atomic Build Cards (`F-060`–`F-066`)

### [S08] F-060 Declarative Block Evaluator (`Settle/Away` & `Relative/Pinned`)
- **Depends on:** F-012, F-023, F-057 | **Priority:** P0 | **Files:** `src/engine/animation/evaluator.ts`
- **Goal:** Build pure `evaluateLayerAtTime(layer, t)` composing overlapping `AnimationBlock`s over a layer's Design-mode rest state.
- **Pinpoint Spec:**
  - `Settle into rest`: `value(p) = rest + offset * (1 - ease(p))`
  - `Move away from rest`: `value(p) = rest + offset * ease(p)`
  - `Relative`: dynamically uses current Design rest value; `Pinned`: locks world start coordinate at creation time.
- **Accept:** `[ ] Repositioning a layer in Design mode moves Relative animations seamlessly while Pinned starts stay locked`
- **Out of scope:** Easing math (`F-065`, `F-066`).

### [S08] F-061 Core Property Animations (`Position`, `Rotation`, `Tilt`, `Scale`, `Opacity`, `Size`, `Appearance`)
- **Depends on:** F-060 | **Priority:** P0 | **Files:** `src/engine/animation/core-properties.ts`
- **Goal:** Implement evaluation & delta composition for `Position (X/Y/Z + Lock to plane)`, `Rotation (°)`, `Tilt (X°/Y°)`, `Scale (%)`, `Opacity (%)`, `Size (W/H/D)`, and `Appearance` (corner radius, OKLCH fill/stroke color lerp).
- **Accept:** `[ ] Simultaneous Position + Tilt + Opacity blocks on a Group compose smoothly at 60fps`
- **Out of scope:** Procedural & text animations.

### [S08] F-062 Procedural & Path Animations (`Follow path`, `Wiggle`, `Morph into`)
- **Depends on:** F-060, F-029 | **Priority:** P1 | **Files:** `src/engine/animation/procedural.ts`
- **Goal:** Implement `Follow path` (arc-length parameterized Bezier + optional auto-orient tangent), deterministic seeded `Wiggle` (simplex noise so scrub & export match identically), and `Morph into` (normalized path vertex interpolation).
- **Accept:** `[ ] Seeded Wiggle produces bit-identical positions at time t across live playback and offline export`
- **Out of scope:** Text animations (`F-063`).

### [S08] F-063 Text Animations (`Shimmer`, `Emphasis`, `Counter`, `Change text`, `Typewriter`)
- **Depends on:** F-060, F-030 | **Priority:** P1 | **Files:** `src/engine/animation/text-animations.ts`
- **Goal:** Implement `Shimmer` (`Color #6366F1`, `Intensity 290%`, `Width 18%`, directional shader highlight band), `Emphasis`, `Counter` (formatted number ramp), `Change text` (timed string swap), and `Typewriter` (per-char/word reveal).
- **Accept:** `[ ] "Made in Raylight" Shimmer block sweeps highlight across glyphs smoothly in WebGL`
- **Out of scope:** Entrance/exit presets (`F-064`).

### [S08] F-064 Entrance (`In`) & Exit (`Out`) Preset Library
- **Depends on:** F-060 | **Priority:** P0 | **Files:** `src/engine/animation/presets.ts`, `src/components/inspector/InOutPresetPicker.tsx`
- **Goal:** Implement all shape/image `In`/`Out` presets (`Fade, Slide, Float, Wipe, Rack Focus`) and text `In`/`Out` presets (`Fade, Blur, Slide, Focus, Rack Focus, Wipe, Typewriter`).
- **Accept:** `[ ] Adding In: Rack Focus animates depth-of-field/blur + opacity cleanly into rest state`
- **Out of scope:** Curve dialogs.

### [S08] F-065 17 Easings & Interactive Cubic Bezier Editor (`X1, Y1, X2, Y2, Cut`)
- **Depends on:** F-005, F-060 | **Priority:** P0 | **Files:** `src/engine/animation/easing.ts`, `src/components/inspector/EasingCurveDialog.tsx`
- **Goal:** Implement all **17 easing presets** (`Hold, Linear, Ease in/out/in-out, Expo in/out, Back in/out/in-out, Cut through, Custom bezier, Gentle, Quick, Bouncy, Slow, Custom spring`) and the `Easing curve` popover with draggable SVG handles + `X1, Y1, X2, Y2, Cut` scrub inputs.
- **Accept:** `[ ] Cut truncates curve tail cleanly; timeline block preview updates live on drag`
- **Out of scope:** Spring dialog (`F-066`).

### [S08] F-066 Dual-Mode Spring Editor (`Simple` vs `Physics` Solver)
- **Depends on:** F-005, F-060 | **Priority:** P0 | **Files:** `src/engine/animation/spring.ts`, `src/components/inspector/SpringDialog.tsx`
- **Goal:** Implement the damped harmonic oscillator solver and `Spring` popover (`Reset`, `Close spring`) with **`Simple`** (`Bounce %, Bounces, Travel %, Takeoff %, Where: Start | End | Both`) and **`Physics`** (`Stiffness, Damping, Mass, Velocity`) tabs with bidirectional conversion.
- **Accept:** `[ ] Switching Simple <-> Physics preserves curve shape with <1% deviation`
- **Out of scope:** Timeline UI.

---

## Stage S08 Standalone Verification Gate
- [ ] Animate a 3D Group (`Position + Tilt` with `Bouncy` spring) and Text (`Shimmer` + `In: Rack Focus`), move the Group in Design mode to prove `Relative` mode adapts automatically, and scrub at 60fps.
