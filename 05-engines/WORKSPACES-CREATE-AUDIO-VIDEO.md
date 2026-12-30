# Secondary Workspaces (`Create`, `Audio`, `Video`) & Deep Inspector Sub-Systems

All controls, labels, options, and defaults below were empirically captured from the live Raylight editor (`[OBSERVED]`).

---

## 1. `Create` Workspace (`⌥2`, `topbar.workspace.generate`, `?view=generate`)

Full-screen generative media studio mounted as an overlay workspace (keeping the Canvas DOM mounted underneath for zero-latency switching):

- **Left Navigation Sidebar:**
  - `Project menu` (`"Create"`), **Visual** (`Image & Video`), **Audio** (`Sound effects`, `Music`, `Voiceover`).
- **Top Bar:** `Search generations...`, `Type` filter (`Image`, `Video`), `Account`.
- **4 Generative Pipelines:**
  1. **Image Generation (`Image & Video -> Image`):**
     - `Image refs` button, `Describe your image...` prompt, `Model` (`Standard` \| `Pro`), `Shape` (9 aspect ratios: `16:9`, `4:3`, `3:2`, `21:9`, `1:1`, `9:16`, `3:4`, `2:3`, `4:5`), Cost: `20 credits`, `Generate image`.
  2. **Video Generation (`Image & Video -> Video`):**
     - `Start frame` button, `Shape` (`generate.video.shape`, default `16:9`), `Length` (`generate.video.length`, `3s` through `15s` in 1s increments, default `5s`), `Sound` (`generate.video.sound`, `Off`/`On`), Cost: `140 credits`, `Generate video`.
  3. **Sound Effects (`Audio -> Sound effects`):** `Prompt`, Cost: `10 credits`, `Newest first` sort, history gallery.
  4. **Music (`Audio -> Music`):** `Prompt`, `Video` sync toggle (*"Composes to this project's video"*, reads comp duration e.g. `0:19`), Cost: `100 credits`, `Newest first` sort.
  5. **Voiceover (`Audio -> Voiceover`):** Text input (`0 / 5,000 chars`), `Generate speech`, `Settings` / `History` tabs: `Voice` selector, `Model` (`Eleven v4` — *"Most expressive. Reads audio tags like [whispers]."*), `Stability` slider, `Similarity` slider, `Output Format` (`MP3 44.1 kHz (128kbps)`), `Reset values`.

---

## 2. `Audio` Workspace (`⌥3`) — Multi-Track DAW

A complete browser-based Digital Audio Workstation synchronized to the active Comp's video:

- **Left Browser (`Library` \| `Generate` tabs):**
  - `Library`: `Search sounds...`, `Project` (`Upload audio`, drag-and-drop onto playlist), and **27 SFX Sound Packs** (e.g., `Motion sounds 2 (79)`, `Motion sounds 1 (50)`, `UI Essentials (32)`, `Whooshes (24)`, `Typing (20)`, `Clicks (16)`, `Impacts (15)`, `Pops (12)`, `Glitches (9)`, `Ambience (8)`, `Risers (8)`, `UI Sounds (8)`, `Slides (6)`).
  - `Generate`: Inline sub-tabs (`SFX`, `Music`, `Voice`), prompt composer (`10 credits`, `Generate sound`), prompt history search & sort.
- **Top DAW Toolbar & Transport:**
  - **Tools:** `Select`, `Draw`, `Slice`, `Delete`, `Mute`.
  - **Transport:** `Play`, `bar:beat:tick` timecode (`1:1:00`), `Loop`, `Project BPM` (`128 bpm`), `Snap to grid`, `Snap grid division` (`Bar`, `1/1`, `1/2`, `1/4`), `Metronome`, `Shorter lanes` / `Taller lanes`.
- **Playlist & Floating Video Monitor:**
  - Multi-track ruler (`0..14`) + `Video` reference track + audio clip lanes.
  - Resizable/minimizable floating `Monitor` (`1:1:00`, `Minimize`, `Hide`, `Resize monitor` separator).
- **Bottom Mixer & Effect Chain:**
  - Resizable mixer dock (`Resize mixer`), `C` (Current) & `M · Master` channel strip (`Master volume` slider, `0.0 dB`), plus right-hand `<aside>` **Audio Effect Chain**.

---

## 3. `Video` Workspace (`⌥4`, `topbar.workspace.footage`) — Color Grading Suite

A DaVinci Resolve-inspired color grading workspace operating per-Shot or per-Layer:

- **Left Sidebar (`Layers`):** `Shot 1..5` tree with `Graded` badges, search (`footage.browser.search-toggle`), collapse, lock, hide/show.
- **Center Viewport, Timeline & Live Scopes:**
  - Main video viewport + Transport (`Play`, `Timeline zoom`, **`Bypass grade (\)`** `footage.transport.bypass-grade`, shot blocks `footage.timeline.shot`, timecode `0.00s`).
  - Resizable **Scopes Panel** (`Resize scopes`): **`Parade · Vectorscope · Histogram`**.
- **Right Grade Inspector (`complementary "Grade"`):**
  - Target tabs: `Layer` \| `Shot` + `Grade actions` (`footage.grade.actions`).
  - Controls: `Looks`, `Denoise`, `Light` (`Contrast midpoint`, `Exposure`, `Contrast`, animatable), `Color` (`Temp`, `Tint`, `Saturation`, `Vibrance`, animatable), `Color wheels` (enable), `Curves` (enable), `Mask` (enable), `LUT` (enable), `Finish` (`Tone mapping`, `Add to the finish`).

---

## 4. Deep Canvas Sub-Systems Closed in Pass A `[OBSERVED]`

| Sub-System | Complete Observed Specification |
|---|---|
| **3D Device Frames (`Image > Frame`)** | **8 models:** `iPhone`, `Galaxy`, `iPad`, `MacBook`, `Display`, `Browser`, `Subway lightbox`, `Billboard`. Controls: `Edit color`, `Reset frame color`, `Screen settings` (`Stretch to the screen`, `Fill the screen`, `Fit on a wallpaper`, `Status bar` checkbox, `Home bar` checkbox), `Gloss & reflection` (`50 %`, `100 %`). Image floating bar: `Crop`, `Expand`, `Boost resolution (20 credits)`. |
| **3D Staging (`sidebar.staging.add`)** | **3 presets:** `Desk`, `Studio`, `Hand` (`Paid`). |
| **3D Room & Lights (`timeline.light-lane`)** | **`Room`:** `Ambience (100 %)`, 6 HDRI `Environment`s (`Studio`, `Softbox`, `Strip light`, `Daylight`, `Night city`, `Warehouse`). **`Light`:** `Position X/Y/Z`, `Angle (°)`, `Intensity`, `Temperature (6500 K)`, `Color`, `Shadows` (`Strength 70 %`, `Soft 50 %`), `Add light` (`Spot`, `Point`, `Area`, `Sun`), `Remove room`. **`Spot`:** Adds `Aim at (X/Y/Z)`, `Cone (Angle 30°, Soft 60 %)`, `Range (Reach 0)`. |
| **Layer Blend Modes** | **7 modes:** `Normal`, `Darken`, `Multiply`, `Lighten`, `Screen`, `Add`, `Difference`. |
| **Stroke Sub-Panel** | `Color` + hex + `Opacity %` (anim), `Alignment` (`Inside` \| `Center` \| `Outside`), `Width` (`0.6 px`, anim), `Individual strokes`, `Stroke settings` (`Style: Solid...`, `Join: Round...`). |
| **Mask Sub-Panel** | `Shape` (`Rectangle mask`, `Ellipse mask`, `Edit mask nodes`, `Invert`), `Feather (0 px)`, `Opacity (100 %)`, `Grow (0 px)`. |
| **Typography `Type settings`** | `Resize` (`Auto`, `Auto height`, `Fixed`), `Width resizing` (`Fixed width`, `Add min/max width…`). **`Basics` tab:** `Decoration` (`None`, `Underline ⌘U`, `Strikethrough ⌘⇧X`, `Underline details`), `Case` (`As typed`, `Uppercase`, `Lowercase`, `Title case`), `Vertical trim` (`Standard`, `Cap height to baseline`), `List style` (`None`, `Bulleted`, `Numbered`), `Paragraph spacing (0 px)`, `Truncate text` switch, `Wrap style` (`Auto`, `Pretty`, `Balance`). **`Details` tab:** OpenType feature toggles (font-dependent). |
| **Version History (`⌘⌥S`)** | Right sidebar panel: `Add to version history`, `Current version`, collapsible autosave group (`7 autosave versions`), timestamped snapshot buttons with author avatar/name. |
| **Comments (`C`)** | Right sidebar panel: `Sort` (`Film time`, `Newest`, `Last activity`, `Unread first`), `Show` (`Resolved threads`, `Only my threads`), `Add a comment` (pinned to layer + playhead moment). |
| **After Effects Import (`.aep` Beta)** | Dialog: *"Drop a .aep, its project folder, or a zip"* with `Choose folder` and `Choose file`. |
