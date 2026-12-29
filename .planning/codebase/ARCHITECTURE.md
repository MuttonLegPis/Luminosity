---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
<!-- refreshed: 2026-12-30 -->
# Architecture

**Analysis Date:** 2026-12-30

## System Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  Static HTML Pages (zero build, plain <script> tags, no framework)       │
│  `index.html`  `admin.html`  `luminosity/index.html`                     │
│  `luminosity/tracker.html`  `luminosity/invoices.html`                   │
└──────────┬──────────────────────────────┬────────────────────────────────┘
           │ IIFE window singletons       │ fetch() JSON
           ▼                              ▼
┌──────────────────────────────┐  ┌──────────────────────────────────────────┐
│  Client Data Layer           │  │  Vercel Serverless Functions (Node CJS)  │
│  `luminosity/scripts/core/`  │  │  `api/config.js`  `api/auth/`  `api/push/`│
│  auth.js · db.js · audio.js  │  │  `api/admin/`     handlers in `api/`     │
│  + `scripts/tracker/`        │  │  shared helpers in `api/_lib/`           │
│  + `scripts/push/`           │  └──────────┬───────────────────────────────┘
│  + `scripts/invoices/`       │             │ raw fetch (no supabase-js)
└──────────┬───────────────────┘             ▼
           │ supabase-js UMD 2.120.1   ┌──────────────────────────────────────┐
           │ (jsdelivr CDN + SRI)      │  Supabase PostgreSQL                 │
           ▼                           │  GoTrue auth · PostgREST · Realtime  │
┌──────────────────────────────┐      │  `database/schema.sql` (idempotent)  │
│  luminosity/sw.js            │◄─────┤  RLS per-user · RPC functions        │
│  push-only service worker    │ web- │  `push_subscriptions` table          │
│  (no fetch intercept,        │ push │                                      │
│   no Cache API)              │      │  Vercel Cron `0 8 * * *`             │
└──────────────────────────────┘      │  → /api/push/dispatch (Bearer)       │
                                      └──────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Landing page | Public "Coming Soon" page, Studio Portal link | `index.html` |
| Admin console | Admin-secret-gated user provisioning UI (inline IIFE script at line 658) | `admin.html` |
| Portal / login | Sign-in form, session bootstrap | `luminosity/index.html` |
| Tracker page | Project & financial ledger UI shell | `luminosity/tracker.html` |
| Invoices page | Invoice studio UI shell + html2pdf fallback loader | `luminosity/invoices.html` |
| Session guard | `window.LuminosityAuth` — JWT session in sessionStorage, per-user storage scoping | `luminosity/scripts/core/auth.js` |
| Data layer | `window.StudioDB` — Supabase client, CRUD, optimistic cache, Realtime sync | `luminosity/scripts/core/db.js` |
| Tracker state | `window.TrackerApp` — shared state, DOM helpers, load/save | `luminosity/scripts/tracker/state.js` |
| Tracker modules | render, modals, clients, reminders, io, app (all attach to `window.TrackerApp`) | `luminosity/scripts/tracker/*.js` |
| Push client | `window.LuminosityPush` — subscribe lifecycle, tray state, prefs | `luminosity/scripts/push/client.js`, `luminosity/scripts/push/tray-state.js` |
| Invoices app | Invoice form, localStorage persistence, PDF export | `luminosity/scripts/invoices/app.js` |
| Service worker | Push-only SW: install/activate, push, notificationclick, pushsubscriptionchange | `luminosity/sw.js` |
| Server auth | `authenticateRequest`, `readJsonBody`, `serviceHeaders`, `checkProfileActive` | `api/_lib/auth.js` |
| Push pipeline | VAPID config, payload builder, reminder/payment evaluators, idempotency log | `api/_lib/push.js`, `api/_lib/push-dispatch.js` |
| Schema | Tables, RLS policies, RPC functions (idempotent) | `database/schema.sql` |
| Routing | Rewrites, legacy redirects, security headers (incl. CSP), cron | `vercel.json` |

## Pattern Overview

**Overall:** Zero-build static frontend + Vercel serverless API + Supabase (RLS-protected PostgreSQL).

**Key Characteristics:**
- No bundler, no transpiler, no framework, no ES modules on the client. Every page is a plain HTML file loading scripts with `<script src>` in a strict order.
- All client code is IIFE-wrapped and communicates exclusively through `window.*` singletons.
- All server code is CommonJS (`require` / `module.exports = function handler(req, res)`), using raw `fetch` against Supabase REST/GoTrue — no supabase-js on the server.
- Multi-tenancy via `user_id` column on every row + strict per-user RLS policies; the service-role key never leaves `api/`.

## Layers

**Presentation (HTML pages):**
- Purpose: UI shells; inline bootstrap scripts call `window.LuminosityAuth.requireSession()` (tracker/invoices) or `clearSession()` (portal).
- Location: `index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`
- Depends on: `luminosity/scripts/**`, `luminosity/styles/*.css`, supabase-js CDN, html2pdf (invoices)
- Used by: browser via Vercel rewrites (`vercel.json`)

**Client feature scripts:**
- Purpose: feature logic per page, organized by area (`core/`, `tracker/`, `push/`, `invoices/`, `vendor/`).
- Location: `luminosity/scripts/`
- Depends on: earlier-loaded singletons (e.g., `tracker/app.js` destructures from `window.TrackerApp`)
- Used by: the HTML pages above

**Serverless API:**
- Purpose: auth endpoints, admin provisioning, push subscription/preferences/dispatch/test, public config.
- Location: `api/` (handlers), `api/_lib/` (shared helpers)
- Depends on: env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_*`, `CRON_SECRET`), `web-push` package
- Used by: client `fetch()` calls and Vercel Cron

**Data store:**
- Purpose: durable per-user state.
- Location: Supabase project; schema defined in `database/schema.sql`
- Tables: `studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`, `push_dispatch_log`
- RPC functions: `next_invoice_seq`, `clear_all_clients`, `replace_all_clients`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`

## Data Flow

### Login / Session Establishment

1. User submits credentials on `luminosity/index.html` (inline script at line 16 calls `LuminosityAuth.clearSession()` first).
2. `POST /api/auth/login` (`api/auth/login.js`) calls GoTrue `auth/v1/token?grant_type=password` (line 78), then verifies `studio_profiles` row via PostgREST (line 121) and checks `is_active`.
3. Client stores the session JWT in `sessionStorage` under `luminosity:auth_session` (`luminosity/scripts/core/auth.js` line 11) and the active user id in `localStorage` under `luminosity:active_user_id` (line 13).
4. Redirect to `/luminosity/tracker`; every protected page runs `requireSession()` as its first inline script.

### Tracker Load & Sync

1. `luminosity/scripts/core/db.js` fetches `/api/config` (line 532) to obtain `supabaseUrl` + anon key + VAPID public key, then `window.supabase.createClient(...)` (line 566).
2. Realtime auth is bound via `client.realtime.setAuth(session.access_token)` (lines 409–410, 576–577).
3. A single Realtime channel `luminosity-live-sync` (line 618) listens to `postgres_changes` on `projects` (line 619), `clients` (line 674), and `studio_kv` (line 729); payloads merge into the optimistic cache and trigger re-render.
4. Tracker modules (`state.js` → `render.js` → `modals.js` → `clients.js` → `tray-state.js` → `reminders.js` → `io.js` → `app.js`) render from `window.TrackerApp.state`; `app.js` wires events and StudioDB sync (see `luminosity/scripts/tracker/app.js` header).

### Invoice Save Path

1. `luminosity/scripts/invoices/app.js` persists to localStorage under `invoiceApp:` prefix, scoped per user via `LuminosityAuth.getUserStorageKey` (prefix `luminosity:u:`, `core/auth.js` line 17).
2. Sync to Supabase goes through `window.StudioDB`; atomic invoice KV replacement uses the `replace_invoice_kv(jsonb, jsonb, boolean)` RPC (`database/schema.sql` line 637).
3. PDF export uses vendored `luminosity/scripts/vendor/html2pdf.bundle.min.js` with a cdnjs SRI fallback injected inline in `luminosity/invoices.html` (lines 26–34).

### Scheduled Push Dispatch

1. Vercel Cron hits `/api/push/dispatch` at `0 8 * * *` (`vercel.json`), requiring `Authorization: Bearer <CRON_SECRET>`.
2. `api/_lib/push-dispatch.js` evaluates shoot/payment reminder rules per user (reading `push:prefs` from `studio_kv` via service role), dedupes through `push_dispatch_log`, and sends via `web-push` (`api/_lib/push.js`).
3. `luminosity/sw.js` receives the `push` event, displays the notification inside `event.waitUntil`, and on `notificationclick` focuses or opens `/luminosity/tracker`.
4. `pushsubscriptionchange` triggers local re-subscribe and `postMessage` to open windows (`luminosity/sw.js` header comment).

**State Management:**
- Client: `window.TrackerApp.state` (tracker), `window.StudioDB` optimistic cache (data), `sessionStorage` (session), `localStorage` (per-user app data under `luminosity:u:<userId>` and `luminosity:active_user_id`).
- Server: stateless handlers; per-instance cooldown `Map` in `api/push/test.js` (`lastTestSentByUser`, pruned at 1000 entries); idempotency persisted in `push_dispatch_log` table.

## Key Abstractions

**`window.LuminosityAuth`** (`luminosity/scripts/core/auth.js`):
- Purpose: session lifecycle + storage isolation.
- Keys: `luminosity:auth_session` (sessionStorage), `luminosity:active_user_id`, `luminosity:pending_project_id`, `luminosity:u:` prefix (localStorage).
- Pattern: IIFE exposing `requireSession`, `clearSession`, `getUserStorageKey`.

**`window.StudioDB`** (`luminosity/scripts/core/db.js`, export at line 2058):
- Purpose: all Supabase access, Realtime sync, cache hydration.
- Pattern: state object (`state.client`, `state.realtimeSubscription`) + public API object assigned to window.

**`window.TrackerApp`** (`luminosity/scripts/tracker/state.js`, export at line 893):
- Purpose: shared tracker state/helpers; sibling modules (`render.js`, `modals.js`, `clients.js`, `reminders.js`, `io.js`, `app.js`) all start with `const T = window.TrackerApp; if (!T) return;` and destructure needed functions.

**`window.LuminosityPush`** (`luminosity/scripts/push/client.js`, export at line 1365):
- Purpose: push subscription lifecycle, permission flow, tray UI state mapping (`luminosity/scripts/push/tray-state.js` derives the seven UI states purely from `LuminosityPush.getState()`).

**`api/_lib/auth.js`** (267 lines):
- Purpose: server-side request authentication and Supabase service-role helpers shared by every handler.
- Exports include `authenticateRequest`, `readJsonBody`, `serviceHeaders`, `checkProfileActive`.

**`api/_lib/push-dispatch.js`** (303 lines):
- Purpose: reminder/payment rule evaluation + idempotent dispatch logging; consumed by `api/push/dispatch.js`.

## Entry Points

**`index.html`:**
- Location: repo root; served at `/` via rewrite in `vercel.json`.
- Triggers: direct visit; links to Studio Portal.

**`luminosity/index.html`:**
- Location: served at `/luminosity` and `/luminosity/login`.
- Responsibilities: login form; clears stale session on load.

**`luminosity/tracker.html` / `luminosity/invoices.html`:**
- Location: served at `/luminosity/tracker` / `/luminosity/invoices` (legacy `/tracker*`, `/invoices*` permanently redirect per `vercel.json`).
- Responsibilities: require session, load script chain, boot feature app.

**`admin.html`:**
- Location: repo root; served at `/admin`. Not linked from landing page.
- Responsibilities: admin-secret-gated user provisioning; calls `/api/admin/users` (line 801) with secret stored in `sessionStorage` key `luminosity:admin_secret` (line 662).

**`luminosity/sw.js`:**
- Location: served at `/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/` and `Cache-Control: no-cache, no-store, must-revalidate` (`vercel.json` headers).
- Triggers: SW registration from push client; browser push/notification events.

**`api/*` handlers:**
- Each file exports `module.exports = function handler(req, res)`; invoked by Vercel at `/api/<path>` matching the file path (e.g., `api/push/dispatch.js` → `/api/push/dispatch`).

## Architectural Constraints

- **Build:** Zero-build. No `npm run build`; `vercel.json` sets `"framework": null`, `"buildCommand": null`, `"outputDirectory": "."`. Node >= 22 is required locally only for tests and the `web-push` dependency.
- **Threading:** Serverless functions are stateless per-request; client is single-threaded event loop. No workers except the service worker (push events only).
- **Global state:** Deliberate `window.*` singletons (`LuminosityAuth`, `StudioDB`, `TrackerApp`, `LuminosityPush`) plus module-scope IIFE state (`state` object in `core/db.js`). Server per-instance state exists only in `api/push/test.js` cooldown Map (best-effort, not shared across instances).
- **Circular imports:** None possible by design — script load order is manual and enforced in each HTML file; `api/_lib/*` helpers are leaves.
- **Secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` are server-only. Client receives only anon key + VAPID public key via `/api/config` (`api/config.js`).
- **CSP:** `vercel.json` restricts `script-src` to `'self' 'unsafe-inline'` + jsdelivr + cdnjs; `connect-src` to `'self'` + `https://*.supabase.co` + `wss://*.supabase.co`. Any new external CDN or API host requires a CSP update.
- **Service worker scope:** `sw.js` is push-only by contract — no `fetch` listener, no Cache API, no credentials in IndexedDB (stated in `luminosity/sw.js` header).

## Anti-Patterns

### Bundling / ES modules / framework introduction

**What happens:** Adding `import`/`export`, a bundler, or a UI framework to client code.
**Why it's wrong:** The entire deploy pipeline is static files on Vercel with no build step (`vercel.json`); every module depends on `<script>` order and `window.*` globals.
**Do this instead:** Create a new IIFE under `luminosity/scripts/<area>/`, attach its API to a `window.*` singleton, and add a `<script>` tag in the correct position in the page HTML (see `luminosity/tracker.html` lines 986–993 for the canonical order).

### Using the service-role key or direct DB writes from the client

**What happens:** Client code calling Supabase with `SUPABASE_SERVICE_ROLE_KEY` or bypassing RLS.
**Why it's wrong:** RLS policies (`database/schema.sql` lines 342–391) are the sole per-user isolation boundary; the service key must never reach the browser.
**Do this instead:** Use `window.StudioDB` (anon key + user JWT via `realtime.setAuth`); for privileged operations add a serverless handler in `api/` using `serviceHeaders()` from `api/_lib/auth.js`.

### Fetch interception or static caching in the service worker

**What happens:** Adding `fetch` handlers or Cache API logic to `luminosity/sw.js`.
**Why it's wrong:** The SW is intentionally push-only (header comment lines 10–11); caching app HTML/JS would fight the zero-build static hosting and staleness controls.
**Do this instead:** Keep `sw.js` limited to push/notification lifecycle events; serve static assets with normal HTTP caching.

### Storing session or user data in shared unscoped keys

**What happens:** Writing app data to a plain localStorage key without the per-user prefix.
**Why it's wrong:** Multiple studio users share one browser; data must be isolated via `LuminosityAuth.getUserStorageKey` (`luminosity:u:<userId>` prefix, `core/auth.js` line 17) — as `luminosity/scripts/invoices/app.js` does with its `invoiceApp:` keys (lines 23–29).
**Do this instead:** Scope every per-user key through `getUserStorageKey`; keep the session JWT in sessionStorage only.

## Error Handling

**Strategy:** Handlers return structured JSON errors with appropriate status codes; client degrades gracefully and surfaces toasts.

**Patterns:**
- Server: `authenticateRequest` rejects unauthenticated calls; handlers set `Cache-Control: no-store` on error paths (`api/config.js`, `api/push/test.js`); missing push schema is detected via `isSchemaMissingError` (`api/_lib/push.js`) and reported with a stable `PUSH_SCHEMA_MISSING_CODE`.
- Admin secret comparison is timing-safe: SHA-256 digest + `crypto.timingSafeEqual` (`api/admin/users.js` lines 21–29).
- Client: localStorage availability probed before use (`luminosity/scripts/invoices/app.js` `lsAvailable()`, lines 13–21); storage failures ignored in restricted contexts (`core/auth.js` lines 62–68); user-facing failures go through `showToast` from `TrackerApp`.
- Push idempotency: dispatch log table prevents duplicate notifications on cron retries (`api/_lib/push-dispatch.js`).

## Cross-Cutting Concerns

**Logging:** No client logging framework — `console` only where needed; server relies on Vercel function logs. Dispatch outcomes are persisted in `public.push_dispatch_log` for auditability.

**Validation:** Server-side regex/limit gates: `STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/`, UUID regex, password minimum length, timezone validation via `Intl.DateTimeFormat` (`api/push/preferences.js`), prefs value capped at 16384 bytes.

**Authentication:** Three tiers — (1) user JWT sessions via GoTrue + `studio_profiles.is_active` check; (2) admin secret (`ADMIN_SECRET_KEY`) for provisioning; (3) `CRON_SECRET` bearer for the dispatch endpoint. RLS enforces data isolation at the database layer regardless of tier.

**Configuration delivery:** Public client config is never hardcoded — fetched from `/api/config` at runtime with `s-maxage=60` caching (`api/config.js`), supporting both `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL` aliases.

---

*Architecture analysis: 2026-12-30*
