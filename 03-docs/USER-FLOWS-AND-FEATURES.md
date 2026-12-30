# User Flows, Sitemap, Command Menu & Keyboard Map

## 1. Sitemap & Screen Inventory `[OBSERVED]`

| ID | Route / Surface | Description | Key States |
|---|---|---|---|
| `S-01` | `/` | Next.js Marketing & Landing site | Public, CTA to sign in / app |
| `S-02` | `/projects` | Creative Dashboard (Workspaces, Folders, Project Grid/List, Filters, Sort, `+ New project`) | Populated, Filtered, Grid/List, Workspace switcher |
| `S-03` | `/videos` | Exported videos library | Accessible from Dashboard & Project Menu |
| `S-04` | `/templates` | My Content / Published templates | Accessible from Dashboard |
| `S-05` | `/sounds` | Sounds / Audio library | Accessible from Dashboard |
| `S-06` | `/referrals`, `/points` | Creator growth (Links & Points) | Accessible from Dashboard |
| `S-07` | `/editor/:id` (Empty) | Empty project onboarding canvas (`Draw a comp`, `Quickstart`, `Import from After Effects Beta`, `Draw a screen`, `Import from Figma`, `Set up agents` MCP) | First-run onboarding |
| `S-08` | `/editor/:id` (Canvas Overview) | Infinite canvas showing Comps/Screens/Frames, layout grids, zoom controls | Multi-comp spatial overview |
| `S-09` | `/editor/:id` (Comp — Animate) | Active Comp 3D viewport + Left Layers/Assets/Iris + Right Design/Animate Inspector + Bottom Timeline | Comp-level shots, Shot-level tracks, Playing/Paused |
| `S-10` | `/editor/:id` (Comp — Node View) | Bottom dock switched to `@xyflow/react` post-processing effect graph | Effects graph editing |
| `S-11` | `/editor/:id` (Comp — Design) | Full-height canvas with off-frame ghosting, no timeline, image export | Static/layout design mode |
| `S-12` | `/mcp`, `/academy` | External MCP setup docs & Raylight Academy | Linked from Editor & Help |

---

## 2. Core End-to-End User Flows

### Flow A: Project Creation & Import Onboarding
```mermaid
flowchart LR
    Dash["/projects Dashboard"] -->|"+ New project"| Empty["/editor/:uuid (Empty Canvas)"]
    Empty -->|"Draw a comp (F)"| Comp["New 16:9 3D Comp"]
    Empty -->|"Quickstart"| Template["Guided Comp Setup"]
    Empty -->|"Import from After Effects (.aep Beta)"| AEP["Parse .aep -> Comps/Layers"]
    Empty -->|"Draw a screen (⌥F) / Import from Figma"| Screen["Screen Layer / Figma Frames"]
    Empty -->|"Set up agents (/mcp)"| MCP["Connect External AI Agent"]
```

### Flow B: 3D Motion-Design Authoring Loop
```mermaid
flowchart TD
    Canvas["Canvas Overview"] -->|"Double-click Comp / Enter"| Comp["Comp (Animate Mode)"]
    Comp -->|"Insert Element / Toolbar / Upload"| Add["Add Layer (Image/Device, Shape, Text, 3D Model, Light)"]
    Add -->|"Toggle Design Mode"| Layout["Position in 3D (X/Y/Z, Tilt X/Y, Lock to plane, Device Frame, Liquid Glass)"]
    Layout -->|"Toggle Animate Mode"| Anim["Select Shot -> Add Animation Blocks (Settle/Away, Relative/Pinned) + Bezier/Spring Easing"]
    Anim -->|"Switch to Node View"| PostFX["Chain 34 Post-Processing Shaders (DOF, Bloom, Color Grade, Vignette) with Masks"]
    PostFX -->|"Tab (Iris) or Iris Sidebar"| AI["Accept Proactive Iris Suggestions or Prompt Agent"]
    AI -->|"Export / Share"| Out["Render MP4/ProRes/VP9/GIF/PNG + Share/Remix Link"]
```

---

## 3. Command Menu (`toolbar.command-menu` — 37 Commands) `[OBSERVED]`

- **Project:** `New project`, `Switch project`, `Delete project`, `Export as MP4`
- **Canvas:** `Go to comp...`, `Split layers (X)`, `Back to canvas (Esc)`
- **Playback:** `Play / Pause (Space)`, `Go to start (Home)`, `Go to end (End)`
- **Timeline:** `Zoom in (⌘+)`, `Zoom out (⌘−)`, `Fit to view (⇧Z)`
- **Tools:** `Select tool (V)`, `Cut tool (⇧C)`
- **Edit:** `Split selected at playhead (⌘B)`, `Split everything at playhead (⌘⇧B)`, `Duplicate (⌘D)`, `Delete (Del)`, `Undo (⌘Z)`, `Redo (⌘⇧Z)`, `Cut (⌘X)`, `Copy (⌘C)`, `Paste (⌘V)`, `Deselect all (Esc)`
- **Add:** `Add shot`, `Add text`, `Add effects layer (E)`
- **View:** `Hide sidebar`, `Hide timeline`, `Hide canvas`, `Hide comments (⌥C)`, `Enter preview mode`, `Enter agent view`
- **Theme:** `Light theme`, `Dark theme`, `System theme`
- **Help:** `Keyboard shortcuts`, `Editor settings`

---

## 4. Editor Settings (`4 Tabs`) `[OBSERVED]`

| Tab | Setting | Options |
|---|---|---|
| **Canvas** | Preview resolution | `Full` \| `Half` \| `Quarter` |
| **Canvas** | Renderer | `Current` \| `New engine` |
| **Canvas** | Toolbar position | `Bottom` \| `Left` |
| **Canvas** | Rulers | `Hidden` \| `Shown` |
| **Timeline** | Time format | `Seconds` (`1.73s`) \| `Frames` (`1:22`) |
| **Timeline** | Block labels | `Hidden` \| `Shown` |
| **Timeline** | Block curves | `Shown` \| `On hover` \| `Hidden` |
| **Timeline** | Follow playhead | `Follow` \| `Stay put` |
| **Panels** | Field labels | `Shown` \| `Hidden` |
| **Panels** | Jump to layer on select | `Off` \| `On` |
| **Iris** | Proactive suggestions | `How often`: `Sometimes` (+ allowance counter & Billing link) |

---

## 5. Complete Keyboard Shortcut Reference (12 Categories) `[OBSERVED]`

| Category | Bindings |
|---|---|
| **Workspaces** | Canvas `⌥1` · Create `⌥2` · Audio `⌥3` · Video `⌥4` |
| **Canvas & Comps** | Comp `F` · Frame `⇧F` · Sidekick `/` · Effects layer `E` · Open comp `Enter` · Play screen `⌥⌘Enter` · Back `Esc` · Zoom `⌘+/−`, Fit `⇧1`, Selection `⇧2`, 100% `⌘0`, Hold `Z` · Layout guides `⇧G` · Pixel grid `⇧'` · Snap grid `⇧⌘'` · Copy/paste props `⌥⌘C / ⌥⌘V` |
| **Playback** | Play/Pause `Space` / `P` · Forward (2x/4x/8x) `L` · Backward `J` · Stop `K` · Step `K+J/L` · Ungraded picture (Video) `\` |
| **Navigation** | Start `Home/0` · End `End` · Nudge `←/→` · Jump `⇧←/→` · Prev/next shot `↑/↓` |
| **Tools** | Select (plane) `V` · Scale `K` · Move (screen) `G` · Tilt `Y` · Hand `H` · Orbit `⇧F` · Cut `⇧C` · Split layers `X` · Animate `⇧A` · Text `T` · Rect `R` · Ellipse `O` · Line `L` · Arrow `⇧L` · Comment `C` (`⌥C` toggle) · Eyedropper `I` · Camera move `Tab` |
| **Timeline Editing** | Split selected `⌘B` · Split all `⌘⇧B` · Trim in `Q` · Trim out `W` · Slide 1f/5f `⌥, / ⌥.` · Slide drag `⌥⌘ Drag` · Insert & push `⌘ Drop` · Marker `M` · Next/prev marker `⇧M / ⌘⇧M` · Edit block easing `Enter` · Stagger clips `⌥ Drag` · Timeline fit `⇧Z` |
| **Number Fields** | Scrub `Drag label` · 10× `⇧ Drag` · 0.1× `⌥ Drag` · Cancel `Esc` · ±1/±10 `↑/↓`, `⇧↑/↓` · Math `100/4, 50%, +10` |
| **Layers & Align** | Group/Ungroup `⌘G / ⌘⇧G` · Frame `⌥⌘G` · Auto layout `⌘⇧A` · Order `] / [` · Front/back `⌘] / ⌘[` · Opacity `1–9` · Hide `⌘⇧H` · Lock `⇧⌘L` · Align L/R/T/B `⌥A/D/W/S` · Centers `⌥H/V` · Distribute `⌥⇧H/V` · Tidy `⌃⌥T` · Move onto one plane `⌥P` · Flip `⇧H/V` |
| **Text** | Size `⌘⇧>/<` · Weight `⌥⌘>/<` · Tracking `⌥>/<` · Leading `⌥⇧>/<` · Align `⌥⌘L/T/R/J` · Bold (Design) `⌘B` · Underline `⌘U` · Strike `⌘⇧X` |
| **General** | Undo `⌘Z` · Redo `⌘⇧Z` · Select all `⌘A` · Duplicate `⌘D` · Copy/Cut/Paste `⌘C/X/V` · Delete `⌫` |
