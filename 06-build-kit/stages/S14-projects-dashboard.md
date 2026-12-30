# Stage S14 — Projects Dashboard (`/projects`), Platform Areas & Empty Onboarding

**Standalone Deliverable:** Complete `/projects` home dashboard with Area Switcher (`Creative`, `Marketplace`, `API`), Folders, Creator nav (`Profile, Videos, My content, Sounds, Links, Points`), Workspace Switcher, `+ New project`, Filter/Sort/Grid/List project cards, and Empty Project Onboarding Canvas (`Draw a comp F`, `Quickstart`, `Import .aep`, `Draw a screen ⌥F`, `Import Figma`, `Set up agents /mcp`).  
**Prerequisites:** Stage `S00` (`F-004`, `F-008`), Stage `S01` (`F-014`, `F-015`), Stage `S02` (`F-017`).  
**Reference Docs:** `03-docs/USER-FLOWS-AND-FEATURES.md` §1–2, `01-recon/STACK.md`.

---

## Atomic Build Cards (`F-099`–`F-102`)

### [S14] F-099 Dashboard Shell, Area Switcher (`Creative / Marketplace / API`) & Workspace Switcher
- **Depends on:** F-004, F-008 | **Priority:** P0 | **Files:** `src/routes/ProjectsDashboard.tsx`, `src/components/dashboard/DashboardSidebar.tsx`
- **Goal:** Build `/projects` left sidebar: Area Switcher (`Creative`, `Marketplace`, `API`), `Projects` (`All`, `New folder...`), `Creator` (`Profile, Videos, My content, Sounds, Links, Points`), dismissible Discord card, and bottom Workspace Switcher (`Free` badge, email, `Workspace Owner`, workspaces list, `Invite to workspace`, `New workspace`, `Settings`, `Academy`, `Light theme`, `Log out`).
- **Accept:** `[ ] Switching folders/areas/workspaces updates URL and active filter cleanly`
- **Out of scope:** Billing Stripe portal.

### [S14] F-100 Project Grid/List Cards, Filters, Sort & `+ New project` Flow
- **Depends on:** F-014, F-015, F-099 | **Priority:** P0 | **Files:** `src/components/dashboard/ProjectGrid.tsx`, `src/components/dashboard/ProjectCard.tsx`
- **Goal:** Build top controls (`+ New project`, `Filter: Type/Owner/Starred`, `Sort: Last edited/Newest/Name`, `Grid | List` toggle) and Project cards (poster thumbnail, `Star project`, `Motion` badge, title + timestamp, `Project actions` menu: `Rename, Duplicate, Star, Publish as template, Move to workspace, Delete`).
- **Accept:** `[ ] Clicking + New project provisions a new UUID project and navigates to /editor/:uuid` · `[ ] Double-clicking a card opens it`
- **Out of scope:** Marketplace community backend.

### [S14] F-101 Empty Project Onboarding Canvas (`Video` & `Screens` Quickstarts + MCP Card)
- **Depends on:** F-017, F-100 | **Priority:** P0 | **Files:** `src/components/canvas/EmptyOnboarding.tsx`
- **Goal:** When `/editor/:uuid` has 0 Comps/Screens, render center onboarding options (**Video:** `Draw a comp (F)`, `Quickstart`, `Import from After Effects Beta`; **Screens:** `Draw a screen (⌥F)`, `Import from Figma`) and right-sidebar `Bring agents to Raylight` card (`Set up agents -> /mcp`).
- **Accept:** `[ ] Clicking Draw a comp or Quickstart immediately scaffolds Comp 1 and dismisses onboarding`
- **Out of scope:** `.aep` parser (`S10`).

### [S14] F-102 Secondary Creator Routes (`/videos`, `/templates`, `/sounds`, `/referrals`, `/points`)
- **Depends on:** F-099 | **Priority:** P2 | **Files:** `src/routes/{VideosRoute,TemplatesRoute,SoundsRoute,ReferralsRoute,PointsRoute}.tsx`
- **Goal:** Implement clean list/gallery views for exported `/videos`, published `/templates` (`My content`), user `/sounds`, referral `/referrals`, and creator `/points` using shared dashboard shell.
- **Accept:** `[ ] Exported videos from S10 appear in /videos with playback preview and copy-link action`
- **Out of scope:** Payment payout processor.

---

## Stage S14 Standalone Verification Gate
- [ ] Navigate `/projects`, filter/star/duplicate/delete a project, click `+ New project`, see Empty Onboarding Canvas, launch `Quickstart` into `/editor/:uuid`, and return via `Back to projects`.
