# Free Orbit gestures — implementation 3

## Behavior

- The seven presets live in `src/engine/webgl/orbit-gestures.ts` in reference menu order. The HUD retains the Angle label after selection.
- A horizontal drag subtracts 0.35° per CSS pixel from yaw. A vertical drag adds 0.35° per CSS pixel to pitch, bounded to ±75°.
- Shift constrains the drag to its dominant axis. Alt+drag starts Orbit, except with Ctrl or Meta held. The Orbit tool remains active with those modifiers.
- Pointer ownership is tracked by ID. Escape, pointer cancellation, capture loss and unmount restore the starting inspection state. Completed drags retain their result. Hand pan also restores its starting position on cancellation.
- Drag sensitivity uses CSS pixels, so resizing and device pixel ratio do not change the angle for a given pointer displacement.
- Both rendering backends schedule a frame on preview invalidation. Paused solid and image views remain on demand. Live procedural backgrounds retain their existing animation loop.

## Reference observations

The supplied editor showed the seven options in this order, with Angle remaining on the HUD after choosing a preset. A rightward drag moved the selected subject right. An 80 px vertical drag changed the scene framing. Shift+F and Back to camera restored the authored view.

At 1440×900 and 800×600, the reference retained the inspection view through resize. An 80 px horizontal drag changed the framing at both sizes. The viewport was restored afterward. Exact angular displacement could not be measured from the visible HUD.

The reference provides no numeric free-view angles. Preset angles and free-drag sensitivity are local estimates. The Shift constraint and modifier precedence are local conventions pending controlled reference modifier tests. Top down uses positive pitch because the local camera is above the target at positive pitch.

## Audit

The S03 suite exercises axis constraints, pitch bounds, preset order and symmetry, modifier combinations, pointer ownership, cancellation snapshots, resize-independent deltas and render policy. Pointer cancellation and lost capture share the same cleanup path. The reference UI was inspected through its visible controls. Hardware capture loss and live resizing were not verified in a local browser during this build.
