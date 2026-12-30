# System Architecture Blueprint

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Edge["Edge & Hosting"]
        CF["Cloudflare CDN / Turnstile"]
        Vercel["Vercel (Next.js Marketing + Vite Editor SPA)"]
        Railway["Railway ams1 (api.raylight.app)"]
        Supa["Supabase (Auth, Realtime WS, Storage)"]
        MediaCDN["media / cdn / static .raylightcontent.com"]
    end

    subgraph Client["Raylight Editor SPA (React 19 + Vite)"]
        Router["File-Based Router (/projects, /editor/:id, /videos, /templates, /sounds)"]
        DocEngine["Project Document Engine (coerce + migration + undo/redo + versioning)"]
        Stores["Modular Store Slices (Document, Selection, Playback, Iris, Media, WebGL, Eyedropper, Share)"]
        
        subgraph Engines["Core Runtime Engines"]
            GL["3D WebGL Engine (Three.js + WebGLCanvas + OffscreenRenderHost)"]
            Anim["Declarative Animation & Easing Engine (Relative/Pinned + Bezier/Spring)"]
            Timeline["Dual-Level Timeline Engine (Comp Shots + Shot Layer/Light/Camera Lanes)"]
            Graph["Node Effect Graph Engine (@xyflow/react + 34 Shaders)"]
            Export["Export & Capture Pipeline (WebCodecs/WASM/Workers + Cloud Pro Codecs)"]
            Iris["Iris AI Controller (iris-0.10-merged + Tab Predictions + MCP)"]
        end

        subgraph UI["Editor Shell UI (Tailwind v4 + Radix/shadcn)"]
            Left["Left Sidebar (Project Menu, File/Assets/Agent Tabs, Layers Tree, Insert Browser)"]
            Center["Center Viewport (WebGL Canvas, Floating Toolbar, Design/Animate Mode)"]
            Bottom["Bottom Dock (Transport Bar, Timeline / Node View)"]
            Right["Right Inspector (Design/Animate Tabs, Share, Export, Account)"]
        end
    end

    CF --> Vercel
    CF --> Railway
    Client <-->|"REST + WS"| Railway
    Client <-->|"Auth + Realtime + Uploads"| Supa
    Client <-->|"Media / Posters / Fonts"| MediaCDN
    UI <--> Stores
    Stores <--> DocEngine
    DocEngine --> Engines
    Engines --> GL
    GL --> Export
```

---

## 2. Multi-Level Product & Workspace Hierarchy

Raylight organizes the entire product across **three nested navigational axes** `[OBSERVED]`:

### Axis A: Top-Level Platform Areas (Dashboard Area Switcher)
1. **Creative** — Projects (`/projects`), Folders, Profile, Videos (`/videos`), My Content/Templates (`/templates`), Sounds (`/sounds`), Referral Links (`/referrals`), Points (`/points`).
2. **Marketplace** — Templates, designs, audio, and community assets.
3. **API** — Programmatic video generation from code, webhooks, and API keys.

### Axis B: Editor Workspaces (Project Menu `⌥1` – `⌥4`)
1. **Canvas (`⌥1`)** (`topbar.workspace.canvas`) — Primary infinite canvas & motion-design composition editor.
2. **Create (`⌥2`)** (`topbar.workspace.generate`) — Generative media creation workspace `[INFERRED]`.
3. **Audio (`⌥3`)** — Audio / SFX / music workspace (listed in Keyboard Shortcuts modal).
4. **Video (`⌥4`)** (`topbar.workspace.footage`) — Footage & color grading workspace (shortcuts include `\` *"Hold for ungraded picture"*).

### Axis C: Spatial & Temporal Composition Hierarchy (Inside `Canvas`)
```mermaid
flowchart LR
    Project["Project (/editor/:id)"] --> Canvas["Infinite Canvas (Pan/Zoom, Guides)"]
    Canvas --> Comp["Comp (F) — Timed 3D Video Comp"]
    Canvas --> Screen["Screen (⌥F) — Interactive/UI Screen"]
    Canvas --> Frame["Frame (⇧F) — Static/Nested Design Frame"]
    Comp --> Shot["Shots (Shot 1..N) — Sequential Timeline Blocks"]
    Shot --> Layers["Layer Tree (Effects, Group, Shapes, Image/Video, Text, 3D Model)"]
    Shot --> Scene["3D Scene Actors (Camera, Room, Spot/Point/Area/Sun Lights)"]
    Layers --> AnimBlocks["Animation Blocks (Position, Tilt, Scale, Opacity, Shimmer, In/Out...)"]
    Layers --> LayerFX["Per-Layer Effects (e.g., Liquid Glass, Stroke, Mask, Device Frame)"]
    Shot --> FXGraph["Effects Adjustment Layer -> Node Graph (34 Post-FX)"]
```

---

## 3. Editor Shell Component Hierarchy Tree

Measured at `1049 × 626` viewport `[OBSERVED]`:

- **Level 1 — Application Shell (`<div id="root">` → `h-svh w-screen flex overflow-hidden bg-background`)**
  - `LeftSidebar` (`<aside>`, `224 × 626`, resizable via `Resize left sidebar` `6px` separator)
    - `ProjectHeader` (`223 × 40`): `ProjectMenu` (`topbar.project-menu`), `SearchToggle` (`layers.search-toggle`), `InsertElementToggle` (`layers.insert-element`)
    - `SidebarModeTabs` (`223 × 40`): `File` (`layers.tab.file`), `Assets` (`layers.tab.assets`), `OpenAgent` (`layers.tab.agent`)
    - `BreadcrumbBar` (`223 × 32.5`): `BackToCanvas` (`layers.back-to-canvas`, `"Canvas / Comp 1"`)
    - `SidebarBody` (`223 × 513.5`, Radix `ScrollArea`): switches between `LayersTree`, `ElementsInsertBrowser`, `AssetsMediaLibrary`, and `IrisAgentPanel`
  - `CenterColumn` (`flex-1 flex-col`, `569 × 626`)
    - `CanvasViewport` (`<main>`, `569 × 405` in Animate mode; `569 × 626` in Design mode)
      - `CanvasContextMenuTrigger` → `WebGLCanvasContainer` (`--canvas: #1e1e1e`) → `<canvas>`
      - `FloatingCanvasToolbar` (`551.2 × 40`, bottom-anchored or left-anchored via Editor Settings)
      - `HelpMenuTrigger` (`?`, `help.open`, floating bottom-right)
    - `BottomDock` (`569 × 221`, hidden in Design mode & Canvas overview; resizable via `timeline.resize` `8px` separator)
      - `TransportBar` (`569 × 40`): `PlayPause` (`transport.play`), `PanelSwitcher` (`Timeline` / `Node view`), `TimelineZoomSlider` (`transport.zoom`)
      - `TimelineWorkspace` (`569 × 180`): Comp-level Shot Track OR Shot-level Multi-Lane Track + `timeline.scroll-to-playhead`
      - OR `EffectGraphWorkspace` (`data-effect-graph`, `@xyflow/react` canvas + `Add effects layer` + `Fit the graph`)
  - `RightInspector` (`<aside>`, `256 × 626`, resizable via `Resize sidebar` `6px` separator)
    - `InspectorHeader` (`255 × 40`): `UserMenu` (`topbar.user-menu.open`), `ShareTrigger` (`share.open`), `ExportTrigger` (`export.open`)
    - `InspectorTabs` (Animate mode when element selected): `Design` (`sidebar.tab.design`) | `Animate` (`sidebar.tab.animate`)
    - `PropertySections` (`ScrollArea`): dynamically renders sections for Canvas/Comp/Shot/Effects/Group/Shape/Image/Text/AnimationBlock
  - **Portals & Overlays (`body` end)**:
    - `SonnerToaster` (`<section aria-label="Notifications alt+T">`)
    - Radix `Dialog`s (`Export`, `Share`, `EditorSettings`, `KeyboardShortcuts`, `CommandMenu`, `VersionHistory`, `TwoFactorChallenge`, `SetupAutoTopupDialog`)
    - Radix `Popover`s (`ColorPicker`, `EasingCurveEditor`, `SpringEditor`, `EffectSettings`, `PresetCombobox`)
    - Radix `ContextMenu`s (Canvas, Layer Row, Shot Block, Animation Block)

---

## 4. State Management & Data Flow Architecture

Observed modular store chunks (`*-store-*.js`) plus document lifecycle modules (`project-document`, `document-format-migration`, `coerce-project-document`) `[OBSERVED/INFERRED]`:

| Store / Slice | Responsibility | Persistence / Sync |
|---|---|---|
| **Project Document Store** `[INFERRED]` | Canonical normalized tree of Comps, Screens, Frames, Shots, Layers, AnimationBlocks, EffectNodes, Lights, Camera, Assets; schema coercion & migration; Undo/Redo history stack (`⌘Z / ⌘⇧Z`) | Auto-synced to `api.raylight.app` + Version History snapshots |
| **Playback & Transport Store** `[INFERRED]` | `isPlaying`, `currentTime` (seconds/frames), `playbackRate` (J/K/L 2x/4x/8x), `activeCompId`, `activeShotId`, `timelineZoom`, `followPlayhead` | Ephemeral session state |
| **Selection & Tool Store** `[INFERRED]` | `activeTool` (`V, K, H, ⇧F, Y, G, ⇧C, X, R, O, T, P, C, F, E, I`), `canvasMode` (`design` \| `animate`), `bottomPanel` (`timeline` \| `node-view`), `selectedIds[]`, `hoveredId` | Ephemeral session state |
| **`webgl-availability-store`** `[OBSERVED]` | Tracks WebGL/WebGL2 context health, context-loss recovery, `Current` vs `New engine` renderer flag, preview resolution (`Full/Half/Quarter`) | Local preference + runtime probe |
| **`agent-presence-store`** `[OBSERVED]` | Iris AI active presence indicator, streaming/thinking state, ghost-wave preview overlays (`Tab` to preview/accept) | Realtime / `api.raylight.app/iris/*` |
| **`audio-player-store`** `[OBSERVED]` | Audio asset preview playback, waveform scrubbing (`SoundWaveform`, `AudioPlayerBar`), `video-audio-buffer` sync | Ephemeral |
| **`media-library-view-store`** `[OBSERVED]` | Assets tab search query, usage filter, grid/list mode, tile size, sort order | Local UI preference |
| **`projects-view-store`** `[OBSERVED]` | Dashboard filters (`Type`, `Owner`, `Starred`), sort (`Last edited`, `Newest`, `Name`), grid/list view, active workspace/folder | Local UI preference + `/projects` API |
| **`version-preview-store`** `[OBSERVED]` | Version history read-only snapshot preview and restore state | `api.raylight.app` version endpoints |
| **`eyedropper-store`** `[OBSERVED]` | Eyedropper (`I`) sampling state across canvas/color pickers | Ephemeral |
| **`share-publish-store`** `[OBSERVED]` | Share dialog invites, link visibility (`Anyone`/`No access`), edit/remix links, template publishing state | `api.raylight.app` share endpoints |
