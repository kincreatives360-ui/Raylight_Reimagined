# Camera implementations 1 and 2 audit

## Findings

### High — Camera handles change the number of hooks

`CameraHandlesOverlay.tsx:108–112` returns before a `useEffect` when no camera move is selected. The component remains mounted in `WebGLCanvas`, so selecting or clearing a move changes the hook count and can trigger a React render error. Move the early return below all hooks or split the selected-move content into a child.

### High — Returning to camera leaves hand pan applied

`WebGLCanvas.tsx:83–86` stores pan locally and always includes it in the orbit projection. `returnToAuthoredCamera` resets the UI store only. Back to camera and Shift+F can therefore leave the view displaced after a hand drag. Pan also survives composition changes if the canvas remains mounted. Give pan the same reset and ownership rules as inspection offsets, including cancellation and context changes.

### High — Camera move selection can lose its shot

`CameraLane.tsx:73–81` selects a move by ID alone. `selectCameraMove` clears `selectedShotId` (`editor-ui-store.ts:260–268`). The handles and viewport edit path resolve a shot using the active/selected shot or playhead (`CameraHandlesOverlay.tsx:79`, `useViewportPointerInteraction.ts:89–91`). Selecting a move on a different shot can consequently hide its handles or fail to find its endpoint. Retain the owning shot with the move selection and resolve edits against it. Test selection when the playhead is in another shot.

### Medium — Selection geometry and preview can disagree on shot

`SelectionOverlay.tsx:50–51,107–110` builds its element list from the current-time shot, while its preview update uses the stepped/hovered `resolveCameraFrame` shot at line 77. Hovering across a shot boundary can hide the old outline without creating the correct preview outline. Resolve the displayed shot consistently with the preview and stop-motion time. Keep editing ownership explicit when previewing another shot.

### Medium — Nested and rotated layer drags use local coordinates as world coordinates

`useViewportPointerInteraction.ts:246–252` constructs the drag plane directly from the layer's local transform. The scene applies parent transforms, and `layer-projection.ts` accounts for them in bounds. For a transformed group, the drag plane and delta do not match the displayed child. Transform the plane into world space and convert the resulting displacement back into parent-local space. Screen-axis move and resize paths also need tests under orbit and parent rotation.

### Medium — Overlay drags lack capture-loss cleanup

`CameraHandlesOverlay.tsx:379` and `SelectionOverlay.tsx:241` handle pointer cancellation but have no lost-pointer-capture handler. Unexpected capture loss can leave a document transaction open. Selection resize also lacks unmount cleanup and its Escape listener does not consume the event, so the editor may unwind selection during cancellation. Track the pointer ID, abort on capture loss/unmount, and consume Escape during an active drag.

### Medium — Partially clipped camera frames disappear

`camera-projection.ts` returns null from `projectCameraImagePlane` when any corner is outside the view's near/far depth range. A frame crossing the near plane disappears in full even when a visible portion remains. Clip edges/polygons in view space before projection and test near-plane crossings.

## Verification gaps

The existing S03 tests cover projection math and store transitions. They do not mount the handles through selection changes, test hand-pan reset, select moves across shots, or exercise native capture loss and hover across shot boundaries. Add mounted interaction tests for these cases. The reference's exact camera matrices and pixel parity remain unverified.

This audit inspected source and existing tests. No application behavior was changed by this audit.
