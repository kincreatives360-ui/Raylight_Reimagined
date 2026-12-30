# Engine Deep Dive: Layers Tree, Elements Browser & Property Inspector

## 1. Layers Tree Architecture (`LeftSidebar > File Tab`)

Inside a Comp (`Canvas / Comp 1`), the left sidebar renders a scrollable hierarchical scene tree inside a Radix `ScrollArea` `[OBSERVED]`:

```
Comp 1
├── Shot 1 [--color-shot]
│   ├── Effects (Adjustment Layer) [--color-adjustment]
│   └── Group
│       ├── Rectangle [--color-shape]
│       ├── Image (iPhone Device Frame) [--color-asset-layer]
│       └── Image [--color-asset-layer]
├── Shot 2 [--color-shot]
│   ├── Effects
│   └── Group
│       ├── Image ×6 (supports individual Hide/Show)
│       ├── Rectangle
│       └── Image
├── Shot 4 [--color-text]
│   ├── Effects
│   ├── Image
│   └── Made in Raylight (Text) [--color-text]
└── Shot 5
    └── Effects
```

### Row Anatomy & Inline Controls (`data-ui="layers.row"`) `[OBSERVED]`
- Row dimensions: `width: 207px`, `height: 24.5–26px`, `role="button"`.
- **Expand/Collapse Chevron:** `layers.row.expand` (`aria-expanded="true|false"`) on Shots and Groups.
- **Type Color-Coded Icon:** Masked SVG icon tinted via semantic CSS variables (`--color-shot`, `--color-adjustment`, `--color-shape`, `--color-asset-layer`, `--color-text`, `--color-effect`).
- **Inline Hover/Active Actions:**
  - `layers.row.lock` (`Lock layer` / `Lock group`, `⇧⌘L`)
  - `layers.row.visibility` (`Hide layer` / `Show layer` / `Hide group`, `⌘⇧H`)
- **Search (`layers.search-toggle`):** Toggles an inline `Search layers` textbox above the `Canvas / Comp 1` breadcrumb.
- **Selection Behavior:** Single click, `⌘ Click` toggle / deep-select, `⇧ Click` range select, `Jump to layer on select` toggle in Editor Settings.

### Context Menus `[OBSERVED]`
- **Layer Row Context Menu (18 items):**
  `Rename` · `Hide layer` · `Lock layer (⇧⌘L)` · `Pin to top` · `Group (⌘G)` · `Flatten (⌘E)` · `Combine` · `Outline stroke (⌥⌘O)` · `Use as mask (^⌘M)` · `Copy effects` · `Paste effects` · `Bring to front` · `Send to back` · `Move to canvas` · `Animate` · `Copy animation` · `Paste animation` · `Delete layer (⌫)`.
- **Canvas Viewport Context Menu (20 items):**
  Adds `Frame selection (⌥⌘G)`, `Arrange as`, `Repeat`, `Ungroup (⇧⌘G)`, `Align`, `Make component (⌥⌘K)`, `Animate last change (⇧K)`, `Copy/Paste as`, `Bring forward (])`, `Send backward ([)`.
- **Shot Rows:** Shot context actions (`Cut, Copy, Duplicate, Move..., Rename, Swap source, Crop, Delete`) live on `timeline.shot-block` rather than the Layers tree row.

---

## 2. Insert Element Browser (`layers.insert-element`) & Assets Library (`layers.tab.assets`)

### Insert Element Browser `[OBSERVED]`
Replaces the left sidebar body with a categorized asset/primitive insertion browser + hover/click flyout:
- **8 Categories:** `Icons`, `Components`, `SFX`, `Music`, `Shaders`, `Shapes`, `Media`, `Brand`.
- **Icons Flyout (9 icon libraries):** `Lucide`, `Tabler`, `Hugeicons`, `Material`, `Phosphor`, `Heroicons`, `BoxIcons`, `Bootstrap`, `Remix`.

### Project Assets Tab (`layers.tab.assets`) `[OBSERVED]`
- `Search assets` input
- `Filter` (`media.filter`): filter by `Usage`
- `Display options` (`media.display`): `Grid` / `List` toggle, `Tile size`, `Show file info`, `Order by` (`Newest first`)
- `Upload or new folder` (`media.add`): `Upload files…`, `New folder`
- Asset items (`media.item`) display thumbnail, `"Add <assetId>"` action, and live usage count badge (e.g., `× 2`).

---

## 3. Right Inspector Property Matrix (by Selection Type)

Every numeric input in the Right Inspector supports **scrubbing** (`Drag label`, `⇧ Drag` 10× faster, `⌥ Drag` 10× slower, `Esc` cancel, `↑/↓` ±1, `⇧↑/⇧↓` ±10) and **inline math expressions** (`100/4`, `50%`, `+10`) `[OBSERVED]`.

In **Animate mode**, properties expose a **keyframe/animation diamond button** (`sidebar.field.key`) that either adds an animation (`Animate opacity`) or jumps to its timeline lane (`Show position in timeline`). In **Design mode**, all keyframe diamonds and the `Animate` tab are hidden.

| Inspector Section | Comp (No Layer) | Shot / Device Image | Effects Layer | Group | Rectangle (Shape) | Image | Text |
|---|---|---|---|---|---|---|---|
| **Comp / Content** | `Name`, `Preset` (14), `Size W/H` + Lock, `Frame Rate` (5), `Lens (F mm)` | `Image` (`Swap source`, `More swap sources`) | `Effects layer`: `Strength (%)`, Settings | — | — | `Image` (`Swap source`, `More swap sources`) | `Content`: multiline `Text` (`sidebar.content-text`) |
| **Position & 3D** | *(Canvas overview only: `X, Y`)* | Align (6), `X, Y, Z`, `Lock to plane`, `Rot °`, `90°`, `Flip H/V`, `Pivot`, `Stacking: Flat\|3D` | — | Align (6), `X, Y, Z`, `Lock to plane`, `Rot °`, `90°`, `Flip H/V` *(no Pivot/Stacking)* | Same as Image + `Why is it here?` helper | Same as Shot Image | Same as Shot Image |
| **Tilt (3D)** | — | `Tilt X°`, `Tilt Y°`, `Reset`, `Mirror`, `Align to plane` | — | `Tilt X°`, `Tilt Y°`, `Reset`, `Mirror`, `Align to plane` | Same | Same | Same |
| **Layout / Scale** | `Size W/H` + Lock | `W`, `H`, resizing modes, Lock aspect | — | `Scale (%)` | `W`, `H`, resizing, Lock aspect, **`Depth D`** | `W`, `H`, Lock aspect | `W`, `H`, **`Depth D`** |
| **Appearance** | — | `Blend mode`, `Opacity`, `Corner radius`, `Individual corners` | `Strength (%)` | `Opacity (%)`, `Selection colors` | `Blend mode`, `Opacity`, `Corner radius`, `Individual corners` | `Blend mode`, `Opacity`, `Corner radius`, `Individual corners` | `Blend mode`, `Opacity` |
| **Typography** | — | — | — | — | — | — | `Type settings`, `Font` (e.g. `Poppins`), `Weight`, `Size` + unit, `Letter spacing`, `Line height`, H/V Align (6), `Resize (Auto)` |
| **Fill / Stroke / Mask** | — | `Stroke` | — | `Selection colors` | `Fill` (color + opacity), `Stroke`, `Mask` | `Stroke`, `Mask` | `Fill` (color), `Stroke`, `Mask` |
| **Device Frame & Staging** | — | `Frame` (`iPhone`, color, `Screen Stretch`, `Gloss & reflection`), `Staging` | — | — | — | `Frame` (`Add device frame`) | — |
| **Effects** | — | `Layer effects` (`Add`) | `Effect styles`, `Add effect` (34 post-FX stack) | `Layer effects` (`Add`) | `Layer effects` (e.g. `Liquid glass`) | `Layer effects` (`Add`) | `Layer effects` (`Add`) |
| **Background** | `Color` \| `Image` \| `Shader` (18) | `Background` (`Enable`) | — | — | — | — | `Background` (`Enable`) |
| **Export** | Topbar `Export` | `Export shot` (`Export…`) | — | `Export` (`Add`) | `Export` (`Add`) | `Export` (`Add`) | `Export` (`Add`), `Export shot` |
| **Animate Tab** | — | `Animations`, `In`, `Out` | — | `Animations`, `In`, `Out`, active cards (`Position`, `Tilt`) | `Animations` (10), `In` (5), `Out` (5) | `Animations`, `In`, `Out` | `Animations` (13), `In` (7), `Out` (6), e.g. `Shimmer` |
