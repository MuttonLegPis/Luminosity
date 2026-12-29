---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# Codebase Structure

**Analysis Date:** 2026-12-30

## Directory Layout

```
Luminosity/
├── index.html                  # Root "Coming Soon" landing page (route /)
├── admin.html                  # Admin user-provisioning console (route /admin)
├── vercel.json                 # Rewrites, legacy redirects, security headers, cron
├── package.json                # luminosity-studio v0.1.2; node >= 22; dep: web-push
├── package-lock.json
├── README.md
├── LICENSE
├── api/                        # Vercel serverless functions (Node CommonJS)
│   ├── config.js               # GET /api/config — public Supabase + VAPID config
│   ├── _lib/                   # Shared server helpers (not routed)
│   │   ├── auth.js             # authenticateRequest, readJsonBody, serviceHeaders
│   │   ├── push.js             # VAPID config, payload builder, sendPushToUser
│   │   └── push-dispatch.js    # Reminder/payment evaluators + idempotency log
│   ├── admin/
│   │   └── users.js            # Admin-secret-gated user provisioning
│   ├── auth/
│   │   ├── login.js            # GoTrue password sign-in + profile check
│   │   ├── logout.js           # Session revocation
│   │   └── session.js          # Session validation
│   └── push/
│       ├── dispatch.js         # Cron-triggered reminder dispatcher
│       ├── preferences.js      # Per-user push prefs (studio_kv 'push:prefs')
│       ├── subscriptions.js    # Push subscription CRUD
│       └── test.js             # Authenticated test notification sender
├── database/
│   └── schema.sql              # Idempotent Supabase schema: tables, RLS, RPCs
├── luminosity/                 # Studio app (static, zero-build)
│   ├── index.html              # Portal / login page
│   ├── tracker.html            # Project & financial ledger page
│   ├── invoices.html           # Invoice studio page
│   ├── sw.js                   # Push-only service worker
│   ├── manifest.webmanifest    # PWA manifest (scope /luminosity/)
│   ├── images/
│   │   ├── logo-dark.png
│   │   └── icons/              # icon-192, icon-512, badge-72, apple-touch-icon-180
│   ├── scripts/
│   │   ├── core/               # auth.js, db.js, audio.js (shared singletons)
│   │   ├── tracker/            # state.js, render.js, modals.js, clients.js,
│   │   │                       # reminders.js, io.js, app.js
│   │   ├── push/               # client.js, tray-state.js
│   │   ├── invoices/           # app.js
│   │   └── vendor/             # html2pdf.bundle.min.js (vendored, committed)
│   └── styles/
│       ├── tracker.css
│       └── invoices.css
├── tests/                      # node --test suites (CommonJS .test.cjs)
│   ├── _paths.cjs              # Shared path resolver (ROOT, LUMINOSITY_DIR, ...)
│   ├── push/                   # 10 push pipeline/client/SW test files
│   └── site/                   # landing.test.cjs, readme.test.cjs
├── backups/                    # Local studio JSON backups (NOT deployed)
├── .planning/                  # GSD planning artifacts (codebase/, milestones/, ...)
├── .agents/                    # graphify rules + workflows
├── graphify-out/               # Generated knowledge graph (gitignored)
├── .vercel/                    # Vercel CLI local project state
├── node_modules/               # Local dev deps (web-push)
├── .env, .env.local            # Local env files (gitignored; never read/commit)
└── env variables.txt           # Env var reference (gitignored; treat as secret)
```

## Directory Purposes

**`api/`:**
- Purpose: All server-side logic as Vercel serverless functions. File path maps to route (`api/push/dispatch.js` → `/api/push/dispatch`).
- Contains: CommonJS handlers exporting `module.exports = function handler(req, res)`.
- Key files: `api/_lib/auth.js` (shared auth), `api/_lib/push.js` (delivery), `api/_lib/push-dispatch.js` (rules), `api/config.js` (public config).
- Note: `_lib/` prefix convention marks non-routed shared modules.

**`database/`:**
- Purpose: Single source of truth for the Supabase schema.
- Contains: `schema.sql` only — idempotent (`create table if not exists`, `create policy` guards), covering tables `studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`, `push_dispatch_log`; RLS policies; RPC functions (`replace_invoice_kv`, `next_invoice_seq`, etc.).
- Excluded from deployment via `.vercelignore`.

**`luminosity/`:**
- Purpose: The entire studio application UI, served under the `/luminosity/` scope.
- Contains: page HTML, service worker, PWA manifest, images, styles, and all client scripts.
- Key files: `luminosity/scripts/core/auth.js`, `luminosity/scripts/core/db.js` (the two most load-bearing client modules).

**`luminosity/scripts/core/`:**
- Purpose: Cross-page shared singletons loaded first on every studio page.
- Contains: `auth.js` (`window.LuminosityAuth`), `db.js` (`window.StudioDB`), `audio.js`.

**`luminosity/scripts/tracker/`:**
- Purpose: Tracker page feature modules; every file is an IIFE reading/writing `window.TrackerApp`.
- Load order (from `luminosity/tracker.html` lines 986–993): `state.js` → `render.js` → `modals.js` → `clients.js` → `push/tray-state.js` → `reminders.js` → `io.js` → `app.js`.

**`luminosity/scripts/push/`:**
- Purpose: Web Push client lifecycle (`client.js`, `window.LuminosityPush`) and pure tray-state derivation (`tray-state.js`).

**`luminosity/scripts/invoices/`:**
- Purpose: Invoice studio logic (`app.js`); localStorage-based with `invoiceApp:` prefix, user-scoped via `LuminosityAuth.getUserStorageKey`.

**`luminosity/scripts/vendor/`:**
- Purpose: Committed third-party bundles (html2pdf). CDN fallback with SRI is wired inline in `luminosity/invoices.html`.

**`tests/`:**
- Purpose: `node --test` suites; no test framework dependency.
- Contains: `_paths.cjs` helper + `push/*.test.cjs` + `site/*.test.cjs`.
- Run commands (from `package.json`): `node --test "tests/push/*.test.cjs"`, `node --test "tests/site/*.test.cjs"`.

**`backups/`:**
- Purpose: Local studio JSON backup exports (e.g., `studio-backup-2026-12-01.json`).
- Excluded from deployment (`.vercelignore`); produced/consumed by `luminosity/scripts/tracker/io.js`.

**`.planning/`:**
- Purpose: GSD workflow artifacts — `PROJECT.md`, `ROADMAP.md`, `STATE.md`, `MILESTONES.md`, `codebase/` (this directory), `milestones/`, `debug/`, `graphs/`.
- Excluded from deployment (`.vercelignore`); committed to git except `graphs/`.

**`graphify-out/`:**
- Purpose: Generated knowledge-graph output (dated snapshots, `graph.json`, `GRAPH_REPORT.md`).
- Gitignored; `graph.json` uses the `graphify` merge driver (`.gitattributes`).

## Key File Locations

**Entry Points:**
- `index.html`: public landing page (`/`)
- `luminosity/index.html`: studio portal / login (`/luminosity`, `/luminosity/login`)
- `luminosity/tracker.html`: tracker app (`/luminosity/tracker`)
- `luminosity/invoices.html`: invoice studio (`/luminosity/invoices`)
- `admin.html`: admin console (`/admin`)
- `luminosity/sw.js`: service worker (push lifecycle only)

**Configuration:**
- `vercel.json`: routing (rewrites/redirects), CSP + security headers, SW/manifest cache headers, cron schedule
- `database/schema.sql`: schema + RLS + RPCs
- `package.json`: scripts (`test`), engines (node >= 22), `web-push` dependency
- `.vercelignore` / `.gitignore`: deployment and VCS exclusions
- Env vars (names only — values live in Vercel / local `.env*`, never committed): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`

**Core Logic:**
- `luminosity/scripts/core/db.js`: all client Supabase access + Realtime sync (export `window.StudioDB` at line 2058)
- `luminosity/scripts/core/auth.js`: session + storage scoping (`window.LuminosityAuth`)
- `luminosity/scripts/tracker/state.js`: shared tracker state (`window.TrackerApp` at line 893)
- `api/_lib/push-dispatch.js`: reminder/payment evaluation for cron dispatch

**Testing:**
- `tests/_paths.cjs`: resolves repo-root-relative paths for all HTML/JS/SQL/config targets
- `tests/push/*.test.cjs`: push pipeline, client, SW, deeplink, tray, preferences, KV restore
- `tests/site/landing.test.cjs`, `tests/site/readme.test.cjs`: static page/README assertions

## Naming Conventions

**Files:**
- Lowercase; multiword names use hyphens (`tray-state.js`, `push-dispatch.js`, `manifest.webmanifest`).
- Client scripts: plain feature names (`state.js`, `render.js`, `app.js`) — the directory provides context.
- Server handlers: match the URL segment (`api/push/preferences.js`).
- Tests: `<subject>.test.cjs` colocated under `tests/<area>/`.

**Directories:**
- Lowercase; collections plural (`scripts/`, `styles/`, `images/`, `tests/`), singular for containers (`database/`, `backups/`), underscore prefix for non-routed server libs (`api/_lib/`).

**Globals / keys:**
- Window singletons: PascalCase `window.Luminosity*` / `window.StudioDB` / `window.TrackerApp`.
- Storage keys: `luminosity:` namespace (`luminosity:auth_session`, `luminosity:u:<userId>` prefix).
- SQL: snake_case tables/columns; RPC functions lowercase (`replace_invoice_kv`).

## Where to Add New Code

**New serverless endpoint:**
- Create `api/<area>/<name>.js` exporting `module.exports = function handler(req, res)`; it is automatically routed at `/api/<area>/<name>`.
- Reuse `authenticateRequest`, `readJsonBody`, `serviceHeaders` from `api/_lib/auth.js`; set `Cache-Control: no-store` on error paths.
- Add coverage in `tests/` using the matching `.test.cjs` pattern.

**New client script / feature module:**
- Place in `luminosity/scripts/<area>/` as an IIFE attaching to (or reading) a `window.*` singleton.
- Add the `<script>` tag to the relevant page in dependency order — core scripts (`core/auth.js`, `core/audio.js`, `push/client.js`) first, then supabase CDN + `core/db.js`, then feature modules last (see `luminosity/tracker.html` lines 14–16 and 986–993).
- Never use ES module syntax; the deploy is zero-build.

**New page:**
- Add `luminosity/<page>.html`, then a rewrite entry in `vercel.json` (`"source": "/luminosity/<page>"`, `"destination": "/luminosity/<page>.html"`).
- Include the `requireSession()` inline guard if the page needs auth (copy `luminosity/tracker.html` lines 17–19).
- Add a `luminosity/styles/<page>.css` if it needs new styles.

**New shared server helper:**
- Add to `api/_lib/` (leaf modules only — no handler imports from handlers to avoid coupling).

**Schema change:**
- Edit `database/schema.sql` keeping it idempotent (`if not exists` / `create or replace` guards) and update RLS grants for any new table. Re-run against Supabase; remember `database/` is deploy-excluded, so schema changes are applied out-of-band.

**New test:**
- Add `tests/<push|site>/<subject>.test.cjs`; resolve file paths through `tests/_paths.cjs` rather than hardcoding relative paths. Run via `npm test` scripts or `node --test` directly.

**Utilities:**
- Shared client helpers go into the singleton that owns them (e.g., DOM/state helpers in `luminosity/scripts/tracker/state.js`), not into new ad-hoc global files.

## Special Directories

**`.planning/`:**
- Purpose: GSD planning/codebase documents (this folder included).
- Generated: partially (by GSD commands) — committed to git.
- Committed: Yes (except `.planning/graphs/`, which is gitignored).

**`graphify-out/`:**
- Purpose: generated knowledge graph artifacts.
- Generated: Yes (graphify tooling).
- Committed: No (gitignored; `graph.json` has a merge driver for when it is tracked).

**`backups/`:**
- Purpose: local studio backup JSON exports.
- Generated: Yes (by tracker io export).
- Committed: present locally; excluded from deployment via `.vercelignore`.

**`.vercel/`:**
- Purpose: Vercel CLI local project linking state.
- Generated: Yes (by `vercel` CLI).
- Committed: No.

**`node_modules/`:**
- Purpose: local dependencies (`web-push` only).
- Generated: Yes (`npm install`).
- Committed: No (gitignored).

---

*Structure analysis: 2026-12-30*
