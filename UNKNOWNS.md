# Unknowns & Verification Log

Items that could not be directly observed due to sandbox isolation (`webview_browser` disables `page.evaluate`, `localStorage`, `IndexedDB`, and `__reactFiber$*` inspection) or non-destructive constraints (paid/credit-gated actions not executed):

| Area | Unknown | How to Verify |
|---|---|---|
| **Client Storage** | Exact `localStorage`, `sessionStorage`, and `IndexedDB` key names and local caching schema | Open Chrome DevTools → Application tab on `/editor/:id` |
| **State Library Exact Package** | Whether `*-store-*.js` slices use Zustand, Jotai, or custom external stores (`useSyncExternalStore`) | Inspect module imports or React DevTools on the live tab |
| **WebGL Context & New Engine** | Exact internal difference between `Renderer: Current` vs `New engine` (WebGL2 vs WebGPU or custom Three.js pipeline) | Toggle `New engine` in Editor Settings and inspect `canvas.getContext` / WebGPU adapter |
| **After Effects (`.aep`) & Figma Importers** | Exact supported AE expressions/keyframes and Figma Auto Layout mapping (UI dialog captured in Pass A) | Upload a test `.aep` file and paste a Figma link in a scratch project |
| **Cloud Pro-Codec Render API** | Exact job submission/polling/webhook payload for ProRes/DNxHR/HEVC/4K exports | Trigger a paid export while recording Network tab |
| **MCP Tool Schema (`/mcp`)** | Exact list of MCP tools exposed by Raylight for external agents | Inspect `https://www.raylight.app/mcp` documentation |
