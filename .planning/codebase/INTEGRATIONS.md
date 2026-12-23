---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# External Integrations

**Analysis Date:** 2026-12-23

## APIs & External Services

**Supabase Backend (PostgreSQL, Auth, REST, Realtime):**
- PostgreSQL database via PostgREST REST API — project data, clients, invoices, and key-value studio settings
  - Browser SDK: `@supabase/supabase-js@2.120.1` loaded from jsDelivr in `tracker.html` and `invoices.html`; client created in `assets/js/db.js` (`window.supabase.createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })`)
  - Server calls: native `fetch` to `${SUPABASE_URL}/rest/v1/*` in `api/auth/login.js`, `api/auth/session.js`, `api/admin/users.js`
  - Auth: anon key for client requests with user JWT set via `client.auth.setSession`; service-role key server-side for admin/profile operations
- Supabase Auth (GoTrue) — email/password authentication with synthetic internal addresses
  - Endpoints used server-side: `POST /auth/v1/token?grant_type=password` (`api/auth/login.js`), `POST /auth/v1/token?grant_type=refresh_token` and `GET /auth/v1/user` (`api/auth/session.js`), `POST /auth/v1/logout` (`api/auth/logout.js`), `POST/GET/PUT/DELETE /auth/v1/admin/users` (`api/admin/users.js`)
  - Identities are stored as Auth users with internal email `${studioUserId}@users.luminosity.internal`; client never calls Supabase Auth endpoints directly for login
- Supabase Realtime — WebSocket subscription in `assets/js/db.js` on channel `luminosity-live-sync` for `postgres_changes` on `public.projects`, `public.clients`, and `public.studio_kv`; CSP permits `wss://*.supabase.co`
  - Auth: `client.realtime.setAuth(access_token)` using the user JWT
- Config endpoint: `api/config.js` (`GET /api/config`) returns `{ supabaseUrl, supabaseAnonKey, configured: true }` to the browser with `Cache-Control: s-maxage=60, stale-while-revalidate`

**CDN & Static Assets:**
- jsDelivr (`cdn.jsdelivr.net`) — serves `@supabase/supabase-js@2.120.1` UMD bundle with SRI in `tracker.html` and `invoices.html`
- cdnjs (`cdnjs.cloudflare.com`) — fallback for `html2pdf.js@0.10.1` if the vendored `assets/js/vendor/html2pdf.bundle.min.js` fails to define `html2pdf`
- Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) — font stylesheets in `index.html`, `tracker.html`, `invoices.html`, and `admin.html`

**External Redirect Target:**
- GitHub Pages (`https://MuttonLegPis.github.io/Birthday-assignment/`) — configured as a Vercel rewrite for `/special/` and `/special/:path*` in `vercel.json` (with caching disabled for that path)

**Browser Platform APIs (local, no external service):**
- Web Audio API (`AudioContext` / `webkitAudioContext`) — synthesized UI sound cues in `assets/js/audio.js`
- Canvas 2D — ambient particles in `index.html` and logo image downscaling in `assets/js/invoices.js`
- `FileReader`, `Blob`, `URL.createObjectURL` — backup restore, JSON/CSV export, and logo upload in `assets/js/invoices.js`, `assets/js/tracker-io.js`
- `window.print()` — clean print fallback for invoices and tracker in `assets/js/invoices.js`, `assets/js/tracker-app.js`
- No payment gateway, email/SMS provider, analytics, or AI API is integrated

## Data Storage

**Databases:**
- Supabase PostgreSQL (connection URL/key supplied via environment variables; accessed through Supabase APIs, not a direct Postgres connection string in app code)
  - Tables defined in `supabase-schema.sql`:
    - `public.studio_profiles` — admin-provisioned studio handle profile (`user_id`, `studio_user_id`, `display_name`, `is_active`, `created_at`)
    - `public.clients` — per-user clients (`user_id`, `id`, name/company/contact/notes, timestamps)
    - `public.projects` — per-user projects, expenses JSONB, payment records JSONB, status, dates, payment/expense totals
    - `public.invoices` — per-user normalized invoice records (`items` JSONB, billing fields, totals)
    - `public.studio_kv` — per-user key-value store for studio settings, invoice drafts, sequence counters, and other invoice state
  - Access control: RLS enabled on all five tables; `authenticated` policies restrict `clients`, `projects`, `invoices`, `studio_kv` to `auth.uid() = user_id`; `studio_profiles` is `select`-only for own row; `anon`/`public` privileges revoked; `service_role` has full privileges
  - RPCs: `next_invoice_seq(text)`, `clear_all_clients()`, `replace_all_clients(jsonb)`, `clear_all_projects()`, `replace_all_projects(jsonb)`, `replace_invoice_kv(jsonb, jsonb, boolean)`, `upsert_invoice_kv(text, text, jsonb)`, `delete_invoice_kv(text, text)` — all execute as `auth.uid()`, granted to `authenticated` and `service_role`
  - Realtime publication: `supabase_realtime` includes `clients`, `projects`, `invoices`, `studio_kv` (client subscribes to `projects`, `clients`, `studio_kv`)
  - Client DB client: `assets/js/db.js` (`window.StudioDB`) uses `client.from(...)`, `client.rpc(...)`, and schema verification queries against `clients`, `projects`, `studio_kv`, `invoices`
  - Server DB client: serverless functions query REST endpoints directly with `fetch` and service-role/anon keys

**File Storage:**
- Not used — no Supabase Storage bucket; uploaded invoice logos are converted client-side to a JPEG data URL and saved in `studio_kv` settings (`assets/js/invoices.js`); backups/CSV exports download via browser `Blob`

**Caching:**
- Browser `localStorage` acts as the offline-first cache with optimistic local writes, dirty flags, deletion tombstones, and per-user namespacing (`luminosity:u:<uuid>:<key>` in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-state.js`, `assets/js/invoices.js`)
- Browser `sessionStorage` stores the auth session (`luminosity:auth_session`) and admin secret (`luminosity:admin_secret`)
- HTTP caching: `/api/config` sends `Cache-Control: s-maxage=60, stale-while-revalidate`; auth/admin endpoints send `no-store`; `/special/*` sets `Cache-Control: no-store, no-cache, must-revalidate`

## Authentication & Identity

**Auth Provider:**
- Supabase Auth (custom Studio User ID + password flow proxied through Vercel Serverless Functions)
  - Implementation:
    - `index.html` sign-in calls `window.LuminosityAuth.login` (`assets/js/auth.js`) → `POST /api/auth/login` (`api/auth/login.js`) → Supabase `/auth/v1/token?grant_type=password` using `${studioUserId}@users.luminosity.internal`
    - Login response JWT/refresh token stored in `sessionStorage`; `api/auth/login.js` returns `access_token`, `refresh_token`, `expires_in`, `expires_at`, `token_type`, and user `{ id, studioUserId, displayName }`
    - Protected pages (`tracker.html`, `invoices.html`) call `window.LuminosityAuth.requireSession()` before paint; session verification/refresh via `GET`/`POST /api/auth/session` (`api/auth/session.js`), which checks `studio_profiles.is_active` and rejects disabled accounts with 403
    - Logout calls `POST /api/auth/logout` (`api/auth/logout.js`) to revoke the Supabase session, then clears the local session and user-scoped cache
    - Client `assets/js/db.js` syncs the JWT into the Supabase client (`client.auth.setSession`) and Realtime (`setAuth`) before cloud operations
    - Provisioning/admin console `admin.html` calls `GET/POST/PATCH/DELETE /api/admin/users` (`api/admin/users.js`) with `x-admin-secret` header checked via timing-safe SHA-256 comparison against `ADMIN_SECRET_KEY`; creates/updates/deletes Supabase Auth users and `studio_profiles` rows; disabling sets Supabase Auth `ban_duration` to `876000h`
    - Account creation is admin-only; anonymous and public database privileges are revoked by `supabase-schema.sql`

## Monitoring & Observability

**Error Tracking:**
- None configured

**Logs:**
- Client-side diagnostics via `console.warn`/`console.error` in `assets/js/db.js`, `assets/js/invoices.js`, and related scripts; UI status pill updated through `studio:db-status` CustomEvents (`assets/js/db.js`)
- No server-side structured logging or external logging service in `api/*.js`

## CI/CD & Deployment

**Hosting:**
- Vercel static site + Vercel Serverless Functions, configured by `vercel.json` (clean URLs, rewrites `/`, `/tracker`, `/invoices`, `/admin`, `/special` proxy, security headers/CSP)
- Deployed output is the repository root; `.vercelignore` excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, `supabase-schema.sql`

**CI Pipeline:**
- Not detected — no `.github/workflows` or other CI configuration in the repository; no automated test/lint step exists

## Environment Configuration

**Required env vars:**
- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) — Supabase project URL
- `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) — public anon key
- `SUPABASE_SERVICE_ROLE_KEY` — server-side admin/service operations; required by `api/admin/users.js`, used for profile checks in `api/auth/login.js` and `api/auth/session.js`
- `ADMIN_SECRET_KEY` — required by `api/admin/users.js` for admin console access

**Secrets location:**
- Vercel project environment variables (no `.env*` files or secret files in repository; `service_role` key and `ADMIN_SECRET_KEY` are only read server-side in `api/*.js` and never returned to the browser)
- `supabase-schema.sql` is documentation/setup SQL kept out of deployment via `.vercelignore`

## Webhooks & Callbacks

**Incoming:**
- None (no webhook receivers)
- Application API routes: `GET` `api/config.js`; `POST` `api/auth/login.js`; `GET`/`POST` `api/auth/session.js`; `POST` `api/auth/logout.js`; `GET`/`POST`/`PATCH`/`DELETE` `api/admin/users.js`

**Outgoing:**
- None (no outbound webhooks or third-party notifications)
- Serverless functions make outbound HTTPS calls to Supabase Auth REST endpoints and Supabase PostgREST endpoints (`/rest/v1/studio_profiles`, `/rest/v1/clients`, `/rest/v1/projects`, `/rest/v1/invoices`, `/rest/v1/studio_kv`)
- Browser makes outbound requests to Supabase REST/Realtime (`*.supabase.co` / `wss://*.supabase.co`), Google Fonts, jsDelivr, and cdnjs fallback; no email, SMS, or payment provider calls exist

---

*Integration audit: 2026-12-23*
