---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# Codebase Structure

**Analysis Date:** 2026-12-23

## Directory Layout

```
Luminosity/
├── index.html                      # Studio portal login (served at /)
├── tracker.html                    # Project tracker & financial ledger (served at /tracker)
├── invoices.html                   # Invoice generator & PDF studio (served at /invoices)
├── admin.html                      # Admin console for user provisioning (served at /admin)
├── api/                            # Vercel serverless functions (CommonJS)
│   ├── config.js                   # GET /api/config — exposes Supabase URL + anon key
│   ├── auth/
│   │   ├── login.js                # POST /api/auth/login
│   │   ├── logout.js               # POST /api/auth/logout
│   │   └── session.js              # GET/POST /api/auth/session (verify/refresh)
│   └── admin/
│       └── users.js                # GET/POST/PATCH/DELETE /api/admin/users
├── assets/
│   ├── css/
│   │   ├── tracker.css             # Tracker layout, views, modals, responsive styles
│   │   └── invoices.css            # Invoice studio, A4 sheet, print styles, mobile switcher
│   ├── js/
│   │   ├── auth.js                 # window.LuminosityAuth — session + per-user cache namespace
│   │   ├── audio.js                # window.LuminosityAudio — Web Audio UI cues
│   │   ├── db.js                   # window.StudioDB — Supabase + localStorage repository
│   │   ├── invoices.js             # Invoice studio engine (no global namespace)
│   │   ├── tracker-state.js        # window.TrackerApp core state/helpers + prefs
│   │   ├── tracker-render.js       # T.render — tables/grid/stats/clients view rendering
│   │   ├── tracker-modals.js       # T.modals — project/payment/invoice modal actions
│   │   ├── tracker-clients.js      # T.clients — client directory CRUD
│   │   ├── tracker-reminders.js    # T.reminders — shoot/delivery reminder tray
│   │   ├── tracker-io.js           # T.io — JSON/CSV backup import/export
│   │   ├── tracker-app.js          # Bootstrap, event wiring, Realtime + focus sync
│   │   └── vendor/
│   │       └── html2pdf.bundle.min.js  # Vendored PDF export library
│   └── images/
│       └── logo-dark.png           # Studio brand logo
├── backups/                        # Sample JSON studio backups (ignored by Vercel)
├── builds/                         # Historical static release snapshots v1.0/v1.1 (ignored by Vercel)
├── supabase-schema.sql             # PostgreSQL schema, RLS, RPCs, Realtime setup (manual run)
├── vercel.json                     # Rewrites, redirects, security headers
├── .vercelignore                   # Files excluded from Vercel deployment
├── .gitignore                      # OS/editor/log ignores
├── README.md                       # User documentation (partially historical)
├── GEMINI.md                       # GSD project/stack/conventions/architecture context
└── .planning/                      # GSD planning artifacts & codebase docs
    ├── codebase/                   # This folder (STACK, INTEGRATIONS, ARCHITECTURE, STRUCTURE, ...)
    ├── milestones/                 # Milestone audit/requirements/roadmap archives
    ├── phases/                     # Phase plans/summaries
    ├── quick/                      # Quick task artifacts
    ├── PROJECT.md                  # Project overview, requirements, decisions
    ├── ROADMAP.md                  # Roadmap
    ├── STATE.md                    # Workflow state
    └── config.json                 # GSD configuration
```

## Directory Purposes

**`api/`:**
- Purpose: Vercel serverless functions holding server-side secrets and brokering Supabase Auth/Admin API calls.
- Contains: CommonJS handlers exporting `module.exports = async function handler(req, res)`.
- Key files: `api/config.js`, `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`.
- Routing: Vercel maps file paths directly (`/api/auth/login` → `api/auth/login.js`). No router config needed beyond `vercel.json` rewrites for pages.

**`assets/js/`:**
- Purpose: Shared client services and page controllers, loaded directly via `<script>` tags (no bundler).
- Contains:
  - Shared services (loaded on multiple pages): `auth.js`, `audio.js`, `db.js`.
  - Tracker modules split by concern and attached to `window.TrackerApp` (`tracker-state.js` must load first; `tracker-app.js` last).
  - Invoice studio single module `invoices.js` with internal IIFE state.
  - Third-party bundles under `assets/js/vendor/`.
- Key files: `assets/js/db.js` (repository/sync core), `assets/js/auth.js` (auth + cache scoping), `assets/js/invoices.js` (invoice engine), `assets/js/tracker-state.js` (tracker namespace root).

**`assets/css/`:**
- Purpose: External stylesheets for tracker and invoice pages; portal (`index.html`) and admin (`admin.html`) keep styles inline in `<style>` blocks.
- Contains: CSS custom properties, layout/view styles, modal styles, responsive breakpoints, `@media print` rules.
- Key files: `assets/css/tracker.css`, `assets/css/invoices.css`.

**`assets/images/`:**
- Purpose: Static image assets referenced by HTML pages.
- Contains: `logo-dark.png` (also used in admin/invoice headers).

**`backups/`:**
- Purpose: Sample/exported studio backup JSON files for reference/testing.
- Contains: `studio-backup-YYYY-MM-DD.json` snapshots (e.g., `backups/studio-backup-2026-12-01.json`).
- Deployment: Excluded by `.vercelignore`.

**`builds/`:**
- Purpose: Historical release snapshots (`builds/v1.0/`, `builds/v1.1/`) of the earlier single-file app.
- Contains: Static HTML/CSS/JS bundles (`index.html`, `invoiceGeneratorLuminavFilms.*`, `shoot_tracker.html`, etc.).
- Deployment: Excluded by `.vercelignore`. Do not import from these in active code.

**`.planning/`:**
- Purpose: GSD planning and documentation artifacts; not part of runtime.
- Contains: `codebase/` analysis docs, `phases/`, `quick/`, `milestones/`, `PROJECT.md`, `ROADMAP.md`, `STATE.md`, `config.json`, `state.json`.
- Deployment: Excluded by `.vercelignore`.

**Root HTML files:**
- Purpose: Each is a standalone page entry point with inline markup (and inline `<style>` for portal/admin), loading shared scripts in `<head>` and page scripts at the end of `<body>`.
- Key files: `index.html`, `tracker.html`, `invoices.html`, `admin.html`.

**Root SQL/config:**
- Purpose: Deployment and database provisioning.
- Key files: `supabase-schema.sql` (run manually in Supabase SQL Editor), `vercel.json` (rewrites/headers/clean URLs).

## Key File Locations

**Entry Points:**
- `index.html`: Studio login portal; loads `assets/js/auth.js`, `assets/js/audio.js`; login button calls `window.triggerCinematicLogin()` → `LuminosityAuth.login()` → redirect to `tracker.html`.
- `tracker.html`: Project tracker; inline head guard `LuminosityAuth.requireSession()`; scripts at bottom in order: `tracker-state.js`, `tracker-render.js`, `tracker-modals.js`, `tracker-clients.js`, `tracker-reminders.js`, `tracker-io.js`, `tracker-app.js`.
- `invoices.html`: Invoice studio; inline head guard; loads `html2pdf` (vendor + CDN fallback), `db.js`, and `assets/js/invoices.js`.
- `admin.html`: Self-contained admin console; inline script bootstraps `sessionStorage` admin secret and calls `/api/admin/users`.
- `api/config.js`, `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`: Serverless endpoints.

**Configuration:**
- `vercel.json`: Clean URLs, page rewrites (`/`, `/tracker`, `/invoices`, `/admin`), `/special` external rewrite, security headers (CSP, HSTS, etc.).
- `supabase-schema.sql`: Tables (`studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`), RLS policies, grants, Realtime publication, RPCs (`next_invoice_seq`, `clear_all_projects`, `replace_all_projects`, `clear_all_clients`, `replace_all_clients`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`).
- `.vercelignore`: Excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, `supabase-schema.sql`.
- Environment variables (Vercel): `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`), `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`. No `.env*` files exist in the repo.

**Core Logic:**
- `assets/js/auth.js`: `window.LuminosityAuth` — login/logout, session storage (`luminosity:auth_session`), token refresh, `requireSession`, `verifyServerSession`, per-user key prefixing (`luminosity:u:<userId>:`) and cache migration/isolation.
- `assets/js/db.js`: `window.StudioDB` — `init`, `ensureReady`, `syncSession`, projects/clients repositories (`loadProjects`, `saveProjects`, `deleteProject`, `loadClients`, `saveClient`, ...), KV store (`storeGet`, `storeSet`, `storeDelete`, `listAllKeys`, `replaceInvoiceKV`, `nextInvoiceSeq`), Realtime setup (`setupRealtime`), invoice table projection (`buildInvoiceRow`, `syncInvoiceToTable`).
- `assets/js/audio.js`: `window.LuminosityAudio` — synthesized UI cues, mute toggle binding, cloud sync.
- `assets/js/tracker-state.js`: `window.TrackerApp` core — constants, `state`, `dom`, `initDom`, filter/sort/financial/reminder helpers, `loadProjects`/`saveProjects` wrappers, `showToast`.
- `assets/js/tracker-render.js`: `T.render` — table/grid/stats/client render functions, status filter UI, `renderAll`.
- `assets/js/tracker-modals.js`: `T.modals` + `window.*` actions for project/payment modals and invoice handoff (`openInInvoiceGenerator`, `slideTransitionToInvoice`).
- `assets/js/tracker-clients.js`: `T.clients` — client directory CRUD and select population.
- `assets/js/tracker-reminders.js`: `T.reminders` — reminder computation, tray, lead-days prefs.
- `assets/js/tracker-io.js`: `T.io` — JSON backup import/export, project CSV export, `csvSafeCell`.
- `assets/js/tracker-app.js`: Event wiring, keyboard shortcuts, custom-event listeners (`studio:db-status`, `studio:remote-*-change`), `bootTracker()`, focus re-sync.
- `assets/js/invoices.js`: Invoice draft/settings/history state, preview rendering, PDF export, mobile sheet scale, backup/CSV, `slideTransitionToTracker()`, `init()`.
- `assets/js/vendor/html2pdf.bundle.min.js`: Vendored PDF generator.

**Testing / Tooling:**
- No test framework, test files, linter, formatter, or `package.json` present in the repository.
- No CI configuration files (`.github/workflows`, etc.) present.

**Documentation:**
- `README.md`: Setup, usage, architecture overview (some parts predate multi-user auth/client directory/reminders).
- `GEMINI.md`: Generated GSD context snippets (project, stack, conventions, architecture—older snapshot in places).
- `.planning/codebase/*.md`: Current codebase maps.

## Naming Conventions

**Files:**
- Lowercase single-word or hyphenated names; root pages are `<page>.html` (`index.html`, `tracker.html`, `invoices.html`, `admin.html`).
- Tracker JS modules use the `tracker-<concern>.js` prefix (`tracker-state.js`, `tracker-render.js`, `tracker-modals.js`, `tracker-clients.js`, `tracker-reminders.js`, `tracker-io.js`, `tracker-app.js`).
- Shared client modules are domain-named (`auth.js`, `audio.js`, `db.js`) and invoice engine is `invoices.js`.
- Serverless endpoints mirror URL paths: `api/auth/login.js` → `/api/auth/login`, `api/admin/users.js` → `/api/admin/users`.
- Stylesheets are named after pages (`tracker.css`, `invoices.css`).
- Vendor files live under `assets/js/vendor/` keeping their upstream filename (`html2pdf.bundle.min.js`).
- SQL/schema/config files use kebab-case (`supabase-schema.sql`, `vercel.json`).

**Directories:**
- Lowercase plural nouns for grouped assets/areas: `api/`, `assets/`, `css/`, `js/`, `images/`, `vendor/`, `backups/`, `builds/`.
- Serverless subdirectories match route prefixes (`api/auth/`, `api/admin/`).

**Code Symbols:**
- Functions/methods: `camelCase`, verb-prefixed (`renderAll`, `loadProjects`, `saveClient`, `openEditProject`, `buildProjectSeqMap`, `escapeHTML`, `formatCurrency`).
- State/objects/types: `camelCase` (`currentView`, `editingId`, `paymentRecords`, `expenseItems`, `clientId`).
- Constants: `UPPER_SNAKE_CASE` (`STORAGE_PREFIX`, `SESSION_STORAGE_KEY`, `STATUS`, `PAYMENT_METHODS`, `USER_STORAGE_PREFIX`, `DEFAULT_REMINDER_LEAD_DAYS`, `CSV_FORMULA_RE`).
- Globals/namespaces: PascalCase on `window` (`LuminosityAuth`, `LuminosityAudio`, `StudioDB`, `TrackerApp`); namespace splits on `TrackerApp` (`render`, `modals`, `clients`, `reminders`, `io`).
- Storage keys: colon-delimited namespaces (`invoiceApp:settings`, `invoiceApp:invoice-history`, `invoiceApp:incoming_project`, `luminosity:auth_session`, `luminosity:tracker:view`, `luminosity:sound_enabled`); per-user prefix `luminosity:u:<uuid>:`.
- Record IDs: prefixed (`prj_` projects, `py_` payments, `cli_` clients) and invoice IDs `MON + SEQ(2) + RAND(2)`.
- SQL: `snake_case` table/column names; RPC names `next_invoice_seq`, `replace_all_projects`, `upsert_invoice_kv`, etc.
- CSS: `kebab-case` classes and custom properties (`--bg-primary`, `cloud-status-dot`, `sheet-wrap`, `slide-curtain`); DOM IDs mostly `camelCase` (`searchInput`, `projectsGrid`, `stageInvoiceView`).

## Where to Add New Code

**New Feature (Tracker page):**
- Primary code: Add a new `assets/js/tracker-<feature>.js` module that reads `const T = window.TrackerApp;`, attaches its API under `T.<feature>` (or extends `T.render`/`T.modals`), and include its `<script>` tag in `tracker.html` after `tracker-state.js` and before `tracker-app.js`.
- Event wiring: Add listeners in `assets/js/tracker-app.js` or the new module; use delegated `data-action` handlers rather than inline `on*=` attributes.
- Persistence: Use `window.StudioDB` methods (`loadProjects`, `saveProjects`, `storeGet`, `storeSet`, etc.); do not write directly to `localStorage` except via user-scoped keys for ephemeral UI state (`LuminosityAuth.getUserStorageKey`).
- Tests: No test suite exists; manual browser verification is the current practice.

**New Feature (Invoice Studio):**
- Primary code: Extend `assets/js/invoices.js` (state, render, `init()`) and add DOM to `invoices.html` plus styles to `assets/css/invoices.css`.
- Persistence: Use the module's `storeGet`/`storeSet`/`storeDelete`/`listAllKeys` wrappers or `window.StudioDB` directly; keep user-scoped key names under the `invoiceApp:` logical prefix passed through those wrappers.
- Handoff data from Tracker: Write payload to `invoiceApp:incoming_project` via user-scoped `localStorage` + `sessionStorage` with `stagedAt`, mirroring `openInInvoiceGenerator` in `assets/js/tracker-modals.js`.

**New Shared Client Service:**
- Implementation: Create an IIFE in `assets/js/<service>.js` exposing a `window.<Namespace>` object; load it via `<script>` before consumers on each page that needs it.
- Cross-module communication: Dispatch `CustomEvent`s on `window` (`studio:*` / `luminosity:*`) rather than direct callbacks; handle storage-unavailable cases with `try/catch`.

**New Serverless Endpoint:**
- Implementation: Create `api/<path>.js` as CommonJS `module.exports = async function handler(req, res)`; validate method and env vars, set `Cache-Control: no-store` for sensitive responses, and return JSON `{ error }` on failure.
- Security: Keep `SUPABASE_SERVICE_ROLE_KEY`/`ADMIN_SECRET_KEY` server-only; validate auth via Supabase JWT or timing-safe `x-admin-secret` compare (see `api/admin/users.js`).
- Shared helpers: If adding multiple endpoints, extract duplicated `readJsonBody`/`getBearerToken` into a shared module rather than copy-pasting (existing handlers currently duplicate them).

**New Database Table / Column:**
- Schema: Add idempotent DDL to `supabase-schema.sql` (`create table if not exists`, `alter table ... add column if not exists`, index, grants, `enable row level security`, `create policy ... using (auth.uid() = user_id) with check (auth.uid() = user_id)`), and add table to the `supabase_realtime` publication block.
- Client mapping: Add mapper functions in `assets/js/db.js` (snake_case ↔ camelCase) and expose repository methods on `window.StudioDB`; add user-scoped cache key handling.
- Security: Ensure composite PK includes `user_id` and `user_id` defaults to `auth.uid()`.

**New Page:**
- Implementation: Add root `<page>.html` following the existing pattern — `<head>` loads `assets/js/auth.js`, `assets/js/audio.js`, an inline `LuminosityAuth.requireSession()` guard, shared CSS/Supabase/db scripts; page script at body end.
- Routing: Add a rewrite in `vercel.json` (`source: "/<page>"`, `destination: "/<page>.html"`).
- Styles: Add `assets/css/<page>.css` if styling is substantial; otherwise follow inline style pattern only for small portal/admin-like pages.

**New Visual Styles:**
- Tracker-specific: `assets/css/tracker.css`; Invoice-specific: `assets/css/invoices.css`; keep CSS custom properties consistent with existing theme variables.
- Print styles: Place `@media print` rules in the relevant page stylesheet (`assets/css/invoices.css` has the invoice print rules).

**Utilities:**
- Shared helpers: Pure formatting/escaping helpers belong in `assets/js/tracker-state.js` (exposed on `TrackerApp`) for tracker modules, or as local helpers inside the owning module for invoice-specific logic. Do not create an unnamespaced global utility file without loading it before all consumers.

## Special Directories

**`.planning/`:**
- Purpose: GSD workflow artifacts and codebase documentation.
- Generated: Partially (hand-authored docs + workflow-generated phase/plan files).
- Committed: Yes (`.vercelignore` excludes it from deployment; check git tracking as appropriate).

**`.gsd/`:**
- Purpose: GSD runtime/config metadata for the workspace.
- Generated: Yes (tooling-managed).
- Committed: Present in working tree; not part of application runtime.

**`.agents/`:**
- Purpose: Agent workspace metadata (`worktrees/`).
- Generated: Yes (tooling-managed).
- Committed: No runtime relevance; exclude from app changes.

**`backups/`:**
- Purpose: Sample JSON backup snapshots for import/export reference.
- Generated: Yes (manual/export snapshots).
- Committed: Yes in repo; excluded from Vercel deploy via `.vercelignore`.

**`builds/`:**
- Purpose: Historical release snapshots (`v1.0/`, `v1.1/`) of the pre-modularization app.
- Generated: Yes (frozen snapshots).
- Committed: Yes in repo; excluded from Vercel deploy; not loaded by active pages.

**`assets/js/vendor/`:**
- Purpose: Third-party frontend libraries served locally.
- Generated: No (manually vendored).
- Committed: Yes. Keep versions/minification header intact; CSP allows `'self'` scripts.

---

*Structure analysis: 2026-12-23*
