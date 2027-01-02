---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
<!-- refreshed: 2027-01-02 -->
# Architecture

**Analysis Date:** 2027-01-02

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  Static HTML Pages (zero build, strict CSP script-src 'self', no inline JS) │
│  `index.html`  `admin.html`  `luminosity/index.html`                        │
│  `luminosity/tracker.html`   `luminosity/invoices.html`                     │
└──────────┬───────────────────────────────┬──────────────────────────────────┘
           │ IIFE window singletons        │ fetch() JSON (same-origin)
           ▼                               ▼
┌───────────────────────────────┐  ┌──────────────────────────────────────────┐
│  Client Script Layers         │  │  Vercel Serverless Functions (Node CJS)  │
│  `luminosity/scripts/core/`   │  │  `api/config.js`   `api/auth/`           │
│    auth · audio · db/ + db.js │  │  `api/admin/`      `api/push/`           │
│    require-session            │  │  shared helpers in `api/_lib/`           │
│    clear-session              │  │    auth · admin-session · lockout        │
│    mobile-sheet               │  │    push · push-dispatch                  │
│  `scripts/portal/app.js`      │  └──────────┬───────────────────────────────┘
│  `scripts/admin/*.js`         │             │ raw fetch (no supabase-js)
│  `scripts/tracker/*.js`       │             ▼
│  `scripts/push/*.js`          │  ┌──────────────────────────────────────────┐
│  `scripts/invoices/*.js`      │  │  Supabase PostgreSQL                     │
│  `scripts/vendor/`            │  │  GoTrue auth · PostgREST · Realtime      │
│    supabase.min.js (self-host)│  │  `database/schema.sql` (idempotent)      │
│    html2pdf.bundle.min.js     │  │  RLS per-user · RPC functions            │
└──────────┬────────────────────┘  │  `push_subscriptions` · `auth_lockouts`  │
           │ supabase-js UMD       │  `push_dispatch_log`                     │
           │ (self-hosted)         │                                          │
           ▼                       │  Vercel Cron `0 8 * * *`                 │
┌───────────────────────────────┐  │  → /api/push/dispatch (Bearer)           │
│  `luminosity/sw.js`           │◄─┘    + prunes stale `auth_lockouts`        │
│  push-only service worker     │  web-push                                   │
│  (no fetch intercept,         │                                             │
│   no Cache API)               │                                             │
└───────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Landing page | Public "Coming Soon" page, Studio Portal link | `index.html` |
| Admin console | `HttpOnly` cookie-gated user provisioning UI (desktop + mobile) | `admin.html`, `luminosity/scripts/admin/state.js`, `luminosity/scripts/admin/users.js`, `luminosity/scripts/admin/mobile.js`, `luminosity/scripts/admin/app.js`, `luminosity/styles/admin.css` |
| Portal / login | Sign-in form, particle canvas, shutter transition, session bootstrap | `luminosity/index.html`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/core/clear-session.js` |
| Tracker page | Project & financial ledger UI shell (desktop + mobile tab bar/sheets) | `luminosity/tracker.html`, `luminosity/styles/tracker.css`, `luminosity/styles/mobile.css` |
| Invoices page | Invoice studio UI shell (desktop + mobile confirm sheet) | `luminosity/invoices.html`, `luminosity/styles/invoices.css`, `luminosity/styles/mobile.css` |
| Session guard | `window.LuminosityAuth` — JWT session in `sessionStorage`, per-user storage scoping | `luminosity/scripts/core/auth.js`, `luminosity/scripts/core/require-session.js`, `luminosity/scripts/core/clear-session.js` |
| Shared mobile sheets | `window.LuminosityMobileSheet` — accessible bottom-sheet dialog open/close | `luminosity/scripts/core/mobile-sheet.js` |
| Data layer | `window.StudioDB` + `window.StudioDBInternal` — split into state, projects, clients, kv, and facade/init | `luminosity/scripts/core/db/state.js`, `luminosity/scripts/core/db/projects.js`, `luminosity/scripts/core/db/clients.js`, `luminosity/scripts/core/db/kv.js`, `luminosity/scripts/core/db.js` |
| Tracker state & modules | `window.TrackerApp` — state, render, modals, clients, reminders, io, app, mobile | `luminosity/scripts/tracker/state.js`, `render.js`, `modals.js`, `clients.js`, `reminders.js`, `io.js`, `app.js`, `mobile.js` |
| Push client | `window.LuminosityPush` + `window.LuminosityPushInternal` — split into platform, server, subscription, client, plus pure `tray-state.js` | `luminosity/scripts/push/platform.js`, `server.js`, `subscription.js`, `client.js`, `tray-state.js` |
| Invoices app | `window.InvoiceStudio` — split into state, form, data, export, mobile, app | `luminosity/scripts/invoices/state.js`, `form.js`, `data.js`, `export.js`, `mobile.js`, `app.js` |
| Self-hosted vendor libs | Self-hosted `supabase.min.js` and `html2pdf.bundle.min.js` (no external script CDNs) | `luminosity/scripts/vendor/supabase.min.js`, `luminosity/scripts/vendor/html2pdf.bundle.min.js` |
| Service worker | Push-only SW: install/activate, push, notificationclick, pushsubscriptionchange | `luminosity/sw.js` |
| Server auth helpers | `authenticateRequest`, `readJsonBody`, `serviceHeaders`, `checkProfileActive`, `getBearerToken` | `api/_lib/auth.js` |
| Admin session helpers | HKDF-derived HMAC-SHA256 signed `HttpOnly` cookie (`luminosity_admin_session`, 30m TTL) | `api/_lib/admin-session.js` |
| Lockout throttling | Supabase-backed brute-force throttling (`reserveAttempt`, `clearLockout`, `pruneStaleLockouts`) | `api/_lib/lockout.js` |
| Admin session endpoint | `POST` login (cookie mint), `GET` verify, `DELETE` logout | `api/admin/session.js` |
| Admin users endpoint | Cookie-gated studio user CRUD (`GET`, `POST`, `PATCH`, `DELETE`) | `api/admin/users.js` |
| Push pipeline | VAPID config, payload builder, reminder/payment evaluators, idempotency log | `api/_lib/push.js`, `api/_lib/push-dispatch.js` |
| Cron push dispatcher | Sends scheduled reminders + prunes stale `auth_lockouts` rows | `api/push/dispatch.js` |
| Schema | Tables, RLS policies, RPC functions (idempotent) | `database/schema.sql` |
| Routing & CSP | Rewrites, legacy redirects, strict CSP (`script-src 'self'`), security headers, cron | `vercel.json` |

## Pattern Overview

**Overall:** Zero-build static frontend + Vercel serverless API + Supabase (RLS-protected PostgreSQL).

**Key Characteristics:**
- No bundler, no transpiler, no framework, no ES modules on the client. Every page is a plain HTML file loading external `<script src>` files in a strict order.
- Strict Content Security Policy (`script-src 'self'` with no `'unsafe-inline'` and no third-party script CDNs). Inline page scripts were extracted to dedicated files (`clear-session.js`, `require-session.js`, `portal/app.js`, `admin/*.js`), and `supabase.min.js` is self-hosted under `luminosity/scripts/vendor/`.
- Large client modules are split into ordered IIFE sub-files sharing a single namespace object on `window` (`StudioDBInternal`, `LuminosityPushInternal`, `TrackerApp`, `InvoiceStudio`, `LuminosityAdmin`).
- All server code is CommonJS (`require` / `module.exports = async function handler(req, res)`), using raw `fetch` against Supabase REST/GoTrue — no `supabase-js` on the server.
- Multi-tenancy via `user_id` column on every user-owned row + strict per-user RLS policies; `SUPABASE_SERVICE_ROLE_KEY` never leaves `api/`.
- Responsive mobile parity via shared `luminosity/styles/mobile.css`, `luminosity/scripts/core/mobile-sheet.js`, and per-page `mobile.js` modules (`tracker/mobile.js`, `invoices/mobile.js`, `admin/mobile.js`).

## Layers

**Presentation (HTML pages & CSS):**
- Purpose: Zero-inline-JS UI shells; auth gating runs via external scripts (`clear-session.js`, `require-session.js`).
- Location: `index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`, `luminosity/styles/*.css`
- Depends on: `luminosity/scripts/**`, self-hosted vendor bundles in `luminosity/scripts/vendor/`
- Used by: browser via Vercel rewrites (`vercel.json`)

**Client feature scripts:**
- Purpose: Modular feature logic organized by domain (`core/`, `portal/`, `admin/`, `tracker/`, `push/`, `invoices/`, `vendor/`).
- Location: `luminosity/scripts/`
- Depends on: earlier-loaded `window.*` singletons (load order enforced by `tests/site/script-order.test.cjs`)
- Used by: the HTML pages above

**Serverless API:**
- Purpose: auth endpoints, `HttpOnly` admin session + user provisioning, push subscription/preferences/dispatch/test, public config.
- Location: `api/` (handlers), `api/_lib/` (shared helpers)
- Depends on: env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_*`, `CRON_SECRET`), `web-push` package
- Used by: client `fetch()` calls and Vercel Cron

**Data store:**
- Purpose: durable per-user state, push dispatch idempotency, and auth brute-force lockout counters.
- Location: Supabase project; schema defined in `database/schema.sql` (1080 lines)
- Tables: `studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`, `push_dispatch_log`, `auth_lockouts`
- RPC functions: `next_invoice_seq`, `clear_all_clients`, `replace_all_clients`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`, `record_auth_failure`, `reserve_auth_attempt`, `prune_stale_auth_lockouts`

## Data Flow

### Login / Session Establishment

1. User visits `/luminosity` or `/luminosity/login` (`luminosity/index.html`), which loads `core/auth.js`, `core/audio.js`, and `core/clear-session.js` (line 16) to clear any stale tab session.
2. Submitting the form in `luminosity/scripts/portal/app.js` sends `POST /api/auth/login` (`api/auth/login.js`).
3. When `SUPABASE_SERVICE_ROLE_KEY` is present, `api/auth/login.js:84` calls `lockout.reserveAttempt(...)` (`api/_lib/lockout.js:151` → RPC `reserve_auth_attempt`) to atomically throttle brute-force attempts per `login:<studioUserId>:<ip>` key, returning `429` with `Retry-After` when locked.
4. On allowed attempts, `api/auth/login.js:94` calls GoTrue `auth/v1/token?grant_type=password`, then verifies `studio_profiles.is_active`.
5. Client stores the session JWT in `sessionStorage` under `luminosity:auth_session` (`luminosity/scripts/core/auth.js:11`) and the active user ID in `localStorage` under `luminosity:active_user_id` (`auth.js:13`).
6. Protected pages (`/luminosity/tracker`, `/luminosity/invoices`) load `core/require-session.js` in `<head>`.

### Admin Session Establishment (`HttpOnly` Cookie)

1. Admin opens `/admin` (`admin.html`); `luminosity/scripts/admin/app.js` checks/establishes the session against `/api/admin/session` (`api/admin/session.js`).
2. `POST /api/admin/session` reserves a brute-force attempt slot via `lockout.reserveAttempt(...)` keyed by `admin:admin:<ip>` (`api/admin/session.js:56-57`).
3. Secret validation uses SHA-256 digest + `crypto.timingSafeEqual` (`api/_lib/admin-session.js:27-32`).
4. On success, `api/admin/session.js` clears the lockout, mints an HMAC-SHA256 signed token (key derived via HKDF-SHA256 with info `luminosity:admin-session:v1`, 30-minute default TTL), and sets an `HttpOnly` cookie (`luminosity_admin_session`).
5. All requests to `/api/admin/users` (`api/admin/users.js`) use `credentials: 'same-origin'` (`luminosity/scripts/admin/state.js:136`) and validate the cookie via `verifyAdminSessionCookie`. No admin secret is stored in browser storage.

### Tracker Load & Sync

1. `luminosity/tracker.html` loads self-hosted `supabase.min.js` (line 210), followed by `core/db/state.js`, `projects.js`, `clients.js`, `kv.js`, and `core/db.js` (lines 211–215).
2. `luminosity/scripts/core/db.js:133` fetches `/api/config` for `supabaseUrl`, anon key, and VAPID public key, then creates the Supabase client (`db.js:167`).
3. Realtime auth is bound via `client.realtime.setAuth(session.access_token)` (`db.js:178`, `db/state.js:409`).
4. A single Realtime channel `luminosity-live-sync` (`db.js:219`) subscribes to `postgres_changes` on `projects` (`db.js:220`), `clients` (`db.js:276`), and `studio_kv` (`db.js:331`).
5. Tracker modules (`mobile-sheet.js` → `state.js` → `render.js` → `modals.js` → `clients.js` → `push/tray-state.js` → `reminders.js` → `io.js` → `app.js` → `mobile.js`, lines 1071–1080) render and mutate through `window.TrackerApp`.

### Invoice Save Path

1. `luminosity/invoices.html` loads `html2pdf.bundle.min.js`, `supabase.min.js`, and the `core/db/*` chain in `<head>` (lines 26–32), then `mobile-sheet.js` and `invoices/{state,form,data,export,mobile,app}.js` at the bottom (lines 458–464).
2. `luminosity/scripts/invoices/` modules persist locally under `invoiceApp:` scoped per user via `LuminosityAuth.getUserStorageKey` (`luminosity:u:` prefix, `core/auth.js:17`).
3. Cloud sync goes through `window.StudioDB`, using `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`, and `next_invoice_seq` RPCs (`database/schema.sql`).
4. PDF export uses self-hosted `luminosity/scripts/vendor/html2pdf.bundle.min.js` (no external CDN fallback, matching strict `script-src 'self'` CSP).

### Scheduled Push Dispatch & Lockout Pruning

1. Vercel Cron hits `/api/push/dispatch` daily at `0 8 * * *` (`vercel.json`), authenticated with timing-safe `Authorization: Bearer <CRON_SECRET>` (`api/push/dispatch.js:36-41`).
2. Dispatch calls `lockout.pruneStaleLockouts(...)` (`api/push/dispatch.js:184` → RPC `prune_stale_auth_lockouts`, `database/schema.sql:1061`) to clean expired rows older than `STALE_LOCKOUT_SECONDS = 86400`, returning `lockoutsPruned` in the summary JSON.
3. `api/_lib/push-dispatch.js` evaluates shoot/payment reminder rules per subscribed active user, dedupes through `push_dispatch_log`, and sends notifications via `web-push` (`api/_lib/push.js`).
4. `luminosity/sw.js` handles `push`, `notificationclick`, and `pushsubscriptionchange` events inside the `/luminosity/` scope.

**State Management:**
- Client: `window.TrackerApp` (tracker), `window.InvoiceStudio` (invoices), `window.LuminosityAdmin` (admin), `window.StudioDBInternal` / `window.StudioDB` (data layer cache & sync), `window.LuminosityPushInternal` / `window.LuminosityPush` (push state), `sessionStorage` (user JWT), `localStorage` (per-user data under `luminosity:u:<userId>`).
- Server: stateless handlers; brute-force lockouts in `public.auth_lockouts`; push idempotency in `public.push_dispatch_log`; per-instance cooldown `Map` in `api/push/test.js`.

## Key Abstractions

**`window.LuminosityAuth`** (`luminosity/scripts/core/auth.js`, export at line 761):
- Purpose: session lifecycle, server verification/refresh, and per-user cache isolation.
- Keys: `luminosity:auth_session` (`sessionStorage`), `luminosity:active_user_id`, `luminosity:pending_project_id`, `luminosity:u:` prefix (`localStorage`).

**`window.StudioDBInternal` & `window.StudioDB`** (`luminosity/scripts/core/db/state.js:460`, `luminosity/scripts/core/db.js:421`):
- Purpose: shared internal primitives (`state.js`) consumed by `projects.js` (540 lines), `clients.js` (492 lines), `kv.js` (395 lines), and assembled/exported by `db.js` (466 lines) with Realtime channel setup and `init()`.

**`window.LuminosityPushInternal` & `window.LuminosityPush`** (`luminosity/scripts/push/platform.js`, `server.js`, `subscription.js`, `client.js:337`):
- Purpose: split push client covering platform detection (`platform.js`), server subscription/prefs API calls (`server.js`), SW/browser subscription lifecycle (`subscription.js`), orchestration (`client.js`), and pure UI state mapping (`tray-state.js`).

**`window.TrackerApp`** (`luminosity/scripts/tracker/state.js:901`):
- Purpose: shared tracker state/helpers consumed by `render.js`, `modals.js`, `clients.js`, `reminders.js`, `io.js`, `app.js`, and `mobile.js`.

**`window.InvoiceStudio`** (`luminosity/scripts/invoices/state.js:12`):
- Purpose: shared invoice studio namespace across `state.js`, `form.js`, `data.js`, `export.js`, `mobile.js`, and `app.js`.

**`window.LuminosityAdmin`** (`luminosity/scripts/admin/state.js:11`):
- Purpose: shared admin console namespace across `state.js`, `users.js`, `mobile.js`, and `app.js`, communicating via `credentials: 'same-origin'` with `/api/admin/session` and `/api/admin/users`.

**`window.LuminosityMobileSheet`** (`luminosity/scripts/core/mobile-sheet.js:98`):
- Purpose: reusable accessible bottom-sheet controller (`open`, `close`, `closeAll`) shared by tracker and invoices pages.

**`api/_lib/*` server helpers:**
- `api/_lib/auth.js` (267 lines): `authenticateRequest`, `readJsonBody`, `serviceHeaders`, `checkProfileActive`, `getBearerToken`.
- `api/_lib/admin-session.js` (201 lines): timing-safe secret check, HKDF-derived HMAC-SHA256 admin session token mint/verify, `HttpOnly` cookie headers.
- `api/_lib/lockout.js` (260 lines): client IP extraction, `reserveAttempt` (`reserve_auth_attempt` RPC), `recordFailure`, `clearLockout`, `pruneStaleLockouts` (`prune_stale_auth_lockouts` RPC).
- `api/_lib/push.js` (516 lines) & `api/_lib/push-dispatch.js` (303 lines): VAPID delivery, reminder/payment evaluation, dispatch slot idempotency.

## Entry Points

**`index.html`:** repo root; served at `/` via `vercel.json` rewrite; links to Studio Portal.

**`luminosity/index.html`:** served at `/luminosity`, `/luminosity/`, and `/luminosity/login`; login form driven by `luminosity/scripts/portal/app.js`.

**`luminosity/tracker.html` / `luminosity/invoices.html`:** served at `/luminosity/tracker` and `/luminosity/invoices` (legacy `/tracker*` and `/invoices*` permanently redirect per `vercel.json`).

**`admin.html`:** served at `/admin`; unlinked from public landing page; uses `HttpOnly` cookie auth via `/api/admin/session`.

**`luminosity/sw.js`:** served at `/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/` and `Cache-Control: no-cache, no-store, must-revalidate`.

**`api/*` handlers:** CommonJS serverless handlers routed at `/api/<path>` (e.g., `api/admin/session.js` → `/api/admin/session`).

## Architectural Constraints

- **Build:** Zero-build static deployment (`vercel.json`: `"framework": null`, `"buildCommand": null`, `"outputDirectory": "."`). Node >= 22 required locally for tests and `web-push`.
- **CSP:** Strict `script-src 'self'` (no `'unsafe-inline'`, no external script CDNs). All JS must be self-hosted external files.
- **Script order:** Manual `<script>` order per HTML page; verified by `tests/site/script-order.test.cjs`.
- **Threading:** Stateless serverless handlers per request; single-threaded browser UI loop; push-only service worker.
- **Global state:** Intentional `window.*` namespaces for zero-build inter-module communication; server per-instance state limited to the cooldown `Map` in `api/push/test.js`.
- **Secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`, `VAPID_PRIVATE_KEY`, and `CRON_SECRET` are strictly server-only.
- **Service worker scope:** `luminosity/sw.js` is push-only by contract — no `fetch` listener, no Cache API, no credentials in IndexedDB.

## Anti-Patterns

### Adding inline `<script>` blocks or external script CDNs

**What happens:** Writing `<script>...</script>` inline in HTML or referencing a CDN script URL.
**Why it's wrong:** Violates the strict `script-src 'self'` CSP in `vercel.json` and breaks in production browsers.
**Do this instead:** Place logic in an external IIFE under `luminosity/scripts/<area>/`, vendor third-party libraries in `luminosity/scripts/vendor/`, and register the `<script src>` tag in dependency order.

### Storing admin secrets in `sessionStorage` / `localStorage`

**What happens:** Keeping `ADMIN_SECRET_KEY` or a raw admin secret in client storage and sending it in custom headers.
**Why it's wrong:** Exposes the admin secret to any script running in the origin; superseded by the `HttpOnly` cookie session flow (`api/_lib/admin-session.js`, `api/admin/session.js`).
**Do this instead:** Authenticate via `POST /api/admin/session` and send subsequent requests with `credentials: 'same-origin'` (`luminosity/scripts/admin/state.js:136`).

### Bundling / ES modules / framework introduction

**What happens:** Adding `import`/`export`, a bundler, or a UI framework to client code.
**Why it's wrong:** Deploy pipeline is static files on Vercel with no build step (`vercel.json`).
**Do this instead:** Split large client domains into ordered IIFE files sharing a `window.*` namespace (matching `core/db/*.js`, `push/*.js`, `invoices/*.js`, `admin/*.js`).

### Fetch interception or static caching in the service worker

**What happens:** Adding `fetch` handlers or Cache API logic to `luminosity/sw.js`.
**Why it's wrong:** The SW is intentionally push-only; caching HTML/JS would conflict with HTTP caching and zero-build updates.
**Do this instead:** Keep `luminosity/sw.js` limited to push/notification lifecycle events.

### Storing user data in unscoped `localStorage` keys

**What happens:** Writing per-user state to plain keys without `LuminosityAuth.getUserStorageKey`.
**Why it's wrong:** Multiple studio users can share one browser; unscoped keys leak data across accounts.
**Do this instead:** Prefix all per-user keys via `getUserStorageKey` (`luminosity:u:<userId>` in `luminosity/scripts/core/auth.js:17`).

## Error Handling

**Strategy:** Handlers return structured JSON errors with `Cache-Control: no-store` and appropriate HTTP codes (`401`, `405`, `429` with `Retry-After`, `500`, `502`); client degrades gracefully and surfaces UI toasts/alerts.

**Patterns:**
- Atomic brute-force throttling via `reserve_auth_attempt` RPC on both user login (`api/auth/login.js`) and admin unlock (`api/admin/session.js`), returning `429` + `Retry-After`.
- Timing-safe comparisons via SHA-256 digest + `crypto.timingSafeEqual` for admin secret (`api/_lib/admin-session.js`), admin session HMAC signature (`api/_lib/admin-session.js`), and cron bearer secret (`api/push/dispatch.js`).
- Missing push schema detected via `isSchemaMissingError` (`api/_lib/push.js`).
- Push idempotency via `public.push_dispatch_log` (`api/_lib/push-dispatch.js`).

## Cross-Cutting Concerns

**Logging:** `console.warn` / `console.error` only (no client logging framework); server relies on Vercel logs. Push outcomes are audited in `public.push_dispatch_log`.

**Validation:** Server-side regex and bounds gates (`STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/`, `UUID_RE`, password minimum length 8, timezone validation via `Intl.DateTimeFormat`).

**Authentication:** Three tiers — (1) user JWT sessions via GoTrue + `studio_profiles.is_active` check; (2) `HttpOnly` HMAC-signed admin session cookie minted from `ADMIN_SECRET_KEY`; (3) `CRON_SECRET` bearer for `/api/push/dispatch`. RLS enforces per-user isolation at PostgreSQL.

**Configuration delivery:** Runtime client config fetched from `/api/config` (`api/config.js`), supporting both `SUPABASE_*` and `NEXT_PUBLIC_SUPABASE_*` env aliases.

---

*Architecture analysis: 2027-01-02*
