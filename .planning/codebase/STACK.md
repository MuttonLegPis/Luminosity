---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
<!-- refreshed: 2027-01-02 -->
# Technology Stack

**Analysis Date:** 2027-01-02

## Languages

**Primary:**
- JavaScript (modern ES, no transpilation) — browser front end organized as modular IIFEs under `luminosity/scripts/` (`core/`, `core/db/`, `portal/`, `tracker/`, `invoices/`, `admin/`, `push/`), and CommonJS (`'use strict'`, `module.exports = function handler(req, res)`) Vercel serverless functions under `api/`
- SQL (PostgreSQL / PL/pgSQL) — idempotent schema, RLS policies, grants, Realtime publication, and transactional RPCs in `database/schema.sql`

**Secondary:**
- HTML5 + vanilla CSS — static entry pages (`index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`) with stylesheets in `luminosity/styles/` (`tracker.css`, `invoices.css`, `admin.css`, `mobile.css`)
- JSON — deployment/manifest config (`vercel.json`, `luminosity/manifest.webmanifest`, `package.json`), backup snapshots in `backups/`
- Markdown — `README.md`, GSD planning docs in `.planning/`

## Runtime

**Environment:**
- Node.js `>=22` (declared in `package.json` `engines`) for Vercel serverless functions, `node:crypto` primitives (HKDF-SHA256, HMAC-SHA256, `timingSafeEqual`), and the native test runner
- Any evergreen browser supporting ES6+, `fetch`, `localStorage`, `sessionStorage`, Service Worker, Push Manager, and Canvas/DOM APIs (no framework, no build step)

**Package Manager:**
- npm (`package.json` version `0.1.2`, `"private": true`)
- Lockfile: present (`package-lock.json`)

## Frameworks

**Core:**
- None — deliberately zero-build, zero-framework. Static HTML/CSS/JS is served directly by Vercel (`vercel.json` sets `"framework": null`, `"buildCommand": null`, `"outputDirectory": "."`)
- Self-hosted Supabase JS client v2.120.1 (`luminosity/scripts/vendor/supabase.min.js`) — UMD bundle for PostgREST data access, RPC calls, and Realtime WebSocket sync
- `web-push` `^3.6.7` — the ONLY npm dependency; VAPID-signed Web Push delivery in `api/_lib/push.js`

**Testing:**
- Node native test runner (`node --test`) with CommonJS `.test.cjs` files — no Jest, Vitest, or Mocha
- npm test scripts in `package.json`:
  - `test:push` (`tests/push/*.test.cjs`) — Web Push client, server, pipeline, dispatch, preferences, tray, SW, deep linking
  - `test:site` (`tests/site/*.test.cjs`) — landing page, hygiene, mobile, README accuracy, script load order
  - `test:core` (`tests/core/*.test.cjs`) — modular DB layer
  - `test:invoices` (`tests/invoices/*.test.cjs`) — invoice engine
  - `test:tracker` (`tests/tracker/*.test.cjs`) — tracker state, handoff, mobile
  - `test:admin` (`tests/admin/*.test.cjs`) — admin console, session API, users API
  - `test:auth` (`tests/auth/*.test.cjs`) — login, logout, session APIs
- Shared test path helper: `tests/_paths.cjs`

**Build/Dev:**
- No build step, bundler, transpiler, or linter configured
- Local dev: `npm install` then `npx serve .` for static pages, or `vercel dev` to exercise `api/` serverless routes locally (per `README.md`)

## Key Dependencies

**Critical:**
- `web-push` `^3.6.7` — VAPID payload signing and push delivery for daily scheduled reminders and test notifications (`api/_lib/push.js`, `api/_lib/push-dispatch.js`)

**Vendored Browser Libraries (self-hosted, zero script CDNs):**
- `@supabase/supabase-js` v2.120.1 UMD — vendored at `luminosity/scripts/vendor/supabase.min.js` (loaded locally in `luminosity/tracker.html` and `luminosity/invoices.html`; no jsDelivr CDN dependency)
- `html2pdf.js` (`html2pdf.bundle.min.js`) — vendored at `luminosity/scripts/vendor/html2pdf.bundle.min.js` for client-side A4 PDF invoice export in `luminosity/scripts/invoices/export.js` (falls back to clean browser print on error; no cdnjs fallback loader)

**External Assets (styles/fonts only):**
- Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) — `Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono`

**Built-in Node.js APIs (serverless, `api/`):**
- `node:crypto` — HKDF-SHA256 key derivation, HMAC-SHA256 signing/verification, random `jti` generation, and timing-safe SHA-256 secret comparisons (`api/_lib/admin-session.js`, `api/push/dispatch.js`)
- Native `fetch` — server-side Supabase Auth (GoTrue) and PostgREST/RPC requests

**Browser APIs (no library):**
- Service Worker + Push Manager + Notification API — push-only worker at `luminosity/sw.js` (scoped to `/luminosity/`; zero `fetch` listeners, zero Cache API caching, zero IndexedDB credential storage)
- `localStorage` / `sessionStorage` — user-scoped offline-first cache (`luminosity:u:*`) with dirty flags and tombstone deletes in `luminosity/scripts/core/db/state.js`; JWT auth session in `luminosity/scripts/core/auth.js`
- Web App Manifest — `luminosity/manifest.webmanifest` (PWA installability, `start_url` and `scope` under `/luminosity/`)

## Configuration

**Environment:**
- Server env vars read via `process.env` in `api/` only (never embedded in browser code):
  - `SUPABASE_URL` (alias `NEXT_PUBLIC_SUPABASE_URL`) — `api/config.js`, `api/auth/*.js`, `api/admin/*.js`, `api/_lib/auth.js`
  - `SUPABASE_ANON_KEY` (alias `NEXT_PUBLIC_SUPABASE_ANON_KEY`) — `api/config.js`, `api/auth/*.js`
  - `SUPABASE_SERVICE_ROLE_KEY` — server-only; `api/auth/login.js`, `api/auth/session.js`, `api/admin/session.js`, `api/admin/users.js`, `api/_lib/auth.js`, `api/_lib/lockout.js`, `api/push/dispatch.js`
  - `ADMIN_SECRET_KEY` — `api/admin/session.js`, `api/admin/users.js` (verified timing-safely and used via HKDF-SHA256 to derive the `HttpOnly` admin session cookie signing key)
  - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — `api/_lib/push.js`
  - `CRON_SECRET` — `api/push/dispatch.js` (timing-safe SHA-256 Bearer check)
- Local `.env` and `.env.local` files exist at repo root (existence noted only — contents never read)
- Public runtime config (`supabaseUrl`, `supabaseAnonKey`, `vapidPublicKey`, `pushConfigured`) is served to the browser by `GET /api/config` (`api/config.js`)

**Deployment & Security Config:**
- `vercel.json` — clean URLs, permanent redirects (`/tracker` and `/tracker.html` → `/luminosity/tracker`, `/invoices` and `/invoices.html` → `/luminosity/invoices`, `/special` → `/special/`), rewrites (`/`, `/admin`, `/luminosity`, `/luminosity/login`, `/luminosity/tracker`, `/luminosity/invoices`, plus proxy rewrite for `/special/` and `/special/:path*`), strict CSP (`script-src 'self'`; `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`; `font-src 'self' https://fonts.gstatic.com data:`; `connect-src 'self' https://*.supabase.co wss://*.supabase.co`; `worker-src 'self' blob:`), HSTS, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, SW/manifest headers, and daily Vercel Cron (`/api/push/dispatch` at `0 8 * * *`)
- `.vercelignore` — excludes `.git`, `.planning`, `.agents`, `graphify-out`, `backups`, `database`, `README.md`, `LICENSE`, `tests`, `.env`, `.env.*`, `env variables.txt`, and `Exported JSONs` from deployment

## Platform Requirements

**Development:**
- Node.js `>=22`, npm; Vercel CLI (`vercel dev`) for exercising `api/` serverless endpoints locally
- A Supabase project with `database/schema.sql` applied (idempotent; safe to re-run after schema updates)

**Production:**
- Vercel hosting: static site + Node.js serverless functions (`api/`) + Vercel Cron (daily push dispatch and stale lockout pruning at `0 8 * * *`)
- Supabase hosted project (PostgreSQL + Auth + PostgREST + Realtime)
- Required env vars configured in Vercel Project Settings (see list above)

---

*Stack analysis: 2027-01-02*
