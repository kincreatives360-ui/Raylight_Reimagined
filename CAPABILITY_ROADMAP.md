# Raylight Studio capability review

## Scope and confidence

Source inspection of the current working tree, including engines, model, stores, routes, workspaces and UI. Status describes implementation evidence, not a guarantee of browser or device behavior. Typecheck, lint, S00–S14 and production build passed. No interactive browser, GPU parity, media fidelity or load tests were performed. Proposed capabilities are product opportunities, not existing features.

## Rendering and scene engines

| Area | Present | Next capabilities |
| --- | --- | --- |
| WebGL scene and viewport | Persistent Three.js renderer, scene graph, camera, selection, transform gizmos, cached media and on-demand rendering | Multiple viewports, orthographic views, object isolation, render statistics and adaptive quality budgets |
| WebGPU / TSL | Lazy renderer, WebGL fallback, native materials, backgrounds, room lighting, grading and post-FX | Automated visual parity tests, backend selection based on measured performance, compute-based effects where beneficial |
| Shapes and vectors | Rectangle, ellipse, polygon, line, arrow, pen paths, fill, stroke, transforms and masks | Bézier handles, boolean operations, compound paths, SVG import/export, stroke outlines and reusable symbols |
| Text and typography | Text texture layout, font controls, alignment, case, spacing, decoration and text animation | Rich text runs, font upload and management, per-character transforms, text on paths, variable-font axes |
| Media and models | Image/video textures, asset caching, glTF/GLB and OBJ loading, Draco/meshopt hooks, model normalization | Material editing, embedded animation clips, skeletal playback, asset relinking and dependency packaging |
| Devices and staging | Eight device frames, screen fitting, gloss/reflections and desk/studio/hand staging | Editable device dimensions, custom frames, physically based materials, reusable staging scenes |
| Lighting | Spot, point, area, sun, room environments, temperature, shadows and hidden neutral fallback | Light linking, animated environment rotation, custom HDRI import and shadow quality controls |
| Camera | Perspective, orbit/pan, lens, camera moves, shake and depth-aware focus | Camera paths with handles, target constraints, camera rigs, multi-camera editing and lens calibration |
| Materials and masks | Flat/lit rendering, layer blending, rectangle/ellipse mask controls, feather and inversion | Material inspector, arbitrary alpha mattes, animated paths, track mattes and compositing groups |
| Background shaders | Procedural animated shader library, palettes and image backgrounds | Shader parameter animation, custom presets, seamless looping and user-authored shader nodes |
| GPU lifecycle | Resource disposal, preview resolution and GPU tier logic, offscreen render host | Profiling dashboard, memory budgets, context recovery validation and long-session stress tests |

## Motion and compositing

| Area | Present | Next capabilities |
| --- | --- | --- |
| Timeline | Comp/shot and shot/layer views, trim, ripple, split, hover preview, markers, zoom and synchronized gutters | Nested comps, track locking, snapping to arbitrary targets, transitions, multiselect editing and time remapping |
| Animation evaluator | Transform, opacity, size, entrance/exit presets, easing, springs, procedural wiggle, elliptical follow path and corner-radius morph | General keyframe curves, per-property keyframes, path editing, expressions with deterministic evaluation, constraints and shape morphing |
| Text motion | Typewriter, shimmer, emphasis, counter and text changes | Per-word/line selectors, stagger controls, text animators and data-driven templates |
| Post-FX | 34 adjustment effect IDs covering color, blur, optical distortion, stylization and grading, HDR ping-pong passes | Effect keyframes, animated masks, effect presets, GPU profiling and temporal sampling |
| Blur and focus | Multi-pass Gaussian/Kawase bloom and blur, depth-aware bokeh and focus controls | True velocity-based motion blur, temporal supersampling, per-object motion vectors and shutter integration |
| Layer FX | 15 registered effects including shadow, glow, glass, blur, warp, fabric, screen, spectrum, trails and grade | Per-effect ordering and animation, reusable style libraries, stronger temporal effects and parity tests |
| Node view | React Flow representation of the canonically ordered adjustment stack with add, edit, toggle and remove | Branching DAG, explicit inputs/outputs, compositing nodes, reusable node groups and graph validation |
| Inspector | Contextual layer, comp, light, camera, effects, animation, typography and device controls | Multi-object editing, property pinning, searchable parameters and shared styles |

Motion blur currently uses a horizontal image sampling kernel in the inspected WebGL and TSL implementations. Its name does not establish motion-vector or shutter-time rendering. The procedural morph changes corner radius, and the follow-path implementation uses an ellipse.

## Grading and video

| Area | Present | Next capabilities |
| --- | --- | --- |
| Grade pipeline | Primary controls, four-way wheels, RGB/luma and hue curves, HSL/shape masks, LUT parsing, looks, finish controls and bypass | Color-managed input/output transforms, ACES/OCIO workflows, node-based grades and shot matching |
| Scopes | Shared downscaled readback, parade, vectorscope and histogram with reusable buffers | HDR scales, reference overlays, skin-tone guides, false color and configurable scope resolution |
| Grade workflow | Shot/layer targets, grade store, timeline, copy/paste/reset and primary effect synchronization | Gallery stills, versioned grades, tracked power windows and shot matching. Verify persistence and full parameter round trips first |
| Export | PNG/JPG/WebP, clipboard, GIF, WebCodecs MP4/WebM with MediaRecorder fallback; offline audio mixing on supported WebCodecs path | Export queue, cancel/resume, image sequences, reliable color metadata, alpha output and persistent render library |
| Pro codecs | Cloud dispatch adapter and codec choices; requires configured endpoint and actual rendering service | Implement job lifecycle, progress, durable downloads and professional codec pipeline |

The VP9 selection is labeled 10-bit in the UI, but the inspected WebCodecs candidate is VP9 profile 0 with an 8-bit codec string, with VP8 fallback. Do not promise 10-bit output without validating encoded files. MediaRecorder fallback does not mux the offline DAW mix in the inspected path.

## Audio and creation

| Area | Present | Next capabilities |
| --- | --- | --- |
| DAW | Web Audio decoding, tracks, clip moves/slicing/mute/solo, grid snapping, metronome and per-track/master levels | Sample-accurate scheduling, fades, crossfades, pan, automation, time stretch and time signatures |
| DSP | EQ, compressor, convolution reverb and gain routed through a shared chain | Per-track inserts, buses, sends, reorderable independent processors, loudness metering and offline/live parity |
| Sound browser | 27 pack catalog, synthesized audition, audio upload and metadata reading | Real licensed sample library, waveform previews, tagging and asset deduplication |
| Create workspace | Prompt forms, aspect ratios, duration, references UI, gallery and credit accounting | Real image/video/audio/voice providers, asynchronous jobs, reference file upload, cancellation, reproducibility and durable assets |

The current create store makes prompt-colored poster PNGs for image/video and a short synthesized WAV for audio. Reference selection records names/counts and video settings as metadata. It does not demonstrate AI inference, actual generated video, speech or music. The WAV helper contains a tone and caps duration at four seconds.

## Product and persistence

| Area | Present | Next capabilities |
| --- | --- | --- |
| Document model | Versioned project schema, factories, migrations, nested layers, assets, shots and comments | Portable project bundles, schema validation at boundaries, nested composition references and dependency graphs |
| State and history | Focused Zustand stores, document mutations, undo/redo, drag transactions, snapshots and preview/restore | Unified undo across workspaces, named checkpoints, branch and compare versions |
| Local storage | IndexedDB projects/assets/snapshots, debounced autosave, hydration and local DAW persistence | Storage quota reporting, backup/restore, durable export blobs and recovery UI |
| Dashboard | Project grid/list, folders, starring, workspace organization, filters and routes for templates/videos/sounds/points/referrals | Persist dashboard metadata, searchable asset index, real team workspaces, marketplace publishing and accounts |
| Sharing and comments | Local comments, pins, share dialog, link copying and invite/visibility state | Server-backed project sharing, actual invitations, access enforcement, realtime presence and comment synchronization |
| Import | Figma JSON frame conversion for basic shapes/text/groups; AEP dialog creates an empty comp for non-JSON files | Real AE interchange through an exporter, richer Figma transforms/styles, import diagnostics and format round-trip tests |

Share invitations and visibility are stored in client state in the inspected store. The AEP dialog does not parse the selected AEP/ZIP. Dashboard export URLs can be session-lived. Cloud render dispatch needs an independently deployed service.

## UI component inventory

| Components | Present role | Expansion |
| --- | --- | --- |
| InfiniteCanvas, ArtboardCard, ArtboardHeader, EmptyOnboarding | Composition overview and entry points | Nested boards, thumbnails with invalidation, spatial search |
| FloatingToolbar, ToolSplitMenu, FreeOrbitBar, ImageContextPill | Tool selection and context controls | Custom shortcuts, tool presets, alignment tools |
| SelectionOverlay, VectorDrawingOverlay, CameraHandlesOverlay, LightHandlesOverlay, ViewportOverlays | Direct manipulation and visual guides | Smart guides, editable motion paths, multi-selection bounds |
| EditorShell, ResizeHandle, ModeController | Resizable workspace shell and mode rules | Saved workspace layouts, detachable panels, keyboard layout presets |
| LayersTree, LayerRow, InsertElementBrowser, AssetsLibraryTab, ProjectMenu | Layer organization, insertion and assets | Searchable hierarchy, reusable symbols, asset relinking and dependency views |
| CommentsPanel, CommentPinsOverlay, VersionHistoryPanel | Review and snapshot UI | Synced reviews, timestamp ranges, version comparison |
| InspectorShell, InspectorRouter, CompInspectorPanel, AnimateTabInspector, AnimationBlockCard, AnimationPresetSection | Context routing and animation controls | Property-level keyframe editor, multiselect, preset management |
| AppearanceSection, FillSection, StrokeSection, MaskSection, PositionSection, TiltSection, LayoutSection | Layer styling and transforms | Gradient fills, richer masks, constraints and responsive layout |
| TypographySection, TypeSettingsDialog, DeviceFrameSection | Text and device settings | Rich text and custom device definitions |
| RoomLightInspector, RoomLightAnimateTab, CameraMoveInspector | Lighting and camera editing | Light rigs and editable camera trajectories |
| EffectsLayerInspector, EffectPicker, EffectSettingsPopover, EffectStylesDialog, DepthOfFieldEditor, GradientMapEditor | Effect selection and parameter editing | Saved presets, per-parameter automation and visual effect masks |
| EasingCurveDialog, SpringDialog, EasingValuesDialog | Easing and spring controls | Multi-keyframe curves and graph editor |
| TimelineDock, TimelineRuler, Playhead, HoverScrubGuide, TrackGutter, TransportBar | Playback and timeline navigation | Range selection, regions, shortcuts and marker navigation |
| ShotTrack, ShotBlock, ShotTimelineView, ClipBlock, AnimationLane, CameraLane, LightLane | Shot and layer timing | Transitions, nested sequences and richer lane automation |
| EffectGraphCanvas, EffectNode, StackInputNode, StackOutputNode | Linear stack visualization | Branching compositing graph |
| CanvasContextMenu, LayerContextMenu, CommandMenu, KeyboardShortcutsDialog | Command access | Searchable command discovery and editable keymaps |
| ExportModal, ShareModal, EditorSettingsDialog, AepImportDialog | Export, share, settings and import flows | Real job status, project transfer and accurate import reporting |
| AudioWorkspace, DawPlaylist, SoundBrowser, MixerDock, AudioEffectChain, FloatingMonitor | Audio editing and mixing | Automation lanes, buses, transport-linked monitoring |
| CreateWorkspace, ImageGeneratorBar, VideoGeneratorBar, AudioGenerators, VoiceoverStudio, GenerationGallery | Generation forms and gallery | Real provider integration and asset provenance |
| VideoWorkspace, GradeInspector, ColorWheelsControl, ToneCurvesControl, LutAndFinishSection, GradeTimeline, ColorScopes | Grading interface and analysis | Color management, tracked masks and reference stills |
| DashboardSidebar, ProjectCard, ProjectGrid, ProjectsDashboard, TemplatesRoute, SoundsRoute, VideosRoute, PointsRoute, ReferralsRoute | Project discovery and creator surfaces | Persistent catalog, publishing and account-backed rewards |
| Shared UI primitives | Buttons, inputs, select, sliders, switches, menus, dialogs, popovers, scroll areas, tabs, badges, icons, toasts | Accessibility checks, consistent keyboard behavior, reusable virtual lists |

## Recommended sequence

1. Establish trustworthy output. Add browser-level render/export checks, codec inspection, WebGL/TSL reference images and audio sync tests.
2. Complete the motion workflow. Add general keyframes and a curve editor, nested comps and real motion blur.
3. Deepen compositing and grading. Introduce explicit mattes, branching nodes and color management.
4. Expand audio into a production DAW. Add independent buses, automation and matching offline DSP.
5. Connect services. Replace generation stand-ins, implement real import interchange and cloud render jobs, then add shared projects and durable publishing.
6. Scale the project format. Introduce portable packages, asset deduplication, recovery and performance budgets.

The best near-term product position is an integrated motion-design and finishing editor. Full 3D DCC, high-end nonlinear editing and distributed collaboration each require substantial additional systems.
