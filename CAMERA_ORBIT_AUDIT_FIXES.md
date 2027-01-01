# Free Orbit audit fixes

## Changes

- WebGPU now receives separate scene and procedural-background times. Paused shader animation leaves the scene and camera at the preview time.
- Alt-drag uses free inspection unless the Orbit tool is explicitly editing a selected camera move.
- Presets use absolute orientation, and Shift-drag locks its initial dominant axis after three CSS pixels.
- The interactive canvas disables browser touch gestures so pointer drags can proceed.
- Pin toggles a UI-only camera snapshot. It no longer creates a document camera move. Unpin resumes following the authored camera.
- Cancellation restores the prior inspection and selected-move state. Existing pointer capture loss and Escape handling use the cancellation path.

## Verification

`npm run typecheck`, `npm run lint`, `npm test` (S00–S14), and `npm run build` passed. Regression tests cover the time policy, preset orientation, pinning, axis locking, and cancellation snapshots. Local browser checks exercised the Orbit menu, preset selection, Pin and unpin, dragging, and returning to the camera.

## Remaining limits

Preset angles and drag sensitivity remain estimates. Numerical parity with the reference has not been established. Automated tests still do not mount the viewport to exercise native pointer capture loss, touch, resize, or frame scheduling on actual WebGL and WebGPU devices. The build reports existing large-chunk warnings.
