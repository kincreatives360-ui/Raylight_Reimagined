# Stage S15 — Iris AI Agent, Proactive Tab Predictions, Canvas Sidekick & External MCP

**Standalone Deliverable:** Complete 3-surface AI architecture: (1) `Open agent` (`layers.tab.agent`) conversational editor with image attachments, credits, and undoable document tool calls; (2) Proactive `Tab`-to-preview / `Tab`-to-accept ghost-wave edit predictions (`iris-ghost-wave`); (3) Canvas Sidekick (`/`) inline prompt; and (4) External **MCP** tool server (`/mcp`) & programmatic Video API.  
**Prerequisites:** Stage `S01` (`F-009`, `F-010`, `F-015`), Stage `S02` (`F-017`), Stage `S10` (`F-077`).  
**Reference Docs:** `05-engines/EFFECT-GRAPH-AND-EXPORT-ENGINES.md` §3, `03-docs/DESIGN-SYSTEM.md` §3.

---

## Atomic Build Cards (`F-103`–`F-106`)

### [S15] F-103 Iris Sidebar Chat Agent (`layers.tab.agent`), Attachments & Credits UI
- **Depends on:** F-009, F-010, F-015 | **Priority:** P1 | **Files:** `src/workspaces/iris/IrisSidebarPanel.tsx`, `src/workspaces/iris/agent-tools.ts`, `src/stores/agent-presence-store.ts`
- **Goal:** Build `layers.tab.agent` with `New chat` (`agent.new-chat`), `Conversation history` (`agent.history`), `Open agent view` (`agent.view.open`), credits/top-up banner (`Upgrade`, `Buy credits`), `Ask for changes` composer (`agent.input`), `Attach image` (`agent.attach`), `Send` (`agent.send`), and structured LLM tool-calling engine mutating `ProjectDocument` inside a single undoable transaction (`F-010`).
- **Accept:** `[ ] Prompting "add a tilted iPhone with Bloom and Fade-in" mutates document cleanly and reverts in 1 ⌘Z`
- **Out of scope:** Fine-tuning `iris-0.10-merged`.

### [S15] F-104 Proactive `Tab`-to-Preview / `Tab`-to-Accept Ghost Wave Predictions
- **Depends on:** F-010, F-103 | **Priority:** P1 | **Files:** `src/workspaces/iris/ProactivePredictor.ts`, `src/workspaces/iris/GhostOverlay.tsx`
- **Goal:** After user edits, predict next edit (throttled by `Editor Settings > Iris > How often`): render non-destructive preview aura (`iris-ghost-wave`, `iris-hint-enter`, `agent-presence-sweep`); first `Tab` previews patch, second `Tab` commits transaction (decrementing starter/weekly allowance), `Esc` dismisses with 0 document diff.
- **Accept:** `[ ] Pressing Esc during ghost preview leaves ProjectDocument byte-identical; Tab+Tab commits cleanly`
- **Out of scope:** Server telemetry.

### [S15] F-105 Canvas Sidekick (`/`) Quick Inline Prompt Overlay
- **Depends on:** F-017, F-103 | **Priority:** P2 | **Files:** `src/workspaces/iris/CanvasSidekick.tsx`
- **Goal:** Anchor a floating quick-prompt popover to the selected Comp header when clicking `Ask the sidekick` or pressing `/` on Canvas overview, routing prompts to `agent-tools.ts`.
- **Accept:** `[ ] Pressing / opens focused prompt; Esc dismisses without losing Comp selection`
- **Out of scope:** Multi-turn chat history.

### [S15] F-106 External MCP Tool Server (`/mcp`) & Programmatic Video API
- **Depends on:** F-009, F-077 | **Priority:** P2 | **Files:** `src/mcp/server.ts`, `src/mcp/tools.ts`, `src/routes/ApiAreaRoute.tsx`
- **Goal:** Implement a clean-room Model Context Protocol server exposing Raylight authoring tools (`create_comp`, `add_shot`, `add_layer`, `set_transform_3d`, `add_device_frame`, `add_animation_block`, `add_effect_node`, `render_export`) plus the `/projects` `API` Area UI (`keys`, `webhooks`, `code snippets`).
- **Accept:** `[ ] An external MCP client can construct a valid multi-shot ProjectDocument JSON that opens and renders in /editor/:id`
- **Out of scope:** Public SaaS webhook billing.

---

## Stage S15 Standalone Verification Gate
- [ ] Run an end-to-end Iris sidebar edit + undo (`⌘Z`), test `Tab -> Tab` accept and `Tab -> Esc` dismiss on a ghost prediction, trigger `/` Sidekick on Canvas overview, and generate a valid Comp via the MCP server.
