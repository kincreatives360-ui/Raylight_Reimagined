# Stage S05 — Left Sidebar, Layers Tree, Insert Browser, Assets, Version History & Comments

**Standalone Deliverable:** Complete Left Sidebar (`224px`) with Project Menu, `File / Assets / Agent` tabs, `Canvas / Comp 1` breadcrumb, searchable/draggable Layers Tree, 18-item Layer & 20-item Canvas context menus, 8-category Insert Element Browser (with 9 icon packs), Assets Library with live usage badges, plus right-sidebar `Version history (⌘⌥S)` and `Comments (C)` panels.  
**Prerequisites:** Stage `S00` (`F-003`, `F-004`, `F-007`), Stage `S01` (`F-010`, `F-011`, `F-014`, `F-015`).  
**Reference Docs:** `05-engines/LAYERS-AND-INSPECTOR-SYSTEM.md`, `05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md` §4.

---

## Atomic Build Cards (`F-038`–`F-044`)

### [S05] F-038 Project Menu (`topbar.project-menu`) & View Submenu
- **Depends on:** F-004, F-008 | **Priority:** P0 | **Files:** `src/components/sidebar/ProjectMenu.tsx`
- **Goal:** Build the top-left `Project menu` dropdown with Workspace switchers (`Canvas ⌥1`, `Create ⌥2`, `Audio ⌥3`, `Video ⌥4`), `Back to projects`, `New project`, `Videos`, `Open -> After Effects (.aep) Beta`, `Duplicate`, `Comments`, `Version history`, `View` submenu (9 toggles: sidebars, timeline, canvas, pixel grid `⇧'`, snap `⇧⌘'`, layout guides `⇧G`, safe zones, preview mode), and `Editor settings`.
- **Accept:** `[ ] Every View checkbox toggles its corresponding shell/canvas feature live`
- **Out of scope:** `.aep` file parser (`S10`).

### [S05] F-039 Layers Tree Hierarchy, Breadcrumb, Search, Lock & Visibility
- **Depends on:** F-003, F-010, F-011 | **Priority:** P0 | **Files:** `src/components/sidebar/LayersTree.tsx`, `src/components/sidebar/LayerRow.tsx`
- **Goal:** Build the `File` tab tree (`207 × 25px` rows inside Radix `ScrollArea`) with `Back to canvas` breadcrumb (`layers.back-to-canvas`), inline `Search layers` (`layers.search-toggle`), semantic layer icons (`--color-shot/adjustment/shape/asset-layer/text`), expand/collapse chevrons, inline lock (`⇧⌘L`) & visibility (`⌘⇧H`), and drag-and-drop reparenting/reordering.
- **Accept:** `[ ] Dragging layers in/out of Groups updates tree & 3D scene in 1 undoable step` · `[ ] Search filters rows live`
- **Out of scope:** Context menus (`F-040`).

### [S05] F-040 Layer Row (18) & Canvas Viewport (20) Context Menus
- **Depends on:** F-004, F-010, F-039 | **Priority:** P0 | **Files:** `src/components/menus/LayerContextMenu.tsx`, `src/components/menus/CanvasContextMenu.tsx`
- **Goal:** Implement all **18 Layer Row** context items (`Rename, Hide, Lock ⇧⌘L, Pin to top, Group ⌘G, Flatten ⌘E, Combine, Outline stroke ⌥⌘O, Use as mask ^⌘M, Copy/Paste effects, Bring to front, Send to back, Move to canvas, Animate, Copy/Paste animation, Delete ⌫`) and **20 Canvas** context items (adding `Frame selection ⌥⌘G, Arrange as, Repeat, Ungroup ⇧⌘G, Align, Make component ⌥⌘K, Animate last change ⇧K, Copy/Paste as, Forward ], Backward [`).
- **Accept:** `[ ] Every enabled action executes cleanly and supports ⌘Z undo` · `[ ] Paste items auto-disable when clipboard is empty`
- **Out of scope:** Timeline context menus (`S07`).

### [S05] F-041 Insert Element Browser (`layers.insert-element` — 8 Categories + 9 Icon Packs)
- **Depends on:** F-004, F-009 | **Priority:** P1 | **Files:** `src/components/sidebar/InsertElementBrowser.tsx`, `src/data/element-catalog.ts`
- **Goal:** Build the sidebar Insert Element browser with 8 categories (`Icons, Components, SFX, Music, Shaders, Shapes, Media, Brand`) and flyout supporting 9 icon libraries (`Lucide, Tabler, Hugeicons, Material, Phosphor, Heroicons, BoxIcons, Bootstrap, Remix`).
- **Accept:** `[ ] Clicking any icon/shape/shader inserts it into the active shot and selects it`
- **Out of scope:** Project uploaded assets (`F-042`).

### [S05] F-042 Project Assets Library Tab (`layers.tab.assets`)
- **Depends on:** F-014, F-031 | **Priority:** P1 | **Files:** `src/components/sidebar/AssetsLibraryTab.tsx`
- **Goal:** Build `Assets` tab with `Search assets`, `Filter (Usage)`, `Display options` (`Grid/List`, `Tile size`, `Show file info`, `Order by: Newest first`), `Upload or new folder` (`Upload files…`, `New folder`), and `media.item` cards showing live usage count badges (`× 2`).
- **Accept:** `[ ] Uploading an image/video/audio adds it to ProjectDocument.assets and increments usage badge on placement`
- **Out of scope:** AI generation (`S11`).

### [S05] F-043 Version History Right Panel (`⌘⌥S`) & Snapshot Preview/Restore
- **Depends on:** F-010, F-015 | **Priority:** P1 | **Files:** `src/components/sidebar/VersionHistoryPanel.tsx`
- **Goal:** Build the right-sidebar `Version history` panel (`Add to version history`, `Current version`, collapsible `N autosave versions`, timestamped entries with author avatar, read-only preview mode via `version-preview-store`, and `Restore`).
- **Accept:** `[ ] Clicking a past snapshot previews the scene read-only; closing restores current state`
- **Out of scope:** Server multi-user merge.

### [S05] F-044 Comments Panel (`C`, `⌥C`) & Pinned Canvas Comment Threads
- **Depends on:** F-011, F-015 | **Priority:** P1 | **Files:** `src/components/sidebar/CommentsPanel.tsx`, `src/components/canvas/CommentPinsOverlay.tsx`
- **Goal:** Implement `Comment tool (C)` pinning comments to a layer + playhead timestamp, `⌥C` visibility toggle, and right-sidebar `Comments` panel with `Sort` (`Film time, Newest, Last activity, Unread first`) and `Show` (`Resolved threads, Only my threads`).
- **Accept:** `[ ] Clicking a comment seeks playhead to its Film time and highlights the pinned layer`
- **Out of scope:** Email alerts.

---

## Stage S05 Standalone Verification Gate
- [ ] User can build, nest, search, lock, hide, reorder, group, and delete a multi-shot hierarchy (`Shot 1..4` with `Effects`, `Group`, `Rectangle`, `Image`, `Text`), upload assets with usage badges, save a `⌘⌥S` version snapshot, and pin a comment.
