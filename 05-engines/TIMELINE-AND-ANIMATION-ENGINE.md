# Engine Deep Dive: Dual-Level Timeline & Declarative Animation Engine

## 1. Dual-Level Timeline Architecture

Raylight solves the classic motion-design timeline complexity problem by splitting editing into **two zoomable semantic levels** inside the bottom dock (`569 × 221`, resizable via `timeline.resize`) `[OBSERVED]`:

```mermaid
stateDiagram-v2
    [*] --> CompTimeline: Open Comp (Animate mode)
    CompTimeline --> ShotTimeline: Click any timeline.shot-block
    ShotTimeline --> CompTimeline: Press Escape
    CompTimeline --> NodeView: Click transport.panel.node-view
    ShotTimeline --> NodeView: Click transport.panel.node-view
    NodeView --> CompTimeline: Click transport.panel.timeline
    NodeView --> ShotTimeline: Click transport.panel.timeline (if shot active)
```

### Level 1: Comp-Level Timeline (Macro Sequencing) `[OBSERVED]`
- **Ruler (`timeline.ruler`):** Displays full comp duration (e.g. `0s · 5s · 10s · 15s`) with blue playhead badge (`1.73s` in Seconds mode, or `1:22` in Frames mode via `Editor Settings > Timeline > Time`).
- **Sequential Shot Blocks (`timeline.shot-block`):**
  - Color-coded via `--layer-color` (e.g., `--color-asset-layer` blue for media/3D shots, `--color-text` magenta for typography/end-card shots).
  - Each block has `12 × 26px` left/right trim handles (`timeline.block.resize-start`, `timeline.block.resize-end`).
  - **Context Menu (8 actions):** `Cut (⌘X)`, `Copy (⌘C)`, `Duplicate (⌘D)`, `Move...`, `Rename`, `Swap source`, `Crop`, `Delete (⌫)`.

### Level 2: Shot-Level Timeline (Micro Layer, Animation, Camera & Light Tracks) `[OBSERVED]`
- Clicking a `timeline.shot-block` zooms the ruler to the shot's local timeframe (e.g., `0s – 7s`) and splits the left sidebar bottom area into a **Track Label Pane** aligned with horizontal lanes:
  - **Effects Track:** `Effects` (`Hide layer`) → `timeline.clip-block`
  - **Group Track:** `Group` (`Collapse group`, `Focus timeline on this group`, `Hide group`) → `timeline.group-clip-block` + expandable animation sub-lanes (e.g. `Tilt` → `timeline.animation-block`)
  - **Layer Tracks:** `Image`, `Rectangle`, `Text` (`Collapse animation lanes`, `Hide layer`) → `timeline.clip-block` + expandable per-property sub-lanes (e.g. `Opacity` → `timeline.animation-block`)
  - **3D Scene Actor Tracks:** `Camera`, `Room`, `Light`, `Spot` (`timeline.light-lane`)
- **Timeline Utilities:**
  - `Scroll to playhead` floating button (`timeline.scroll-to-playhead`)
  - **Markers:** `M` add marker, `⇧M` / `⌘⇧M` next/prev marker
  - **Timeline Editing Operations:** Split selected (`⌘B`), Split everything (`⌘⇧B`), Trim in (`Q`), Trim out (`W`), Slide footage (`⌥, / ⌥.` or `⌥⌘ Drag`), Insert & push (`⌘ Drop`), Stagger clips (`⌥ Drag`).
- **Timeline Display Settings (`Editor Settings > Timeline`):**
  - `Time`: `Seconds` (`1.73s`) | `Frames` (`1:22`)
  - `Block labels`: `Hidden` | `Shown`
  - `Block curves`: `Shown` | `On hover` | `Hidden` (renders easing curve previews directly on timeline blocks!)
  - `Follow playhead`: `Follow` | `Stay put`

### Transport & Shuttle Playback `[OBSERVED]`
- UI controls: `Play/Pause` (`transport.play`, `Space` or `P`), `Timeline` / `Node view` switcher, `Timeline zoom` Radix slider (`transport.zoom`, `⌘+ / ⌘−`, `⇧Z` fit).
- **NLE J/K/L Shuttle Controls:** `L` forward (`2x/4x/8x`), `J` backward, `K` stop, `K + J/L` slow/step play, `← / →` nudge, `⇧← / ⇧→` jump, `↑ / ↓` prev/next shot, `Home/0` start, `End` end.

---

## 2. Declarative Relative/Pinned Animation Engine

Rather than forcing users to manage raw multi-channel keyframe diamonds for every property, Raylight models motion as **composable Animation Blocks (`timeline.animation-block`)** `[OBSERVED]`:

### How an Animation Block Works `[OBSERVED]`
Each `timeline.animation-block` spans `[startTime, endTime]` on a layer's sub-lane and defines:
1. **Target Property & Delta/Value:** e.g., `Position (X: 58, Y: 0, Z: 0)`, `Tilt (X: 7°, Y: 4°)`, `Opacity`, `Shimmer (Color #6366F1, Intensity 290%, Width 18%)`.
2. **Direction (`Settle into rest` vs `Move away from rest`):**
   - `Settle into rest (offset → rest)`: Layer starts at `restValue + offset` at `startTime` and animates cleanly into its designed `restValue` at `endTime`.
   - `Move away from rest (rest → offset)`: Layer starts at its designed `restValue` and animates toward `restValue + offset`.
3. **Anchor Mode (`Relative` vs `Pinned`):**
   - `Relative`: *"moves with the layer's design"* — if you reposition the layer in Design mode, the animation offset follows automatically without breaking!
   - `Pinned`: *"locks the start to this exact spot"* — absolute world/scene coordinate keyframe behavior.
4. **Block Context Menu (6 items):** `Edit easing (↵)`, `Add cut here`, `Copy (⌘C)`, `Paste at playhead (⌘V)`, `Duplicate (⌘D)`, `Delete (⌫)`.

### Complete Animation Catalog `[OBSERVED]`

| Category | Rectangle / Shape Layers | Text Layers |
|---|---|---|
| **Animations (`Add animation`)** | **10 types:** `Position`, `Rotation`, `Tilt`, `Scale`, `Opacity`, `Size`, `Follow path`, `Wiggle`, `Morph into`, `Appearance` | **13 types:** `Position`, `Rotation`, `Tilt`, `Scale`, `Opacity`, `Follow path`, `Wiggle`, `Shimmer`, `Emphasis`, `Counter`, `Change text`, `Morph into`, `Text` |
| **Entrance Styles (`In`)** | **5 presets:** `Fade`, `Slide`, `Float`, `Wipe`, `Rack Focus` | **7 presets:** `Fade`, `Blur`, `Slide`, `Focus`, `Rack Focus`, `Wipe`, `Typewriter` |
| **Exit Styles (`Out`)** | **5 presets:** `Fade`, `Slide`, `Float`, `Wipe`, `Rack Focus` | **6 presets:** `Fade`, `Blur`, `Slide`, `Focus`, `Rack Focus`, `Wipe` |

---

## 3. Easing & Dual-Mode Spring Curve Engine

Every Animation Block supports **17 easing presets** plus two dedicated interactive curve editors `[OBSERVED]`:

- **17 Easing Options:**
  - Step/Linear: `Hold`, `Linear`
  - Standard & Expo & Back Cubic Beziers: `Ease in`, `Ease out`, `Ease in and out`, `Ease in expo`, `Ease out expo`, `Ease in back`, `Ease out back`, `Ease in and out back`, `Cut through`, `Custom bezier`
  - Springs: `Gentle`, `Quick`, `Bouncy`, `Slow`, `Custom spring`
- **Cubic Bezier Editor (`Easing curve` dialog):**
  - Scrubbable inputs: `X1`, `Y1`, `X2`, `Y2`, plus **`Cut`** (clips/truncates the curve tail for snappy motion-design cuts `[INFERRED]`).
- **Dual-Mode Spring Editor (`Spring` dialog, with `Reset`):**
  - **`Simple` mode:** `Bounce (%)`, `Bounces (count)`, `Travel (%)`, `Takeoff (%)`, `Where` (`Start` | `End` | `Both`).
  - **`Physics` mode:** `Stiffness`, `Damping`, `Mass`, `Velocity`.
