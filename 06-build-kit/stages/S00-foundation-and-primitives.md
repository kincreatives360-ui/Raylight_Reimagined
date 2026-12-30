# Stage S00 — Foundation, OKLCH Design System & Core UI Primitives

**Standalone Deliverable:** A runnable React 19 + Vite + Tailwind v4 app shell with Raylight's exact OKLCH Light/Dark theme, `Manrope Variable` typography, custom masked SVG icon system, Radix/shadcn primitives, scrubbable math `NumberField`, `ColorRow`, and resizable 3-pane + bottom-dock layout.  
**Prerequisites:** None (Greenfield bootstrap).  
**Reference Docs:** `01-recon/STACK.md`, `03-docs/DESIGN-SYSTEM.md`, `03-docs/design-tokens.json`, `03-docs/ARCHITECTURE.md`.

---

## Atomic Build Cards (`F-001`–`F-008`)

### [S00] F-001 Vite + React 19 + TypeScript + Tailwind v4 Bootstrap
- **Depends on:** none | **Priority:** P0 | **Files:** `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/index.css`
- **Goal:** Initialize the React 19 + Vite + strict TypeScript + Tailwind CSS v4 SPA with `@/` path alias.
- **Pinpoint Spec:** Install `react@^19`, `react-dom@^19`, `tailwindcss@^4`, `@tailwindcss/vite`, `three`, `@types/three`, `@xyflow/react`, `zustand`, `immer`, `sonner`, `radix-ui`, `opentype.js`. Mount `<div id="root">`. Verify Tailwind v4 arbitrary CSS variable syntax (`border-(--layer-color)`, `h-svh`, `ring-3`, `size-8`).
- **Accept:** `[ ] npm run dev boots 0 errors` · `[ ] npm run build outputs hashed /assets/*.js & *.css` · `[ ] tsc --noEmit passes`
- **Out of scope:** UI components, routes, Three.js.

### [S00] F-002 OKLCH Light/Dark Design Tokens & Theme Provider
- **Depends on:** F-001 | **Priority:** P0 | **Files:** `src/styles/tokens.css`, `src/providers/ThemeProvider.tsx`
- **Goal:** Implement all 63 Light (`:root`) and 59 Dark (`.dark`) OKLCH tokens, semantic layer colors, `--xy-*` React Flow tokens, and custom keyframes from `03-docs/design-tokens.json`.
- **Pinpoint Spec:** Exact values: `.dark { --background: oklch(17.76% 0 0); --sidebar: oklch(17.76% 0 0); --canvas: oklch(26.487% .00187 286.038); --popover: oklch(26% 0 0); --primary: oklch(61.6% .188 252.66); --border: oklch(24.33% .004 264.49); --block: oklch(23.863% .00246 248.184); --measure: oklch(68% .25 5.5); --prototype: oklch(70% .17 285); }`. Layer tokens: `--color-shot`, `--color-asset-layer`, `--color-shape`, `--color-text`, `--color-effect`, `--color-adjustment`. Radii: `--radius: .625rem`. Keyframes: `iris-ghost-wave`, `iris-hint-enter`, `agent-presence-*`, `text-shimmer`, `dashdraw`.
- **Accept:** `[ ] Light/Dark/System toggles html.dark and persists` · `[ ] Computed --primary matches exact OKLCH`
- **Out of scope:** Component styles.

### [S00] F-003 Typography (`Manrope Variable`, `Montserrat Variable`) & Masked SVG Icon System
- **Depends on:** F-002 | **Priority:** P0 | **Files:** `src/styles/fonts.css`, `src/components/ui/Icon.tsx`, `src/assets/icons/index.ts`
- **Goal:** Load `Manrope Variable` + `Montserrat Variable` and implement Raylight's CSS-masked `<Icon>` primitive.
- **Pinpoint Spec:** `--font-sans: "Manrope Variable", sans-serif`. `<Icon name size strokeWidth>` renders `<svg><mask id="icon-mask-${useId()}">...</mask><rect fill="currentColor" mask="url(#...)" /></svg>` with `--icon-stroke-width: 1.5`.
- **Accept:** `[ ] Zero mask ID collisions with 100+ mounted icons` · `[ ] Icons inherit currentColor across states`
- **Out of scope:** Third-party icon library browser (`S05`).

### [S00] F-004 Radix UI / shadcn Primitives & Sonner Toaster
- **Depends on:** F-002 | **Priority:** P0 | **Files:** `src/components/ui/{Button,Input,Slider,Tabs,Dialog,Popover,DropdownMenu,ContextMenu,ScrollArea,Switch,RadioGroup,Combobox,Tooltip,Badge}.tsx`, `src/components/ui/Toaster.tsx`
- **Goal:** Build every Radix/shadcn UI primitive with exact `data-slot` attributes and dense editor sizing (`24px` inputs, `32px` toolbar buttons).
- **Pinpoint Spec:** `data-slot="button|input|slider|slider-track|slider-thumb|dropdown-menu-trigger|context-menu-trigger|dialog-trigger|popover-trigger|scroll-area|scroll-area-viewport"`. Mount Sonner `<Toaster />` (`aria-label="Notifications alt+T"`).
- **Accept:** `[ ] Full keyboard nav (Tab, Esc, Arrows, Enter) & focus rings (ring-3)` · `[ ] Tooltips display shortcut badges`
- **Out of scope:** Domain panels.

### [S00] F-005 Scrubbable Math `NumberField` Primitive
- **Depends on:** F-002, F-004 | **Priority:** P0 | **Files:** `src/components/ui/NumberField.tsx`, `src/lib/math-eval.ts`
- **Goal:** Implement Raylight's universal `24px` scrubbable numeric input with modifier scaling, cancel-on-Esc, and inline math evaluation.
- **Pinpoint Spec:** Prefix label (`X, Y, Z, W, H, D, F`), suffix unit (`px, %, °, mm, ×, K`). Pointer drag on label scrubs (`1×`, `⇧` `10×`, `⌥` `0.1×`); `Esc` mid-drag restores original value; `↑/↓` `±1` (`⇧↑/↓` `±10`); safe math parser (`100/4`, `50%`, `+10`). Optional `sidebar.field.key` keyframe diamond slot.
- **Accept:** `[ ] 1920/2 -> 960; +10 adds 10` · `[ ] Shift/Alt scrub multipliers & Esc cancel pass unit + interaction tests`
- **Out of scope:** Inspector store wiring.

### [S00] F-006 `ColorRow` & Color Picker Popover Primitive
- **Depends on:** F-002, F-004, F-005 | **Priority:** P0 | **Files:** `src/components/ui/ColorRow.tsx`, `src/components/ui/ColorPickerPopover.tsx`
- **Goal:** Build the `24px` `data-slot="color-row"` control (`16×16` swatch trigger, hex input, opacity %, Eyedropper trigger, optional keyframe diamond) + HSV/OKLCH popover.
- **Accept:** `[ ] Typing 000102 updates swatch live` · `[ ] Popover supports HSV canvas, hue/alpha sliders, hex/RGB inputs`
- **Out of scope:** Gradient multi-stop editor (`S09`).

### [S00] F-007 Resizable 3-Pane Editor Shell & Bottom Dock
- **Depends on:** F-002, F-004 | **Priority:** P0 | **Files:** `src/components/shell/EditorShell.tsx`, `src/components/shell/ResizeHandle.tsx`
- **Goal:** Implement the `h-svh w-screen overflow-hidden bg-background` 3-pane shell matching exact observed geometry (`Left 224px`, `Right 256px`, `Bottom Dock 221px`).
- **Pinpoint Spec:** `6px` vertical separators (`Resize left sidebar`, `Resize sidebar`) and `8px` horizontal separator (`Resize timeline`, `data-ui="timeline.resize"`). Support pane visibility flags (`leftSidebar`, `rightSidebar`, `timeline`, `canvas`, `previewMode`).
- **Accept:** `[ ] Smooth resize clamping (180–420px sidebars, 140–480px dock)` · `[ ] Hiding dock expands <main> to 100% height`
- **Out of scope:** Panel interiors.

### [S00] F-008 Client Router & Non-Destructive Workspace Host
- **Depends on:** F-001, F-007 | **Priority:** P0 | **Files:** `src/router.tsx`, `src/routes/EditorRoute.tsx`
- **Goal:** Implement routes (`/projects`, `/editor/:id`, `?view=generate`, `/videos`, `/templates`, `/sounds`, `/referrals`, `/points`) and workspace host (`⌥1` Canvas, `⌥2` Create, `⌥3` Audio, `⌥4` Video).
- **Pinpoint Spec:** `Create (⌥2)` renders as an overlay above Canvas so WebGL context stays mounted and warm.
- **Accept:** `[ ] ⌥1–⌥4 switch workspaces with 0 WebGL remounts` · `[ ] Deep-linking /editor/:id?view=generate opens Create directly`
- **Out of scope:** Workspace views (`S11`–`S14`).

---

## Stage S00 Standalone Verification Gate
- [ ] App boots at `localhost` with dark shell matching `1049×626` proportions (`224px` left, `256px` right, `221px` bottom dock).
- [ ] Storybook/sandbox page proves `NumberField` math/scrub, `ColorRow`, Masked `Icon`, Light/Dark theme switch, and Radix overlays work with zero console errors.
