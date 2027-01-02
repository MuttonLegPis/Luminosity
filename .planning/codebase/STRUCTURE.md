---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
# Codebase Structure

**Analysis Date:** 2027-01-02

## Directory Layout

```
Luminosity/
├── index.html                  # Root "Coming Soon" landing page (route /)
├── admin.html                  # Admin user-provisioning console (route /admin)
├── vercel.json                 # Rewrites, legacy redirects, strict CSP, headers, cron
├── package.json                # luminosity-studio v0.1.2; node >= 22; dep: web-push
├── package-lock.json
├── README.md
├── LICENSE
├── api/                        # Vercel serverless functions (Node CommonJS)
│   ├── config.js               # GET /api/config — public Supabase + VAPID config
│   ├── _lib/                   # Shared server helpers (not routed)
│   │   ├── admin-session.js    # HKDF/HMAC-SHA256 HttpOnly admin session cookie helpers
│   │   ├── auth.js             # authenticateRequest, readJsonBody, serviceHeaders
│   │   ├── lockout.js          # reserveAttempt, recordFailure, clearLockout, pruneStaleLockouts
│   │   ├── push.js             # VAPID config, payload builder, sendPushToUser
│   │   └── push-dispatch.js    # Reminder/payment evaluators + idempotency log
│   ├── admin/
│   │   ├── session.js          # POST login (cookie), GET verify, DELETE logout
│   │   └── users.js            # HttpOnly cookie-gated studio user CRUD
│   ├── auth/
│   │   ├── login.js            # GoTrue password sign-in + lockout + profile check
│   │   ├── logout.js           # Session revocation
│   │   └── session.js          # Session validation/refresh
│   └── push/
│       ├── dispatch.js         # Cron-triggered reminder dispatcher + lockout pruning
│       ├── preferences.js      # Per-user push prefs (studio_kv 'push:prefs')
│       ├── subscriptions.js    # Push subscription CRUD
│       └── test.js             # Authenticated test notification sender
├── database/
│   └── schema.sql              # Idempotent Supabase schema (1080 lines): tables, RLS, RPCs
├── docs/
│   └── LUMINOSITY-ROADMAP.md   # Engineering roadmap
├── luminosity/                 # Studio app (static, zero-build, strict script-src 'self')
│   ├── index.html              # Portal / login page
│   ├── tracker.html            # Project & financial ledger page
│   ├── invoices.html           # Invoice studio page
│   ├── sw.js                   # Push-only service worker
│   ├── manifest.webmanifest    # PWA manifest (scope /luminosity/)
│   ├── images/
│   │   ├── logo-dark.png
│   │   └── icons/              # icon-192, icon-512, badge-72, apple-touch-icon-180
│   ├── scripts/
│   │   ├── admin/              # state.js, users.js, mobile.js, app.js (window.LuminosityAdmin)
│   │   ├── core/               # auth.js, audio.js, clear-session.js, require-session.js,
│   │   │   │                   # mobile-sheet.js, db.js (window.StudioDB)
│   │   │   └── db/             # state.js, projects.js, clients.js, kv.js (StudioDBInternal)
│   │   ├── invoices/           # state.js, form.js, data.js, export.js, mobile.js, app.js
│   │   │                       # (window.InvoiceStudio)
│   │   ├── portal/             # app.js (login form, particles, shutter transition)
│   │   ├── push/               # platform.js, server.js, subscription.js, tray-state.js,
│   │   │                       # client.js (LuminosityPushInternal / window.LuminosityPush)
│   │   ├── tracker/            # state.js, render.js, modals.js, clients.js, reminders.js,
│   │   │                       # io.js, app.js, mobile.js (window.TrackerApp)
│   │   └── vendor/             # html2pdf.bundle.min.js, supabase.min.js (self-hosted)
│   └── styles/
│       ├── admin.css
│       ├── invoices.css
│       ├── mobile.css          # Shared responsive mobile styles
│       └── tracker.css
├── tests/                      # node --test suites (26 CommonJS .test.cjs files)
│   ├── _paths.cjs              # Shared path resolver
│   ├── admin/                  # console, session-api, users-api (3 files)
│   ├── auth/                   # login, logout, session (3 files)
│   ├── core/                   # db (1 file)
│   ├── invoices/               # app (1 file)
│   ├── push/                   # 10 push pipeline/client/SW/tray/prefs tests
│   ├── site/                   # hygiene, landing, mobile, readme, script-order (5 files)
│   └── tracker/                # handoff, mobile, state (3 files)
├── backups/                    # Local studio JSON backups (NOT deployed)
├── .planning/                  # GSD planning artifacts (codebase/, milestones/, ...)
├── .agents/                    # graphify rules + workflows
├── graphify-out/               # Generated knowledge graph (gitignored)
├── .vercel/                    # Vercel CLI local project state
├── supabase/                   # Supabase CLI local metadata (.temp/)
├── node_modules/               # Local deps (web-push)
├── .env, .env.local            # Local env files (gitignored; never read/commit)
└── env variables.txt           # Env var reference (gitignored; treat as secret)
```

## Directory Purposes

**`api/`:**
- Purpose: All server-side logic as Vercel serverless functions. File path maps to route (`api/admin/session.js` → `/api/admin/session`).
- Contains: CommonJS handlers exporting `module.exports = async function handler(req, res)`.
- Key files: `api/_lib/auth.js`, `api/_lib/admin-session.js`, `api/_lib/lockout.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/config.js`.
- Note: `_lib/` prefix convention marks non-routed shared modules.

**`database/`:**
- Purpose: Single source of truth for the Supabase PostgreSQL schema.
- Contains: `schema.sql` (1080 lines) — idempotent DDL covering tables (`studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`, `push_dispatch_log`, `auth_lockouts`), RLS policies, and RPC functions (`next_invoice_seq`, `clear_all_clients`, `replace_all_clients`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`, `record_auth_failure`, `reserve_auth_attempt`, `prune_stale_auth_lockouts`).
- Excluded from deployment via `.vercelignore`.

**`luminosity/`:**
- Purpose: The entire studio application UI, served under the `/luminosity/` scope.
- Contains: page HTML, service worker, PWA manifest, images, styles, and all client scripts.

**`luminosity/scripts/core/` & `core/db/`:**
- Purpose: Cross-page shared singletons and bootstrap guards loaded before feature scripts.
- Contains: `auth.js` (`window.LuminosityAuth`), `audio.js`, `clear-session.js`, `require-session.js`, `mobile-sheet.js` (`window.LuminosityMobileSheet`), and the split DB layer (`db/state.js` → `db/projects.js` → `db/clients.js` → `db/kv.js` → `db.js`).

**`luminosity/scripts/admin/`:**
- Purpose: Admin console UI logic (`window.LuminosityAdmin`), extracted from `admin.html` for strict CSP compliance.
- Load order (`admin.html:235-238`): `state.js` → `users.js` → `mobile.js` → `app.js`.

**`luminosity/scripts/portal/`:**
- Purpose: Login portal logic (`app.js`), extracted from `luminosity/index.html` for strict CSP compliance.

**`luminosity/scripts/push/`:**
- Purpose: Split Web Push client lifecycle (`platform.js` → `server.js` → `subscription.js` → `client.js`, exposing `window.LuminosityPush`) and pure tray-state derivation (`tray-state.js`).

**`luminosity/scripts/tracker/`:**
- Purpose: Tracker page feature modules; every file is an IIFE reading/writing `window.TrackerApp`.
- Load order (`luminosity/tracker.html:1071-1080`): `core/mobile-sheet.js` → `state.js` → `render.js` → `modals.js` → `clients.js` → `push/tray-state.js` → `reminders.js` → `io.js` → `app.js` → `mobile.js`.

**`luminosity/scripts/invoices/`:**
- Purpose: Split Invoice studio modules sharing `window.InvoiceStudio`.
- Load order (`luminosity/invoices.html:458-464`): `core/mobile-sheet.js` → `state.js` → `form.js` → `data.js` → `export.js` → `mobile.js` → `app.js`.

**`luminosity/scripts/vendor/`:**
- Purpose: Committed self-hosted third-party bundles (`html2pdf.bundle.min.js`, `supabase.min.js`). Eliminates external script CDNs so `script-src 'self'` holds strictly.

**`luminosity/styles/`:**
- Purpose: External stylesheets for all pages (`admin.css`, `tracker.css`, `invoices.css`) plus shared responsive rules (`mobile.css`).

**`tests/`:**
- Purpose: `node --test` suites (no test framework dependency).
- Contains: `_paths.cjs` helper + 26 `.test.cjs` files across 7 directories (`admin/`, `auth/`, `core/`, `invoices/`, `push/`, `site/`, `tracker/`).
- Run commands (`package.json`): `npm test` runs `test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`.

**`docs/`:**
- Purpose: Project roadmap documentation (`docs/LUMINOSITY-ROADMAP.md`).

**`backups/`:**
- Purpose: Local studio JSON backup exports. Excluded from deployment via `.vercelignore`.

## Key File Locations

**Entry Points:**
- `index.html`: public landing page (`/`)
- `luminosity/index.html`: studio portal / login (`/luminosity`, `/luminosity/`, `/luminosity/login`)
- `luminosity/tracker.html`: tracker app (`/luminosity/tracker`)
- `luminosity/invoices.html`: invoice studio (`/luminosity/invoices`)
- `admin.html`: admin console (`/admin`)
- `luminosity/sw.js`: service worker (push lifecycle only)

**Configuration:**
- `vercel.json`: routing (rewrites/redirects), strict CSP (`script-src 'self'`), SW/manifest cache headers, cron schedule (`0 8 * * *` → `/api/push/dispatch`)
- `database/schema.sql`: schema + RLS + RPCs
- `package.json`: scripts (`test*`), engines (`node >= 22`), `web-push` dependency
- `.vercelignore` / `.gitignore`: deployment and VCS exclusions
- Env vars (names only — values live in Vercel / local `.env*`, never committed): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`

**Core Logic:**
- `luminosity/scripts/core/db.js` + `luminosity/scripts/core/db/{state,projects,clients,kv}.js`: Supabase access + Realtime sync (`window.StudioDB`)
- `luminosity/scripts/core/auth.js`: session + storage scoping (`window.LuminosityAuth`)
- `luminosity/scripts/tracker/state.js`: shared tracker state (`window.TrackerApp`)
- `luminosity/scripts/invoices/state.js`: shared invoice namespace (`window.InvoiceStudio`)
- `luminosity/scripts/admin/state.js`: shared admin namespace (`window.LuminosityAdmin`)
- `api/_lib/admin-session.js`: `HttpOnly` signed admin session cookie helpers
- `api/_lib/lockout.js`: brute-force throttling (`reserve_auth_attempt`, `prune_stale_auth_lockouts`)
- `api/_lib/push-dispatch.js`: reminder/payment evaluation for cron dispatch

**Testing:**
- `tests/_paths.cjs`: resolves repo-root-relative paths for HTML/JS/SQL/config targets
- `tests/site/script-order.test.cjs`: verifies `<script>` dependency ordering across pages
- `tests/site/hygiene.test.cjs` & `tests/site/mobile.test.cjs`: CSP/inline-script hygiene and mobile layout checks
- `tests/admin/*.test.cjs`, `tests/auth/*.test.cjs`, `tests/core/db.test.cjs`, `tests/invoices/app.test.cjs`, `tests/tracker/*.test.cjs`, `tests/push/*.test.cjs`: domain unit and contract tests

## Naming Conventions

**Files:**
- Lowercase; multiword names use hyphens (`tray-state.js`, `push-dispatch.js`, `admin-session.js`, `mobile-sheet.js`, `manifest.webmanifest`).
- Client scripts: plain role names (`state.js`, `render.js`, `mobile.js`, `app.js`) — the parent directory provides domain context.
- Server handlers: match the URL segment (`api/admin/session.js`, `api/push/preferences.js`).
- Tests: `<subject>.test.cjs` under `tests/<area>/`.

**Directories:**
- Lowercase; collections plural (`scripts/`, `styles/`, `images/`, `tests/`), singular for containers (`database/`, `backups/`, `docs/`), underscore prefix for non-routed server libs (`api/_lib/`).

**Globals / keys:**
- Window singletons: PascalCase (`window.LuminosityAuth`, `window.StudioDB`, `window.StudioDBInternal`, `window.TrackerApp`, `window.InvoiceStudio`, `window.LuminosityAdmin`, `window.LuminosityPush`, `window.LuminosityPushInternal`, `window.LuminosityMobileSheet`).
- Storage keys: `luminosity:` namespace (`luminosity:auth_session`, `luminosity:active_user_id`, `luminosity:u:<userId>` prefix).
- Cookies: `luminosity_admin_session` (`HttpOnly`).
- SQL: `snake_case` tables/columns; lowercase RPC functions (`reserve_auth_attempt`, `prune_stale_auth_lockouts`, `replace_invoice_kv`).

## Where to Add New Code

**New serverless endpoint:**
- Create `api/<area>/<name>.js` exporting `module.exports = async function handler(req, res)`.
- Reuse helpers from `api/_lib/` (`auth.js`, `admin-session.js`, `lockout.js`, `push.js`); set `Cache-Control: no-store` on responses.
- Add tests under `tests/<area>/<name>.test.cjs`.

**New client script / feature module:**
- Place in `luminosity/scripts/<area>/` as an IIFE attaching to the area's `window.*` namespace (never use inline `<script>` or ES module `import`/`export`).
- Add `<script src="/luminosity/scripts/...">` to the HTML page in dependency order and keep `tests/site/script-order.test.cjs` passing.

**New page:**
- Add `luminosity/<page>.html` with a rewrite entry in `vercel.json`.
- Load `/luminosity/scripts/core/require-session.js` if the page requires authentication.
- Place page CSS in `luminosity/styles/<page>.css` (and include `mobile.css` for responsive patterns).

**New shared server helper:**
- Add as a leaf module under `api/_lib/`.

**Schema change:**
- Edit `database/schema.sql` keeping it idempotent (`if not exists` / `create or replace` guards) and update RLS grants. Apply out-of-band in Supabase (`database/` is excluded by `.vercelignore`).

**New test:**
- Add `tests/<area>/<subject>.test.cjs` using `tests/_paths.cjs`. If adding a new area directory, wire an npm script into `package.json`.

## Special Directories

**`.planning/`:** GSD planning/codebase documents (committed to git except `.planning/graphs/`; excluded from Vercel deploy).

**`graphify-out/`:** Generated knowledge graph artifacts (gitignored).

**`backups/`:** Local studio backup JSON exports (excluded from Vercel deploy via `.vercelignore`).

**`.vercel/`:** Vercel CLI local linking state (not deployed / local).

**`supabase/`:** Supabase CLI local `.temp/` metadata.

**`node_modules/`:** Local dependencies (`web-push` only; gitignored).

---

*Structure analysis: 2027-01-02*
