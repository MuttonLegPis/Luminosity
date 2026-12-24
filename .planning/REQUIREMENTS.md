# Requirements: Luminosity

**Defined:** 2026-12-24
**Milestone:** v0.1.2 — Subfolder Migration, Restructure, Landing Page & Polish
**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## v0.1.2 Requirements

Requirements for milestone v0.1.2. Each maps to roadmap phases.

### Subfolder Migration & Restructure

- [x] **MIGR-01**: Luminosity studio pages (`index.html`, `tracker.html`, `invoices.html`), PWA files (`manifest.webmanifest`, `sw.js`), styles, images, and scripts are relocated under `luminosity/` with domain-oriented subdirectories (`styles/`, `images/`, `scripts/{core,push,tracker,invoices,vendor}/`), while `admin.html` (`/admin`) and Vercel Serverless Functions (`api/` → `/api/*`) remain at repository root and `supabase-schema.sql` moves to `database/schema.sql`.
- [x] **MIGR-02**: Every internal asset, script, stylesheet, image, and navigation link across `luminosity/*` and `admin.html` uses root-absolute `/luminosity/...` paths (with zero bare relative asset/page paths that break under `cleanUrls: true` and zero changes to `localStorage`, `sessionStorage`, `studio_kv`, or PostgreSQL keys).
- [x] **MIGR-03**: `vercel.json` serves `/` → `/index.html`, `/admin` → `/admin.html`, `/luminosity` and `/luminosity/` (and `/luminosity/login`) → `/luminosity/index.html`, `/luminosity/tracker` → `/luminosity/tracker.html`, `/luminosity/invoices` → `/luminosity/invoices.html`, preserves `/special/*` and `/api/*`, and redirects legacy `/tracker`, `/tracker.html`, `/invoices`, and `/invoices.html` to `/luminosity/tracker` and `/luminosity/invoices` while preserving query strings (`?project=<id>`).
- [x] **MIGR-04**: `/luminosity/manifest.webmanifest` (`id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`, `/luminosity/images/icons/...`), `/luminosity/sw.js` (`Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`), and auth redirect targets stay strictly inside `/luminosity/` scope for desktop and iOS standalone PWAs.
- [x] **MIGR-05**: All four Web Push deep-link and icon payload layers (`luminosity/sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`) resolve URLs to `/luminosity/tracker` / `/luminosity/tracker?project=<id>` and icons to `/luminosity/images/icons/...` while retaining all v0.1.1 SSRF and open-redirect hardening.
- [x] **MIGR-06**: Automated Node test suites are reorganized under `tests/push/*.test.cjs` with updated path references and `package.json` test scripts (`npm test`, `npm run test:push`) passing 100% against the restructured codebase.

### Push & KV Tech-Debt Fixes

- [x] **DEBT-01**: Full studio backup restore (`replace_invoice_kv(..., p_replace_existing => true)`) preserves `push:prefs` and `reminders:prefs` across all three persistence layers (`database/schema.sql` RPC, `db.js` localStorage wipe loop, and `db.js` fallback REST delete), verified by automated tests.
- [x] **DEBT-02**: Passive `401` refresh-token expiry in `auth.js` preserves `luminosity:pending_project_id` and forwards `?project=<id>` across re-login, while explicit logout and `403` disabled-account revocation continue clearing `luminosity:pending_project_id` to prevent shared-device leakage, verified by automated tests.
- [x] **DEBT-03**: Warm-tab `luminosity/sw.js` `notificationclick` focuses the open Tracker tab and delivers `postMessage` without calling `trackerClient.navigate(targetUrl)` when `postMessage` succeeds (keeping the `navigate()` fallback only when `postMessage` fails), verified by automated tests.
- [x] **DEBT-04**: Push client initialization queries `getRegistration('/luminosity/')` strictly and performs a one-time cleanup of any legacy root `/sw.js` registration (`scope === origin + '/'`) so existing v0.1.1 users do not carry ghost duplicate Service Workers.

### Root Landing Page

- [ ] **LAND-01**: Root `index.html` (`luminavfilms.com/`) renders a standalone, responsive **"Luminav Films — Coming Soon"** page borrowing Luminosity's obsidian (`#12100e`) and warm gold (`#d9a463`) palette, `Plus Jakarta Sans` / `JetBrains Mono` typography, and shared `/luminosity/images/logo-dark.png` asset with `prefers-reduced-motion` support and zero Luminosity JS/manifest includes.
- [ ] **LAND-02**: Root `index.html` includes a subtle, discreet Studio Portal link to `/luminosity` and passes all global `vercel.json` CSP/security headers with zero console errors or `/admin` exposure.

### Repository Cleanup & Documentation

- [x] **DOCS-01**: The obsolete `builds/` directory is deleted from the repository and `.vercelignore` is updated accordingly.
- [ ] **DOCS-02**: `README.md` is rewritten to accurately document the full v0.1.2 project — Luminav Films landing page (`/`), Luminosity Studio (`/luminosity`), Admin Console (`/admin`), restructured directory tree, multi-user auth & RLS, Web Push & Vercel Cron setup, required environment variables, `database/schema.sql` deployment instructions, local dev, Vercel deployment, and `npm test` / `npm run test:push`.

## Future Requirements

Deferred to future releases. Tracked but not in current roadmap.

### Marketing Site & Automation

- **SITE-01**: Full Luminav Films portfolio/marketing site at `/` replacing the "Coming Soon" placeholder
- **TEST-01**: Automated browser E2E smoke suite (Playwright) covering multi-page routing, redirects, and auth flows

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Email waitlist or contact form on `/` | Adds backend API, storage, spam protection, and privacy overhead not needed for a clean teaser page |
| Auto-redirecting `/` to `/luminosity` | Defeats the public Luminav Films root landing page and exposes internal studio login at root |
| Moving `/admin` or `/api/*` under `/luminosity/` | `/admin` is explicitly required at root (`luminavfilms.com/admin`) and Vercel requires Serverless Functions in root `api/` |
| Introducing a bundler (Vite/Webpack) or ES modules rewrite | Violates Luminosity's zero-build static architecture and risks breaking IIFE global ordering |
| Renaming `localStorage`, `sessionStorage`, `studio_kv`, or PostgreSQL table/column names | Would log out active users and break existing production data/offline caches |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| MIGR-01 | Phase 8 | Complete |
| MIGR-02 | Phase 8 | Complete |
| MIGR-03 | Phase 8 | Complete |
| MIGR-04 | Phase 8 | Complete |
| MIGR-05 | Phase 8 | Complete |
| MIGR-06 | Phase 8 | Complete |
| DEBT-01 | Phase 9 | Complete |
| DEBT-02 | Phase 9 | Complete |
| DEBT-03 | Phase 9 | Complete |
| DEBT-04 | Phase 9 | Complete |
| LAND-01 | Phase 10 | Pending |
| LAND-02 | Phase 10 | Pending |
| DOCS-01 | Phase 8 | Complete |
| DOCS-02 | Phase 10 | Pending |

**Coverage:**
- v0.1.2 requirements: 14 total
- Mapped to phases: 14
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-24*
*Last updated: 2026-12-24 after v0.1.2 roadmap creation*
