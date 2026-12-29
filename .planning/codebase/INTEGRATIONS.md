---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# External Integrations

**Analysis Date:** 2026-12-30

## APIs & External Services

**Database / BaaS — Supabase (primary integration):**
- Supabase PostgREST + Auth + Realtime — all persistence, authentication, and live multi-device sync
  - SDK/Client: `@supabase/supabase-js@2.120.1` loaded from jsdelivr CDN with SRI (`luminosity/tracker.html`, `luminosity/invoices.html`); server-side uses raw `fetch` against PostgREST/Auth URLs (no server SDK)
  - Auth: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (service role is server-only)
  - Tables (see `database/schema.sql`): `studio_profiles`, `clients`, `projects`, `invoices`, `studio_kv`, `push_subscriptions`, `push_dispatch_log`
  - RPCs called from `luminosity/scripts/core/db.js`: `next_invoice_seq`, `clear_all_clients`, `replace_all_clients`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`
  - Realtime: `clients`, `projects`, `invoices`, `studio_kv` added to the `supabase_realtime` publication (`database/schema.sql` section 8)

**Web Push — standard Web Push Protocol with VAPID:**
- `web-push` npm package signs and delivers notifications from `api/_lib/push.js` (fan-out) and `api/_lib/push-dispatch.js` (daily evaluators)
  - Auth: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
  - Client subscription/unsubscribe: `api/push/subscriptions.js` (GET/POST/DELETE)
  - Preferences: `api/push/preferences.js` (stored in `studio_kv` under `push:prefs` / `reminders:prefs`)
  - Test send: `api/push/test.js`
  - Scheduled dispatch: `api/push/dispatch.js`, invoked by Vercel Cron; guarded by `CRON_SECRET` via timing-safe SHA-256 comparison (`api/push/dispatch.js` lines 32-39)
  - Idempotency: `push_dispatch_log` table keyed `(user_id, project_id, alert_type, local_date)`, alert types `shoot` | `payment`

**Content Delivery / Fonts:**
- jsdelivr (`cdn.jsdelivr.net`) — `@supabase/supabase-js` UMD bundle
- cdnjs (`cdnjs.cloudflare.com`) — `html2pdf.js` 0.10.1 fallback loader in `luminosity/invoices.html`; vendored primary copy at `luminosity/scripts/vendor/html2pdf.bundle.min.js`
- Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) — Plus Jakarta Sans, Outfit, Inter, Urbanist, JetBrains Mono

**External redirect target:**
- `/special` in `vercel.json` redirects to `https://MuttonLegPis.github.io/Birthday-assignment/` (external GitHub Pages site)

## Data Storage

**Databases:**
- Supabase PostgreSQL (hosted)
  - Connection: `SUPABASE_URL` env var; access via PostgREST REST endpoints (`${supabaseUrl}/rest/v1/<table>`)
  - Client: no ORM — hand-rolled REST calls in `luminosity/scripts/core/db.js` (browser) and `api/_lib/*.js` (server), plus JSONB transactional RPCs
  - Isolation: every row carries `user_id`; strict per-user RLS policies in `database/schema.sql` section 7; anon access fully revoked

**File Storage:**
- Local filesystem only (static assets under `luminosity/images/`, `luminosity/styles/`)
- Point-in-time data snapshots committed as JSON in `backups/studio-backup-*.json`

**Caching:**
- Browser localStorage (user-scoped keys prefixed `luminosity:u:`) and sessionStorage (auth session `luminosity:auth_session`) — offline-first cache with dirty flags and tombstone deletes in `luminosity/scripts/core/db.js`
- Service Worker cache in `luminosity/sw.js`; `vercel.json` sets cache headers for SW/manifest
- No server-side cache or KV store (no Vercel KV/Redis)

## Authentication & Identity

**Auth Provider:**
- Supabase Auth (GoTrue), server-mediated — no direct client SDK auth calls
  - Implementation: `api/auth/login.js` maps Studio User ID to an internal email `<studioUserId>@users.luminosity.internal` and calls `/auth/v1/token?grant_type=password`; returns access/refresh tokens to `luminosity/scripts/core/auth.js`, which stores the session in sessionStorage
  - Session validation/refresh: `api/auth/session.js`; sign-out: `api/auth/logout.js`
  - Active-account gate: `studio_profiles.is_active` checked server-side (`api/_lib/auth.js`, `api/auth/login.js`)
  - Bearer-token verification on protected endpoints via Supabase `/auth/v1/user` (`api/_lib/auth.js`)

**Admin provisioning:**
- `api/admin/users.js` — creates Supabase Auth users with the service-role key; guarded by `ADMIN_SECRET_KEY` sent in the `x-admin-secret` header; UI at `admin.html`

## Monitoring & Observability

**Error Tracking:**
- None (no Sentry/Datadog/etc.)

**Logs:**
- Vercel function logs (default); serverless handlers return structured JSON `{ error: string }` responses with appropriate status codes

## CI/CD & Deployment

**Hosting:**
- Vercel — static site + serverless functions; `vercel.json` configures redirects, security headers (CSP), cron, and cache headers; `.vercelignore` excludes non-runtime files

**CI Pipeline:**
- None detected (no GitHub Actions/workflow files). Tests run locally via `npm test` (`node --test`)

## Environment Configuration

**Required env vars (set in Vercel; names inferred from `process.env` references in `api/`):**
- `SUPABASE_URL` (alias `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_ANON_KEY` (alias `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `ADMIN_SECRET_KEY`
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `CRON_SECRET`

**Secrets location:**
- Vercel Project Settings → Environment Variables (production); local `.env` / `.env.local` exist at repo root (existence noted only — contents never read). `env variables.txt` also exists at root and should be treated as sensitive.
- Public values (Supabase URL/anon key, VAPID public key) are intentionally exposed to the browser at runtime via `api/config.js`

## Webhooks & Callbacks

**Incoming:**
- Vercel Cron → `GET /api/push/dispatch` daily at `0 8 * * *` (`vercel.json`), requires `Authorization: Bearer <CRON_SECRET>`
- No third-party inbound webhooks

**Outgoing:**
- Web Push notifications to subscriber push-service endpoints stored in `push_subscriptions` (HTTPS endpoints enforced by DB constraint in `database/schema.sql` section 4b)
- No other outbound callbacks

---

*Integration audit: 2026-12-30*
