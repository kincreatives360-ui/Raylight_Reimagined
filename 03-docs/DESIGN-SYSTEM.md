# Design System & Token Specification

Full machine-readable token export: [design-tokens.json](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/design-tokens.json) (extracted directly from `webgl-support-CJ3VuQtN.css` and live DOM `[OBSERVED]`).

---

## 1. Color System (OKLCH, Light & Dark Themes) `[OBSERVED]`

Raylight uses **Tailwind CSS v4** with perceptually uniform **OKLCH** semantic tokens (`html.dark` default in editor; Light/Dark/System selectable in Command Menu & Account).

| Token | Dark Theme (`.dark`) | Light Theme (`:root`) | Semantic Role |
|---|---|---|---|
| `--background` | `oklch(17.76% 0 0)` | `oklch(100% 0 0)` | App shell background |
| `--sidebar` | `oklch(17.76% 0 0)` | `oklch(100% 0 0)` | Left/Right panels & Timeline dock |
| `--canvas` | `oklch(26.487% .00187 286.038)` *(inline `#1e1e1e`)* | `oklch(94.61% 0 0)` | Viewport / infinite canvas surround |
| `--card` | `oklch(21% .006 285.885)` | `oklch(100% 0 0)` | Elevated cards & dialogs |
| `--popover` | `oklch(26% 0 0)` | `oklch(100% 0 0)` | Dropdowns, context menus, popovers |
| `--foreground` | `oklch(98.5% 0 0)` | `oklch(14.1% .005 285.823)` | Primary text |
| `--muted-foreground` | `oklch(70.5% .015 286.067)` | `oklch(68.3% 0 0)` | Secondary labels, shortcuts, placeholders |
| `--primary` | `oklch(61.6% .188 252.66)` | `oklch(61.6% .188 252.66)` | Signature Raylight Blue (Active tool, Export CTA, Playhead, Shot borders) |
| `--destructive` | `oklch(70.4% .191 22.216)` | `oklch(57.7% .245 27.325)` | Destructive actions & errors |
| `--border` | `oklch(24.33% .004 264.49)` | `oklch(92% .004 286.32)` | Panel dividers & subtle 1px borders |
| `--input` | `oklch(100% 0 0 / .15)` | `oklch(92% .004 286.32)` | Input field borders/fills |
| `--block` | `oklch(23.863% .00246 248.184)` | `oklch(94.309% .00011 271.152)` | Timeline clip/shot block surface |
| `--measure` | `oklch(68% .25 5.5)` | `oklch(64% .26 5.5)` | Canvas distance measurement guides (pink/red) |
| `--prototype` | `oklch(70% .17 285)` | `oklch(58% .21 285)` | Interactive / prototype accent (violet) |

### Layer Type Color Coding `[OBSERVED]`
- `--color-shot`: `var(--primary)` (Blue)
- `--color-asset-layer`: `var(--primary)` (Blue)
- `--color-shape`: `var(--color-brand-dark-blue)`
- `--color-text`: `var(--color-brand-pink)` (Magenta/Pink)
- `--color-effect`: `var(--color-brand-purple)` (Purple)
- `--color-adjustment`: `var(--color-brand-lime)` (Lime Green — Effects adjustment layers)

### Node Graph (`@xyflow/react`) Dark Tokens `[OBSERVED]`
- Canvas background: `#141414`, Dot pattern: `#555`, Grid lines: `#333`
- Node surface: `#1e1e1e`, Node border: `1px solid #3c3c3c`, Node text: `#f8f8f8`
- Edge stroke: `#3e3e3e` (`1px`), Selected edge: `#727272`, Connection line: `#b1b1b7`

---

## 2. Typography, Radii & Iconography `[OBSERVED]`

- **UI Font Stack:** `--font-sans: "Manrope Variable", sans-serif` (11 `@font-face` rules covering `Manrope Variable` and `Montserrat Variable`).
- **Monospace Stack:** `--font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (used for hex colors, timecodes, numeric scrubbers).
- **Border Radius Scale (`--radius: 0.625rem` / `10px`):**
  - `xs`: `0.125rem` (`2px`) · `sm`: `6px` · `md`: `8px` · `lg`: `10px` · `xl`: `14px` · `2xl`: `18px`
- **Custom Masked SVG Icon System:**
  - Rather than inline Lucide stroke paths, Raylight renders icons via `<svg><mask id="icon-mask-_r_*">...</mask><rect fill="currentColor" mask="url(#...)" /></svg>` with `--icon-stroke-width: 1.5`, ensuring crisp single-color tinting across themes and layer states.

---

## 3. Shell Geometry & Motion Tokens `[OBSERVED]`

- **Panel Dimensions (at `1049 × 626`):**
  - Left Sidebar: `224px` wide (resizable, `6px` hit-area separator); Header rows: `40px`, `40px`, `32.5px`; Layer rows: `24.5–26px` height.
  - Right Inspector: `256px` wide (resizable, `6px` separator); Header: `40px`; Scrub/input rows: `24px` height.
  - Bottom Timeline Dock: `221px` tall (resizable, `8px` separator); Transport bar: `40px`; Shot block height: `30px`.
  - Floating Toolbar: `40px` tall (`38 × 32px` tool buttons, `16 × 24px` split-menu carets).
- **Custom CSS Keyframes (`webgl-support-CJ3VuQtN.css`):**
  - `iris-ghost-wave`, `iris-hint-enter`, `iris-dot` (Iris AI predictive overlays)
  - `agent-presence-spin`, `agent-presence-enter`, `agent-presence-breathe`, `agent-presence-sweep` (Agent active aura)
  - `text-shimmer`, `dashdraw` (React Flow animated edges), `skeleton-sheen`, `skeleton-enter`, `accordion-down`, `accordion-up`.
