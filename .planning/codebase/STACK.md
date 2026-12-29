---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# Technology Stack

**Analysis Date:** 2026-12-30

## Languages

**Primary:**
- JavaScript (modern ES, no transpilation) — browser front end as IIFE modules under `luminosity/scripts/`, and CommonJS (`'use strict'`, `module.exports = function handler(req, res)`) Vercel serverless functions under `api/`
- SQL (PostgreSQL / PLpgSQL) — idempotent schema, RLS policies, and transactional RPCs in `database/schema.sql`

**Secondary:**
- HTML5 + vanilla CSS — static pages (`index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`) with styles in `luminosity/styles/`
- JSON — test fixtures, backup snapshots in `backups/studio-backup-*.json`
- Markdown — `README.md`, GSD planning docs in `.planning/`

## Runtime

**Environment:**
- Node.js >= 22 (declared in `package.json` `engines`) for serverless functions and the test runner
- Any evergreen browser for the front end (no framework, no build step)

**Package Manager:**
- npm
- Lockfile: present (`package-lock.json`)

## Frameworks

**Core:**
- None — deliberately zero-build, zero-framework. The site is static HTML/CSS/JS served directly by Vercel (`vercel.json` sets no framework and no build command; `outputDirectory` is `.`)
- Supabase JS client v2.120.1 loaded from CDN (`@supabase/supabase-js@2.120.1` UMD build, referenced with SRI in `luminosity/tracker.html` and `luminosity/invoices.html`) for PostgREST data access and Realtime sync
- `web-push` ^3.6.7 — the ONLY npm dependency; VAPID-signed Web Push delivery in `api/_lib/push.js`

**Testing:**
- Node native test runner (`node --test`) with CommonJS `.test.cjs` files — no Jest/Vitest/Mocha
- Suites: `tests/push/*.test.cjs` (Web Push logic) and `tests/site/*.test.cjs` (landing page and README accuracy), path helper `tests/_paths.cjs`

**Build/Dev:**
- No build step. Local dev: `npm install` then `npx serve .` for static pages; `vercel dev` to exercise `api/` routes locally (per `README.md`)

## Key Dependencies

**Critical:**
- `web-push` ^3.6.7 — VAPID payload signing and delivery for daily reminder notifications (`api/_lib/push.js`, `api/_lib/push-dispatch.js`)

**Infrastructure (loaded via CDN, not npm):**
- `@supabase/supabase-js@2.120.1` — browser Supabase client (data + realtime); pinned exact version with `integrity` SRI hash
- `html2pdf.js` 0.10.1 — PDF invoice export; primary copy vendored at `luminosity/scripts/vendor/html2pdf.bundle.min.js`, with a cdnjs.cloudflare.com fallback loader in `luminosity/invoices.html`
- Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) — Plus Jakarta Sans, Outfit, Inter, Urbanist, JetBrains Mono

**Browser APIs (no library):**
- Service Worker + Push Manager + Notification API — `luminosity/sw.js` (push receive, notificationclick routing, pushsubscriptionchange re-subscribe)
- localStorage / sessionStorage — offline-first data cache with tombstone-safe reconciliation in `luminosity/scripts/core/db.js`; auth session in `luminosity/scripts/core/auth.js`
- Native `fetch` — all server calls (`/api/*`) and Supabase REST calls
- Web App Manifest — `luminosity/manifest.webmanifest` (PWA installability)

## Configuration

**Environment:**
- Server env vars read via `process.env` in `api/` only (never in browser code). Names observed in source:
  - `SUPABASE_URL` (alias `NEXT_PUBLIC_SUPABASE_URL`) — `api/config.js`, `api/auth/*.js`, `api/admin/users.js`
  - `SUPABASE_ANON_KEY` (alias `NEXT_PUBLIC_SUPABASE_ANON_KEY`) — same files
  - `SUPABASE_SERVICE_ROLE_KEY` — server-only; `api/auth/login.js`, `api/auth/session.js`, `api/_lib/auth.js`, `api/admin/users.js`
  - `ADMIN_SECRET_KEY` — `api/admin/users.js` (`x-admin-secret` header)
  - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — `api/_lib/push.js`
  - `CRON_SECRET` — `api/push/dispatch.js` (timing-safe Bearer check)
- Local `.env` and `.env.local` files exist at repo root (environment configuration only — contents never inspected); a stray `env variables.txt` also exists and should be treated as sensitive
- Public client config (Supabase URL/anon key, VAPID public key) is served to the browser at runtime by `api/config.js`

**Build:**
- `vercel.json` — routing, redirects (`/tracker`, `/invoices`), external `/special` rewrite, security headers (CSP allowing cdn.jsdelivr.net, cdnjs.cloudflare.com, fonts.googleapis.com, `*.supabase.co`), cron schedule, SW/manifest cache headers
- `.vercelignore` — excludes `.planning`, `database`, `tests`, `backups`, `README.md`, `LICENSE`, local env files from deployment

## Platform Requirements

**Development:**
- Node >= 22, npm; Vercel CLI (`vercel dev`) for API routes
- A Supabase project with `database/schema.sql` applied (idempotent; re-run after schema updates)

**Production:**
- Vercel hosting: static site + serverless functions + Vercel Cron (daily push dispatch at `0 8 * * *`)
- Supabase hosted project (PostgreSQL + Auth + PostgREST + Realtime)
- Env vars set in Vercel Project Settings (see list above)

---

*Stack analysis: 2026-12-30*
