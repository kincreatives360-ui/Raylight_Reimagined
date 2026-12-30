# Stage S07 — Dual-Level Timeline Engine

**Standalone Deliverable:** Complete `221px` resizable Bottom Timeline supporting Comp-level sequential Shot blocks, one-click Shot-level drill-down (`Esc` back up) with synchronized track gutter, collapsible animation sub-lanes, `Camera`/`Room`/`Light`/`Spot` lanes, J/K/L shuttle playback, Seconds vs. Frames ruler, NLE editing (`Split`, `Trim`, `Slide`, `Stagger`, `Markers`), and Zoom/Follow Playhead.  
**Prerequisites:** Stage `S00` (`F-004`, `F-007`), Stage `S01` (`F-010`, `F-012`, `F-014`), Stage `S05` (`F-039`).  
**Reference Docs:** `05-engines/TIMELINE-AND-ANIMATION-ENGINE.md` §1.

---

## Atomic Build Cards (`F-053`–`F-059`)

### [S07] F-053 Transport Bar, Play/Pause & NLE J/K/L Shuttle Controller
- **Depends on:** F-004, F-012 | **Priority:** P0 | **Files:** `src/components/timeline/TransportBar.tsx`
- **Goal:** Build the `40px` transport bar (`transport.play`, `Timeline | Node view` toggle `transport.panel.*`, `Timeline zoom` Radix slider `transport.zoom`) wired to `Space/P`, `J/K/L (2x/4x/8x)`, `K+J/L` frame step, `Home/End`, `←/→`, `⇧←/→`, and `↑/↓` prev/next shot.
- **Accept:** `[ ] L steps 1x->2x->4x->8x forward; J reverses; K halts immediately`
- **Out of scope:** Audio DAW BPM bar (`S12`).

### [S07] F-054 Adaptive Ruler (`Seconds` vs `Frames`) & Scrubbable Playhead
- **Depends on:** F-012, F-053 | **Priority:** P0 | **Files:** `src/components/timeline/TimelineRuler.tsx`, `src/components/timeline/Playhead.tsx`
- **Goal:** Render adaptive time ticks (`0s · 5s · 10s · 15s` at Comp level; `0s..7s` at Shot level) with `--primary` playhead pill (`1.73s` or `1:22` frames), full-height hairline, and 60fps pointer scrubbing.
- **Accept:** `[ ] Switching Editor Settings > Timeline > Time updates ruler & pill instantly`
- **Out of scope:** Shot blocks (`F-055`).

### [S07] F-055 Comp-Level Shot Blocks, Trim Handles & 8-Item Context Menu
- **Depends on:** F-010, F-054 | **Priority:** P0 | **Files:** `src/components/timeline/ShotTrack.tsx`, `src/components/timeline/ShotBlock.tsx`
- **Goal:** Render `30px` sequential `timeline.shot-block` cards styled with `border-(--layer-color)` (`--color-asset-layer` / `--color-text`), `12×26px` `resize-start` / `resize-end` handles, and 8-item context menu (`Cut ⌘X, Copy ⌘C, Duplicate ⌘D, Move..., Rename, Swap source, Crop, Delete ⌫`).
- **Accept:** `[ ] Trimming handle ripples downstream shots and commits 1 undo entry`
- **Out of scope:** Shot drill-down (`F-056`).

### [S07] F-056 Shot-Level Drill-Down & Synchronized Track Label Gutter
- **Depends on:** F-039, F-055 | **Priority:** P0 | **Files:** `src/components/timeline/ShotTimelineView.tsx`, `src/components/timeline/TrackGutter.tsx`
- **Goal:** Clicking a `timeline.shot-block` drills into Shot-level tracks with a locked-scroll left Track Gutter (`Effects`, `Group` w/ collapse & focus-group, `Image/Shape/Text` w/ collapse animation lanes, `Camera`, `Room`, `Light`, `Spot`); `Esc` returns to Comp-level shots.
- **Accept:** `[ ] Gutter and track canvas scroll vertically in 1:1 lockstep with 0 lag`
- **Out of scope:** Animation blocks (`F-057`).

### [S07] F-057 Layer Clip Blocks, Animation Sub-Lanes & 6-Item Block Menu
- **Depends on:** F-056 | **Priority:** P0 | **Files:** `src/components/timeline/ClipBlock.tsx`, `src/components/timeline/AnimationLane.tsx`
- **Goal:** Render `timeline.clip-block`, `timeline.group-clip-block`, and collapsible per-property `timeline.animation-block` sub-lanes with optional inline easing-curve previews (`Shown | On hover | Hidden`) and 6-item context menu (`Edit easing ↵, Add cut here, Copy ⌘C, Paste at playhead ⌘V, Duplicate ⌘D, Delete ⌫`).
- **Accept:** `[ ] Dragging block edges trims duration; Enter opens Easing editor`
- **Out of scope:** Animation evaluation (`S08`).

### [S07] F-058 `Camera`, `Room` & `Light` (`Spot`) Timeline Lanes
- **Depends on:** F-034, F-056 | **Priority:** P0 | **Files:** `src/components/timeline/LightLane.tsx`, `src/components/timeline/CameraLane.tsx`
- **Goal:** Render `Camera`, `Room`, `Light`, and `Spot` (`timeline.light-lane`) tracks in Shot timeline; clicking selects the corresponding 3D actor in Right Inspector (`S06`) and expands animated light/camera sub-lanes.
- **Accept:** `[ ] Clicking Spot lane opens Spot Inspector and highlights animated light blocks`
- **Out of scope:** 3D lighting math (`S04`).

### [S07] F-059 NLE Editing Ops (`Split`, `Trim`, `Slide`, `Stagger`, `Markers`) & Zoom/Follow
- **Depends on:** F-010, F-055, F-057 | **Priority:** P0 | **Files:** `src/engine/timeline/timeline-ops.ts`, `src/components/timeline/TimelineViewportController.ts`
- **Goal:** Implement `Split selected (⌘B)`, `Split all (⌘⇧B)`, `Trim in (Q)`, `Trim out (W)`, `Slide 1f/5f (⌥, / ⌥.)` & `⌥⌘ Drag`, `Insert & push (⌘ Drop)`, `Stagger (⌥ Drag)`, `Markers (M, ⇧M, ⌘⇧M)`, `Zoom (⌘+/−)`, `Fit (⇧Z)`, `Scroll to playhead (›)`, and `Follow playhead (Follow | Stay put)`.
- **Accept:** `[ ] ⌘B splits selected clip/animation at playhead cleanly; ⌥ Drag staggers multi-selected clips evenly`
- **Out of scope:** Audio DAW slicing (`S12`).

---

## Stage S07 Standalone Verification Gate
- [ ] User can sequence 4 Shots, trim/split/duplicate them, click into Shot 2 to edit layer clips, animation sub-lanes, and `Spot` light lanes, shuttle with `J/K/L`, drop markers with `M`, and press `Esc` back to Comp level.
