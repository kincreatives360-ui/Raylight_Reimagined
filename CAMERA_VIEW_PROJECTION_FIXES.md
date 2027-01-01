# Camera view and projection fixes

- Camera handles now call hooks consistently across selection changes.
- Viewport pan belongs to inspection state and resets with the authored camera and context changes.
- Camera move selection retains its owning shot for handles, inspector, and endpoint edits.
- Selection overlays resolve geometry for the preview frame, including across shot boundaries.
- Layer dragging and resizing use the projected editing plane and transform displacements into parent-local coordinates.
- Camera and selection overlays and timeline camera drags abort transactions on capture loss or cancellation. Escape and unmount also clean up active drags.
- Camera image planes are clipped against the view depth range before projection. Hidden original corners cannot be dragged.
- Noninteractive canvases use the authored view independently of editor inspection state.

## Verification

Regression assertions cover view resets, shot ownership, cancellation snapshots, parent-space transforms, and partial camera-plane clipping. The repository checks cover TypeScript, lint, all 15 stage suites and production build.

Native pointer capture, animated nested-layer manipulation and visual parity still require mounted-browser testing across devices. The build retains its large-chunk warning.
