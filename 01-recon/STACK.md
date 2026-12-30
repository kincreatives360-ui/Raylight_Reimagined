# Phase 1 — Tech Stack & Runtime Fingerprint

## 1. Architecture & Hosting Topology

Raylight uses a **split-origin hybrid web architecture** fronted by Cloudflare/Vercel and Railway `[OBSERVED]`:

| Surface | Origin / Infra | Framework / Bundler | Evidence |
|---|---|---|---|
| **Marketing / Landing (`/` )** | Vercel (`dpl_5ZQtAzmyCr6f8HJ8yA9VDJw6fW8K`) | **Next.js** (App Router) | `[OBSERVED]` `<link rel="stylesheet" href="/_next/static/css/7e7a83b8d8c64da8.css?dpl=...">` |
| **Web App (`/projects`, `/editor/:id`, `/videos`, `/templates`, `/sounds`)** | Vercel static SPA assets (`Server: Vercel`) | **React 19 + Vite SPA** (`<div id="root">`) | `[OBSERVED]` React 19 `useId()` (`_r_*_`), Vite `/assets/preload-helper-D-3KMwmq.js`, 85+ hashed ES module chunks |
| **Primary REST & WebSocket API** | `https://api.raylight.app` / `wss://api.raylight.app` | Cloudflare + **Railway** (`x-railway-edge: ams1`, `x-hikari-trace`) | `[OBSERVED]` Response headers on `/projects`, `/iris/touch`, `/ux/events` |
| **Auth, Realtime & Object Storage** | `jkfgfwhjinktxvvmhpiy.supabase.co` + `.storage.supabase.co` | **Supabase** (Auth, Realtime WS, Storage) | `[OBSERVED]` `/assets/supabase-BeRlGQQU.js`, CSP `connect-src` & `img-src` |
| **Media & Static Asset CDNs** | `media.raylightcontent.com`, `cdn.raylightcontent.com`, `static.raylightcontent.com` | Custom media/poster/overview CDN | `[OBSERVED]` CSP headers & `/projects` JSON (`posterUrl`, `overviewUrl`) |
| **Status Service** | `status.raylightcontent.com` | Status banner API (`/api/v1/banner`) | `[OBSERVED]` Network capture `GET /api/v1/banner -> 200` |
| **Bot Protection** | `challenges.cloudflare.com` | Cloudflare Turnstile | `[OBSERVED]` CSP `script-src`, `frame-src`, `connect-src` |

---

## 2. Frontend Stack Matrix

| Layer | Technology | Confidence | Empirical Evidence |
|---|---|---|---|
| **UI Framework** | **React 19** | High `[OBSERVED]` | React 19 `useId()` format `_r_<id>_` on live Radix IDs (`radix-_r_5s_`) and 95 masked SVG IDs (`icon-mask-_r_39_`) |
| **Bundler & Build** | **Vite** | High `[OBSERVED]` | `/assets/preload-helper-D-3KMwmq.js`, hashed `/assets/<name>-<hash>.js` `<link rel="modulepreload">` entries |
| **Routing** | File-based client router (`editor._id`, `EditorRoute`, `route-pattern`) | High `[OBSERVED]` | Preload chunks `editor._id-CMCmYfIO.js`, `EditorRoute-Cq1m9xtX.js`, `route-pattern-fWxCufv2.js` (`[INFERRED]` React Router v7 / TanStack Router) |
| **CSS & Theming** | **Tailwind CSS v4** + OKLCH CSS variables | High `[OBSERVED]` | Tailwind v4 arbitrary CSS variable syntax `border-(--layer-color)`, `h-svh`, `ring-3`, `size-8`, `oklch(...)` tokens in `webgl-support-CJ3VuQtN.css` |
| **UI Primitives** | **Radix UI + shadcn/ui** | High `[OBSERVED]` | 59 `[data-slot]` elements (`dropdown-menu-trigger`, `context-menu-trigger`, `dialog-trigger`, `popover-trigger`, `scroll-area`, `slider`), `[data-radix-scroll-area-viewport]`, `tabs`, `collapsible`, `radio-group` chunks |
| **Notifications** | **Sonner** | High `[OBSERVED]` | Injected `<style>` `[data-sonner-toaster][dir=ltr]` (14,859 chars), `<section aria-label="Notifications alt+T">` |
| **3D / WebGL Engine** | **Three.js** + custom WebGL/Offscreen host | High `[OBSERVED]` | `three.module-BWKslhpg.js`, `BufferGeometryUtils-B_RrqSlK.js`, `WebGLCanvas-BBD3FqJ1.js`, `OffscreenRenderHost-BHvYFIyr.js`, `webgl-support-koLEX4D-.js` |
| **Node Graph Engine** | **React Flow (`@xyflow/react`)** | High `[OBSERVED]` | Complete `--xy-*` CSS variable suite (`--xy-edge-stroke-default`, `--xy-node-background-color-default`, `--xy-minimap-*`), `dashdraw` keyframe, `.effect-graph-canvas` |
| **Typography / Fonts** | **opentype.js** + `Manrope Variable` & `Montserrat Variable` | High `[OBSERVED]` | `opentype-BY5NS6oL.js` (vector glyph outlines/3D text extrusion `[INFERRED]`), `@font-face` declarations in CSS, `cdn.jsdelivr.net` & `www.gstatic.com` in CSP |
| **Audio & Media** | **id3** parser + Web Audio / Video buffers | High `[OBSERVED]` | `id3-CIaNuLWl.js`, `AudioPlayerBar-BoeRzPJo.js`, `SoundWaveform-Mpw84ct8.js`, `video-audio-buffer-C0J1RO8t.js`, `video-sources-BITZq_IU.js` |
| **Video/Image Export** | **WebCodecs / WASM + AAC Encoder** + Cloud Pro-Codec Pipeline | High `[OBSERVED]` | CSP `'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `warm-export-encoder-BGWSoZKY.js`, `ensure-aac-encoder-BLOrw_DL.js`, `ImageExportCapture-CotBWUwO.js`, `ThumbnailCaptureDriver-BufmS66u.js`, VP9 10-bit `"In browser"` vs Paid ProRes/DNxHR/HEVC |
| **Icon System** | Custom CSS-masked SVG icon system | High `[OBSERVED]` | 95/96 `<svg>` elements use `<mask id="icon-mask-_r_*">` + `<rect fill="currentColor" mask="url(#...)">` with `--icon-stroke-width: 1.5` (0 Lucide classes) |
| **State Management** | Modular Store Slices (`*-store-*.js`) | High `[OBSERVED]` | 8 distinct store chunks observed (`[INFERRED]` Zustand or Jotai reactive stores) |

---

## 3. Observed Vite Module Chunks (Architectural Map)

Grouped by domain from `<head>` `<link rel="modulepreload">` entries `[OBSERVED]`:

- **Core Routing & Document Model:**
  - `editor._id-CMCmYfIO.js`, `EditorRoute-Cq1m9xtX.js`, `route-pattern-fWxCufv2.js`
  - `project-document-Bo26TrWj.js`, `document-format-migration-qfpejbid.js`, `coerce-project-document-D-RStC1d.js`, `project-DaCEeJFJ.js`, `screen-CV1jzIj2.js`
- **Rendering & 3D WebGL:**
  - `three.module-BWKslhpg.js`, `BufferGeometryUtils-B_RrqSlK.js`
  - `WebGLCanvas-BBD3FqJ1.js`, `OffscreenRenderHost-BHvYFIyr.js`, `webgl-support-koLEX4D-.js`, `webgl-availability-store-B0xY48LA.js`
  - `model-formats-Hupm9ldR.js` (3D model loader: GLTF/GLB/OBJ `[INFERRED]`)
- **Media, Audio & Playback:**
  - `ScreenPlayHost-ux5g-8gD.js`, `AudioPlayerBar-BoeRzPJo.js`, `SoundWaveform-Mpw84ct8.js`
  - `video-audio-buffer-C0J1RO8t.js`, `video-sources-BITZq_IU.js`, `id3-CIaNuLWl.js`, `opentype-BY5NS6oL.js`
- **Export & Capture Pipeline:**
  - `warm-export-encoder-BGWSoZKY.js`, `ensure-aac-encoder-BLOrw_DL.js`, `retryable-export-error-C84v_HdD.js`
  - `ImageExportCapture-CotBWUwO.js`, `ThumbnailCaptureDriver-BufmS66u.js`
- **Iris AI Agent:**
  - `iris-controller-BawU7WiM.js`, `iris-allowance-BnHeKGGk.js`, `agent-presence-store-DZlrHwW8.js`
- **State Stores:**
  - `audio-player-store-B3bxbUSj.js`, `media-library-view-store-DLyAtDv5.js`, `projects-view-store-BTjmID-J.js`
  - `version-preview-store-dGv4I4aU.js`, `eyedropper-store-YVFla8gS.js`, `share-publish-store-DaNJ-T1C.js`
- **Auth, Billing & UI Primitives:**
  - `supabase-BeRlGQQU.js`, `TwoFactorChallenge-BsA4c6jD.js`, `usePlanCheckout-C8BtHSFi.js`, `SetupAutoTopupDialog-D4NCjKdK.js`
  - `tabs-d4Fx8ZK7.js`, `slider-DbRJ1BqX.js`, `context-menu-BqIfvyTl.js`, `collapsible-D5xABpye.js`, `radio-group-CUuu_331.js`, `badge-BlJtLvZ5.js`, `skeleton-CAW3OSbz.js`

---

## 4. Security & Browser Capabilities (from CSP & Permissions-Policy)

- **WASM & Workers Enabled:** `'wasm-unsafe-eval'` and `worker-src 'self' blob:` confirm WebAssembly codecs/parsers (e.g., AAC/VP9/FFmpeg/Draco/opentype) and Blob Web Workers for background encoding/rendering `[OBSERVED/INFERRED]`.
- **Clipboard & Screen Wake Lock:** `Permissions-Policy` explicitly enables `clipboard-read=(self)`, `clipboard-write=(self)` (used by `"Export to: Clipboard"` and copy/paste layers), `autoplay=(self)`, `fullscreen=(self)`, and `screen-wake-lock=(self)` (prevents sleep during long client-side video exports `[INFERRED]`).
- **Realtime WebSockets:** Both `wss://api.raylight.app` and `wss://jkfgfwhjinktxvvmhpiy.supabase.co` are permitted in `connect-src`, supporting real-time collaboration, agent presence, and live project sync `[OBSERVED/INFERRED]`.
