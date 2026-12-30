# Raylight — Complete Reverse Engineering Index

**Target:** `https://www.raylight.app` (Live Editor inspected at `/editor/e05ec222-db70-47f0-bdf3-27ef09ce26a1`, project `"Dark cinematic mobile app"`, plus `/projects` dashboard and empty project onboarding)  
**Scope:** Whole-product technical reverse engineering (Tier T1, Deep)  
**Evidence Tags:** `[OBSERVED]` empirically measured in live DOM/network/CSS/UI; `[INFERRED]` deduced from observed bundles, headers, and UI behavior; `[ASSUMED]` unverified hypothesis with verification path.

---

## Executive Summary

**Raylight** is a browser-based **3D motion-design, product-demo, and video composition studio** that combines:
- A **Figma-like infinite canvas** (`Canvas`) hosting multiple `Comp`s, `Screen`s, and `Frame`s `[OBSERVED]`
- A **true 3D Three.js/WebGL scene engine** with camera focal length (`F 39mm`), `Z` depth, `X/Y` tilt, `Flat` vs `3D` stacking, 3D device frames (`iPhone` with gloss/reflection), 4 light types (`Spot`, `Point`, `Area`, `Sun`), 3D model imports, and 18 procedural WebGL background shaders `[OBSERVED]`
- A **dual-level timeline** (Comp-level sequential Shot blocks + Shot-level per-layer, Camera, Room, and Light tracks) paired with a **declarative relative/pinned animation block engine** (offset-to-rest / rest-to-offset, cubic bezier & dual-mode Simple/Physics spring editors) `[OBSERVED]`
- A **node-based post-processing effect graph** built on **React Flow (`@xyflow/react`)** chaining 34 shader/compositing effects with mask sockets (`Where: Everywhere`) `[OBSERVED]`
- A **hybrid in-browser + cloud export pipeline** (Standard MP4, VP9 10-bit in-browser WebM, ProRes 422 HQ/4444, DNxHR HQX, HEVC/H.264 10-bit, GIF, PNG/JPG/WebP) `[OBSERVED]`
- **Iris AI** (`iris-0.10-merged`) offering both a sidebar chat agent and proactive Tab-to-preview / Tab-to-accept edit predictions, plus external **MCP** agent integration (`/mcp`) `[OBSERVED]`

---

## Documentation Map

| Document | Path | What It Covers |
|---|---|---|
| **Tech Stack & Recon** | [STACK.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/01-recon/STACK.md) | Framework (React 19 + Vite SPA + Next.js marketing split), Tailwind v4, Radix/shadcn, Three.js, React Flow, Supabase, Cloudflare/Vercel/Railway infra, CSP, loaded module chunks |
| **System Architecture** | [ARCHITECTURE.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/ARCHITECTURE.md) | Split-origin routing, multi-area & multi-workspace hierarchy, store slices, component hierarchy tree, end-to-end data flow |
| **Canvas & 3D Engine** | [CANVAS-AND-3D-ENGINE.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/CANVAS-AND-3D-ENGINE.md) | Infinite canvas, Comp/Screen/Frame system, Three.js WebGL renderer (`Current` vs `New engine`), 3D transforms/planes/stacking, camera lens, lights, device frames, 18 shaders, Design vs Animate modes |
| **Layers & Inspector System** | [LAYERS-AND-INSPECTOR-SYSTEM.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/LAYERS-AND-INSPECTOR-SYSTEM.md) | Layer tree hierarchy, all layer types, context menus, Insert Element browser, and complete Right Inspector property matrix |
| **Timeline & Animation Engine** | [TIMELINE-AND-ANIMATION-ENGINE.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/TIMELINE-AND-ANIMATION-ENGINE.md) | Comp vs Shot timeline architecture, tracks/lanes, J/K/L playback, relative/pinned animation blocks, In/Out presets, 17 easings, Bezier & Spring editors |
| **Effect Graph, Export & Iris AI** | [EFFECT-GRAPH-AND-EXPORT-ENGINES.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/EFFECT-GRAPH-AND-EXPORT-ENGINES.md) | `@xyflow/react` node graph, 34 effects + Liquid Glass, MP4/ProRes/VP9/GIF/Image export pipeline, credits/badge system, Iris AI agent & MCP |
| **34 Effects & 18 Shaders Catalog** | [EFFECTS-AND-SHADERS-CATALOG.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/EFFECTS-AND-SHADERS-CATALOG.md) | Exact parameter-by-parameter schemas, defaults, animatable flags, and Look presets for all 34 post-FX, 14 per-layer FX (`Liquid glass`), and all 18 WebGL background shaders |
| **Create, Audio & Video Workspaces** | [WORKSPACES-CREATE-AUDIO-VIDEO.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/05-engines/WORKSPACES-CREATE-AUDIO-VIDEO.md) | Complete specs for `Create (⌥2)` AI Studio, `Audio (⌥3)` Multi-Track DAW, `Video (⌥4)` Color Grading + Scopes, 8 Device Frames, 3 Staging presets, Room (6 HDRIs) & Lights, Blend Modes, Stroke, Mask, Type Settings, Version History, Comments, `.aep` Import |
| **User Flows & Feature Matrix** | [USER-FLOWS-AND-FEATURES.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/USER-FLOWS-AND-FEATURES.md) | Sitemap, screen/state inventory, user journey Mermaid flows, Command Menu (37 commands), Editor Settings, complete Keyboard Shortcut Map |
| **Design System & Tokens** | [DESIGN-SYSTEM.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/DESIGN-SYSTEM.md) | OKLCH Light/Dark tokens ([design-tokens.json](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/design-tokens.json)), typography (`Manrope Variable`), radii, shell geometry, masked SVG icon system, keyframes |
| **Data Model, API & Unknowns** | [DATA-MODEL-AND-API-CONTRACT.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/03-docs/DATA-MODEL-AND-API-CONTRACT.md) | Inferred TypeScript document schema, store slices, REST/WebSocket API contract, collaboration/provenance, and [UNKNOWNS.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/UNKNOWNS.md) |
| **Build Roadmap & 16 Standalone Stages** | [BUILD-ROADMAP.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/BUILD-ROADMAP.md) | 16 standalone stages (`S00`–`S15`), [feature-matrix.csv](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/06-build-kit/feature-matrix.csv), and 106 pinpoint atomic build cards (`F-001`–`F-106`) |
