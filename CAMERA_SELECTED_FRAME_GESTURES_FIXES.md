# Selected camera frame gesture fixes

## Changes

- Frame movement now maps screen movement back into camera anchor coordinates with the measured inverse direction and comp-space scale.
- Selected-frame Orbit uses `−0.35°/CSS px` horizontally and `+0.35°/CSS px` vertically.
- Selected-frame Tilt uses the measured pan/tilt directions and sensitivities.
- Corner zoom follows the ratio of the initial and current pointer radii around the projected frame center. A fitted exponent reproduces the recorded 40 px, 80 px, vertical, and diagonal samples. Zoom remains clamped to the existing 0.2×–8× range.
- Scrolling over either selected frame zooms that endpoint. The wheel handler prevents page scrolling, accounts for pixel/line/page `deltaMode`, and groups a wheel burst into one undo transaction. Up/down page scrolls are symmetric.
- Each corner now has an outside roll hit target. Roll applies the inverse angular change around the frame center, matching the recorded direction and approximately 4° sample. Corner handles remain zoom handles even when Tilt is active.
- Escape, pointer cancellation, capture loss, and unmount abort active drag or wheel transactions.

## Verification

Added pure regression checks for the recorded frame movement, Orbit, Tilt, corner zoom, wheel page normalization/reversal, and outside-corner roll samples. `npm run typecheck`, `npm run lint`, all 15 stage suites, `npm run build`, and `git diff --check` passed. The build retains the repository's large-chunk warning.

## Limits

The recorded wheel action did not expose its raw browser delta, so 2.42× per viewport-page is a normalized estimate. The radial zoom exponent is fitted to the observed samples. Exact hidden reference formulas and mounted-browser pointer behavior still need direct comparison.
