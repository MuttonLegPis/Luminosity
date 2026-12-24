# Project Research Summary

**Project:** Luminosity (v0.1.2 — Subfolder Migration, Restructure, Landing Page & Polish)
**Domain:** Zero-build static multi-page studio PWA + Vercel Serverless Functions + Supabase PostgreSQL
**Researched:** 2026-12-24
**Confidence:** HIGH

## Executive Summary

Luminosity v0.1.2 is a brownfield structural migration and hardening milestone on an existing zero-build static multi-page PWA hosted on Vercel (`luminavfilms.com`) with Node.js Serverless Functions (`api/`) and Supabase PostgreSQL. The goal is to free the domain root (`/`) for a public **Luminav Films — Coming Soon** landing page while relocating the entire Luminosity studio frontend (Portal, Tracker, Invoices, styles, scripts, icons, Web App Manifest, and Service Worker) into a self-contained `/luminosity/` subfolder with clean domain-oriented folders, keeping `/admin` and `/api/*` at root, deleting the obsolete `builds/` archive, closing three v0.1.1 Push/KV tech-debt items, and rewriting `README.md`.

No new runtime libraries, bundlers, or frameworks are required. Every requirement is satisfied natively via `vercel.json` (`cleanUrls: true`, permanent legacy redirects, subfolder rewrites, and updated SW/manifest headers), W3C subdirectory Service Worker/PWA scoping (`/luminosity/`), and surgical updates across the existing vanilla ES6 IIFE modules, CommonJS API handlers, SQL schema, and `node --test` suite. The recommended architecture treats `luminosity/` as a self-contained frontend root (`luminosity/scripts/{core,push,tracker,invoices,vendor}/`, `luminosity/styles/`, `luminosity/images/`) with **root-absolute `/luminosity/...` paths everywhere**, moves `supabase-schema.sql` to `database/schema.sql`, and keeps `api/` and `admin.html` strictly at repository root.

The primary risks are silent runtime breakages unique to clean-URL subfolder PWA migrations: (1) bare relative asset/link paths collapsing against `/` when Vercel serves `/luminosity` without a trailing slash; (2) orphaned legacy root `/sw.js` registrations persisting alongside `/luminosity/sw.js` and trailing-slash `scope: "/luminosity/"` mismatches breaking standalone PWA mode; (3) four-way deep-link and icon path drift across `sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js`; and (4) subtle regression traps in the three v0.1.1 tech-debt fixes (shared-device leakage if `pending_project_id` is preserved on explicit logout, or local/cloud drift if `replace_invoice_kv` is patched only in SQL). Mitigating these requires executing the folder moves, root-absolute path rewrites, Vercel config, 4-layer push updates, and test path updates in tight lockstep, then verifying on a Vercel Preview deployment.

## Key Findings

### Recommended Stack

The existing validated stack (zero-build vanilla HTML5/CSS3/ES6+, Vercel static hosting + Node.js CommonJS Serverless Functions, Supabase PostgreSQL/Auth/RLS, `web-push@^3.6.7`, and `node --test`) remains unchanged. Only platform configuration surfaces change (see `STACK.md`).

**Core configuration surfaces:**
- **Vercel `vercel.json` (`cleanUrls: true`, `redirects`, `rewrites`, `headers`, `crons`):** Handles subfolder routing (`/luminosity`, `/luminosity/`, `/luminosity/tracker`, `/luminosity/invoices`), root `/` and `/admin`, legacy 308 redirects (`/tracker`, `/tracker.html`, `/invoices`, `/invoices.html` — preserving `?project=<id>` automatically), and updated SW/manifest headers without touching `/api/*` or the daily cron. Do **not** set `trailingSlash: true` or add `routes[]`.
- **W3C Service Worker Scope (`/luminosity/sw.js` + `Service-Worker-Allowed: /luminosity/`):** Confines SW control strictly to `/luminosity/*` so `/` and `/admin` remain uncontrolled, and satisfies iOS 16.4+ Home Screen Web Push rules.
- **W3C Web App Manifest (`/luminosity/manifest.webmanifest`):** Sets `id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`, `display: "standalone"`, and root-absolute `/luminosity/images/icons/...` paths.
- **Unified Global CSP (`vercel.json` `/(.*)`):** Already covers root `/`, `/admin`, and `/luminosity/*` with zero external script additions; only the `/sw.js` and `/manifest.webmanifest` header `source` paths move under `/luminosity/`.
- **Node Built-in Test Runner (`node --test`):** Zero devDependencies; update `test:push` (and add `test`) in `package.json` to run `tests/push/*.test.cjs`.

### Expected Features

Full scope is tightly bounded to v0.1.2 migration, polish, and debt closure (see `FEATURES.md`).

**Must have (table stakes):**
- Subfolder app routing (`/luminosity`, `/luminosity/`, `/luminosity/tracker`, `/luminosity/invoices`) with `/admin`, `/api/*`, and `/special/*` preserved at root.
- Legacy URL redirects (`/tracker`, `/tracker.html`, `/invoices`, `/invoices.html` → `/luminosity/...`) preserving `?project=<id>` query strings.
- Subfolder PWA manifest & SW alignment (`/luminosity/manifest.webmanifest`, `/luminosity/sw.js`, scope `/luminosity/`) plus updated 4-layer push deep-links and icon paths.
- Domain-oriented folder restructuring (`luminosity/{styles,images,scripts/{core,push,tracker,invoices,vendor}}`, `database/schema.sql`, `tests/push/`) with zero changes to DB tables or `localStorage`/`studio_kv` keys.
- Root **Luminav Films — Coming Soon** static landing page (`/`) using the `#12100e` / `#d9a463` palette and `Plus Jakarta Sans` + `JetBrains Mono` typography, with a discreet "Studio Portal" link to `/luminosity` and zero Luminosity JS/manifest includes.
- 3 v0.1.1 Push/KV tech-debt fixes: (1) `replace_invoice_kv` + `db.js` preserve `push:prefs` & `reminders:prefs`; (2) passive `401` preserves `luminosity:pending_project_id` while explicit logout/`403` still clears it; (3) warm-tab `sw.js` `notificationclick` skips `navigate()` reload when `postMessage` succeeds.
- Delete obsolete `builds/` directory, update `.vercelignore`, update & expand the 102+ Node test suite, and rewrite `README.md`.

**Should have (differentiators):**
- Legacy root `/sw.js` unregistration helper in `push/client.js` so existing v0.1.1 users do not carry ghost duplicate Service Workers.
- Single-source brand asset reuse (`/luminosity/images/logo-dark.png` referenced by `/` and `/admin` with zero binary duplication).
- In-scope PWA login redirect (`/luminosity/` or `/luminosity/login` rewrite) so logged-out standalone PWA users never drop into an in-app browser toolbar.

**Defer (v2+ / anti-features):**
- Email waitlist/contact form on `/` (adds unnecessary backend/spam/GDPR scope).
- Full Luminav Films portfolio/marketing site at `/` (post-v0.1.2 once brand copy/media are ready).
- Custom subdomain (`studio.luminavfilms.com`), bundler/ES-module rewrite, or Playwright browser E2E suite.

### Architecture Approach

The restructured repository cleanly separates root-hosted public/admin/API entry points from the self-contained `/luminosity/` studio application while preserving all zero-build IIFE globals (`window.LuminosityAuth`, `window.StudioDB`) and storage keys (see `ARCHITECTURE.md`).

**Major components:**
1. **Vercel Edge Layer (`vercel.json`):** Evaluates `redirects` before `rewrites`, serves `/` → `/index.html`, `/admin` → `/admin.html`, `/luminosity[/]` → `/luminosity/index.html`, `/luminosity/{tracker,invoices}`, keeps `/api/*` at root, and attaches `no-store` + `Service-Worker-Allowed: /luminosity/` to `/luminosity/sw.js`.
2. **Root Public & Admin Shells (`index.html`, `admin.html`):** Standalone Coming Soon landing page at `/` (no auth/DB/SW/manifest) and isolated Admin Console at `/admin`, both referencing shared brand imagery at `/luminosity/images/logo-dark.png` and linking to `/luminosity`.
3. **Self-Contained Luminosity App (`luminosity/`):** Houses `index.html`, `tracker.html`, `invoices.html`, `manifest.webmanifest`, `sw.js`, `styles/`, `images/`, and `scripts/{core,push,tracker,invoices,vendor}/` using exclusively root-absolute `/luminosity/...` references.
4. **Serverless API & Schema (`api/`, `database/schema.sql`):** Root `api/` stays untouched in path structure; only `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js` update default URLs, icon paths, and schema reference text. `database/schema.sql` patches `public.replace_invoice_kv`.
5. **Automated Test Suite (`tests/push/*.test.cjs`):** Mirrors the restructured paths (ideally via a shared `tests/_paths.cjs` helper) and adds regression assertions for all 3 v0.1.1 tech-debt fixes and subfolder routing rules.

### Critical Pitfalls

Top risks identified in `PITFALLS.md` and how the roadmap must prevent them:

1. **Orphaned Root `/sw.js` & Trailing-Slash Scope Mismatch:** Registering `/luminosity/sw.js` does not unregister v0.1.1's root `/sw.js`, and `getExistingRegistration()`'s unscoped fallback can silently bind the old `/` worker. **Avoid:** Query `getRegistration('/luminosity/')` strictly, add a one-time `getRegistrations()` cleanup in `push/client.js` for legacy `/` scope workers, update `vercel.json` headers for `/luminosity/sw.js`, and redirect internal auth flows to `/luminosity/` (or `/luminosity/login`) so standalone PWAs stay strictly inside `scope: "/luminosity/"`.
2. **Bare Relative Path Collapse Under Clean URLs (`/luminosity` & `/admin`):** On `/luminosity` (no trailing slash), relative paths like `scripts/core/auth.js` or `tracker.html` resolve against `/` and 404; on `/admin`, `index.html` now points to the Coming Soon page. **Avoid:** Convert every HTML asset, link, and JS navigation across `luminosity/*` and `admin.html` to root-absolute `/luminosity/...` paths.
3. **Four-Way Push Deep-Link & Icon Path Drift:** `sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js` hardcode URLs, icon paths, and `sanitizeIconUrl()` regex independently. **Avoid:** Update all four files + `manifest.webmanifest` atomically and verify with `npm run test:push`.
4. **Subtle Regression Traps in the 3 Tech-Debt Fixes:** Preserving `pending_project_id` globally in `logout()` leaks User A's project ID to User B on shared devices; fixing `replace_invoice_kv` only in SQL leaves `db.js` wiping `localStorage` and fallback REST rows; removing `sw.js` `navigate()` unconditionally breaks the `focused && !messaged` fallback. **Avoid:** Scope `preservePendingProject: true` strictly to passive `401`, patch all 3 layers of `replaceInvoiceKV`, keep `navigate()` when `!messaged`, and add negative-case unit tests for each.
5. **Breaking 102+ Node VM Tests or Renaming Persistent Storage Keys:** Moving files breaks `fs.readFileSync` paths in `tests/` immediately, and tidying `luminosity:*` / `invoiceApp:*` keys would log out users and orphan offline data. **Avoid:** Update tests in lockstep with file moves (never defer), and enforce zero changes to any `localStorage`, `sessionStorage`, `studio_kv`, or PostgreSQL column/key names.

## Implications for Roadmap

Based on dependencies across file structure, Vercel routing, push/SW contracts, automated tests, and documentation, a **3-phase roadmap** is recommended:

### Phase 1: Subfolder Migration, Domain Restructure & Edge Routing
**Rationale:** Every subsequent tech-debt fix, test assertion, landing page link, and README diagram depends on the canonical file locations and `/luminosity/*` URL contract. Completing the structural move and updating test paths in the same phase prevents blind migration without test coverage.
**Delivers:**
- Relocated & domain-organized `luminosity/` directory (`{index,tracker,invoices}.html`, `manifest.webmanifest`, `sw.js`, `styles/`, `images/`, `scripts/{core,push,tracker,invoices,vendor}/`), `database/schema.sql`, and deletion of `builds/` and empty `assets/`.
- Root-absolute `/luminosity/...` paths across all Luminosity HTML/JS/CSS, `admin.html`, `manifest.webmanifest`, `sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js`.
- Updated `vercel.json` (subfolder rewrites including `/luminosity`, `/luminosity/`, `/luminosity/login`, legacy `/tracker(.html)` & `/invoices(.html)` redirects, updated `/luminosity/sw.js` & `/luminosity/manifest.webmanifest` headers) and `.vercelignore`.
- Restructured `tests/push/*.test.cjs` (with `tests/_paths.cjs` + updated `package.json` scripts) passing 100% against the new layout.
**Addresses:** Subfolder routing, legacy redirects, PWA/SW scope alignment, 4-layer push path alignment, domain-oriented restructuring, `builds/` removal.
**Avoids:** Pitfall 1 (SW scope & headers), Pitfall 2 (relative path collapse), Pitfall 3 (4-way push drift), Pitfall 4 (Vercel routing collisions), Pitfall 5 (PWA scope breakout), Pitfall 7 (broken test suite), Pitfall 8 (storage key renames).

### Phase 2: Push/KV Tech-Debt Fixes & Legacy SW Cleanup
**Rationale:** With the canonical folder structure and green test suite in place, the three v0.1.1 tech-debt fixes and legacy root `/sw.js` cleanup can be implemented cleanly with surgical diffs and dedicated regression tests covering both happy paths and security/fallback edge cases.
**Delivers:**
- `replace_invoice_kv` key preservation (`push:prefs`, `reminders:prefs`) across all 3 layers (`database/schema.sql` RPC + `luminosity/scripts/core/db.js` localStorage wipe & fallback REST delete).
- Passive `401` `preservePendingProject: true` handling in `luminosity/scripts/core/auth.js` (while explicit logout and `403` still clear `luminosity:pending_project_id`).
- Warm-tab `luminosity/sw.js` `notificationclick` avoiding `navigate()` reload when `postMessage` succeeds (keeping `navigate()` fallback when `focused && !messaged`).
- One-time legacy root `/sw.js` unregistration helper in `luminosity/scripts/push/client.js` alongside strict `getRegistration('/luminosity/')`.
- New unit/regression tests in `tests/push/` verifying all 4 behaviors and their negative/security cases.
**Addresses:** All 3 v0.1.1 tech-debt items, graceful legacy root SW cleanup, expanded regression test coverage.
**Avoids:** Pitfall 1 (zombie root `/sw.js`), Pitfall 6 (shared-device leak, SQL/client drift, `!messaged` fallback regression).

### Phase 3: Root Landing Page, Documentation Rewrite & End-to-End Verification
**Rationale:** Building the root Luminav Films "Coming Soon" page after `/luminosity` is live ensures the Studio Portal link and shared `/luminosity/images/logo-dark.png` asset resolve immediately; rewriting `README.md` last guarantees 100% accuracy against the final tree, routes, and commands.
**Delivers:**
- Static root `index.html` ("Luminav Films — Coming Soon") styled in Luminosity's obsidian/gold design language with zero Luminosity JS/manifest includes, CSP compliance, responsive desktop/mobile layout, `prefers-reduced-motion` support, and discreet Studio Portal link to `/luminosity`.
- Complete `README.md` rewrite documenting `/`, `/luminosity`, `/admin`, `/api/*`, `database/schema.sql`, Supabase/VAPID/Cron env vars, manual SQL migration note, local dev & Vercel deployment, and `npm test` / `npm run test:push`.
- Final verification audit: full `npm test` pass, static grep audit for any stale `assets/`, `supabase-schema.sql`, or bare `/tracker` references, and preview checklist for clean URLs, redirects, headers, and CSP.
**Addresses:** Root Coming Soon landing page, comprehensive `README.md` rewrite, final migration readiness.
**Avoids:** Coming Soon CSP/auth leakage, unlisted `/admin` exposure, stale documentation.

### Phase Ordering Rationale

- **Structure before behavior:** Moving files and restoring a green test baseline in Phase 1 isolates path-only diffs from behavioral diffs in Phase 2, making git history auditable and regressions trivial to bisect.
- **Root landing page after portal relocation:** Root `index.html` cannot safely replace the login portal until `luminosity/index.html` and `/luminosity` routing are wired and tested.
- **Docs last:** `README.md` documents the exact final directory tree, route table, SQL path, and test scripts with zero churn.

### Research Flags

Phases likely needing deeper research or live verification during planning/execution:
- **Phase 1 (Vercel Preview Verification):** Standard `vercel.json` patterns are well-documented, but live verification on a Vercel Preview deployment (`curl -I` for `/tracker?project=prj_1` redirect + `/luminosity/sw.js` headers, plus iOS/Chrome standalone PWA logout redirect into `/luminosity/` vs `/luminosity/login`) is essential before finalizing `permanent: true` on redirects.

Phases with standard patterns (skip `--research-phase`):
- **Phase 2:** All 3 tech-debt fixes and legacy SW unregistration are fully specified against direct source lines in `database/schema.sql`, `db.js`, `auth.js`, `sw.js`, and `push/client.js`.
- **Phase 3:** Pure static HTML/CSS landing page and Markdown documentation rewrite follow established repo visual tokens and conventions.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM-HIGH | Repo config verified directly on disk (HIGH); Vercel `cleanUrls`/redirect/header precedence and W3C/Safari subfolder SW/manifest rules cross-checked against official docs (MEDIUM). |
| Features | HIGH | Directly derived from v0.1.2 milestone goals and complete source audit of every affected file. |
| Architecture | HIGH | Every file move, path edit, API constant, SQL clause, and test file impact verified directly against the current repository. |
| Pitfalls | HIGH | All 8 pitfalls grounded in exact line-level code inspection (`sw.js`, `auth.js`, `push.js`, `admin.html`, `vercel.json`, `supabase-schema.sql`, `tests/push-*.test.cjs`). |

**Overall confidence:** HIGH

### Gaps to Address

- **Redirect status code timing (`permanent: false` vs `permanent: true`):** Browsers aggressively cache `308 Permanent Redirect`. Verify `/tracker`, `/tracker.html`, `/invoices`, and `/invoices.html` redirects on a Vercel Preview deployment before merging with `permanent: true` (or validate via `curl -I` immediately on preview).
- **Standalone PWA login URL (`/luminosity/` vs `/luminosity/login`):** Confirm whether `auth.js` `PORTAL_URL` should target `/luminosity/` (with trailing slash) or `/luminosity/login` (rewritten to `/luminosity/index.html`) to guarantee zero standalone-mode toolbar breakout on iOS Safari 16.4+ under `cleanUrls: true`.
- **Production Supabase SQL re-execution:** Updating `replace_invoice_kv` in `database/schema.sql` does not auto-apply to production Supabase; flag re-running the idempotent SQL in the Supabase SQL Editor as an explicit deployment step in Phase 2/3 and `README.md`.

## Sources

### Primary (HIGH confidence)
- Direct repository inspection: `vercel.json`, `package.json`, `.vercelignore`, `supabase-schema.sql`, `index.html`, `tracker.html`, `invoices.html`, `admin.html`, `sw.js`, `manifest.webmanifest`, `assets/js/{auth,db,push,tracker-modals,tracker-app,invoices}.js`, `api/_lib/{push,push-dispatch}.js`, `api/push/test.js`, `tests/push-*.test.cjs`, `README.md`, `.planning/PROJECT.md`.

### Secondary (MEDIUM confidence)
- Vercel Documentation (`vercel.com`) — `vercel.json` `cleanUrls`, `trailingSlash`, `redirects` automatic query-string preservation, `rewrites` evaluation order, and root `api/` Serverless Function discovery.
- MDN Web Docs & W3C Specifications — Service Worker `Service-Worker-Allowed` header, literal prefix matching for `/luminosity/` vs `/luminosity`, and Web App Manifest `id`/`start_url`/`scope` rules across Chrome, Firefox, and iOS Safari 16.4+ Web Push.

---
*Research completed: 2026-12-24*
*Ready for roadmap: yes*
