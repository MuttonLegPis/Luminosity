---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# Technology Stack

**Analysis Date:** 2026-12-23

## Languages

**Primary:**
- JavaScript (ES6+ / ES2017+) — Browser application logic in `assets/js/auth.js`, `assets/js/audio.js`, `assets/js/db.js`, `assets/js/invoices.js`, `assets/js/tracker-*.js`, and inline `<script>` blocks in `index.html`, `tracker.html`, `invoices.html`, and `admin.html`
- JavaScript (CommonJS / Node.js) — Vercel Serverless Functions in `api/config.js`, `api/auth/login.js`, `api/auth/logout.js`, `api/auth/session.js`, and `api/admin/users.js` (uses global `fetch` and Node built-in `crypto`)
- HTML5 — Multi-page application entry points `index.html`, `tracker.html`, `invoices.html`, `admin.html`
- CSS3 — `assets/css/tracker.css`, `assets/css/invoices.css`, plus inline `<style>` blocks in `index.html`, `tracker.html`, `invoices.html`, and `admin.html` (custom properties, Grid/Flexbox, animations, `@media print`)
- SQL (PostgreSQL / PL/pgSQL) — Schema, RLS, grants, Realtime publication, and RPCs in `supabase-schema.sql`

**Secondary:**
- JSON — `vercel.json` deployment config and studio backup exports in `backups/`
- SVG — Inline icons and interface graphics embedded in HTML/JS

## Runtime

**Environment:**
- Modern evergreen browser (ES6+, `fetch`, `localStorage`/`sessionStorage`, Web Audio API, Canvas 2D, WebSocket via Supabase Realtime, `Blob`/`FileReader`)
- Vercel Serverless Node.js runtime for `api/*.js` (uses built-in `crypto` and global `fetch`; no npm dependencies or bundling)
- No frontend build step or bundler; files are served as-is

**Package Manager:**
- None (no `package.json`, lockfile, or `node_modules` in repository)
- Third-party browser libraries are loaded from CDN or vendored under `assets/js/vendor/`

## Frameworks

**Core:**
- Vanilla Web Platform — No frontend UI framework; IIFE modules exposing globals (`window.LuminosityAuth`, `window.StudioDB`, `window.LuminosityAudio`, `window.TrackerApp`) and `CustomEvent` messaging (`studio:db-status`, `studio:remote-project-change`, `studio:remote-client-change`, `studio:remote-kv-change`, `luminosity:session-updated`)
- Vercel Serverless Functions — CommonJS `module.exports = function handler(req, res)` handlers under `api/`
- Supabase — PostgreSQL + PostgREST + Supabase Auth + Realtime backend accessed directly from the browser and serverless functions

**Testing:**
- Not detected — no test runner, test files, or test configuration in the repository

**Build/Dev:**
- Vercel static hosting + serverless functions via `vercel.json` (`framework: null`, `buildCommand: null`, `installCommand: null`, `outputDirectory: "."`, `cleanUrls: true`)
- Local static servers for development (`python3 -m http.server 8000`, `npx serve .`, `php -S localhost:8000`, VS Code Live Server — documented in `README.md`)
- No linter or formatter configured (no ESLint, Prettier, Biome, or `.editorconfig`)

## Key Dependencies

**Critical:**
- `@supabase/supabase-js@2.120.1` — Pinned UMD build loaded from `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.min.js` with SRI in `tracker.html` and `invoices.html`; used by `assets/js/db.js` for PostgREST queries, Auth session sync, and Realtime subscriptions
- `html2pdf.bundle.min.js` — Vendored at `assets/js/vendor/html2pdf.bundle.min.js` (bundles `html2canvas` and `jsPDF`); loaded in `invoices.html` with CDN fallback to `https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js` (SRI-protected); used for A4 PDF export in `assets/js/invoices.js`
- Supabase PostgreSQL schema — `supabase-schema.sql` defines tables, indexes, grants, RLS policies, Realtime publication, and RPCs; must be applied manually in the Supabase SQL Editor

**Infrastructure:**
- Google Fonts — `Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono` loaded from `fonts.googleapis.com` in `index.html`, `tracker.html`, `invoices.html`, and `admin.html`
- Node.js built-ins in serverless functions — `crypto` (`api/admin/users.js`), global `fetch` (all `api/*.js`)

## Configuration

**Environment:**
- No `.env*` files present in the repository
- Serverless environment variables (read via `process.env` in `api/*.js`):
  - `SUPABASE_URL` (fallback `NEXT_PUBLIC_SUPABASE_URL`) — read by `api/config.js`, `api/auth/login.js`, `api/auth/logout.js`, `api/auth/session.js`, `api/admin/users.js`
  - `SUPABASE_ANON_KEY` (fallback `NEXT_PUBLIC_SUPABASE_ANON_KEY`) — read by the same files
  - `SUPABASE_SERVICE_ROLE_KEY` — server-only; used for profile/active checks and admin user management in `api/auth/login.js`, `api/auth/session.js`, `api/admin/users.js`
  - `ADMIN_SECRET_KEY` — server-only; required by `api/admin/users.js` and validated against the `x-admin-secret` request header
- Client configuration is fetched at runtime from `GET /api/config` by `assets/js/db.js`; no hardcoded Supabase credentials exist in source files
- Browser storage controls:
  - Auth session JWT stored in `sessionStorage` key `luminosity:auth_session` (`assets/js/auth.js`)
  - Admin secret stored in `sessionStorage` key `luminosity:admin_secret` (`admin.html`)
  - Per-user `localStorage` namespace `luminosity:u:<supabase-user-uuid>:<baseKey>` (`assets/js/auth.js`, `assets/js/db.js`)
  - Cloud kill switch `luminosity_cloud_disabled` (`assets/js/db.js`)
- `vercel.json` — clean URLs, rewrites for `/`, `/tracker`, `/invoices`, `/admin`, redirect/rewrite for `/special` to an external GitHub Pages site, and security headers (CSP restricting scripts/styles/fonts/connect-src to self, jsDelivr, cdnjs, Google Fonts, and `*.supabase.co`; HSTS; X-Frame-Options; nosniff; Referrer-Policy)
- `.vercelignore` — excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, and `supabase-schema.sql` from deployment
- `.gitignore` — excludes macOS metadata, IDE folders, and log files

**Build:**
- No build command or output transformation; deployment root is repository root
- `supabase-schema.sql` is executed manually in Supabase SQL Editor (not part of an automated migration runner)

## Platform Requirements

**Development:**
- Any modern browser
- Local static HTTP server recommended for `localStorage` and font behavior (`python3`, Node.js, PHP, or VS Code Live Server per `README.md`)
- For `/api/*` routes locally, a Vercel-compatible local environment is required; otherwise the app cannot load runtime Supabase config from `/api/config`
- A Supabase project with `supabase-schema.sql` applied

**Production:**
- Vercel static hosting + Vercel Serverless Functions (`api/config.js`, `api/auth/*.js`, `api/admin/users.js`) with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `ADMIN_SECRET_KEY` configured in project environment variables
- Supabase PostgreSQL project provisioned with `supabase-schema.sql` (tables, RLS, grants, Realtime, RPCs)
- External network access for Supabase, Google Fonts, jsDelivr, and cdnjs (allowed by the CSP in `vercel.json`)

---

*Stack analysis: 2026-12-23*
