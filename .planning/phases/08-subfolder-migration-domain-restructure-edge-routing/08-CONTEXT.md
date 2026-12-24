# Phase 8: Subfolder Migration, Domain Restructure & Edge Routing - Context

**Gathered:** 2026-12-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Relocate the Luminosity studio frontend (Portal `index.html`, `tracker.html`, `invoices.html`, `manifest.webmanifest`, `sw.js`, styles, images, and scripts) under `luminosity/` with domain-oriented directories, keep `admin.html` (`/admin`), `api/*` (`/api/*`), and `/special/*` at repository root, move `supabase-schema.sql` to `database/schema.sql`, delete the obsolete `builds/` directory and update `.vercelignore`, align `vercel.json` routing/redirects/headers and all four Web Push payload layers to `/luminosity/...`, and reorganize/pass the automated Node test suite under `tests/push/*.test.cjs`.

Out of scope for Phase 8:
- Push/KV tech-debt fixes (`replace_invoice_kv` key preservation, passive `401` pending project preservation, warm-tab `sw.js` no-reload, legacy root `/sw.js` unregistration) → Phase 9
- Full polished Luminav Films "Coming Soon" landing page at `/` and `README.md` rewrite → Phase 10
- Renaming `localStorage`, `sessionStorage`, `studio_kv`, or PostgreSQL table/column names → explicitly out of scope for v0.1.2

</domain>

<decisions>
## Implementation Decisions

### Canonical Portal URL & Legacy Redirects
- **D-01:** `auth.js` `PORTAL_URL` (and all unauthenticated/logout redirect targets inside the studio app) MUST navigate to `/luminosity/login` (rewritten to `/luminosity/index.html` in `vercel.json`). This guarantees standalone desktop and iOS Home Screen PWAs remain strictly inside `scope: "/luminosity/"` without dropping into an in-app browser toolbar under `cleanUrls: true`. Direct browser visits to `/luminosity` and `/luminosity/` also rewrite to `/luminosity/index.html`.
- **D-02:** Legacy redirects in `vercel.json` (`/tracker`, `/tracker.html` → `/luminosity/tracker`; `/invoices`, `/invoices.html` → `/luminosity/invoices`) MUST use `permanent: true` (`308`), preserving query strings (`?project=<id>`) automatically — **Reversibility:** costly — browsers aggressively cache `308` redirects, so redirect headers and query preservation must be verified on a Vercel Preview deployment before merging to production.

### Script, Schema & Test File Naming
- **D-03:** Drop redundant folder prefixes when relocating scripts, schema, and tests into domain-oriented directories:
  - `assets/js/{auth,db,audio}.js` → `luminosity/scripts/core/{auth,db,audio}.js`
  - `assets/js/push.js`, `assets/js/push-tray-state.js` → `luminosity/scripts/push/client.js`, `luminosity/scripts/push/tray-state.js`
  - `assets/js/tracker-{state,render,modals,clients,reminders,io,app}.js` → `luminosity/scripts/tracker/{state,render,modals,clients,reminders,io,app}.js`
  - `assets/js/invoices.js` → `luminosity/scripts/invoices/app.js`
  - `assets/js/vendor/html2pdf.bundle.min.js` → `luminosity/scripts/vendor/html2pdf.bundle.min.js`
  - `assets/css/{tracker,invoices}.css` → `luminosity/styles/{tracker,invoices}.css`
  - `assets/images/**` → `luminosity/images/**`
  - `supabase-schema.sql` → `database/schema.sql`
  - `tests/push-*.test.cjs` → `tests/push/{client,deeplink,dispatch,pipeline,preferences,sw,test-endpoint,tray-prefs,tray}.test.cjs`
- **D-04:** Keep the Studio Login Portal filename as `luminosity/index.html` (do not rename to `login.html`) so standard local static servers resolve `/luminosity/` automatically while `vercel.json` rewrites `/luminosity`, `/luminosity/`, and `/luminosity/login` to `/luminosity/index.html`.

### Interim Root `/` State (Before Phase 10)
- **D-05:** Replace root `index.html` during Phase 8 with a minimal static placeholder ("Luminav Films — Coming Soon" styled in obsidian/gold with a Studio Portal link to `/luminosity` and zero Luminosity JS, CSS, or manifest includes) so `/` returns `200 OK` without broken asset references or cached redirects until Phase 10 builds the full landing page.

### Root Support Files & Admin Boundaries
- **D-06:** Keep `backups/` at repository root (ignored by `.vercelignore`). Delete `builds/` completely and update `.vercelignore` to remove `builds` and `supabase-schema.sql`, and add `database`, `.agents`, and `graphify-out` so Vercel deployments stay lean.
- **D-07:** Keep `admin.html` self-contained at repository root (`/admin`) with its inline CSS/JS intact; update only its logo reference to `/luminosity/images/logo-dark.png` and its back-to-portal link to `/luminosity`.

### the agent's Discretion
- Whether to introduce a shared `tests/_paths.cjs` helper module for resolving restructured paths across `tests/push/*.test.cjs`.
- Exact visual styling of the minimal Phase 8 root `index.html` placeholder (kept lightweight and CSP-clean since Phase 10 replaces it).
- Plan decomposition and wave ordering for executing file moves, path rewrites, `vercel.json` updates, 4-layer push updates, and test updates cleanly.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone & Phase Requirements
- `.planning/ROADMAP.md` — Phase 8 goal, requirements (`MIGR-01`–`MIGR-06`, `DOCS-01`), and success criteria
- `.planning/REQUIREMENTS.md` — Exact acceptance criteria for `MIGR-01`–`MIGR-06`, `DOCS-01`, and Out of Scope constraints
- `.planning/PROJECT.md` — Core constraints, prior shipped architecture, and locked key decisions

### Architecture & Migration Research
- `.planning/research/ARCHITECTURE.md` — Complete file move map, directory tree, Vercel routing/header spec, and 4-layer push path audit
- `.planning/research/PITFALLS.md` — Critical migration pitfalls (cleanUrls relative-path collapse, SW/PWA scope mismatch, 4-way push drift, storage key preservation)
- `.planning/research/SUMMARY.md` — Synthesized migration strategy and verification checklist

### Live Configuration & Schema
- `vercel.json` — Current rewrites, redirects, headers, CSP, and daily cron config
- `.vercelignore` — Current deployment ignore rules
- `package.json` — Current Node test scripts and `web-push` dependency

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `assets/images/logo-dark.png` (moving to `luminosity/images/logo-dark.png`): Single-source brand logo shared by root `index.html`, `admin.html`, and all `/luminosity/*` pages with zero duplication.
- `assets/images/icons/*` (moving to `luminosity/images/icons/*`): Existing PWA and Web Push monogram icons (`apple-touch-icon-180.png`, `badge-72.png`, `icon-192.png`, `icon-512.png`).
- Existing 102+ Node `node:test` assertions across `tests/push-*.test.cjs`: Directly validate SW sanitization, push payload builders, deep-links, tray state, and preferences once updated to `tests/push/*.test.cjs`.

### Established Patterns
- Zero-build static vanilla ES6 IIFE modules attaching to `window` (`window.LuminosityAuth`, `window.StudioDB`, `window.LuminosityPush`, `window.LuminosityAudio`) — script load order in HTML must be preserved verbatim.
- Root-absolute paths (`/luminosity/...`) prevent `cleanUrls: true` relative-path collapse when pages are served without trailing slashes.
- All `localStorage`, `sessionStorage`, `studio_kv`, and PostgreSQL keys/columns remain unchanged (`luminosity:*`, `invoiceApp:*`, `push:prefs`, `reminders:prefs`, `projects-data`).

### Integration Points
- **Four Web Push payload/navigation layers:** `luminosity/sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js` must all resolve deep-links to `/luminosity/tracker` / `/luminosity/tracker?project=<id>` and icons to `/luminosity/images/icons/*` while preserving SSRF and open-redirect hardening.
- **PWA manifest & Service Worker headers:** `luminosity/manifest.webmanifest` (`id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`) and `vercel.json` headers for `/luminosity/sw.js` (`Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`) and `/luminosity/manifest.webmanifest`.
- **Cross-page navigation:** Portal (`luminosity/index.html`) ↔ Tracker (`luminosity/tracker.html`) ↔ Invoices (`luminosity/invoices.html`) and Admin (`admin.html`) → `/luminosity` must all use root-absolute `/luminosity/...` URLs.

</code_context>

<specifics>
## Specific Ideas

- Verify `vercel.json` `308` redirects (`/tracker`, `/tracker.html`, `/invoices`, `/invoices.html` with `?project=<id>`), `/luminosity/sw.js` headers, and standalone PWA `/luminosity/login` scope on a Vercel Preview deployment before merging.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 08-subfolder-migration-domain-restructure-edge-routing*
*Context gathered: 2026-12-24*
