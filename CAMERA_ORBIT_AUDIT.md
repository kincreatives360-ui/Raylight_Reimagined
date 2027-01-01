# Free Orbit implementation audit

## Findings

### High — paused WebGPU shader views use wall-clock time for the entire scene

`useWebGLCanvasLifecycle.ts:199–203` passes `performance.now()/1000` to `draw` when a procedural background is live. `WebGPUEngineHost.ts:156` evaluates the camera and scene using that value. This can advance the camera and layers or select the wrong shot while the playhead is paused. The WebGL path separates preview time from background time at lines 484–489.

Suggested repair: pass preview time and a separate background clock to the native renderer. Add a regression test with an animated camera and a paused shader background.

### High — Alt-drag can write to a selected camera move

At `useViewportPointerInteraction.ts:143–160`, Alt-drag enters the same branch as the Orbit tool. A selected move causes a document transaction, and lines 301–312 mutate its endpoint. The user may expect temporary inspection when Alt-dragging with Select.

Suggested repair: distinguish temporary Alt inspection from explicit move editing, preserving the selected move when appropriate.

### Medium — preset angles are relative to the authored camera

`camera-projection.ts:184–185` adds preset offsets to the authored angles. Front therefore retains authored yaw and pitch, and Top down can hit the combined pitch clamp. Reference absolute orientation semantics remain unmeasured. Confirm the desired behavior with a shot containing nonzero camera rotation.

### Medium — Shift constraint can jump between axes

`orbit-gestures.ts:24–25` recalculates the dominant axis on every event. Crossing the diagonal changes the entire applied displacement from one axis to the other. Latch the axis after a small initial movement if axis locking is the intended interaction.

### Medium — touch gestures lack a canvas touch-action policy

`WebGLCanvas.tsx:143–153` registers pointer handlers without a local touch-action setting. Browser panning or zooming may cancel a touch drag. Verify on a touch device and scope the desired touch policy to the interactive canvas.

### Medium — integration coverage is incomplete

`verify-orbit-gestures.ts` exercises pure helpers. Its resize loop supplies the same deltas without changing a real viewport, and cancellation tests call the snapshot helper directly. It does not dispatch pointer capture loss, Escape or resize events through the mounted component, or count scheduled frames. Add browser tests for those paths and both renderers.

## Adjacent existing issue

`FreeOrbitBar.tsx:37–52` creates a camera move when Pin is clicked. The earlier reference investigation observed a Pin/Pinned toggle. This remains unresolved from the earlier camera work and falls outside the gesture changes.

## Verification

Typecheck, lint, all 15 stage suites and production build passed. These checks do not establish reference parity or cover the integration gaps above. No application code was changed during this audit.
