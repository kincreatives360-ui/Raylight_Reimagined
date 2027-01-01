# Raylight camera and Orbit HUD — implementation report

## Evidence and limits

Reference: the user-supplied Raylight editor project. I inspected the visible UI, opened Pointer tools and Orbit, inspected Angle, selected Top down, dragged the canvas, and used Back to camera. I selected an existing camera move in the shot timeline and inspected Both, Start and End framing states. No camera values were deliberately edited and Pin was not activated. These interactions changed view/selection/playhead state.

The local repository already contains a camera implementation. The details below distinguish live observations from local implementation facts and proposed changes. Exact reference internals, angle constants, gesture sensitivities, animation curves and pixel-level measurements cannot be established from these observations. No hidden application state or source was accessed. The reference screenshot viewport was approximately 1045×590 CSS pixels. Responsive behavior and touch were not verified.

## 1. Observed interaction states

| State | Visible behavior |
| --- | --- |
| Normal camera | Scene fills the aspect-correct preview. Pointer tool is blue when selected. No Orbit HUD is visible. |
| Pointer tools | Select V, Scale K, Hand H, Orbit ⇧F, Tilt Y, Move G, Scissors ⇧C, Split layers X. The dropdown opens above the toolbar. |
| Orbit | Orbit icon becomes the active blue tool. A dark rounded HUD appears centered near the bottom of the viewport, above the toolbar. Visible controls are Angle, Pin and Back to camera. Green wireframe lines can appear over the scene. |
| Angle | Dark menu anchored above the HUD, with Three-quarter right, Three-quarter left, Profile right, Profile left, Top down, Low angle, Front in that order. Selecting Top down changed the scene to an edge-on view. |
| Drag | Dragging across the viewport changes the scene orientation. The HUD stays fixed to the viewport. The wireframe changes with the view. Exact degrees per pixel were not measured. |
| Back to camera | Returns to the authored camera view and normal selection tool. The HUD disappears. |
| Selected camera move | A top-centered Start / End / Both pill and information control appear. Green frame outlines and white corner handles overlay the scene. Both was selected initially. The inspector exposes Start and End fields. |
| Start / End | Switching the pill changes the endpoint view and seeks the timeline to the corresponding endpoint. Start uses a dashed frame in the observed end-state screenshot. Both restores combined framing mode. |

The selected image showed a separate Crop pill. Its appearance is contextual and should not be assumed to be a permanent fourth Orbit HUD control. Pin effects and the information popover content were not independently verified on the reference.

## 2. Existing local implementation

| Responsibility | Local source |
| --- | --- |
| Projection, lens, camera evaluation | `src/engine/webgl/CameraController.ts` |
| Pointer capture, Orbit/Hand/gizmo gestures | `src/engine/webgl/useViewportPointerInteraction.ts` |
| Canvas, resize/reset, renderer integration | `src/engine/webgl/WebGLCanvas.tsx`, `useWebGLCanvasLifecycle.ts` |
| Shared rendering path | `src/engine/webgl/render-comp-frame.ts`, `src/engine/webgpu/WebGPUEngineHost.ts`, `src/engine/webgl/OffscreenRenderHost.ts` |
| Free view controls and wireframe | `src/components/canvas/FreeOrbitBar.tsx` |
| Endpoint frames, handles, pill and links | `src/components/canvas/CameraHandlesOverlay.tsx` |
| Selection handles | `src/components/canvas/SelectionOverlay.tsx`, `src/engine/webgl/GizmoController.ts` |
| Inspector and timeline | `src/components/inspector/CameraMoveInspector.tsx`, `src/components/timeline/CameraLane.tsx` |
| State, shortcuts, defaults | `src/stores/editor-ui-store.ts`, `src/hooks/useEditorHotkeys.ts`, `src/model/project-document.ts`, `src/model/factories.ts` |
| Placement and colors | `src/routes/EditorRoute.tsx`, `src/styles/tokens.css` |

### Separate three kinds of camera state

1. The authored shot camera stores position, target, legacy animation blocks and camera moves. These belong to the document and affect exports.
2. Free orbit stores yaw, pitch, active and optional preset in editor UI state. It should affect inspection only until explicitly pinned.
3. Viewport framing stores pan and aspect-fit matte geometry. The infinite-canvas overview also has its own 2D pan/zoom. Keep that independent of the shot camera.

The local view builds a perspective camera with a 24 mm sensor height. `FOV = 2 atan(24 / (2 × lensMm))`, converted to degrees with lens clamped to 12–200 mm. The reference distance is derived from the composition height and FOV. Camera near/far are 1 and 25000. Position is target plus `(sin(yaw) cos(pitch), sin(pitch), cos(yaw) cos(pitch)) × distance`. Apply local pan, tilt and roll after look-at. The local implementation clamps final pitch to ±80°, while the free drag clamps to ±75°. The full-bleed matte fits the comp inside 12 px padding and centers it. These are local constants, pending reference calibration.

### Input behavior

The local Orbit tool and Alt+primary drag capture the pointer. Incremental deltas update yaw by `−dx × 0.35` and pitch by `dy × 0.35`, in degrees, with pitch clamped to ±75°. A free drag updates UI state. With a selected camera move it modifies the selected endpoint and rounds to 0.1°. Both currently resolves to End in this drag path. Hand drag pans using comp dimensions divided by viewport dimensions. Double-click on the canvas resets free orbit and pan. Pointer cancel aborts document transactions. Escape aborts an active document drag. Shift+F selects Orbit, Y selects Tilt, H selects Hand, V selects Select. Tab cycles Start/End when a camera move is selected and seeks the playhead.

The local canvas has no dedicated camera wheel handler in the inspected files. Do not claim wheel-to-zoom parity from the camera help text alone. The infinite canvas wheel handler serves a different navigation surface.

### Local preset values

These are implementation guesses until calibrated against the reference.

| Preset | Yaw | Pitch |
| --- | ---: | ---: |
| Three-quarter right | 28° | −14° |
| Three-quarter left | −28° | −14° |
| Profile right | 72° | 0° |
| Profile left | −72° | 0° |
| Top down | 0° | −72° |
| Low angle | 0° | 28° |
| Front | 0° | 0° |

### Authored camera moves

Each move has start time, duration, easing, Start/End endpoints, mode and shake amounts. Each endpoint holds anchor X/Y, zoom, roll, orbit X/Y and pan/tilt. Local defaults are zero offsets, 1× zoom, Dolly, zero shake and Ease in and out. The evaluator sorts moves, picks an active move or holds a previous/first endpoint, eases interpolation and applies deterministic sinusoidal shake. Dolly changes distance, Zoom changes FOV, Warp combines both. The local inspector exposes alignment, anchor, zoom, roll, orbit, pan/tilt, mode, shake, timing and easing. The camera lane supports hover preview, creation, dragging, trimming and a context menu.

## 3. HUD and overlay construction

Build a viewport-relative overlay layer above the canvas. Keep the HUD centered horizontally and offset from the bottom of the *viewport*, with room for the toolbar below. Use a dark translucent rounded container, subtle border and shadow, compact icon/text buttons and a dropdown opening upward. The screenshot shows Angle, Pin and Back to camera, with a target-like Angle icon and chevron, a pin icon and a camera icon. Measure actual bounds, padding, colors and typography at multiple viewport sizes before freezing tokens.

Render the wireframe in a separate pointer-transparent SVG or projected 3D geometry. The observed green lines should follow the view, clip at the viewport and never appear in exported frames. Local `FreeOrbitBar` uses a fixed 1000×562 SVG with cosine-compressed rectangle and a sine-offset apex. This is an approximation. For accurate projection, define the authored camera's frustum corners in camera space, transform to world space, project through the free-view camera, and map NDC to viewport pixels. Clip segments crossing the near plane. Match the reference's visible line thickness, color, opacity and occlusion after measurement. Keep pointer hit targets separate from decorative lines.

For camera move editing, use a top-centered segmented pill and help control. Draw Start dashed and End solid, with center dots, labels, corner handles and connecting lines when both endpoints differ. Place labels within visible bounds. Only handles and frame surfaces receive pointer events. The local overlay currently uses a fixed 1000×562 coordinate system and approximate cosine foreshortening. Replace this with shared projection and viewport-to-SVG coordinate conversion if reference measurements confirm perspective framing. Avoid scaling the hit target with the SVG viewBox.

## 4. Implementation sequence

1. Define an explicit view mode for authored camera, free inspection and selected move editing. Keep view state separate from document state. Specify how selection, switching tools and Escape transition between modes.
2. Extract pure camera evaluation and projection helpers. Use the same evaluated camera for scene rendering, picking, selection outlines and camera overlays. Confirm coordinate conventions, especially screen Y versus world Y.
3. Reconcile free orbit gestures and preset values with measured reference behavior. Test modifier keys, capture loss, cancel and resizing. Keep render updates on demand while paused.
4. Match the HUD layout and menu order. Remove or relocate the local Crop placeholder from the Orbit HUD unless contextual evidence supports it. Keep Back to camera restoring the authored view.
5. Implement Pin with an explicit endpoint conversion. Decide whether to insert a move or change the base shot camera based on reference behavior. Preserve the visible view at the current shot-local time and support one undo step.
6. Align camera-frame projection, labels, links and handles. Drag move, corner zoom, roll, Orbit and Tilt according to active tool. Capture the pointer and wrap document changes in a transaction, committing on release and aborting on cancel/Escape.
7. Wire the camera lane, inspector and pill to the same selected move and endpoint. Seek using shot start plus move-local time. Verify that exports use authored state alone.
8. Validate with screenshot comparisons and gesture recordings at multiple sizes, aspect ratios and device pixel ratios. Use identical test scenes and playhead positions.

## 5. Concrete local discrepancies to address

- `FreeOrbitBar` always adds a fourth Crop button. The reference Orbit state showed three controls. Its local handler only displays a toast.
- The local Pin handler creates a move at global playback time, sets only the end orbit, then resets free orbit. For shots starting after zero, convert to shot-local time. Check continuity at the pin frame and existing move overlap.
- The local wireframe is a screen-space approximation. Its dimensions and apex are hard-coded. Camera frame overlays likewise approximate perspective and use a fixed aspect ratio.
- `evaluateCameraAtTime` computes `offsetX` and `offsetY`, while `configureCompCamera` uses target X/Y for position and aim. Verify and correct the intended position/target treatment, especially shake and legacy position animation.
- Selection projection constructs a camera without the evaluated shot camera, so outlines can diverge during authored moves. Picking also configures a camera without the evaluated camera. Use the rendered camera snapshot for both.
- The local free orbit state lacks a zoom field. Implement wheel/dolly only after confirming the reference interaction and its modifier behavior.
- The local camera frame overlay's direct drag and canvas Orbit drag use different sensitivity/sign rules. Harmonize only after measuring each reference gesture independently.
- Pin, drag on selected endpoint frames, wheel zoom, context menus, touch, stylus and keyboard shortcuts need live reference verification. The local source establishes current behavior only.

## 6. Acceptance checklist

| Test | Expected result |
| --- | --- |
| Open Orbit via tool menu and ⇧F | Same active tool, anchored HUD and visible menu order |
| Select every preset | Matching orientation, label, wireframe and reset behavior |
| Drag horizontally/vertically and diagonally | Matching direction, sensitivity, limits and capture outside viewport |
| Back to camera | Authored view restored, HUD hidden, no document mutation |
| Pin at nonzero shot start | Correct local time, continuous view, single undoable change |
| Select move and switch Start/End/Both | Correct frame visibility, playhead and inspector values |
| Drag frame, corner, Orbit and Tilt | Correct endpoint changes, no jump, one undo step |
| Cancel drag / Escape | Original values restored and pointer capture released |
| Play, scrub, hover and export | Same authored camera at a given time; free view and HUD excluded from export |
| Resize and change aspect ratio | HUD remains anchored; handles align with projected frames |
| WebGL and WebGPU | Matching camera transforms and overlay placement |

## 7. Remaining evidence needed for exact parity

Capture controlled reference measurements for all seven presets, horizontal and vertical drags at known pixel distances, Pin behavior, zoom gestures, selected-frame editing, tooltip/help content, responsive layout and shortcut behavior. The observed UI and local code support a practical implementation plan. Pixel-perfect and numerical parity remain unproven until those measurements and visual tests exist.
