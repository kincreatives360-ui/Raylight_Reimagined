# Camera evaluation and projection — implementation 2

## Changes

- `camera-evaluation.ts` evaluates authored camera moves and legacy animation without changing the document.
- `camera-frame.ts` resolves the active shot, stop-motion time and camera values. Both WebGL and WebGPU use it, including offscreen WebGL rendering.
- `camera-projection.ts` computes a deterministic camera pose and lens specification. The renderer adapter in `CameraController.ts` applies that result to a reusable camera.
- Picking evaluates the preview time with the same frame and viewport settings as rendering.
- Selection bounds project evaluated layer transforms through the camera, including nested group transforms and near/far clipping.
- Camera move frames and the free-inspection frustum project image planes into the same viewport. Preview updates modify overlay elements without requiring a React render on every playback tick.

## Coordinates

Document X increases right and document Y increases down. Three.js world Y increases up, so a document position `(x, y, z)` maps to `(x, -y, z)`. Viewport pixels start at the top left. NDC maps the top edge to +1 and the bottom edge to -1. Pointer picking and world projection use the matching conversions. Camera target coordinates retain the existing camera evaluator convention.

## Reference observations

In the supplied reference editor, selecting a group and entering Orbit showed the selection outline following the changed scene view. A diagonal orbit drag moved the scene and outline together. Back to camera restored the authored view. These observations support using a shared view projection.

The reference exposes no camera matrices or exact frustum parameters. The implementation uses the local camera model and a camera image plane at the composition's base lens distance. Exact numerical and pixel parity with the reference remains unverified. The local browser could not connect to the development server during this session.

## Verification

The S03 suite now checks coordinate signs, projection/ray round trips, clipping, deterministic projection, animated camera values, stop-motion timing and nested group transforms. Required typecheck, lint, all 15 stage suites and production build are run after the final changes. The build may report the existing large-chunk warning.
