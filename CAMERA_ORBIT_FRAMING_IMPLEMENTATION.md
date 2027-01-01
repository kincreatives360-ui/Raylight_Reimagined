# Orbit camera framing and animation

## Observed target

The supplied reference image shows the rendered camera output and an orbit inspection view with a camera origin, four frustum rays, and a green frame around the visible content. A dotted optical axis runs from the camera origin through the center of the image plane. The HUD has no visible `VIEW` label. The requested behavior also calls for Start and End zoom-camera framing to remain inspectable while the scene animates.

## Implementation

- Free inspection always shows the evaluated camera frustum, including when the orbit angle is zero.
- The active camera frame is drawn from the projected image-plane corners, with four solid rays from the projected camera apex. A dotted center axis runs from the apex to the projected image-plane center, which represents the camera aim through the center of the framed subject. A small ring marks the apex. No visible `VIEW` text is drawn.
- The overlay projects the active camera move's Start and End camera frustums into the orbit view. Start uses a dashed outline and End uses a solid outline. Selecting a camera move shows its endpoints. Otherwise, it follows the camera move active at the preview time.
- Start and End pointers use the same frame geometry, center axis, and apex marker as the current camera. The center axis has its own SVG selector and update path, so it cannot be mistaken for one of the four corner rays during preview updates.
- The current evaluated camera frustum is projected alongside the endpoints. Preview-time updates keep it moving with camera moves and authored camera animation while playback runs.
- Orbit presets retain their world-facing angle at selection time, then apply subsequent authored yaw and pitch changes as offsets. This lets Start/End camera rotation animate while the preset remains active.
- Pin still freezes the evaluated camera pose. Unpin returns it to timeline-driven evaluation.

## Audit and verification

Checked the overlay data flow against the camera evaluator and playback store. Start/End pointers use the same active-move selection rule as camera evaluation. Added assertions for active and held camera move selection, preset-relative animation, and a non-degenerate projected apex-to-center axis.

`npm run typecheck`, `npm run lint`, all 15 test suites, `npm run build`, and `git diff --check` passed. Browser access to the referenced editor was unavailable during this implementation, so the delivered screenshot and existing source were the visual evidence. Exact camera framing parity and playback appearance still need a live browser comparison. The production build retains its existing large-chunk warning.
