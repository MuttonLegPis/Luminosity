---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
<!-- refreshed: 2026-12-23 -->
# Architecture

**Analysis Date:** 2026-12-23

## System Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                        BROWSER (Multi-Page App)                          │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────────────┐ │
│  │ Studio Portal│ │ Project      │ │ Invoice      │ │ Studio Admin    │ │
│  │ `index.html` │ │ Tracker      │ │ Studio       │ │ Console         │ │
│  │              │ │ `tracker.html`│ │ `invoices.html`│ │ `admin.html`    │ │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └────────┬────────┘ │
│         │                │                │                   │          │
│         ▼                ▼                ▼                   ▼          │
│  ┌─────────────────────────────────────────────────────────────────────┐ │
│  │ Shared Client Services (IIFE globals loaded via <script> tags)      │ │
│  │  `assets/js/auth.js` → window.LuminosityAuth                        │ │
│  │  `assets/js/audio.js` → window.LuminosityAudio                      │ │
│  │  `assets/js/db.js`   → window.StudioDB                              │ │
│  └────────────────────────────┬────────────────────────────────────────┘ │
│                               │                                          │
│  Page-local modules:          │  Page-local modules:                     │
│  `assets/js/tracker-*.js`     │  `assets/js/invoices.js`                 │
│  on `window.TrackerApp`       │  (no exported namespace; DOM-bound)      │
└───────────────────────────────┼──────────────────────────────────────────┘
                                │ HTTPS / Realtime WebSocket
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                     VERCEL SERVERLESS FUNCTIONS (Node.js)                │
│  `api/config.js`        GET /api/config        public Supabase creds    │
│  `api/auth/login.js`    POST /api/auth/login   Supabase Auth sign-in    │
│  `api/auth/session.js`  GET/POST /api/auth/session  verify / refresh    │
│  `api/auth/logout.js`   POST /api/auth/logout  revoke session           │
│  `api/admin/users.js`   GET/POST/PATCH/DELETE /api/admin/users          │
│                         (x-admin-secret gated, Supabase service role)   │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │ REST + Auth Admin API
                                ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                        SUPABASE (PostgreSQL + Auth)                      │
│  Tables: studio_profiles, clients, projects, invoices, studio_kv        │
│  Security: RLS `auth.uid() = user_id`, composite PKs `(user_id, id/key)`│
│  RPCs: next_invoice_seq, clear_all_clients, replace_all_clients,        │
│        clear_all_projects, replace_all_projects, replace_invoice_kv,    │
│        upsert_invoice_kv, delete_invoice_kv                             │
│  Realtime publication: clients, projects, invoices, studio_kv           │
│  Defined in `supabase-schema.sql`                                       │
└──────────────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Studio Portal | Multi-user login UI (Studio User ID + password), particle canvas, shutter transition, clears stale session on load | `index.html` |
| Studio Admin Console | Admin-secret-gated user provisioning UI (create/list/enable-disable/reset-password/delete) calling `/api/admin/users` | `admin.html` |
| Session & Auth Service | Login/logout/refresh/verify against `/api/auth/*`, JWT in `sessionStorage`, per-user `localStorage` prefixing and cache isolation | `assets/js/auth.js` |
| Cloud Sync & Storage Layer | Supabase client lifecycle, schema verification, offline-first `localStorage` cache, dirty/pending-delete flags, Realtime echo suppression, transactional RPC calls | `assets/js/db.js` |
| Web Audio UX Service | Web Audio API UI cue synthesizer, persisted mute preference, cloud-synced audio prefs, toggle button binding | `assets/js/audio.js` |
| Project Tracker Shell | Header, controls bar, Table/Grid/Analytics/Clients views, modals, reminder tray markup | `tracker.html`, `assets/css/tracker.css` |
| Tracker State & Helpers | `window.TrackerApp` namespace: constants, mutable `state`, `dom` refs, pure financial/date helpers, filters, StudioDB wrappers, reminder prefs, toast | `assets/js/tracker-state.js` |
| Tracker Renderers | Table rows, grid cards, analytics KPI/pie chart rendering, status filter UI, view sync | `assets/js/tracker-render.js` |
| Tracker Modals & Payments | Project create/edit/duplicate/delete, payment ledger, payment overview, invoice summary, droplet open animation, reset | `assets/js/tracker-modals.js` |
| Client Directory | Client CRUD modal, client cards, project-client select population | `assets/js/tracker-clients.js` |
| Reminders Tray | Shoot/delivery reminder classification, acknowledgement, lead-day prefs | `assets/js/tracker-reminders.js` |
| Tracker Backup I/O | JSON studio backup import/export, project CSV export with formula neutralization, file input handling | `assets/js/tracker-io.js` |
| Tracker Bootstrap & Event Wiring | DOM init, delegated event listeners, keyboard shortcuts, Realtime/focus sync listeners, `bootTracker()` | `assets/js/tracker-app.js` |
| Invoice Studio Shell | Split-pane layout: A4 sheet preview, sidebar tabs (New invoice / Defaults / Database), mobile Controls/Preview switcher | `invoices.html`, `assets/css/invoices.css` |
| Invoice Engine | Invoice draft state, sequence IDs, live preview, history index, PDF export (`html2pdf`), CSV/JSON backup, slide transitions, cloud sync wiring | `assets/js/invoices.js` |
| Vendored PDF Library | Client-side A4 PDF generation (`html2canvas` + `jsPDF` bundled) with CDN fallback | `assets/js/vendor/html2pdf.bundle.min.js` |
| Config Serverless Endpoint | Returns runtime `supabaseUrl` / `supabaseAnonKey` from Vercel env vars only (no hardcoded fallback) | `api/config.js` |
| Auth Serverless Endpoints | Server-side sign-in using internal email alias `<studioUserId>@users.luminosity.internal`, session verification/refresh, logout revocation | `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js` |
| Admin Provisioning Endpoint | `x-admin-secret` (timing-safe SHA-256 compare) gated user CRUD via Supabase Auth Admin API + `studio_profiles` | `api/admin/users.js` |
| Database Schema | Multi-tenant tables, composite PKs, migration/backfill block, RLS policies, grants, Realtime publication, RPC functions | `supabase-schema.sql` |
| Edge Routing & Headers | Clean URL rewrites (`/tracker`, `/invoices`, `/admin`), `/special` external rewrite, CSP/HSTS/X-Frame-Options headers | `vercel.json` |

## Pattern Overview

**Overall:** Zero-build static multi-page application (MPA) with vanilla ES6 IIFE modules, global namespace objects, and offline-first dual persistence (browser `localStorage` + Supabase PostgreSQL/Auth/Realtime), deployed on Vercel static hosting + Node.js serverless functions.

**Key Characteristics:**
- **No bundler / no package manifest:** HTML pages load scripts via ordered `<script>` tags; third-party dependencies are CDN URLs with pinned versions and SRI hashes (`@supabase/supabase-js@2.120.1` in `tracker.html` and `invoices.html`) or a vendored bundle (`assets/js/vendor/html2pdf.bundle.min.js`).
- **Global namespace modules:** Shared services expose explicit objects on `window`: `window.LuminosityAuth` (`assets/js/auth.js:669`), `window.LuminosityAudio` (`assets/js/audio.js:558`), `window.StudioDB` (`assets/js/db.js:2049`), `window.TrackerApp` (`assets/js/tracker-state.js:893`) with namespaces `T.render`, `T.modals`, `T.clients`, `T.reminders`, `T.io`.
- **Offline-first sync:** Local writes are optimistic and user-scoped (`luminosity:u:<userId>:<key>`), then mirrored to Supabase; pending deletes, dirty flags, and per-tab echo suppression reconcile conflicts (`assets/js/db.js`).
- **Multi-tenant isolation:** Every table row carries `user_id` defaulted to `auth.uid()`, composite primary keys include `user_id`, and RLS policies enforce `auth.uid() = user_id` (`supabase-schema.sql`).
- **Event-driven decoupling:** `StudioDB`, `LuminosityAuth`, and `LuminosityAudio` broadcast state changes as `window` `CustomEvent`s (`studio:db-status`, `studio:remote-project-change`, `studio:remote-client-change`, `studio:remote-kv-change`, `luminosity:session-updated`, `studio:audio-change`) instead of direct UI callbacks.
- **Full-page navigation with transition staging:** Tracker ↔ Invoice Studio navigation performs a CSS curtain animation then `window.location.href`/`window.location.replace`, handing off project data through `invoiceApp:incoming_project` (user-scoped `localStorage` + `sessionStorage`).

## Layers

**Presentation Layer (HTML + CSS):**
- Purpose: Render four standalone pages and their responsive/print styling.
- Location: `index.html`, `tracker.html`, `invoices.html`, `admin.html`, `assets/css/tracker.css`, `assets/css/invoices.css`, `assets/images/logo-dark.png`.
- Contains: Inline `<style>` blocks (portal and admin styling), external CSS for tracker/invoice, SVG icons, modals, print stylesheet rules, mobile breakpoints (`<= 900px` Controls/Preview switcher).
- Depends on: Shared scripts (`auth.js`, `audio.js`, `db.js`), page scripts, CDN fonts/icons/Supabase.
- Used by: End users on desktop and mobile.

**Page Controller Layer:**
- Purpose: Bind DOM, hold per-page state, and orchestrate rendering and events.
- Location: `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-clients.js`, `assets/js/tracker-reminders.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`; `assets/js/invoices.js`; inline scripts in `index.html` and `admin.html`.
- Contains: State objects, DOM selectors, renderers, modal/CRUD handlers, keyboard shortcuts, transition animations, CSV/JSON export/import.
- Depends on: `window.LuminosityAuth`, `window.StudioDB`, `window.LuminosityAudio`, `html2pdf`, browser storage.
- Used by: Browser user events and `studio:*` custom events.

**Shared Client Service Layer:**
- Purpose: Reusable auth/session management, cloud persistence, and audio feedback across pages.
- Location: `assets/js/auth.js`, `assets/js/db.js`, `assets/js/audio.js`.
- Contains: `LuminosityAuth` (session lifecycle, token refresh timer, per-user cache namespacing), `StudioDB` (repository facade + Realtime), `LuminosityAudio` (synth cues + prefs).
- Depends on: `window.supabase`, `fetch('/api/config')`, `fetch('/api/auth/*')`, `sessionStorage`, `localStorage`.
- Used by: All page controllers and head guard snippets.

**Serverless API Layer:**
- Purpose: Keep secrets server-side, broker Supabase Auth operations, expose runtime config, and provision users.
- Location: `api/config.js`, `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`.
- Contains: CommonJS `module.exports = async function handler(req, res)` functions using native `fetch` against Supabase endpoints.
- Depends on: Vercel Node.js runtime, env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`), Supabase Auth/PostgREST.
- Used by: `window.LuminosityAuth`, `window.StudioDB`, `admin.html`.

**Data & Platform Layer:**
- Purpose: Persistent multi-tenant storage, realtime notifications, routing, security headers.
- Location: `supabase-schema.sql`, `vercel.json`.
- Contains: Tables, indexes, RLS policies, grants, RPC functions, Realtime publication membership; URL rewrites/redirects and CSP/HSTS/Referrer-Policy/X-Frame-Options headers.
- Depends on: Supabase PostgreSQL, Vercel hosting.
- Used by: Serverless API layer and browser `StudioDB`.

## Data Flow

### Login Flow (Portal → Tracker)

1. `index.html` clears any stale tab session on load (`window.LuminosityAuth.clearSession()`, `index.html:10`) and on `pageshow` (`index.html` script).
2. User submits Studio User ID + password; `window.triggerCinematicLogin()` (`index.html:721`) calls `window.LuminosityAuth.login()` (`assets/js/auth.js:391`).
3. `login()` POSTs `{ userId, password }` to `/api/auth/login` (`api/auth/login.js:43`), which maps the handle to `<studioUserId>@users.luminosity.internal`, calls Supabase `POST /auth/v1/token?grant_type=password`, optionally enriches from `studio_profiles` using the service role (rejects `is_active === false` with 403), and returns tokens + user metadata.
4. `saveSession()` stores the token record in `sessionStorage` under `luminosity:auth_session`, schedules refresh (`REFRESH_LEAD_SECONDS = 60`), emits `luminosity:session-updated`, and `ensureUserCacheIsolation()` selects the user's cache namespace (`luminosity:u:<userId>:`).
5. Portal plays shutter animation and redirects to `tracker.html` (`index.html:721` handler).

### Protected Page Guard & Token Refresh

1. `tracker.html:10` and `invoices.html:11` call `window.LuminosityAuth.requireSession()` (`assets/js/auth.js:625`) before app scripts boot.
2. If no valid session exists, redirect to `index.html` (or attempt server verification if a refresh token exists).
3. On authenticated pages, `verifyServerSession()` hits `/api/auth/session` (`assets/js/auth.js:553`), which validates the Bearer JWT against Supabase `/auth/v1/user`, checks `studio_profiles.is_active`, and rotates refresh tokens when needed; `syncSession()` updates the Supabase client and Realtime auth (`assets/js/db.js`).
4. `StudioDB.init()` (`assets/js/db.js:461`) fetches `/api/config` for Supabase URL/anon key, creates the client with `persistSession: false`, sets the session, calls `verifyCloudSchema()`, subscribes to Realtime, and refreshes cloud stats.

### Tracker Boot & Project Sync

1. `tracker-app.js` runs `initDom()` and binds events, then `bootTracker()` (`assets/js/tracker-app.js:820`).
2. Optimistic render: reads user-scoped cached `projects-data` / `clients-data` from `localStorage` and reminder prefs, then `renderAll()`.
3. Awaits session verification if near expiry; then `Promise.all([loadProjects(), loadClients(), loadReminderPrefs(), LuminosityAudio.syncFromCloud()])` and `renderAll()`.
4. Project writes flow through `StudioDB.saveProject()`/`saveProjects()`/`deleteProject()` (`assets/js/db.js:1144`, `assets/js/db.js:1223`) or client equivalents (`assets/js/db.js:1521`, `assets/js/db.js:1660`): optimistic local cache write, then Supabase upsert/delete/RPC; on failure, dirty/pending-delete flags (`luminosity_projects_dirty`, `luminosity_deleted_projects`, etc.) retain intent for retry on next `loadProjects()`.
5. Realtime `postgres_changes` on `projects`, `clients`, `invoices`, `studio_kv` (`assets/js/db.js:611`) dispatches `studio:remote-*-change` events; listeners in `tracker-app.js` and `invoices.js` reload state and re-render. Self-echoes from the same tab are suppressed via tracked write echoes.
6. Tabs re-sync on `window.focus` with a 15-second cooldown (`FOCUS_SYNC_COOLDOWN_MS`, `assets/js/tracker-app.js`).

### Tracker → Invoice Handoff

1. A row/card action invokes `window.openInInvoiceGenerator(id)` (`assets/js/tracker-modals.js:61`), which builds a payload (project/client fields, payment, paid amount, `stagedAt`) and writes it to both user-scoped `localStorage` (`invoiceApp:incoming_project`) and `sessionStorage` (`invoiceApp:incoming_project`).
2. `window.slideTransitionToInvoice()` (`assets/js/tracker-modals.js:46`) plays the curtain transition and navigates to `invoices.html` after 360 ms.
3. `invoices.js` `init()` (`assets/js/invoices.js:1624`) selects the newest staged payload by `stagedAt`, generates an invoice ID via `StudioDB.nextInvoiceSeq(seqKey)` (RPC `public.next_invoice_seq`), populates the form/preview, and clears staging only after draft persistence (`persistInvoiceDraft()` / `flushPendingDraftSave()`).
4. Reverse navigation uses `window.slideTransitionToTracker()` (`assets/js/invoices.js:1605`), flushing pending draft saves before navigating to `tracker.html`.

### Invoice Persistence

1. Invoice form/preview state lives in `assets/js/invoices.js` module variables; autosaves draft to `studio_kv` key `invoice:draft` via `StudioDB.storeSet()`.
2. Saving to history writes `invoiceApp:invoice-history` (index) and `invoiceApp:invoice:<id>` records to `studio_kv`, and `StudioDB.storeSet()` also projects invoice JSON into the relational `public.invoices` table via `buildInvoiceRow()` / `syncInvoiceToTable()` (`assets/js/db.js:1707`, `assets/js/db.js:1741`).
3. Branding defaults persist under `invoiceApp:settings`; sequence counters under `invoiceApp:seq:<YYYY-MM>` using `next_invoice_seq`.
4. Backup import/export (`exportAllDataBackup()`, `importAllDataBackup()`, `replaceInvoiceKV()`, `replaceAllProjects()`, `replaceAllClients()`) routes through transactional RPCs.

### Admin Provisioning Flow

1. `admin.html` gate form stores the admin secret in `sessionStorage` (`luminosity:admin_secret`) and calls `/api/admin/users` with `x-admin-secret` header (`admin.html:801`).
2. `api/admin/users.js` verifies the secret via SHA-256 digest + `crypto.timingSafeEqual`, then dispatches by HTTP method:
   - `GET`: lists `studio_profiles` + auth users.
   - `POST`: validates handle (`/^[a-z0-9][a-z0-9_-]{1,31}$/`) and password (min 8), creates Supabase Auth user via `/auth/v1/admin/users` with internal email, inserts `studio_profiles`, rolls back auth user on profile failure.
   - `PATCH`: updates display name/active state/password (revokes sessions/updates auth user).
   - `DELETE`: deletes auth user (cascade deletes profile/data rows).

**State Management:**
- Tracker: single mutable `state` object on `window.TrackerApp.state` (`assets/js/tracker-state.js`), rendered via `T.render.renderAll()`. Active view persisted in `sessionStorage` (`luminosity:tracker:view`) and URL hash (`#table`, `#grid`, `#analytics`, `#clients`).
- Invoice Studio: module-local `settings`, `invoice`, index/cache objects inside IIFE in `assets/js/invoices.js`, autosaved to `studio_kv` with debounce; mobile mode and sheet scale via DOM classes/`--sheet-scale`.
- Auth: session record in `sessionStorage` (`luminosity:auth_session`); per-user `localStorage` keys prefixed `luminosity:u:<userId>:`; cloud state in `StudioDB.state`.
- Admin: local `state` object inside `admin.html` script; secret persisted per-tab in `sessionStorage`.

## Key Abstractions

**`window.LuminosityAuth` (`assets/js/auth.js`):**
- Purpose: Authentication + session lifecycle + per-user local cache namespace isolation.
- Examples: `assets/js/auth.js:669` export object; consumed in `index.html:721`, `tracker.html:10`, `invoices.html:11`, `assets/js/db.js`.
- Pattern: Revealing module IIFE over `window.sessionStorage`/`localStorage`; emits `luminosity:session-updated`; token refresh timer with expiry skew (`EXPIRY_SKEW_SECONDS = 30`).

**`window.StudioDB` (`assets/js/db.js`):**
- Purpose: Single repository facade over Supabase PostgreSQL + local cache for projects, clients, invoices, and KV store.
- Examples: `assets/js/db.js:2049`; consumed by `tracker-state.js`, `tracker-io.js`, `invoices.js`, `audio.js`.
- Pattern: Async repository with `state` status machine (`unconfigured`, `connecting`, `connected`, `syncing`, `offline`, `error`), `ensureReady()` gating, mapper functions `mapDbToProject`/`mapProjectToDb`, `mapDbToClient`/`mapClientToDb`, `buildInvoiceRow`, and `CustomEvent` notifications.

**`window.TrackerApp` namespace (`assets/js/tracker-state.js` + tracker modules):**
- Purpose: Shared state/helpers for the modularized tracker page, split into script-load-order submodules.
- Examples: `assets/js/tracker-state.js:893` core; `T.render` (`tracker-render.js:536`), `T.modals` (`tracker-modals.js:845`), `T.clients` (`tracker-clients.js:374`), `T.reminders` (`tracker-reminders.js:224`), `T.io` (`tracker-io.js:467`); `tracker-app.js` wires them.
- Pattern: Namespace augmentation across ordered `<script>` tags; each submodule reads `const T = window.TrackerApp;` and attaches its slice.

**`window.LuminosityAudio` (`assets/js/audio.js`):**
- Purpose: Synthesized Web Audio API UI cues and persisted/synced sound preference.
- Examples: `assets/js/audio.js:558`; consumed by `index.html`, `tracker.html`, `invoices.html` scripts.
- Pattern: Lazy `AudioContext` unlocked on first user gesture, voice cap (`MAX_CONCURRENT_VOICES = 6`), cloud preference sync via `StudioDB.storeSet('audio:prefs', ...)`.

**Window event bus:**
- Purpose: Decouple data/auth/audio layers from UI controllers.
- Examples: `studio:db-status`, `studio:remote-project-change`, `studio:remote-client-change`, `studio:remote-kv-change` (`assets/js/db.js`), `luminosity:session-updated` (`assets/js/auth.js`), `studio:audio-change` (`assets/js/audio.js`).
- Pattern: `window.dispatchEvent(new CustomEvent(...))` + listeners in page scripts.

**Serverless handlers (`api/**/*.js`):**
- Purpose: Secret-holding endpoints for Supabase config, auth broker, and admin provisioning.
- Examples: `api/config.js:2`, `api/auth/login.js:43`, `api/auth/session.js:91`, `api/auth/logout.js:10`, `api/admin/users.js:457`.
- Pattern: CommonJS default-export async function `(req, res)` using Web `fetch`, JSON body reader helper per file, `Cache-Control: no-store` on auth responses.

**PostgreSQL RPC functions (`supabase-schema.sql`):**
- Purpose: Atomic server-side batch replacements and sequence generation scoped by `auth.uid()`.
- Examples: `next_invoice_seq` (`supabase-schema.sql:389`), `clear_all_clients`/`replace_all_clients` (`:416`, `:433`), `clear_all_projects`/`replace_all_projects` (`:495`, `:512`), `replace_invoice_kv` (`:591`), `upsert_invoice_kv` (`:685`), `delete_invoice_kv` (`:749`).
- Pattern: `create or replace function public.*` with `security definer` style user-scoping (see SQL body) and `grant execute ... to authenticated, service_role`.

## Entry Points

**Studio Portal:**
- Location: `index.html` (served at `/` via `vercel.json` rewrite).
- Triggers: Direct navigation, logout redirects, `requireSession()` fallback redirects.
- Responsibilities: Clear stale session, render canvas/HUD login, call `LuminosityAuth.login()`, shutter transition, redirect to `tracker.html`.

**Studio Admin Console:**
- Location: `admin.html` (served at `/admin` via `vercel.json` rewrite).
- Triggers: Direct navigation to `/admin` or `admin.html`.
- Responsibilities: Gate with `ADMIN_SECRET_KEY`, create/list/disable/reset/delete studio users via `/api/admin/users`.

**Project Tracker:**
- Location: `tracker.html` (served at `/tracker`), scripts loaded at bottom: `auth.js`, `audio.js`, inline guard, Supabase CDN, `db.js`, then `tracker-state.js` → `tracker-render.js` → `tracker-modals.js` → `tracker-clients.js` → `tracker-reminders.js` → `tracker-io.js` → `tracker-app.js`.
- Triggers: Login redirect, slide-back from Invoice Studio, direct URL when authenticated.
- Responsibilities: Project/client CRUD, payment ledger, expenses, analytics, reminders, backups, cross-page invoice handoff.

**Invoice Studio:**
- Location: `invoices.html` (served at `/invoices`), scripts: `auth.js`, `audio.js`, inline guard, vendored `html2pdf` (with CDN fallback), Supabase CDN, `db.js`, `invoices.js`.
- Triggers: Edge strips/sidebar links from tracker, "Invoice" action from tracker, direct URL when authenticated.
- Responsibilities: A4 invoice editing/preview, branding defaults, invoice history database, PDF/print export, JSON/CSV backup, handoff intake.

**Serverless Endpoints:**
- Locations: `api/config.js` (`/api/config`), `api/auth/login.js` (`/api/auth/login`), `api/auth/session.js` (`/api/auth/session`), `api/auth/logout.js` (`/api/auth/logout`), `api/admin/users.js` (`/api/admin/users`).
- Triggers: `fetch()` from `db.js`, `auth.js`, and `admin.html`.
- Responsibilities: Runtime config delivery, credential authentication, session verification/refresh/revocation, admin user management.

**Database Bootstrap Script:**
- Location: `supabase-schema.sql`.
- Triggers: Manual execution in the Supabase SQL Editor.
- Responsibilities: Idempotent provisioning/migration of tables, PKs, indexes, grants, RLS, Realtime publication, RPC functions; excludes `.vercelignore` from deployment.

## Architectural Constraints

- **Threading:** Single-threaded browser main thread for all DOM rendering, sync filtering/sorting, JSON/CSV serialization, and `html2pdf` canvas-to-PDF generation. Vercel functions are stateless per-request Node handlers.
- **Global state:** Client modules communicate via globals on `window` (`LuminosityAuth`, `StudioDB`, `LuminosityAudio`, `TrackerApp`, and tracker `window.*` action helpers in `tracker-modals.js`/`tracker-render.js`) and shared storage keys. Load order matters: `auth.js` → `audio.js` → `db.js` → page modules.
- **Storage namespacing:** Every user-scoped local key must be resolved through `LuminosityAuth.getUserStorageKey()` / `getUserStoragePrefix()` or `StudioDB.userKey()` (`luminosity:u:<userId>:<baseKey>`). Legacy unprefixed keys are migrated/cleared by `auth.js` (`clearLegacyUnnamespacedCache`, `migrateLegacyCacheToUser`).
- **No inline event handler attributes:** Event wiring is via `addEventListener` and delegated `data-action` attributes; `window.*` helpers remain exported for cross-module calls (CSP allows `'unsafe-inline'` scripts, but inline handlers are avoided).
- **Client/server security boundary:** `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_SECRET_KEY` exist only in serverless env; the browser receives only the anon key from `/api/config` and authenticates with a user JWT. Database access is enforced by RLS (`auth.uid() = user_id`).
- **No build step / no package.json:** Browser scripts must remain valid standalone ES6+ (no `import`/`export`); serverless files use CommonJS. New third-party libraries must be vendored or loaded via pinned SRI CDN URLs permitted by the CSP in `vercel.json`.
- **Offline/online semantics:** Local cache writes are optimistic; cloud failures must set dirty/pending flags and return `false` rather than throwing. `verifyCloudSchema()` reports missing tables as an error state.
- **Vercel deployment filtering:** `.vercelignore` excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, `supabase-schema.sql` from deployment.
- **Routing:** `vercel.json` configures `cleanUrls: true`, rewrites `/` → `/index.html`, `/tracker` → `/tracker.html`, `/invoices` → `/invoices.html`, `/admin` → `/admin.html`, and proxies `/special/*` externally.

## Anti-Patterns

### Duplicated helper code across serverless handlers

**What happens:** `readJsonBody`, `getBearerToken`, and error JSON/response helpers are copy-pasted in `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, and `api/admin/users.js`.
**Why it's wrong:** Body-size limits, header parsing, and error handling can drift between endpoints; fixes must be applied in multiple files.
**Do this instead:** Extract shared helpers into a module (e.g., `api/_lib/http.js`) required by each handler, and keep only endpoint-specific logic in `api/*.js`. Match the existing CommonJS style (`api/home` style `module.exports`).

### Duplicating storage/cloud logic outside `StudioDB`

**What happens:** `assets/js/invoices.js` (`storeGet`/`storeSet`/`storeDelete`/`listAllKeys`, lines ~10–110), `assets/js/tracker-io.js` (`getScopedStoragePrefix`, backup scanning), and `assets/js/tracker-state.js` (`loadProjects`, `saveProjects`, reminder pref storage) each contain their own `localStorage` + `StudioDB` fallback branches.
**Why it's wrong:** User-scoping, dirty-flag handling, and error semantics must stay consistent; direct `localStorage` writes can bypass cache isolation and pending-delete tracking or diverge from cloud behavior.
**Do this instead:** Route persistence through `window.StudioDB` (`loadProjects`, `saveProjects`, `storeGet`, `storeSet`, `storeDelete`, `listAllKeys`) and use `LuminosityAuth.getUserStorageKey()` only for UI-only or ephemeral keys (view preference, staged handoff).

### Large monolithic modules

**What happens:** `assets/js/db.js` (~2094 lines) combines connection init, Realtime, projects, clients, invoice KV, invoice table projection, and RPC wrappers; `assets/js/invoices.js` (~1848 lines) combines storage helpers, rendering, PDF export, backup, mobile UI, and boot; `assets/js/tracker-state.js` (~954 lines) mixes constants, DOM refs, date/finance helpers, filters, and persistence wrappers.
**Why it's wrong:** High coupling and difficult navigation/testing; a change in one concern can accidentally affect another.
**Do this instead:** When extending these areas, split new concerns into focused files loaded via `<script>` tags and exposed on the existing namespaces (`window.StudioDB`/`window.TrackerApp`), following the `tracker-*.js` split pattern. Avoid creating new circular references between files.

### Page-level `window.*` action exports

**What happens:** `tracker-modals.js` and `tracker-render.js` attach many action functions directly to `window` (`window.openEditProject`, `window.toggleCompletedProjects`, etc.).
**Why it's wrong:** Pollutes the global namespace and makes call sites non-discoverable; risks collisions across pages/scripts.
**Do this instead:** Prefer attaching page actions under `window.TrackerApp` (e.g., `T.modals.openEditProject`) or a single namespaced `T.actions` object, and keep `window` exposure only for functions genuinely needed across scripts/pages (e.g., `slideTransitionToInvoice`, `openInInvoiceGenerator`).

## Error Handling

**Strategy:** Degrade gracefully and preserve user data locally; surface concise user-facing messages via toasts/inline alerts while logging technical details.

**Patterns:**
- **API layer:** All serverless handlers wrap Supabase calls and return JSON errors with stable user-facing messages (`api/auth/login.js`, `api/auth/session.js`, `api/admin/users.js`). Admin endpoint validates env vars up front and uses timing-safe secret comparison. Auth login returns 401 for invalid credentials, 403 for disabled accounts, 502 for upstream failures.
- **Client auth:** `fetch` calls are wrapped in `try/catch`; failed login returns `{ ok: false, error }`; `requireSession()` redirects to `index.html` when unauthenticated; `verifyServerSession()` returns a result object and clears invalid sessions.
- **Storage access:** `safeLSGet`/`safeLSSet`/`safeLSRemove` (`assets/js/db.js`, `assets/js/audio.js`, `tracker-state.js`) and `safeSessionGet`/`safeSessionSet`/`safeSessionRemove` (`assets/js/auth.js`) wrap `localStorage`/`sessionStorage` in `try/catch`. `invoices.js` falls back to an in-memory `memoryStore` when storage is unavailable.
- **Cloud sync failures:** `StudioDB` returns booleans and sets dirty/pending-delete markers; callers show `showToast(..., 'error')` (tracker) or invoice notices (`showInvoiceNotice`) while keeping local edits.
- **Schema/connection errors:** `StudioDB.init()` sets status `error`/`offline` with message (including "Schema missing: run supabase-schema.sql") and updates `.cloud-status-dot`/`.cloud-status-text`; UI shows status pill/dot and remains usable locally to the extent cached data allows.
- **Export fallback:** `exportInvoiceAsPDF()` catches `html2pdf` errors and falls back to `printInvoiceCleanly()` (`assets/js/invoices.js`).
- **Validation/security:** CSV exports neutralize formula injection (`CSV_FORMULA_RE`, `csvSafeCell` in `tracker-io.js` and `invoices.js`); logo data URLs are validated (`isSafeLogoDataUrl`); inner HTML interpolation goes through `escapeHTML`/`escapeHtml`.

## Cross-Cutting Concerns

**Logging:** `console.error`/`console.warn` for cloud/client init and sync failures (`assets/js/db.js`, `assets/js/invoices.js`); user-visible feedback via `showToast` (`tracker-state.js`), `showInvoiceNotice` (`invoices.js`), and toast/alerts in `admin.html`. No external logging service.

**Validation:** Client-side HTML constraints + JS checks (Studio User ID pattern, password min length in `admin.html`/`admin.html` forms and `api/admin/users.js`; email regex in `tracker-clients.js`; logo data URL validation in `invoices.js`). Server-side validation focuses on admin provisioning and login input shape.

**Authentication & Authorization:** Supabase Auth email/password under synthetic internal addresses (`<studioUserId>@users.luminosity.internal`), JWT stored in tab-scoped `sessionStorage` (`luminosity:auth_session`), server verification on protected page load and via `/api/auth/session`, per-request Bearer JWT on admin/data calls, `studio_profiles.is_active` gating, admin endpoint gated by `x-admin-secret`. Per-user data isolation enforced in PostgreSQL RLS + composite PKs.

**Security headers:** `vercel.json` applies CSP (`script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, etc.), HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` to all routes.

**Audio/UI preference sync:** `LuminosityAudio` reads/writes `luminosity:sound_enabled` + `audio:prefs` in `studio_kv`, broadcasts `studio:audio-change`, and stays in sync across pages/tabs via `storage` events and cloud refresh (`assets/js/audio.js`).

**Responsive/mobile behavior:** CSS media queries plus JS mode switcher in `invoices.html`/`invoices.js` (`setMobileMode`, `updateMobileSheetScale`, `--sheet-scale`); tracker orientation handling in `tracker-app.js` (`handleOrientationChange`).

---

*Architecture analysis: 2026-12-23*
