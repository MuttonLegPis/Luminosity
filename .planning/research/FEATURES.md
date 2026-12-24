# Feature Research

**Domain:** Subfolder Migration, Repository Restructuring, Brand Landing Page & Push/KV Polish (v0.1.2)
**Researched:** 2026-12-24
**Confidence:** HIGH

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist for a clean subfolder migration, brand root landing page, and tech-debt closure. Missing these = broken routes, dead bookmarks, lost push preferences, or broken deep-links.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Subfolder App Routing (`/luminosity`, `/luminosity/tracker`, `/luminosity/invoices`)** | Moving the studio app off `/` into `luminosity/` must preserve clean URLs with or without trailing slashes (`/luminosity` and `/luminosity/`) and keep `/admin`, `/api/*`, and `/special/*` working identically at root. | MEDIUM | Update `vercel.json` rewrites (`cleanUrls: true`), ensure internal links use `/luminosity/...` or consistent relative paths, and keep `admin.html` links pointing to `/luminosity` instead of root `index.html`. |
| **Legacy URL Redirects (`/tracker`, `/invoices` → `/luminosity/...`)** | Existing bookmarks, shared links, and previously delivered Web Push notifications point to `/tracker`, `/tracker?project=<id>`, and `/invoices`. | LOW | Add `redirects` in `vercel.json` for `/tracker`, `/tracker.html`, `/invoices`, and `/invoices.html` → `/luminosity/tracker` and `/luminosity/invoices`. Vercel automatically preserves incoming query strings (`?project=<id>`). Use `permanent: false` (307/308) or `permanent: true` (308) once verified; `permanent: true` is standard for permanent relocation. |
| **Subfolder PWA & Push Scope Alignment (`/luminosity/manifest.webmanifest`, `/luminosity/sw.js`)** | Installable PWA and Web Push notifications require `manifest.webmanifest` (`id`, `start_url`, `scope`), Service Worker file location (`/luminosity/sw.js`), and `SW_SCOPE` (`/luminosity/`) to match the subfolder so the root landing page `/` is not hijacked by the Studio PWA. | MEDIUM | Update `manifest.webmanifest` (`id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`), move `sw.js` to `luminosity/sw.js`, update `vercel.json` headers for `/luminosity/sw.js` (`Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`) and `/luminosity/manifest.webmanifest`. |
| **Subfolder Push Deep-Link & Icon Path Updates** | Daily cron alerts (`api/_lib/push-dispatch.js`), test pushes (`api/push/test.js`), payload sanitizer (`api/_lib/push.js`), and `sw.js` currently hardcode `/tracker` and `/assets/images/icons/...`. | MEDIUM | Update default URLs and deep-links to `/luminosity/tracker` and `/luminosity/tracker?project=<id>`, update `isTrackerWindowClient` in `sw.js` to match `/luminosity/tracker` (and `/luminosity/tracker.html`), and update icon/badge paths & `sanitizeIconUrl` regex to match the new restructured asset path. |
| **Root "Luminav Films — Coming Soon" Landing Page (`/`)** | `luminavfilms.com/` should present the public Luminav Films brand placeholder rather than exposing the internal Studio Login form at root. | LOW | Static `index.html` at repo root using Luminosity's obsidian (`#12100e`), surface (`#1c1a17`), warm gold (`#d9a463`), and `Plus Jakarta Sans` + `JetBrains Mono` typography. Must include a subtle, discreet "Studio Portal" link to `/luminosity`, responsive desktop/mobile layout, zero auth/DB/SW scripts, and fast first paint. |
| **Domain-Oriented Repository Restructuring** | Current flat `assets/js/` (13 mixed files) and root HTML clutter make ownership and dependencies opaque. | MEDIUM | Relocate Luminosity pages and assets under `luminosity/` grouped by domain (e.g., `luminosity/scripts/{core,tracker,invoices,vendor}/`, `luminosity/styles/`, `luminosity/images/`). Keep `index.html` (landing), `admin.html`, `api/`, `tests/`, `supabase-schema.sql`, and `vercel.json` at root. Update all `<script>`, `<link>`, `<img>`, JS redirects, and Node test imports. |
| **Tech-Debt Fix 1: `replace_invoice_kv` Preserves Non-Invoice KV Keys** | Full studio backup restore (`replace_invoice_kv(..., p_replace_existing => true)`) currently runs `delete from public.studio_kv where user_id = v_uid`, silently wiping `push:prefs` and `reminders:prefs`. | LOW | Restrict the delete in `supabase-schema.sql` to `where user_id = v_uid and key not in ('push:prefs', 'reminders:prefs')` (or `key like 'invoiceApp:%'`). Using `key not in ('push:prefs', 'reminders:prefs')` (or excluding non-invoice keys) guarantees user notification & reminder preferences survive backup restores. |
| **Tech-Debt Fix 2: Passive `401` Preserves `luminosity:pending_project_id`** | When a user opens `/luminosity/tracker?project=<id>` from a push notification with an expired refresh token, `auth.js` calls `logout({ unsubscribePush: false })`, which unconditionally runs `clearPendingProject()`, losing the deep-link across re-login. | LOW | Add an option such as `preservePendingProject: true` on `logout()` (or only call `clearPendingProject()` on explicit logout / `403` disabled account), and redirect to `/luminosity?project=<id>` (or `index.html?project=<id>`) so re-login lands directly on the target project. |
| **Tech-Debt Fix 3: Warm-Tab `sw.js` `notificationclick` Avoids Unnecessary Reload** | Clicking a push notification when Tracker is already open calls `trackerClient.postMessage(...)` AND then `trackerClient.navigate(targetUrl)` whenever query strings differ, forcing a full page reload and throwing away live in-memory UI state. | LOW | In `sw.js`, when `trackerClient` is found and `messaged === true` (with `focused` or `postMessage` succeeding), return immediately without calling `trackerClient.navigate(targetUrl)`. Only fall back to `navigate()` / `openWindow()` when `postMessage` fails or no Tracker tab is open. Let Tracker's `navigator.serviceWorker` `message` listener handle opening the project and optionally syncing `history.replaceState`. |
| **Remove Obsolete `builds/` Archive** | `builds/v1.0/` and `builds/v1.1/` contain stale single-file HTML/JS snapshots with legacy hardcoded credentials and bloat the repo. | LOW | Delete `builds/` directory cleanly and remove the dead `builds` entry from `.vercelignore`. |
| **Comprehensive `README.md` Rewrite** | Current `README.md` still documents the pre-v1.0 app ("zero backend dependencies", hardcoded `luminav2026` passcode, `file://` launch, old folder tree). | MEDIUM | Rewrite `README.md` to accurately reflect v0.1.2: Luminav Films landing page (`/`), Luminosity suite (`/luminosity`), Admin Console (`/admin`), Supabase Auth + RLS multi-tenancy, Web Push + Vercel Cron, environment variables, local dev & Vercel deployment, `npm run test:push` test suite, and the new folder structure. |

### Differentiators (Competitive Advantage)

Thoughtful polish that elevates the migration from "working" to seamless production quality.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Graceful Legacy Root `/sw.js` Unregistration on Push Init** | Users who installed or enabled push in v0.1.1 still have a browser registration at scope `/` (`/sw.js`). Unregistering stale `/sw.js` registrations when initializing `/luminosity/sw.js` prevents ghost duplicate service workers from lingering. | LOW | In `push.js` registration flow, inspect `navigator.serviceWorker.getRegistrations()` and cleanly unregister any legacy root `/sw.js` registration whose script URL ends with `/sw.js` (not `/luminosity/sw.js`) after or before binding `/luminosity/sw.js`, while preserving active push subscription re-sync. |
| **Cinematic Minimalism on Luminav Films Landing Page** | Reusing subtle ambient gold radial aura and refined viewfinder/film-frame typography (without heavy JS canvas loops or login chrome) makes `luminavfilms.com` feel like an intentional luxury film production studio teaser rather than a generic parked page. | LOW | Pure CSS radial glow + crisp centered wordmark ("LUMINAV FILMS"), concise "Coming Soon" status line, minimal copyright footer, and a quiet corner/footer "Studio Portal →" link to `/luminosity`. Respects `prefers-reduced-motion`. |
| **Shared Brand Asset Reuse for Root Landing & Admin** | Keeping `logo-dark.png` (and favicon) accessible via a stable path (e.g. `/luminosity/images/logo-dark.png` or shared root favicon) ensures `/`, `/admin`, and `/luminosity/*` all share crisp branding without duplicating binary files. | LOW | Reference `/luminosity/images/logo-dark.png` (and `/luminosity/images/icons/icon-192.png`) from `/` and `/admin` rather than duplicating images. |
| **Automated Path & Regression Test Coverage (`tests/`)** | Existing 102 Node tests (`npm run test:push`) already cover `sw.js`, `push.js`, `auth.js`, and `api/push/*`. Extending them to cover the 3 tech-debt fixes and `/luminosity/tracker` deep-link paths prevents future regressions. | LOW | Update test file require/read paths to the new `luminosity/` locations and add focused assertions for: (1) `sw.js` warm-tab no-reload, (2) passive `401` preserving `luminosity:pending_project_id`, and (3) `supabase-schema.sql` `replace_invoice_kv` excluding `push:prefs` & `reminders:prefs`. |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem appealing during a landing-page + subfolder migration but introduce unnecessary risk, complexity, or scope creep.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Email Waitlist / Contact Form on Root "Coming Soon" Page** | Common on "Coming Soon" templates. | Requires a new backend API, spam/rate-limit protection, database table, and privacy/GDPR handling — none of which are requested or needed for a teaser placeholder. | Keep `/` purely static HTML/CSS with a clean brand statement and subtle `/luminosity` link. |
| **Redirecting `/` to `/luminosity` Automatically** | "Users are used to going to the root URL." | Directly defeats the purpose of launching `luminavfilms.com` as the public Luminav Films brand home and exposes the internal portal at root. | Keep `/` as the Luminav Films "Coming Soon" page with a discreet Studio Portal link, and redirect only legacy app subpaths (`/tracker`, `/invoices`). |
| **Moving `/admin` or `/api/*` Under `/luminosity/`** | "Put everything in one folder." | Vercel Serverless Functions must live in root `api/` to serve `/api/*` cleanly without brittle rewrites, and `/admin` is explicitly required to stay at root (`luminavfilms.com/admin`) for clean separation of studio administration. | Keep `api/` and `admin.html` (`/admin`) at repo root; move only the Luminosity studio frontend under `luminosity/`. |
| **Introducing a Bundler (Vite/Webpack) or ES Modules Rewrite During Restructure** | "While moving files, modernize the build." | Violates Luminosity's zero-build static architecture (`vercel.json` `"buildCommand": null`), risks breaking IIFE global ordering (`window.LuminosityAuth`, `window.StudioDB`), and balloons scope. | Keep zero-build vanilla IIFE scripts; organize them cleanly into domain subdirectories under `luminosity/scripts/`. |
| **Keeping `sw.js` at Root `/` with `Service-Worker-Allowed: /`** | "Avoid moving the SW file." | Attaches the Studio PWA service worker to the public Luminav Films root site `/` and `/admin`, creating scope bleed and confusing PWA install boundaries. | Move `sw.js` to `luminosity/sw.js` with scope `/luminosity/` so PWA installability and push lifecycle are cleanly scoped to the Studio app. |
| **Renaming Database Tables, `localStorage` Keys, or `studio_kv` Keys** | "Make internal storage names match new folder names." | Breaks existing production user data in Supabase PostgreSQL and wipes/orphans active users' offline caches and staged invoices. | Keep all PostgreSQL tables, RPC names, and `localStorage`/`sessionStorage`/`studio_kv` keys 100% unchanged. |

## Feature Dependencies

```
[Domain-Oriented Folder & File Restructuring (luminosity/)]
    ├──requires──> [Update HTML/CSS/JS/Image Relative & Root Paths]
    ├──requires──> [Update vercel.json Rewrites, Redirects & Headers]
    ├──requires──> [Update PWA Manifest (/luminosity/manifest.webmanifest) & SW (/luminosity/sw.js)]
    └──requires──> [Update Push Deep-Links (/luminosity/tracker?project=<id>) & Test Paths]

[Legacy URL Redirects (/tracker, /invoices → /luminosity/...)]
    └──requires──> [Subfolder App Routing (/luminosity/*)]

[Root Luminav Films "Coming Soon" Landing Page (/)]
    └──requires──> [Relocate Studio Login Portal from /index.html → /luminosity/index.html]

[Tech-Debt Fix 3: Warm-Tab sw.js No-Reload]
    └──enhances──> [Subfolder PWA & Push Deep-Linking (/luminosity/sw.js)]

[Tech-Debt Fix 2: Passive 401 Preserves Pending Project ID]
    └──enhances──> [Subfolder Push Deep-Linking (/luminosity/tracker?project=<id>)]

[Tech-Debt Fix 1: replace_invoice_kv Key Preservation]
    └──independent──> (SQL-only change in supabase-schema.sql; pairs with existing studio_kv keys)

[Remove builds/ Directory]
    └──independent──> (Cleanup; update .vercelignore)

[Comprehensive README.md Rewrite]
    └──requires──> [Finalized Folder Structure, Routes, Landing Page & Tech-Debt Fixes]
```

### Dependency Notes

- **Landing Page requires Portal Relocation:** Root `index.html` cannot be replaced with the Luminav Films "Coming Soon" page until the Studio Login Portal is relocated to `luminosity/index.html` and wired to `/luminosity/tracker`.
- **Legacy Redirects require Subfolder Routing:** `/tracker` → `/luminosity/tracker` and `/invoices` → `/luminosity/invoices` redirects in `vercel.json` must only activate alongside the `/luminosity/*` rewrites so redirects never 404.
- **Push Deep-Links & Tests depend on Restructured Paths:** `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`, `luminosity/sw.js`, `luminosity/scripts/core/push.js`, and `tests/push-*.test.cjs` all reference `/tracker`, `/sw.js`, `/assets/...`, and relative file paths — they must be updated in lockstep so `npm run test:push` stays green.
- **README.md comes last:** Documentation must reflect the exact final directory tree, route table, environment variables, and test commands after all structural changes settle.

## MVP Definition

### Launch With (v0.1.2 — Full Milestone Scope)

Every item below is required for a clean, cohesive v0.1.2 release:

- [ ] **Subfolder relocation & domain restructuring** — Move Luminosity frontend into `luminosity/` with clean domain folders (`styles/`, `scripts/{core,tracker,invoices,vendor}/`, `images/`), keeping `/admin` and `api/` at root.
- [ ] **Vercel routing, legacy redirects & headers** — `/luminosity`, `/luminosity/tracker`, `/luminosity/invoices`, `/admin`, `/special/*` rewrites; `/tracker` & `/invoices` (plus `.html`) redirects preserving `?project=<id>`; updated headers for `/luminosity/sw.js` and `/luminosity/manifest.webmanifest`.
- [ ] **PWA & Push subfolder alignment** — `/luminosity/manifest.webmanifest`, `/luminosity/sw.js` (scope `/luminosity/`), updated push deep-links (`/luminosity/tracker?project=<id>`), icon paths, and legacy root `/sw.js` cleanup.
- [ ] **Root Luminav Films "Coming Soon" landing page** — Brand-aligned static `index.html` at `/` with subtle `/luminosity` Studio Portal link.
- [ ] **3 v0.1.1 Push/KV Tech-Debt Fixes** — `replace_invoice_kv` preserves `push:prefs` & `reminders:prefs`; passive `401` preserves `luminosity:pending_project_id`; warm-tab `sw.js` `notificationclick` avoids unnecessary `navigate()` reload.
- [ ] **Repository cleanup & `README.md` rewrite** — Remove `builds/`, update `.vercelignore`, update & expand `tests/push-*.test.cjs`, and rewrite `README.md` to document the full v0.1.2 system.

### Add After Validation (v0.1.x / Post-v0.1.2)

- [ ] **Full Luminav Films marketing/portfolio site at `/`** — Trigger: when brand showreel, portfolio projects, and contact copy are ready to replace the "Coming Soon" teaser.
- [ ] **Automated browser E2E smoke suite (Playwright)** — Trigger: if multi-page navigation/redirect regressions become frequent across future milestones.

### Future Consideration (v2+)

- [ ] **Custom subdomain (`studio.luminavfilms.com`)** — Only if Luminav Films later prefers subdomain isolation over `/luminosity` path hosting (would require separate cookie/origin/push subscription migration).

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Subfolder relocation (`luminosity/`) & domain folder structure | HIGH | MEDIUM | P1 |
| `vercel.json` rewrites, legacy `/tracker` & `/invoices` redirects, headers | HIGH | LOW | P1 |
| Subfolder PWA manifest, `sw.js` scope & push deep-links | HIGH | MEDIUM | P1 |
| 3 v0.1.1 Push/KV tech-debt fixes (`replace_invoice_kv`, `401` pending ID, warm `sw.js`) | HIGH | LOW | P1 |
| Root Luminav Films "Coming Soon" landing page (`/`) | HIGH | LOW | P1 |
| Remove `builds/` & rewrite `README.md` | MEDIUM | LOW | P1 |
| Legacy root `/sw.js` unregistration helper | MEDIUM | LOW | P2 |
| New unit tests for the 3 tech-debt fixes | HIGH | LOW | P1 |

**Priority key:**
- P1: Must have for v0.1.2 launch
- P2: Should have, include if clean and low-risk
- P3: Nice to have, future consideration

## Competitor / Pattern Analysis

| Aspect | Typical Static Subfolder Migration | Best-Practice Vercel + Subfolder PWA | Our Approach (Luminosity v0.1.2) |
|--------|------------------------------------|--------------------------------------|----------------------------------|
| **Root vs App Separation** | Redirects `/` to `/app` or mixes assets in root `assets/` | Public marketing/placeholder at `/`, self-contained app assets under `/app/` | Public Luminav Films "Coming Soon" at `/` with subtle `/luminosity` link; all studio frontend assets inside `luminosity/`; `/admin` & `/api/*` remain at root |
| **Legacy URL Handling** | Drops old routes (404) or drops query params on redirect | Permanent redirects preserving query strings | Vercel `redirects` for `/tracker(.html)` & `/invoices(.html)` → `/luminosity/...` automatically preserving `?project=<id>` |
| **Subfolder PWA & Push** | Leaves `sw.js` at `/` (scope bleed) or forgets `manifest.scope` | Co-locates `sw.js` & `manifest.webmanifest` in `/app/` with matching `scope: "/app/"` | Co-locate `luminosity/sw.js` & `luminosity/manifest.webmanifest` with `scope: "/luminosity/"`, `start_url: "/luminosity/tracker"`, plus legacy root `/sw.js` cleanup |
| **Warm-Tab Push Click** | Calls `client.navigate()` unconditionally, reloading SPA/app state | Focus + `postMessage` on warm tab; `openWindow` only on cold start | Focus + `postMessage` with zero `navigate()` reload when warm Tracker tab receives the message |

## Sources

- Existing codebase inspection: `PROJECT.md`, `vercel.json`, `index.html`, `tracker.html`, `invoices.html`, `admin.html`, `sw.js`, `manifest.webmanifest`, `supabase-schema.sql`, `assets/js/auth.js`, `assets/js/push.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`, `README.md` (HIGH confidence — direct source verification)
- Vercel `vercel.json` redirects documentation — confirmed incoming query string parameters are automatically preserved on redirects (HIGH confidence)
- MDN / web.dev PWA subfolder `manifest` (`scope`, `start_url`, `id`) and Service Worker scope alignment guidelines (HIGH confidence)

---
*Feature research for: Luminosity v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish*
*Researched: 2026-12-24*
