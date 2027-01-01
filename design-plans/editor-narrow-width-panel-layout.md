# Keep the Canvas editor usable at narrow widths

Written against: `49a89ed34dba015e3e797b8aad4e8f84502ef810`

## Evidence chain

- Surface: Raylight Canvas editor, `/editor/:projectId`, at narrow browser widths.
- Problem: `EditorShell` lays out left sidebar, canvas, timeline, and right inspector in one non-wrapping row. The sidebars are `shrink-0`, clamp to 180px and 220px minimums, and the shell root clips overflow. At 400 CSS px or less, the two minimum sidebars consume all available width before the canvas; below 400px, part of the inspector is clipped. No responsive breakpoint or narrow panel mode exists in `src`.
- Design evidence: `src/components/shell/EditorShell.tsx` owns the three-column geometry and resizable panel widths. `src/stores/editor-ui-store.ts` already exposes `showLeftSidebar`, `showRightSidebar`, `showTimeline`, and `togglePane`. `src/routes/EditorRoute.tsx` supplies the layer and inspector content. `src/components/ui/Button.tsx` supplies focus-visible styling and compact button variants.
- Owner: `src/components/shell/EditorShell.tsx`.
- Scope and affected surfaces: Canvas editor shell only; layer sidebar, canvas, inspector, and timeline dock.
- Uncertainty: The hosted reference and local route did not contain the same project data. The plan concerns shell layout, not project content. No mobile viewport was rendered during the audit.

## Design decision

Treat the editor as compact when the shell width remaining after visible desktop sidebars is less than 320 CSS px. Keep the canvas as the primary surface and replace the three-column arrangement with a full-width canvas plus a compact, persistent **Layers / Canvas / Inspector** switcher. Layers and Inspector open one at a time as an overlay panel over the canvas; Canvas returns to the work surface. Keep the timeline dock visible and full-width below the canvas. Above that content-driven threshold, retain the existing three-column desktop layout and saved panel widths.

With the default 224px left pane and 256px right pane, the compact mode begins at about 800px. Measuring the available center width also handles users who have resized and saved wider or narrower sidebars. The compact mode must not overwrite desktop panel visibility or saved width preferences.

## Reuse

- Existing `leftSidebar`, `rightInspector`, and `bottomDock` compositions passed by `src/routes/EditorRoute.tsx`.
- `Button` from `src/components/ui/Button.tsx` for the compact panel switcher, including its visible keyboard focus ring.
- Exemplar: `src/components/sidebar/ProjectMenu.tsx` already exposes left sidebar, right sidebar, and timeline visibility actions.
- Keep `showLeftSidebar`, `showRightSidebar`, and saved pane widths as the desktop preferences; compact panel selection is local presentation state in `EditorShell`.
- Do not create a parallel button primitive, persist compact panel state, or alter panel contents as part of this change.

## Changes

1. `src/components/shell/EditorShell.tsx`
   - Change: Use a `ResizeObserver` on the shell to enter compact layout whenever the space remaining after visible desktop sidebars is below 320 CSS px. Render the canvas at full available width and place one selected Layers or Inspector panel in a full-width overlay within the canvas region. Show a compact three-option panel switcher above the canvas content. Keep the timeline dock below the canvas and constrain its height to the available viewport so the canvas remains visible.
   - Change: Own a local `narrowPanel` state with the values `canvas`, `layers`, and `inspector`; initialize it to `canvas`. Render only the selected side panel in compact mode, and close it on Escape while retaining the persistent switcher.
   - Change: When at least 320 CSS px remain for the center, preserve the current side-by-side layout and persisted sidebar widths.
   - Preserve: Existing desktop resize behavior, reset-on-double-click behavior, sidebar visibility preferences, preview mode behavior, and timeline visibility.
   - Verify: At narrow widths, the canvas remains visible; selecting Layers or Inspector opens only that panel; selecting Canvas closes the overlay; switching back to desktop restores the user’s desktop panel preferences.
   - Verify: Panel actions work by pointer, keyboard, and touch; switching viewport modes does not overwrite desktop state.

## Scope

- Inherit: `EditorShell` is used by the Canvas route; the compact layout applies to that shell instance.
- Verify: Canvas preview mode, project overview, timeline and node-view dock, layer/assets tabs, version-history inspector, and comments inspector in compact mode.
- Exclude: Redesigning editor visuals, changing the desktop layout, changing canvas editing tools or timeline behavior, and adapting Audio/Create/Video workspaces.

## Validation

- Product: Open a project, switch among Layers, Canvas, and Inspector, edit a layer, and return to the canvas without losing the selection or panel contents.
- Interface: Verify 320, 375, 430, 768, 800, 801, 1024, and 1440 CSS px widths; verify both portrait and landscape narrow layouts, including with minimum and maximum saved desktop pane widths. Confirm no clipped inspector, hidden panel without a reachable opener, or horizontal page overflow. Make compact switcher targets at least 44×44 CSS px.
- Interaction: Verify pointer, keyboard, and synthesized touch. Confirm Escape closes an overlay, focus remains visible, and changing viewport width does not discard panel state. If physical devices are unavailable, state that the touch check used browser emulation and name the browser engine.
- System: Confirm the desktop shell still uses existing resize handles and UI tokens; do not add a second independent panel-width persistence scheme.
- Repository: `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` → all pass.

## Stop conditions

- Stop if the app intentionally does not support phone-width editing or if the Canvas route is not the sole owner of this shell; resolve the intended supported width and affected workspaces before implementation.
- Stop if compact panel state cannot remain local to `EditorShell` without changing the state model’s established desktop behavior.

## Design documentation

- After acceptance and validation: record the 800px compact editor breakpoint and panel-switching behavior in `DESIGN.md` if one is introduced for the editor. No design-document change is included in this plan.
