# Raylight Studio

A browser-based 3D motion design, visual effects, audio DAW, and broadcast color grading studio built with **React 19**, **TypeScript 5.8**, **Three.js (WebGL2)**, **Zustand 5**, **Tailwind CSS 4**, and **Vite 6**.

---

## Key Features

- **Infinite 2D/3D Canvas & Comps (`Canvas ⌥1`)**
  - Persistent WebGL2 rendering pipeline with 3D perspective camera, free orbit/pan, 3D gizmo transforms (`Select`, `Move`, `Scale`, `Tilt`, `Orbit`, `Hand`, `Scissors`, `Split layers`, `Animate`), shapes (`Rectangle`, `Ellipse`, `Polygon`, `Line`, `Arrow`), `Pen` vector path editing, 3D device frames (8 models), staging presets, and 18 procedural GLSL background shaders.
  - **Depth-Aware & Object-Aware Depth of Field**: Hardware `THREE.DepthTexture` thin-lens CoC driven by `Aperture (f/)`, `Lens (mm)`, and `Scene size H (cm)`, 32-tap Golden-Angle Vogel-disk bokeh (`Spherical`, `Anamorphic`, `Vintage`, `Portrait`), `Focus on` object tracking, `Snap to <Layer>`, 3D red wireframe reticle, and live green focal-plane contours.
  - **User-Controlled 3D Lighting + Automatic Neutral Studio Fallback**: Full add/toggle/delete control for `Room` (6 HDRI environments) and `Spot`, `Point`, `Area`, and `Sun` lights with shadows and lit 3D background backdrops. Removing all lights seamlessly falls back to a hidden neutral flat studio baseline so scenes never go pitch black.
- **Dual-Level Timeline & Animation Engine**
  - Comp/Shots level and Shot/Layers level with synced left track gutter, grey hover-playhead live preview (independent of the draggable blue playhead), regular boundary trim vs `Alt`-ripple trim, `In`/`Out` preset animations, custom property animation blocks, 17 easing presets + custom cubic Bezier & Spring physics editors, and `Animate` tab support across all layer types, `Effects`, `Room`, and `Light`.
- **34 Adjustment Post-FX, Node View & 15 Per-Layer Effects**
  - HalfFloat HDR ping-pong `PostFXComposer` with a **5-level Dual-Kawase & 13-tap separable Gaussian blur engine** for smooth `Blur`, `Bloom` (`Classic`/`Deep`), and `Glow`, 1-to-1 `Gradient map` multi-stop editor with `256×1` GPU LUT, `Channels` 7-source matrix, `Stop motion` frame quantization, and interactive React Flow `Node view`.
  - 15 per-layer effects (`Liquid glass`, soft SDF `Shadow`, `Glow`, `Bloom`, `Layer blur`, `Backdrop blur`, `Backdrop filters`, `Warp`, `Fabric`, `Screen`, `Agent glow`, `Filters`, `Spectrum`, `Trails`, and Image `Color grade`) shared across Shape, Media, and Text actors.
- **Video Color Grading & Live Broadcast Scopes (`Video ⌥4`)**
  - Real-time GPU grading shader (`Primary`, 4-way `Shadows`/`Midtones`/`Highlights`/`Offset` wheels, 5-tab `Luma`/`R`/`G`/`B`/`Colors` curves, HSL + shape `Mask`, `.cube` 3D LUT loader, `Tone mapping`, `Film` finish, 25 categorized `Looks`, `Denoise`, `Adjustments`, and `Bypass grade (\)`).
  - Live `Parade` (2D density waveform), `Vectorscope` (RGB chroma scatter), and `Histogram` scopes sampled from the post-grade WebGL viewport.
- **Audio DAW (`Audio ⌥3`) & AI Create Studio (`Create ⌥2`)**
  - Multi-track Web Audio DAW with 27 SFX packs, 128 BPM grid/snap, clip slicing/muting, and DSP effect chain (`EQ`, `Compressor`, `Reverb`, `Gain`).
  - Integrated Image, Video, SFX, Music, and Voiceover generation workspace.
- **Projects Dashboard, Sharing & Export**
  - Local IndexedDB persistence + autosave, `/projects` dashboard (workspaces, folders, starring, templates), `/videos` export registry, Figma frame importer, and browser MP4 / GIF / PNG / JPG / WebP export.

---

## Tech Stack

- **Frontend**: React `^19.1.0`, TypeScript `^5.8.3`, Tailwind CSS `^4.1.6`, Radix UI (`@radix-ui/react-*`), Sonner
- **3D & Shaders**: Three.js `^0.176.0` (WebGL2, GLSL ES 3.00 / 1.00), `@xyflow/react` `^12.6.0`, `opentype.js` `^1.3.4`
- **State**: Zustand `^5.0.4` + Immer `^10.1.1`
- **Build**: Vite `^6.3.5` (`@vitejs/plugin-react`, `@tailwindcss/vite`)

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (http://localhost:5173)
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `5173` |
| `npm run typecheck` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npm run lint` | Run TypeScript strict check + repo lint guardrails |
| `npm test` | Run all 15 stage verification suites (`S00`–`S14`) |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |

---

## Project Structure

- `src/engine/` — WebGL2 renderer, Three.js scene graph, lighting, post-FX shaders, blur pyramid, DoF physics, animation evaluator, audio DAW engine, scopes analyzer, and exporters.
- `src/stores/` — 13 focused Zustand stores (`document-store`, `playback-store`, `editor-ui-store`, `video-grade-store`, `daw-store`, etc.).
- `src/components/` — Canvas overlays, floating toolbar, dual-level timeline, right inspector panels, React Flow node graph, modals, and reusable UI primitives (`src/components/ui/`).
- `src/workspaces/` — `Create (⌥2)`, `Audio (⌥3)`, and `Video (⌥4)` full-screen studios.
- `src/routes/` — Client router views (`/editor/:id`, `/projects`, `/videos`, `/templates`, `/sounds/*`, `/points`, `/referrals`).
- `src/tests/` — Stage verification suites (`verify-s00.ts` through `verify-s14.ts`).

For architecture conventions, state management rules, and GPU/WebGL performance guardrails, see [`AGENTS.md`](./AGENTS.md).
