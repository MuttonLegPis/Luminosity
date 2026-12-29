# Roadmap: Luminosity

## Milestones

- ✅ **v1.0 MVP** — Phases 1–4 (shipped 2026-12-18)
- ✅ **v0.1.1 alpha 0.1.1** — Phases 5–7 (shipped 2026-12-24)
- ✅ **v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish** — Phases 8–10 (shipped 2026-12-25)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–4) — SHIPPED 2026-12-18</summary>

- [x] **Phase 1: Multi-User Auth, Data Isolation & Security Foundation** (3/3 plans) — completed 2026-12-17
- [x] **Phase 2: Sync Reliability, Performance & Hardening** (2/2 plans) — completed 2026-12-17
- [x] **Phase 3: Client Directory & Shoot Reminders** (3/3 plans) — completed 2026-12-17
- [x] **Phase 4: Mobile Experience, Navigation Flow & Audio Feedback** (3/3 plans) — completed 2026-12-18

Archive: [v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md) · [v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)

</details>

<details>
<summary>✅ v0.1.1 alpha 0.1.1 (Phases 5–7) — SHIPPED 2026-12-24</summary>

- [x] **Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline** (6/6 plans) — completed 2026-12-24
- [x] **Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications** (5/5 plans) — completed 2026-12-24
- [x] **Phase 7: Daily Scheduled Dispatch & Notification Deep-Linking** (2/2 plans) — completed 2026-12-24

Archive: [v0.1.1-ROADMAP.md](milestones/v0.1.1-ROADMAP.md) · [v0.1.1-REQUIREMENTS.md](milestones/v0.1.1-REQUIREMENTS.md) · [v0.1.1-MILESTONE-AUDIT.md](milestones/v0.1.1-MILESTONE-AUDIT.md)

</details>

### 🚧 v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish (In Progress)

**Milestone Goal:** Relocate the Luminosity studio app under `/luminosity` with a clean domain-organized folder structure, keep `/admin` and `/api/*` at root, close the v0.1.1 push/KV tech-debt items, launch a Luminav Films "Coming Soon" landing page at `/`, remove legacy `builds/`, and rewrite `README.md`.

- [x] **Phase 8: Subfolder Migration, Domain Restructure & Edge Routing** - Relocate Luminosity frontend under `/luminosity/` with domain-oriented directories, align Vercel routing/PWA/push paths, remove `builds/`, and pass all restructured automated tests. (completed 2026-12-24)
- [x] **Phase 9: Push & KV Tech-Debt Fixes & Legacy SW Cleanup** - Preserve push/reminder prefs on backup restore, preserve passive-401 deep-links safely, eliminate warm-tab reload on notification click, and clean up legacy root `/sw.js` registrations. (completed 2026-12-24)
- [x] **Phase 10: Root Landing Page & Documentation Rewrite** - Ship the Luminav Films "Coming Soon" landing page at `/` with a discreet Studio Portal link to `/luminosity` and rewrite `README.md` for the v0.1.2 repository. (completed 2026-12-25)

## Phase Details

### Phase 8: Subfolder Migration, Domain Restructure & Edge Routing
**Goal**: Luminosity runs seamlessly under `/luminosity` with a clean domain-organized folder structure, root `/admin` and `/api/*` preserved, legacy URLs redirected, PWA/push paths aligned, `builds/` removed, and all automated tests passing against the new layout.
**Depends on**: Nothing (first phase of v0.1.2; continues after Phase 7)
**Requirements**: MIGR-01, MIGR-02, MIGR-03, MIGR-04, MIGR-05, MIGR-06, DOCS-01
**Success Criteria** (what must be TRUE):
  1. Navigating to `/luminosity`, `/luminosity/`, `/luminosity/login`, `/luminosity/tracker`, and `/luminosity/invoices` loads the Luminosity Portal, Tracker, and Invoice Studio with all styles, scripts, icons, and cross-page navigation working cleanly, while `/admin`, `/api/*`, and `/special/*` continue operating at root.
  2. Visiting legacy `/tracker`, `/tracker.html`, `/invoices`, or `/invoices.html` (including with `?project=<id>`) redirects cleanly to `/luminosity/tracker` or `/luminosity/invoices` while preserving query strings and existing user sessions, `localStorage`, `studio_kv`, and PostgreSQL data without key renames.
  3. Installing or using Luminosity as a desktop or iOS standalone PWA remains strictly scoped to `/luminosity/` with `/luminosity/manifest.webmanifest`, `/luminosity/sw.js` headers (`Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`), and all four Web Push payload layers resolving deep-links and icons under `/luminosity/...` with SSRF and open-redirect hardening intact.
  4. The obsolete `builds/` directory is deleted with `.vercelignore` updated, `database/schema.sql` is in place, and running `npm test` and `npm run test:push` against `tests/push/*.test.cjs` passes 100%.
**Plans:** 3/3 plans complete

Plans:
**Wave 1**
- [x] 08-01-PLAN.md — Relocate Luminosity frontend under luminosity/, rewrite root-absolute /luminosity/... paths with PORTAL_URL = '/luminosity/login', install interim root index.html, update admin.html, move database/schema.sql, delete builds/, and update .vercelignore

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 08-02-PLAN.md — Align vercel.json rewrites/308 legacy redirects/headers, relocate luminosity/manifest.webmanifest and luminosity/sw.js under /luminosity/ scope, and update all four Web Push payload layers

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 08-03-PLAN.md — Reorganize automated test suites into tests/push/*.test.cjs with tests/_paths.cjs, update package.json test scripts, and run full test + static migration audit

### Phase 9: Push & KV Tech-Debt Fixes & Legacy SW Cleanup
**Goal**: Studio users' push and reminder preferences survive full backup restores, expired sessions preserve notification deep-links safely without leaking across shared devices, warm notification clicks focus Tracker without reloading, and returning v0.1.1 users automatically shed legacy root Service Workers.
**Depends on**: Phase 8
**Requirements**: DEBT-01, DEBT-02, DEBT-03, DEBT-04
**Success Criteria** (what must be TRUE):
  1. Restoring a full studio backup (`replace_invoice_kv(..., p_replace_existing => true)`) preserves `push:prefs` and `reminders:prefs` across `database/schema.sql`, `db.js` localStorage wipe logic, and `db.js` fallback REST deletes, verified by automated tests.
  2. When a session expires passively (`401`), re-logging in still opens the pending notification project (`?project=<id>` / `luminosity:pending_project_id`), whereas explicit logout and `403` disabled-account revocation clear `luminosity:pending_project_id` to prevent shared-device leakage, verified by automated tests.
  3. Clicking a Web Push notification while a Tracker tab is already open focuses the tab and opens the target project via `postMessage` without reloading the page (retaining the `navigate()` fallback only when `postMessage` fails), verified by automated tests.
  4. Loading Luminosity queries `getRegistration('/luminosity/')` strictly for push state and performs a one-time unregistration of any legacy root `/sw.js` worker (`scope === origin + '/'`), preventing ghost duplicate Service Workers for returning v0.1.1 users.
**Plans:** 2/2 plans complete

Plans:
**Wave 1**
- [x] 09-01-PLAN.md — Preserve `push:prefs` & `reminders:prefs` across all 3 backup-restore layers (DEBT-01) and preserve `luminosity:pending_project_id` strictly on passive 401 expiry while clearing on explicit logout and 403 (DEBT-02)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 09-02-PLAN.md — Eliminate warm-tab `sw.js` reload when `postMessage` succeeds (DEBT-03), enforce strict `getRegistration('/luminosity/')` with one-time legacy root `/sw.js` cleanup (DEBT-04), and pass full `npm test` regression suite

### Phase 10: Root Landing Page & Documentation Rewrite
**Goal**: Visitors to `luminavfilms.com/` see a polished Luminav Films "Coming Soon" landing page with a discreet link to `/luminosity`, and `README.md` accurately documents the complete v0.1.2 project.
**Depends on**: Phase 9
**Requirements**: LAND-01, LAND-02, DOCS-02
**Success Criteria** (what must be TRUE):
  1. Visiting `/` (`luminavfilms.com/`) renders a standalone, responsive "Luminav Films — Coming Soon" page styled with Luminosity's obsidian (`#12100e`) and warm gold (`#d9a463`) palette, `Plus Jakarta Sans` / `JetBrains Mono` typography, shared `/luminosity/images/logo-dark.png`, and `prefers-reduced-motion` support, with zero Luminosity JS or manifest includes.
  2. The root landing page displays a subtle, discreet Studio Portal link to `/luminosity`, does not expose `/admin`, and loads cleanly under `vercel.json` CSP and security headers with zero console errors.
  3. `README.md` accurately documents the full v0.1.2 project: `/` landing page, `/luminosity` studio app, `/admin` console, restructured directory tree, multi-user auth & RLS, Web Push & Vercel Cron setup, required environment variables, `database/schema.sql` deployment instructions, local development, Vercel deployment, and `npm test` / `npm run test:push`.
**Plans:** 2/2 plans complete
**Wave 1**
- [x] 10-01-PLAN.md — Finalize landing page + landing test (LAND-01, LAND-02)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 10-02-PLAN.md — Rewrite README.md + readme accuracy test (DOCS-02)
**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Multi-User Auth, Data Isolation & Security Foundation | v1.0 | 3/3 | Complete | 2026-12-17 |
| 2. Sync Reliability, Performance & Hardening | v1.0 | 2/2 | Complete | 2026-12-17 |
| 3. Client Directory & Shoot Reminders | v1.0 | 3/3 | Complete | 2026-12-17 |
| 4. Mobile Experience, Navigation Flow & Audio Feedback | v1.0 | 3/3 | Complete | 2026-12-18 |
| 5. Web Push Foundation, Schema & VAPID Delivery Pipeline | v0.1.1 | 6/6 | Complete | 2026-12-24 |
| 6. Reminders Tray Opt-In, Preferences & Test Notifications | v0.1.1 | 5/5 | Complete | 2026-12-24 |
| 7. Daily Scheduled Dispatch & Notification Deep-Linking | v0.1.1 | 2/2 | Complete | 2026-12-24 |
| 8. Subfolder Migration, Domain Restructure & Edge Routing | v0.1.2 | 3/3 | Complete    | 2026-12-24 |
| 9. Push & KV Tech-Debt Fixes & Legacy SW Cleanup | v0.1.2 | 2/2 | Complete    | 2026-12-24 |
| 10. Root Landing Page & Documentation Rewrite | v0.1.2 | 2/2 | Complete    | 2026-12-30 |
