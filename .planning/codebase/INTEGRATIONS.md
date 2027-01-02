---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
<!-- refreshed: 2027-01-02 -->
# External Integrations

**Analysis Date:** 2027-01-02

## APIs & External Services

**Database / BaaS — Supabase (primary integration):**
- Supabase PostgREST + Auth (GoTrue) + Realtime — all persistence, authentication, lockout throttling, and live multi-device sync
  - SDK/Client: self-hosted `@supabase/supabase-js` v2.120.1 UMD bundle at `luminosity/scripts/vendor/supabase.min.js` (loaded in `luminosity/tracker.html` and `luminosity/invoices.html`; no external script CDN). Server-side endpoints in `api/` use native `fetch` against PostgREST and Auth REST URLs (no server SDK).
  - Auth env vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (service role is server-only)
  - Tables (`database/schema.sql`):
    - Per-user RLS-protected tables: `studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`
    - Service-role-only tables (`anon`, `public`, `authenticated` revoked): `push_dispatch_log`, `auth_lockouts`
  - Client RPCs called via `state.client.rpc(...)` from `luminosity/scripts/core/db/`:
    - `clients.js`: `clear_all_clients`, `replace_all_clients`
    - `projects.js`: `clear_all_projects`, `replace_all_projects`
    - `kv.js`: `next_invoice_seq`, `upsert_invoice_kv`, `delete_invoice_kv`, `replace_invoice_kv`
  - Server-side service-role-only RPCs called via `/rest/v1/rpc/*` from `api/_lib/lockout.js`:
    - `reserve_auth_attempt` — atomic attempt reservation and lockout enforcement before credential verification (`api/auth/login.js`, `api/admin/session.js`)
    - `record_auth_failure` — atomic failure recording helper (`api/_lib/lockout.js`)
    - `prune_stale_auth_lockouts` — deletes stale lockout rows during daily cron dispatch (`api/push/dispatch.js`)
  - Realtime: `clients`, `projects`, `invoices`, and `studio_kv` are published to `supabase_realtime` (`database/schema.sql`)

**Web Push — standard Web Push Protocol with VAPID:**
- `web-push` npm package signs and delivers notifications from `api/_lib/push.js` (fan-out + dead-endpoint pruning) and `api/_lib/push-dispatch.js` (daily alert evaluators + idempotent slot claims)
  - Auth env vars: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  - Public key delivery: `GET /api/config` (`api/config.js`) exposes `vapidPublicKey` and `pushConfigured`
  - Subscription management: `api/push/subscriptions.js` (upsert/delete subscriber endpoints in `push_subscriptions`)
  - Preferences: `api/push/preferences.js` (stored in `studio_kv` under protected keys `push:prefs` / `reminders:prefs`)
  - Test notification: `api/push/test.js`
  - Scheduled dispatch: `api/push/dispatch.js` (invoked daily by Vercel Cron; guarded by `CRON_SECRET` via timing-safe SHA-256 comparison; also invokes `lockout.pruneStaleLockouts` each run)
  - Idempotency: `push_dispatch_log` table keyed `(user_id, project_id, alert_type, local_date)`, alert types `shoot` | `payment`

**Fonts (only external browser asset origin besides Supabase):**
- Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) — `Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono`
- Note: `@supabase/supabase-js` and `html2pdf.js` are both self-hosted under `luminosity/scripts/vendor/`. `vercel.json` CSP enforces `script-src 'self'`.

**External Proxy Rewrite Target:**
- `/special` permanently redirects to `/special/`, and `/special/` + `/special/:path*` are proxied via Vercel **rewrite** to `https://MuttonLegPis.github.io/Birthday-assignment/` with `Cache-Control: no-store, no-cache, must-revalidate` and `x-vercel-enable-rewrite-caching: 0` (`vercel.json`)

## Data Storage

**Databases:**
- Supabase PostgreSQL (hosted)
  - Connection: `SUPABASE_URL` env var; accessed via `${supabaseUrl}/rest/v1/*` PostgREST endpoints and transactional RPCs
  - Client: no ORM — modular browser data layer (`luminosity/scripts/core/db/state.js`, `projects.js`, `clients.js`, `kv.js`, `luminosity/scripts/core/db.js`) and raw REST `fetch` helpers in `api/_lib/*.js`
  - Isolation: every tenant row carries `user_id`; strict per-user RLS policies in `database/schema.sql`; all `anon` and `public` access is revoked; `push_dispatch_log` and `auth_lockouts` are locked down to `service_role` only

**File Storage:**
- Local filesystem only (static assets under `luminosity/images/`, `luminosity/styles/`, `luminosity/scripts/vendor/`)
- Point-in-time JSON data snapshots stored in `backups/`

**Caching:**
- Browser `localStorage` (user-scoped keys prefixed `luminosity:u:`) and `sessionStorage` (auth session `luminosity:auth_session`) — offline-first cache with dirty flags (`luminosity_projects_dirty`, `luminosity_clients_dirty`) and tombstone deletes in `luminosity/scripts/core/db/state.js`
- `luminosity/sw.js` is strictly **push-only**: it registers zero `fetch` listeners, performs zero Cache API static caching, and never stores or reads authentication credentials in IndexedDB
- HTTP edge caching on `GET /api/config`: `s-maxage=60, stale-while-revalidate` (`api/config.js`)
- `vercel.json` sets `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /luminosity/` on `/luminosity/sw.js`, and `public, max-age=3600` on `/luminosity/manifest.webmanifest`
- No server-side KV or cache store (no Vercel KV/Redis)

## Authentication & Identity

**Studio User Auth — Supabase Auth (GoTrue), server-mediated:**
- No direct browser SDK auth calls; all auth flows pass through `api/auth/*.js`:
  - `POST /api/auth/login` (`api/auth/login.js`) — checks atomic lockout (`reserveAttempt` in `api/_lib/lockout.js`), maps Studio User ID to internal email `<studioUserId>@users.luminosity.internal`, calls `/auth/v1/token?grant_type=password`, clears lockout on success, checks `studio_profiles.is_active`, and returns access/refresh tokens to `luminosity/scripts/core/auth.js` (stored in `sessionStorage` under `luminosity:auth_session`)
  - `GET / POST /api/auth/session` (`api/auth/session.js`) — verifies Bearer JWT via `/auth/v1/user` or rotates refresh token via `/auth/v1/token?grant_type=refresh_token`, enforcing `studio_profiles.is_active`
  - `POST /api/auth/logout` (`api/auth/logout.js`) — revokes session server-side via `/auth/v1/logout` (idempotent)
- Protected push endpoints verify Bearer tokens via Supabase `/auth/v1/user` and check `studio_profiles.is_active` (`api/_lib/auth.js`)

**Admin Provisioning — Signed `HttpOnly` Cookie Session:**
- `api/admin/session.js` + `api/_lib/admin-session.js`:
  - `POST /api/admin/session` — throttled by `lockout.reserveAttempt` (`admin:admin:<ip>`), verifies `ADMIN_SECRET_KEY` timing-safely (SHA-256 + `crypto.timingSafeEqual`), clears lockout on success, and mints an HMAC-SHA256 signed token (key derived via HKDF-SHA256 from `ADMIN_SECRET_KEY`) stored in cookie `luminosity_admin_session` (`Path=/api/admin; Max-Age=1800; HttpOnly; SameSite=Strict; Secure` on non-localhost HTTP)
  - `GET /api/admin/session` — validates the `HttpOnly` cookie and returns `{ authenticated, expiresAt }`
  - `DELETE /api/admin/session` — clears the `luminosity_admin_session` cookie
- `api/admin/users.js` (GET, POST, PATCH, DELETE) — gates all user provisioning/update/ban/deletion operations behind `verifyAdminSessionCookie` (no raw `x-admin-secret` header) and calls Supabase Admin Auth API (`/auth/v1/admin/users`) + `studio_profiles` with `SUPABASE_SERVICE_ROLE_KEY`; UI at `admin.html` with modular scripts in `luminosity/scripts/admin/`

**Brute-Force Lockout Throttling:**
- `api/_lib/lockout.js` backs both studio login (`login:<studioUserId>:<ip>`) and admin unlock (`admin:admin:<ip>`) against `public.auth_lockouts`
- Policy: `MAX_FAILED_ATTEMPTS = 5`, `WINDOW_SECONDS = 900` (15 min), `LOCKOUT_SECONDS = 900` (15 min), `STALE_LOCKOUT_SECONDS = 86400` (24 h pruning age)
- Returns HTTP `429` with `Retry-After` header when locked

## Monitoring & Observability

**Error Tracking:**
- None (no Sentry, Datadog, or similar third-party APM)

**Logs:**
- Vercel function logs (default); serverless handlers emit `console.warn` / `console.error` for failures and return structured JSON `{ error: string }` responses with appropriate HTTP status codes

## CI/CD & Deployment

**Hosting:**
- Vercel — static site + Node.js serverless functions (`api/`) + Vercel Cron; routing, security headers (CSP), redirects, and proxy rewrites configured in `vercel.json`; `.vercelignore` excludes non-runtime files

**CI Pipeline:**
- None detected (no GitHub Actions workflow files). Test suites run locally via `npm test` (`node --test`).

## Environment Configuration

**Required env vars (set in Vercel; names verified from `process.env` references in `api/`):**
- `SUPABASE_URL` (alias `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_ANON_KEY` (alias `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `ADMIN_SECRET_KEY` (server-only)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `CRON_SECRET`

**Secrets location:**
- Vercel Project Settings → Environment Variables (production)
- Local `.env` and `.env.local` exist at repo root (existence noted only — contents never read; excluded from deployment by `.vercelignore`)
- Public values (`supabaseUrl`, `supabaseAnonKey`, `vapidPublicKey`) are intentionally served to the browser at runtime via `GET /api/config` (`api/config.js`)

## Webhooks & Callbacks

**Incoming:**
- Vercel Cron → `GET /api/push/dispatch` daily at `0 8 * * *` (`vercel.json`), requires `Authorization: Bearer <CRON_SECRET>`; evaluates shoot/payment alerts and calls `prune_stale_auth_lockouts`
- No third-party inbound webhooks

**Outgoing:**
- Web Push notifications to subscriber push-service endpoints stored in `push_subscriptions` (HTTPS endpoints enforced by DB constraint in `database/schema.sql`)
- No other outbound callbacks

---

*Integration audit: 2027-01-02*
