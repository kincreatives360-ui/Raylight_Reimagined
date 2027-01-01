# Orbit HUD implementation

## Reference comparison

The reference editor shows one compact horizontal HUD with three controls in this order: Angle, Pin, Back to camera. The Angle menu lists Three-quarter right, Three-quarter left, Profile right, Profile left, Top down, Low angle, and Front. There is no Crop control in the Orbit HUD. The menu opens above and is centered on Angle.

## Changes

- Kept the three reference controls in the observed order and removed the Crop placeholder.
- Matched the preset order and adjusted the menu to open upward, centered over Angle, at the observed compact width.
- Added Orbit, Pin, and camera icons and aligned control height and spacing.
- Back to camera continues to use the authored-camera transition, which clears inspection angles, pin state, and viewport pan and returns to Select.

## Verification

Compared the live reference and local editor using the browser. Verified the seven menu labels, Pin/Pinned toggle, and Back to camera returning the tool to Select. `npm run typecheck`, `npm run lint`, `npm test` (S00–S14), and `npm run build` passed.

Preset angle values remain estimates because reference camera values are not exposed. Visual inspection was at the available browser viewport, so exact pixel parity at other viewport sizes is not established.
