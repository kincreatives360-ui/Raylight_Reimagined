# Engine Deep Dive: Infinite Canvas & 3D WebGL Scene Engine

## 1. Dual-Level Spatial Architecture (Infinite Canvas → Comp)

Raylight separates **macro spatial layout** from **micro 3D motion composition** `[OBSERVED]`:

| Level | Entry / Exit | What Lives Here | Toolbar & Inspector Differences |
|---|---|---|---|
| **Infinite Canvas Overview** | Click `Canvas / Comp 1` breadcrumb (`layers.back-to-canvas`) or `Esc` | Multiple **Comps** (`F`), **Screens** (`⌥F`), and **Frames** (`⇧F`) arranged on a pan/zoom 2D workspace (`--canvas: #1e1e1e`) | Adds `Comp / Screen / Frame` tool (`toolbar.tool.box.menu`); hides Timeline, Animate tool, Effects tool, Design/Animate switch. Floating comp header shows `Comp 1 · 1920 × 1080`, `Open Comp 1`, and `Ask the sidekick` (`/`). Right inspector shows Zoom (`20 %`), Comp Position (`X, Y`), Layout Guide (`Grid 10px`), and `Bring agents to Raylight` MCP card. |
| **Inside a Comp (`Canvas / Comp 1`)** | Double-click Comp or press `Enter` | Single active Comp viewport (`1920 × 1080`, 30fps, Camera Lens `39mm`) rendered by Three.js/WebGL | Full motion-design toolbar (`Select, Animate, Shape, Text, Pen, Comment, Frame, Effects/Lights, Command`), Design/Animate mode toggle, Bottom Timeline / Node View dock. |

**Cross-Level Dragging `[OBSERVED]`:** Shortcuts explicitly support *"Move canvas layers into comp: Drag onto a comp"* and `"Move to canvas"` in layer context menus — meaning layers can exist loosely on the infinite canvas and be reparented into a Comp or moved back out.

---

## 2. Three.js / WebGL Rendering Engine Architecture

Empirically evidenced by `three.module-BWKslhpg.js`, `BufferGeometryUtils-B_RrqSlK.js`, `WebGLCanvas-BBD3FqJ1.js`, `OffscreenRenderHost-BHvYFIyr.js`, `webgl-support-koLEX4D-.js`, and `Editor Settings > Canvas` `[OBSERVED]`:

```mermaid
flowchart LR
    Doc["Project Document State"] --> Eval["Frame Evaluator (Time t -> Layer Transforms, Opacity, Shader Uniforms)"]
    Eval --> Scene["Three.js Scene Graph (Camera, Room, Lights, 3D Meshes, Device Frames, Text/SVG/Media Textures)"]
    Scene -->|"Interactive Viewport"| WebGL["WebGLCanvas (Preview Res: Full / Half / Quarter)"]
    Scene -->|"Background / Export / Thumbs"| Offscreen["OffscreenRenderHost (ImageExportCapture / ThumbnailCaptureDriver / Video Encoder)"]
    Scene --> PostFX["Post-Processing Composer (Effects Adjustment Layer Node Graph)"]
    PostFX --> WebGL
    PostFX --> Offscreen
```

### Key Renderer Capabilities `[OBSERVED]`
- **Dual Renderer Toggle (`Editor Settings > Canvas > Renderer`):** `Current` vs `New engine` — indicates an active next-gen renderer migration (likely WebGL2/WebGPU or custom Three.js pipeline rewrite `[INFERRED]`).
- **Dynamic Preview Resolution (`Editor Settings > Canvas > Preview resolution`):** `Full`, `Half`, `Quarter` — scales the internal WebGL framebuffer resolution independently of CSS display size to keep 60fps scrubbing smooth `[OBSERVED/INFERRED]`.
- **Single `<canvas>` Viewport:** The entire 3D composition, gizmos, selection bounds, and post-processing render inside one WebGL `<canvas>` (e.g., `569 × 405` in Animate mode, expanding to `569 × 626` in Design mode).
- **Offscreen Rendering (`OffscreenRenderHost`):** Dedicated offscreen WebGL host used by `ThumbnailCaptureDriver` (project posters/overview cards), `ImageExportCapture` (1x/2x/3x PNG/JPG/WebP), and the video export frame pump so exports don't corrupt or depend on the interactive viewport's aspect ratio or preview resolution `[INFERRED]`.

---

## 3. 3D Coordinate System, Planes & Stacking

Every layer inside a Comp is a **3D object in camera space** `[OBSERVED]`:

- **Position & Depth:** `X`, `Y`, `Z` (in scene units, e.g., `X -1331, Y -68, Z 1509`) + `Rotation` (`°`, `Rotate 90°`, `Flip H/V`, `Pivot`).
- **3D Tilt:** `Tilt X (°)` and `Tilt Y (°)` (e.g., `X -38°, Y 20°`) with `Reset tilt`, `Mirror tilt`, and `Align to plane`.
- **Plane Locking (`Lock to plane` / `Align to plane` / `Move onto one plane ⌥P`):**
  - Because layers can be tilted in 3D space (e.g., UI cards floating in front of a tilted iPhone screen), Raylight provides **planar manipulation**: `Select (V)` moves objects *along their tilted 3D plane*, whereas `Move (G)` moves objects in *screen space*, and `Tilt (Y)` adjusts 3D X/Y rotation directly on canvas `[OBSERVED]`.
- **Stacking Mode (`Flat` vs `3D`):**
  - `3D` (default on tilted/depth layers): Depth-tested in Three.js Z-buffer so intersecting or offset Z planes occlude naturally.
  - `Flat`: Painter's algorithm / 2D layer-order stacking ignoring Z-depth intersection `[INFERRED]`.
- **3D Extrusion Depth (`Layout > Depth D`):** Rectangles and Text layers expose a `Depth D` property (default `0`), enabling true 3D extruded geometry (supported by `opentype.js` for glyph path extrusion + `BufferGeometryUtils` for mesh merging `[INFERRED]`).
- **Camera Lens (`Comp > Lens`):** Focal length in millimeters (e.g. `F 39mm`) controlling the Three.js `PerspectiveCamera` FOV (`fov = 2 * atan(sensorHeight / (2 * focalLength))`) `[OBSERVED/INFERRED]`.

---

## 4. 3D Device Frames, Staging, Room & Lighting System

Raylight has first-class primitives specifically designed for cinematic SaaS & mobile app product demos `[OBSERVED]`:

- **3D Device Frame (`Image > Frame`):**
  - Toggleable device mockup wrapper (e.g. `iPhone` combobox) around any Image/Video/Screen layer.
  - Properties: `Color` (`Edit color` / `Reset frame color`), `Screen settings` (`Screen Stretch`), `Gloss & reflection` (dual percentage sliders, e.g. `50 %`, `100 %`).
  - Backed by dedicated CSS/material tokens (`--device-body`, `--device-rim`, `--device-glass`, `--device-sensor`, `--device-lens`, `--device-button`, `--device-metal`).
- **Staging (`Add staging`, `sidebar.staging.add`):** Quick 3D scene/floor/backdrop staging presets for shots `[OBSERVED]`.
- **3D Lighting System (`toolbar.add.effects-layer.menu` & Shot Timeline `timeline.light-lane`):**
  - **4 Light Types:** `Spot` (`toolbar.light.spot`), `Point` (`toolbar.light.point`), `Area` (`toolbar.light.area`), `Sun` (`toolbar.light.directional`).
  - **Room Actor:** Observed in Shot 2 timeline (`Room`, `Light`, `Spot`), acting as an environment/ambient enclosure for reflections and shadows `[OBSERVED/INFERRED]`.
- **3D Models (`toolbar.add.model` + `model-formats-Hupm9ldR.js`):** Direct import of external 3D meshes into the Three.js scene `[OBSERVED]`.

---

## 5. Procedural Background System (Color, Image, 18 Shaders)

Comp backgrounds support three modes (`Color` | `Image` | `Shader`) `[OBSERVED]`:
- **Color:** Solid color swatch + hex input (e.g., `#000102`).
- **Image:** Static image backdrop.
- **Shader (18 built-in real-time WebGL fragment shaders):**
  `Silk`, `Undertones`, `Mosaic`, `Mesh Gradient`, `Warp`, `Grain Gradient`, `Prism`, `Halo`, `Shift`, `Line Screen`, `Dot Matrix`, `Watercolor`, `Voxels`, `Acrylic`, `Geode`, `Stipple`, `Veil`, `Flow Light`.
  - Each shader exposes animated uniform controls (e.g., `Silk`: `Color`, `Accent`, `Speed (1x)`, `Waves (100%)`, `Focus (100%)`, `Glow (100%)`, `Shine (100%)`).

---

## 6. Floating Canvas Toolbar & Design vs. Animate Modes

### Toolbar Tools (`toolbar.tool.*`) `[OBSERVED]`
1. **Pointer Group:** `Select (V)`, `Scale (K)`, `Hand (H)`, `Orbit (⇧F)`, `Tilt (Y)`, `Move (G)`, `Scissors (⇧C)`, `Split layers (X)`
2. **Animate Tool (`⇧A`)** (`motion-design` mode only)
3. **Shape & Media Group:** `Rectangle (R)`, `Ellipse (O)`, `Polygon`, `Line (L)`, `Arrow (⇧L)`, `Image or video`, `3D model`, `Audio (⇧I)`
4. **Text (`T`)**, **Pen (`P`)**, **Comment (`C`)**, **Frame (`⇧F`)**
5. **Effects & Lights Group:** `Effects layer (E)`, `Spot`, `Point`, `Area`, `Sun`
6. **Command Menu** (`toolbar.command-menu`)
7. **Mode Switch:** `Design mode` vs `Animate mode`

### Design Mode vs. Animate Mode Behavioral Diff `[OBSERVED]`
| Aspect | Animate Mode (`toolbar.mode.animate`) | Design Mode (`toolbar.mode.design`) |
|---|---|---|
| **Bottom Timeline / Node View** | Visible (`221px` height, resizable) | Completely unmounted; canvas expands to `100%` viewport height |
| **Off-frame Layers** | Clipped to Comp aspect ratio | Ghosted/visible outside Comp bounds for spatial layout |
| **Floating Toolbar** | Includes `Animate tool` (`⇧A`) | `Animate tool` removed |
| **Right Inspector Tabs** | `Design` + `Animate` tabs; keyframe diamonds on fields | `Animate` tab & all keyframe diamonds removed; `Frame Rate` hidden |
| **Top-Right Export Button** | `"Export project"` (MP4 / GIF / Image) | `"Export image"` (PNG / JPG / WebP) |
