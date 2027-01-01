# Camera reference measurements and implementation handoff

## Scope

Live UI testing on a duplicate of the supplied Raylight project. The original project was left unedited. The test copy is [Camera test project](https://www.raylight.app/editor/e074cd1c-5ec7-42c7-931d-4ca7832fe24d). It was created through the Project menu's Duplicate command. The copy remains available for further testing. Test edits were undone where practical. Browser viewport overrides were reset.

Measurements below come from visible UI values, screenshots and pointer coordinates. They do not establish hidden reference implementation constants. The seven preset views were visually captured. Their exact yaw/pitch values are not exposed by the free Orbit HUD. The screen-position estimates describe this particular scene and playhead and are not universal camera parameters.

## Reference setup

- Default screenshot approximately 1045×590 CSS px.
- Canvas scene area approximately x=288–775, y=35–309 at the tested layout.
- Toolbar below the scene at approximately y=315.
- Free Orbit HUD centered at approximately x=531, y=269. It contains Angle, Pin, Back to camera.
- Composition 1920×1080, 30 fps, lens 39 mm. Camera move test used a 1000 ms block beginning at 175 ms.
- Preset capture used the same composition and approximately 0.18 s playhead after selecting the camera move. Scene content depends on time and shot.

## Seven Angle presets

The menu opens above the HUD. Menu order and labels were verified. Approximate screen positions below refer to the phone in this test composition, with the default viewport, and are visual estimates from the captured views. The green frustum can extend beyond the viewport.

| Preset | Observed scene / wireframe | Numerical angle |
| --- | --- | --- |
| Three-quarter right | Phone on left, roughly x=315–415; green wireframe near lower left | Not exposed |
| Three-quarter left | Phone on right, roughly x=615–730; wireframe lower right | Not exposed |
| Profile right | Narrow slanted phone near left edge, roughly x=290–390 | Not exposed |
| Profile left | Narrow phone near right edge, roughly x=675–775 | Not exposed |
| Top down | Phone leaves the visible scene or becomes very narrow; background remains visible | Not exposed |
| Low angle | Green frustum extends above the viewport; phone largely leaves the visible area | Not exposed |
| Front | Phone appears near center, roughly x=445–590, with green frame near center | Not exposed |

These estimates are useful for a visual smoke test with the same project. Capture orthogonal test geometry and a visible numeric readout before assigning exact preset angles. The local preset constants in `FreeOrbitBar.tsx` remain guesses.

## Selected camera frame: measured inputs and outputs

The existing Start endpoint had anchor X −1330, Y −490, zoom 1×, roll 0°, orbit 0°/0°, pan/tilt 0°/0°. The End endpoint initially had the same values. The tests used the Start pill where specified. Both defaults to editing End in the tested cases. Each change was inspected in the right-hand inspector.

| Tool / operation | Input | Observed result |
| --- | --- | --- |
| Select, move Start frame | (440,145) → (480,165) | Anchor X −1330 → −1487, Y −490 → −569 |
| Orbit, Start frame | (450,150) → (530,150) | Orbit X 0° → −28°, Y 0° |
| Orbit, Start frame | (450,130) → (450,210) | Orbit Y 0° → +28°, X 0° |
| Tilt, Start frame | (450,130) → (490,150) | Pan & tilt fields 0°/0° → −5.1°/+2.5° |
| Corner zoom, End | (775,35) → (735,35) | Zoom 1× → 1.03× |
| Corner zoom, End | (775,35) → (695,35) | Zoom 1× → 1.05× |
| Corner zoom, End | (775,35) → (775,75) | Zoom 1× → 1.01× |
| Corner zoom, End | (775,35) → (735,55) | Zoom 1× → 1.03× |
| Outside corner, roll | (769,26) → (749,16) | Roll 0° → 4° |
| Wheel on selected frame | Scroll up one tool-defined page | End zoom 1× → 2.42× |
| Wheel on selected frame | Scroll down one tool-defined page | End zoom 2.42× → 1× |
| Orbit at 1440×900 | (700,300) → (780,300) | Orbit X −28° from zero |
| Orbit at 1440×900 | (700,300) → (700,220) | Orbit Y −28° from zero |

The selected-frame Orbit results support −0.35° per horizontal CSS px and +0.35° per downward CSS px for the tested range. The same horizontal response at two viewport sizes supports a pixel-based sensitivity. The move result is consistent with approximately `−1920 / 487` and `−1080 / 274` comp units per screen pixel. This relationship needs validation at other aspect ratios and zoom levels. Pan/tilt is consistent with approximately 0.125°/px in the tested direction. Corner zoom and roll values are rounded UI values. Their exact formulas are not established by these samples. Wheel input was a page-level scroll action, with no exposed wheel delta. The 2.42× factor cannot be treated as a per-notch multiplier.

## Free Orbit and Pin

- Shift+F activates Orbit. A second Shift+F returned to Select in free Orbit. The toolbar shows the active tool in blue.
- A drag changes the inspection view while the HUD stays anchored. An 80 px horizontal and an 80 px vertical free drag were visually tested. Free Orbit has no numeric angle readout, so their exact angular changes remain unmeasured.
- Pin changed to a blue **Pinned** button. Clicking it again returned to **Pin**. Its tooltip reads “Pin the view in the world so camera moves stop carrying it”. Scrubbing to approximately 5.36 s while pinned retained the green camera-frame visualization while the scene changed. No camera move creation was visibly confirmed by this action.
- Back to camera restored the authored view and hid the Orbit HUD. A wheel action in free Orbit exposed a 100% reset control. The viewport scene shifted outside its normal framing in the scroll test. The exact free-view wheel mapping remains inconclusive because the tool did not expose wheel deltas. Clicking 100% restored framing.

## Selected camera frames and shortcuts

- Selecting an existing camera move shows a top-centered Start / End / Both pill, info icon, green outlines, white corner handles, and the Start/End inspector. Start is dashed and End solid when both are visible. Frame positions depend on the endpoint values.
- Start and End selection seek to the corresponding move boundary. Double-clicking the frame selected the End view in the tested overlapping-frame case and moved the playhead to approximately 1.18 s. Start was approximately 0.18 s.
- Tab cycled End then Start with playhead changes to the corresponding boundaries. Both restores the combined view.
- Shift+F selected Orbit; Y selected Tilt; H selected Hand; V selected Select. Tool switching alone did not require a document edit. The local Shift+F implementation needs an explicit free-Orbit toggle to match the observed behavior.
- The help tooltip contained the following lines
  - Drag a frame to move that end
  - Drag a corner or scroll to zoom it
  - Drag just outside a corner to roll
  - Orbit tool (⇧F): drag a frame to orbit it
  - Tilt tool (Y): drag a frame to pan and tilt it
  - Double-click a frame to look through it
  - Tab switches views
- Angle tooltip was “Angle”. Back to camera tooltip was “Back to the shot's camera (⇧F)”. The selected frame help appears below the top pill.

## Responsive layout

| Viewport | Observations |
| --- | --- |
| 1045×590 | Sidebars approximately 224 px and 256 px, scene width 487 px. Orbit HUD centered above toolbar. Selected-frame pill centered at viewport top. |
| 1440×900 | Sidebars remained approximately 224 px and 256 px. Scene matte approximately x=288–1170, y=79–575. Orbit HUD centered near x=729, y=580; toolbar around y=626. Selected-frame pill centered near x=729, y=31. |
| 800×600 | Sidebars remained visible, leaving approximately x=288–530 for scene matte. HUD compressed into the narrow center column, with some toolbar controls clipped. Selected-frame pill remained at top center. |

These are approximate screenshot coordinates. CSS pixel ratio and browser chrome can affect physical screenshot dimensions. The HUD is centered on the editor viewport, and the scene matte is aspect fitted within it. Avoid anchoring the HUD to the matte edge alone.

## Reimplementation decisions

1. **Pin as view state.** Replace the local `handlePinToCameraMove` behavior that creates a move. Add a pinned view representation that holds a world-space camera pose when toggled. Capture the current view at pin time. Determine the unpin transition through further controlled comparison. Keep ordinary free inspection out of the document and export.
2. **HUD.** Show Angle, Pin/Pinned and Back to camera. Remove the permanent Crop placeholder. Use the menu order above, blue active Pin styling, and the verified tooltip strings. Place the HUD in a viewport-relative overlay independent of the aspect-fit matte.
3. **Orbit.** Apply incremental −0.35°/px yaw and +0.35°/px pitch for the selected-frame gesture. Test free Orbit separately before sharing the exact same coefficients. Bound pitch and record the reference's limit with a longer drag. Preserve pointer capture and transaction cancellation.
4. **Selected-frame manipulation.** Frame-body movement uses comp-space scaling and the measured inverse screen direction. Orbit and Tilt use the measured CSS-pixel directions and sensitivities. Corner zoom follows inward/outward radial movement from the projected frame center, fitted to the recorded zoom samples. Outside-corner roll uses the inverse angular change around the frame center. Wheel handling is scoped to the active frame, normalizes by `deltaMode`, and prevents page scrolling. Its 2.42× page-scroll scale remains an estimate because the reference tool did not expose the event delta.
5. **Projection.** Use one evaluated camera for rendering, picking, selection bounds and frame projections. Replace screen-space cosine approximations with projected camera frustum corners, clipping at the near plane. Compare reference screenshots before changing visual geometry.
6. **Timeline.** Wire Start/End/Both, Tab, double-click and inspector to the same selected move. Seek using shot start plus move-local boundaries. Group pointer edits into one undo step. Match the Shift+F toggle and ensure shortcuts do not fire inside editable fields.
7. **Validation.** Test at 800×600, 1045×590 and 1440×900, with fixed scene and time. Cover all seven presets, both endpoint directions, zoom, roll, pin/unpin, timeline scrubbing, undo/cancel, render/export exclusion and WebGL/WebGPU parity.

## Remaining unknowns

Exact preset angles, free-orbit sensitivity, pitch limits, reference frustum mathematics, wheel event normalization, and Pin behavior across an isolated animated camera move require further measurements. The selected-frame radial zoom and outside-corner roll mappings are fitted to the recorded samples, not established as the reference's hidden formulas. Touch, pen, alternate aspect ratios and modifier gestures were not fully tested. Pixel-perfect parity remains unproven. The reference UI was tested visually; no hidden source or state was inspected.

This report supersedes the earlier suggestion in `CAMERA_ORBIT_REIMPLEMENTATION.md` to create a camera move when Pin is clicked. The observed reference control is a toggle.
