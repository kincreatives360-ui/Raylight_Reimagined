# Camera view mode — implementation 1

## State ownership

The editor UI store owns `cameraViewMode`. The project document owns authored camera moves and their endpoints. Inspection offsets live in the UI store and never enter document history.

| Mode | Ownership and behavior |
| --- | --- |
| `authored` | Normal shot camera, with no inspection offset or selected move. |
| `free-inspection` | Temporary orbit offsets and the free-orbit HUD. Zero angles still represent inspection. |
| `move-edit` | A selected camera move owns the frame handles and inspector. Inspection offsets are cleared. |

## Transitions

- Selecting a camera move enters move editing and clears inspection offsets.
- Selecting a layer, block, light, room or shot, or clearing the move selection, exits move editing. Other selections preserve an existing free inspection.
- Choosing Orbit from the authored view enters free inspection. With a move selected, Orbit remains an editing tool for that move.
- Switching tools preserves free inspection and move selection. Shift+F returns from free inspection to the authored camera.
- Escape first cancels an active drag. A subsequent Escape exits the current tool. In free inspection it also restores the authored camera. In move editing, a later Escape clears the move selection. The existing selection hierarchy handles other selections.
- Changing the active composition or shot, or entering Design mode, resets camera view state. Deleting a move clears its selection. Undo or document replacement that removes the selected move also clears it.

## Audit and verification

Updated the editor UI store, orbit HUD, viewport interaction, keyboard shortcuts, camera handles, timeline deletion, command deletion and editor route reconciliation. Escape aborts a handle transaction and preserves the selection. View-state tests cover zero-angle inspection, tool switching, move selection, other selection types, Escape, context changes and document/history isolation.

The required typecheck, lint, all 15 stage suites and production build were run. The production build reports a chunk-size warning. Browser-level visual parity and detailed camera projection behavior remain outside this first state-management step.
