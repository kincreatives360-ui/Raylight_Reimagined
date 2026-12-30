# Engine Deep Dive: Effect Node Graph, Export Pipeline & Iris AI

## 1. Node-Based Post-Processing Effect Graph (`Node view`)

Toggling `Node view` (`transport.panel.node-view`) replaces the Timeline tracks with `<div data-effect-graph="" data-ui-mode="motion-design">` powered by **React Flow (`@xyflow/react`)** (confirmed via `--xy-edge-*`, `--xy-node-*`, `--xy-minimap-*` CSS tokens and `.effect-graph-canvas` with `<canvas>` + Bezier `<svg>` edges) `[OBSERVED]`.

```mermaid
flowchart LR
    In["Stack Input Node\n(Below · 7 layers + background)"] --> E1["Color grade\n[Where: Everywhere]"]
    E1 --> E2["Depth of field\n[Where: Everywhere]"]
    E2 --> E3["Bloom\n[Where: Everywhere]"]
    E3 --> E4["Vignette\n[Where: Everywhere]"]
    E4 --> E5["Color split\n[Where: Everywhere]"]
    E5 --> E6["Edge fade\n[Where: Everywhere]"]
    E6 --> Out["Stack Output Node\n(Effects · 100 %)\n[+ Add effect]"]
```

### Node Graph Mechanics `[OBSERVED]`
- **Toolbar:** `Add effects layer` (`effect-graph.add-effects-layer`), `Fit the graph` (`effect-graph.fit`).
- **Node Types:**
  1. `effect-graph.stack-input-node`: Represents the rendered scene composite beneath the adjustment layer (`Below · N layers + background`).
  2. `effect-graph.effect-node`: Individual shader pass with toggleable eye (`effect-graph.effect-node.visibility`), effect selector/settings, and a **mask/source socket** (`effect-graph.socket.source`, default `Where: Everywhere` — lets an effect be scoped/masked to specific layers or mattes `[INFERRED]`).
  3. `effect-graph.stack-output-node`: Final adjustment blend (`Effects · 100 %` strength) + quick `+ Add effect` button.
- **Complete Catalog of 34 Post-Processing Effects (`Add effect` picker) `[OBSERVED]`:**
  - *Camera & Optics:* `Depth of field`, `Motion blur`, `Lens distortion`, `Fisheye`, `Vignette`, `Edge fade`, `Streak blur`, `Blur`
  - *Light & Glow:* `Bloom`, `Glow`, `Atmosphere`
  - *Color & Grading:* `Color grade`, `Levels`, `Brightness`, `Contrast`, `Saturate`, `Hue rotate`, `Tint`, `Fill`, `Gradient map`, `Grayscale`, `Sepia`, `Invert`, `Channels`
  - *Stylization & Distortion:* `Film grain`, `Color split`, `RGB split`, `Glitch`, `Ghost`, `Stop motion`, `Displace`, `Glass`, `Transform`, `Gradient wipe`
- **Per-Layer Effects:** Individual layers (e.g., `Rectangle`) also support dedicated layer effects such as **`Liquid glass`** (refractive frosted glass shader `[OBSERVED]`).

---

## 2. Hybrid Client + Cloud Export & Capture Pipeline

Evidenced by `warm-export-encoder-BGWSoZKY.js`, `ensure-aac-encoder-BLOrw_DL.js`, `retryable-export-error-C84v_HdD.js`, `ImageExportCapture-CotBWUwO.js`, `ThumbnailCaptureDriver-BufmS66u.js`, CSP `'wasm-unsafe-eval'` + `worker-src blob:` + `screen-wake-lock`, and the live Export modal `[OBSERVED]`:

```mermaid
flowchart TD
    Trigger["Export Modal (export.open)"] --> Format{"Format"}
    Format -->|"MP4 / Pro Codecs"| Route{"Execution Target"}
    Route -->|"Standard MP4 / VP9 10-bit"| ClientEnc["In-Browser Pipeline\n(OffscreenRenderHost -> WebCodecs/WASM + AAC Encoder + Web Worker)"]
    Route -->|"ProRes / DNxHR / HEVC / H.264 10-bit / 4K"| CloudEnc["Cloud Render Pipeline [INFERRED]\n(Paid Tier / api.raylight.app)"]
    Format -->|"GIF"| GifEnc["GIF Pipeline (15/30fps, 480p-1080p, 256-color palette opt, loop toggle)"]
    Format -->|"Image"| ImgEnc["ImageExportCapture\n(OffscreenRenderHost -> 1x/2x/3x PNG/JPG/WebP -> File or Clipboard)"]
    ClientEnc --> Delivery["Download File + Optional Shareable Export Link (New link / No link)"]
    CloudEnc --> Delivery
```

### Complete Export Matrix `[OBSERVED]`
- **Video (`MP4` tab):**
  - **7 Codecs (`Pro formats` toggle):**
    1. `Standard MP4` (default, plays everywhere)
    2. `ProRes 422 HQ` (`Paid`, 10-bit 4:2:2 master)
    3. `ProRes 4444` (`Paid`, 10-bit 4:4:4 opaque master)
    4. `DNxHR HQX` (`Paid`, 10-bit 4:2:2 Avid/broadcast)
    5. `HEVC 10-bit` (`Paid`, QuickTime/Safari delivery)
    6. `H.264 10-bit` (`Paid`, NLE editing)
    7. `VP9 10-bit` (`In browser`, 10-bit WebM encoded locally in browser)
  - **Frame Rate:** `24`, `25`, `30`, `50`, `60` fps
  - **Resolution:** `720p`, `1080p`, `4K` (`Paid`)
  - **Compression Presets:** `Studio`, `Social Media`, `Web`, `Web (Low)`
  - **Watermark / Badge:** `Keep badge (free)` | `Remove badge · 500 credits`
  - **Shareable Export Link:** Visibility (`Anyone with the link` | `Only me`), Mode (`New link` | `No link`)
- **GIF (`GIF` tab):**
  - **Frame Rate:** `15`, `30` fps | **Resolution:** `480p`, `720p`, `1080p`
  - **Options:** `High quality (slower export)` (optimized 256-color palette), `Disable loop`
  - **Badge:** `Keep badge (free)` | `Remove badge · 500 credits`
- **Image (`Image` tab / `Export image` in Design mode):**
  - Exports exact frame at playhead.
  - **Scale:** `1x`, `2x` (`Paid`), `3x` (`Paid`) | **Format:** `PNG`, `JPG`, `WebP`
  - **Destination:** `File` (download) | `Clipboard` (`clipboard-write`)
  - **Badge:** `Keep badge (free)` | `Remove badge · 100 credits`

---

## 3. Iris AI Agent, Proactive Sidekick & MCP Integration

Raylight integrates AI across **three distinct interaction surfaces** `[OBSERVED]`:

1. **Iris Sidebar Agent (`layers.tab.agent`):**
   - Full conversational editor panel: `New chat` (`agent.new-chat`), `Conversation history` (`agent.history`), `Open agent view` (`agent.view.open` / `command.toggle-agent-view`), `Ask for changes` composer (`agent.input`), `Attach image` (`agent.attach`), `Send` (`agent.send`).
   - Monetized via **AI Credits** (`X-Agent-Credits-Charged` & `X-Agent-Credits-Remaining` response headers, `SetupAutoTopupDialog`, `Upgrade`, `Buy credits`).
2. **Iris Proactive Edit Predictions & Sidekick (`iris-controller`, `iris-allowance`, model `iris-0.10-merged`):**
   - `POST https://api.raylight.app/iris/touch` maintains an always-on session (`alwaysOn: true`, `model: "iris-0.10-merged"`).
   - **Tab-Completion UX (`Editor Settings > Iris`):** *"After your edits, Iris guesses your next one. Tab previews it, Tab again keeps it, Esc dismisses it."* Configurable frequency (`How often: Sometimes`). Visualized with `iris-ghost-wave`, `iris-hint-enter`, `agent-presence-sweep` CSS animations.
   - **Allowance:** 50 starter Iris edits, then 10/week on free tier (*"Only suggestions you take count"*).
   - **Canvas Sidekick:** Quick-trigger `/` (`Ask the sidekick`) on Comp headers in Canvas overview.
3. **External Agent / MCP Integration (`https://www.raylight.app/mcp`):**
   - Highlighted in the right sidebar on Canvas overview & empty projects: *"Bring agents to Raylight — Agents can edit your shots or build videos from scratch with MCP tools."*
   - Combined with the `/projects` **API Area** (*"Videos from your code, webhooks and keys"*), Raylight exposes programmatic scene authoring both to external AI agents (MCP) and developer code (REST/Webhooks).
