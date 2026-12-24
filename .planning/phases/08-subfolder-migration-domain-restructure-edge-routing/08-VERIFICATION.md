---
phase: 08-subfolder-migration-domain-restructure-edge-routing
verified: 2026-12-24T07:25:00Z
status: passed
score: 12/12 must-haves verified
behavior_unverified: 0
overrides_applied: 0
---

# Phase 08: Subfolder Migration, Domain Restructure & Edge Routing Verification Report

**Phase Goal:** Luminosity runs seamlessly under `/luminosity` with a clean domain-organized folder structure, root `/admin` and `/api/*` preserved, legacy URLs redirected, PWA/push paths aligned, `builds/` removed, and all automated tests passing against the new layout.
**Verified:** 2026-12-24T07:25:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Luminosity Portal, Tracker, Invoice Studio, styles, images, and domain-organized scripts live under `luminosity/` with redundant file prefixes removed (`D-03`, `D-04`, `MIGR-01`) | ✓ VERIFIED | All 43 required files verified present on disk (`luminosity/{index,tracker,invoices}.html`, `luminosity/styles/{tracker,invoices}.css`, `luminosity/images/**`, `luminosity/scripts/{core,push,tracker,invoices,vendor}/**`); zero leftover root `tracker.html`, `invoices.html`, `sw.js`, `manifest.webmanifest`, `supabase-schema.sql`, `assets/`, or `builds/`. |
| 2 | Every asset, stylesheet, script, image, and navigation reference across `luminosity/*`, `index.html`, and `admin.html` uses root-absolute `/luminosity/...` paths with zero bare relative paths and zero storage key renames (`MIGR-02`) | ✓ VERIFIED | Static scan of 56 files confirmed 0 stale `assets/` or `supabase-schema.sql` references, 0 non-root-absolute non-CDN `src`/`href` links across all 5 HTML files, and all 8 persistent storage keys (`luminosity:auth_session`, `luminosity:pending_project_id`, `luminosity:push_owner_user_id`, `luminosity:push_registered_endpoint`, `projects-data`, `invoiceApp:`, `reminders:prefs`, `push:prefs`) intact. |
| 3 | All studio unauthenticated and logout redirects in `auth.js`, `tracker/app.js`, and `invoices/app.js` target `/luminosity/login` via `PORTAL_URL` (`D-01`) | ✓ VERIFIED | `luminosity/scripts/core/auth.js` defines `const PORTAL_URL = '/luminosity/login';`; `tests/push/client.test.cjs` and `tests/push/deeplink.test.cjs` verify `/luminosity/login` and `/luminosity/login?project=<id>` redirects in Node VM (103/103 passing). |
| 4 | Root `index.html` renders a minimal obsidian/gold Luminav Films Coming Soon placeholder linking discreetly to `/luminosity` with zero Luminosity JS, CSS, or manifest includes and no `/admin` link (`D-05`) | ✓ VERIFIED | `index.html` verified clean (`d05_rootIndexClean: true`) and enforced by automated test in `tests/push/client.test.cjs`. |
| 5 | Root `admin.html` stays self-contained at `/admin` with its logo referencing `/luminosity/images/logo-dark.png` and portal links targeting `/luminosity` (`D-07`) | ✓ VERIFIED | `admin.html` verified at root with 2 occurrences of `src="/luminosity/images/logo-dark.png"` and 2 occurrences of `href="/luminosity"`, enforced by `tests/push/pipeline.test.cjs`. |
| 6 | `supabase-schema.sql` is relocated to `database/schema.sql`, obsolete `builds/` is deleted, `backups/` remains at root, and `.vercelignore` excludes `database`, `.agents`, and `graphify-out` while removing `builds` and `supabase-schema.sql` (`D-03`, `D-06`, `DOCS-01`) | ✓ VERIFIED | `database/schema.sql` and `backups/` exist; `builds/` and root `supabase-schema.sql` are deleted; `.vercelignore` contains `database`, `.agents`, `graphify-out`, `backups`, `tests` and omits `builds` and `supabase-schema.sql`. |
| 7 | `vercel.json` routes `/` → `/index.html`, `/admin` → `/admin.html`, `/luminosity`, `/luminosity/`, and `/luminosity/login` → `/luminosity/index.html`, `/luminosity/tracker` → `/luminosity/tracker.html`, `/luminosity/invoices` → `/luminosity/invoices.html`, and preserves `/special/*`, `/api/*`, and the daily cron (`D-01`, `D-04`, `MIGR-03`) | ✓ VERIFIED | Parsed `vercel.json` directly: all 9 rewrites match contract verbatim, zero stale `/tracker` or `/invoices` rewrites remain, and `/api/push/dispatch` cron is preserved. |
| 8 | `vercel.json` redirects legacy `/tracker`, `/tracker.html`, `/invoices`, and `/invoices.html` with `permanent: true` (`308`) to `/luminosity/tracker` and `/luminosity/invoices` without static query strings so `?project=<id>` is preserved (`D-02`, `MIGR-03`) | ✓ VERIFIED | Parsed `vercel.json` directly: all 4 legacy redirects plus `/special` → `/special/` have `permanent: true` and clean destinations, enforced by `tests/push/pipeline.test.cjs`. |
| 9 | `luminosity/manifest.webmanifest` uses `id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`, and `/luminosity/images/icons/*`, while `vercel.json` sets `Service-Worker-Allowed: /luminosity/` and `Cache-Control: no-cache, no-store, must-revalidate` on `/luminosity/sw.js` and `Content-Type: application/manifest+json; charset=utf-8` on `/luminosity/manifest.webmanifest` (`MIGR-04`) | ✓ VERIFIED | Parsed `luminosity/manifest.webmanifest` and `vercel.json` headers directly; verified by `tests/push/sw.test.cjs` and `tests/push/pipeline.test.cjs`. |
| 10 | All four Web Push payload and navigation layers (`luminosity/sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`) resolve URLs to `/luminosity/tracker` or `/luminosity/tracker?project=<id>` and icons to `/luminosity/images/icons/*` with SSRF and open-redirect hardening intact (`MIGR-05`) | ✓ VERIFIED | Verified via direct module inspection and automated suites `tests/push/sw.test.cjs`, `tests/push/pipeline.test.cjs`, `tests/push/dispatch.test.cjs`, and `tests/push/test-endpoint.test.cjs` (103/103 passing). |
| 11 | `luminosity/scripts/push/client.js` registers `SW_URL = '/luminosity/sw.js'` with `SW_SCOPE = '/luminosity/'` without altering shared-device isolation storage keys (`MIGR-04`) | ✓ VERIFIED | `SW_URL = '/luminosity/sw.js'` and `SW_SCOPE = '/luminosity/'` confirmed in `luminosity/scripts/push/client.js` and tested in `tests/push/client.test.cjs`. |
| 12 | All 9 automated Node test suites live under `tests/push/*.test.cjs` backed by `tests/_paths.cjs`, and `package.json` (`v0.1.2`) runs `npm test` and `npm run test:push` with 100% pass rate (`D-03`, `MIGR-06`) | ✓ VERIFIED | All 9 suites exist in `tests/push/`, zero old `tests/push-*.test.cjs` remain, `package.json` is `0.1.2` with `node --test tests/push/*.test.cjs`, and both `npm test` and `npm run test:push` exited 0 with `103/103` tests passing. |

**Score:** 12/12 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `luminosity/index.html` | Relocated Studio Login Portal (`D-04`) | ✓ VERIFIED | Exists, root-absolute `/luminosity/...` paths, forwards to `/luminosity/tracker` |
| `luminosity/tracker.html` | Relocated Project Tracker | ✓ VERIFIED | Exists, root-absolute `/luminosity/...` paths, exact IIFE script order preserved |
| `luminosity/invoices.html` | Relocated Invoice Studio | ✓ VERIFIED | Exists, root-absolute `/luminosity/...` paths, `/luminosity/tracker` links |
| `luminosity/scripts/core/auth.js` | Canonical `PORTAL_URL = '/luminosity/login'` (`D-01`) | ✓ VERIFIED | Exists, `PORTAL_URL = '/luminosity/login'`, storage keys intact, VM-tested |
| `luminosity/manifest.webmanifest` | Subfolder-scoped PWA manifest (`MIGR-04`) | ✓ VERIFIED | Exists, `id`/`start_url` `/luminosity/tracker`, `scope` `/luminosity/`, icons verified |
| `luminosity/sw.js` | Push-only SW under `/luminosity/` (`MIGR-04`, `MIGR-05`) | ✓ VERIFIED | Exists, `DEFAULT_URL = '/luminosity/tracker'`, anchored `/luminosity/images/icons/` regex |
| `luminosity/scripts/push/client.js` | Push client scoped to `/luminosity/` (`MIGR-04`) | ✓ VERIFIED | Exists, `SW_URL = '/luminosity/sw.js'`, `SW_SCOPE = '/luminosity/'` |
| `index.html` | Interim standalone Luminav Films placeholder (`D-05`) | ✓ VERIFIED | Exists, obsidian/gold placeholder linking to `/luminosity`, zero Luminosity JS/manifest/admin |
| `admin.html` | Root Admin Console (`D-07`) | ✓ VERIFIED | Exists at root, 2x `/luminosity/images/logo-dark.png`, 2x `/luminosity` links |
| `database/schema.sql` | Relocated PostgreSQL schema (`D-03`) | ✓ VERIFIED | Exists, zero `supabase-schema.sql` references |
| `vercel.json` | Edge rewrites, `308` redirects, headers, cron (`MIGR-03`, `D-02`) | ✓ VERIFIED | Valid JSON, all rewrites/redirects/headers/cron verified |
| `.vercelignore` | Lean deployment ignore list (`D-06`, `DOCS-01`) | ✓ VERIFIED | Excludes `database`, `.agents`, `graphify-out`, `backups`, `tests`; omits `builds` |
| `package.json` | v0.1.2 with `test` & `test:push` (`MIGR-06`) | ✓ VERIFIED | `version: "0.1.2"`, `node --test tests/push/*.test.cjs` |
| `tests/_paths.cjs` + `tests/push/*.test.cjs` | Shared path registry + 9 test suites (`D-03`, `MIGR-06`) | ✓ VERIFIED | All 10 files exist, 103/103 passing |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `vercel.json` | `luminosity/index.html` | `/luminosity`, `/luminosity/`, `/luminosity/login` rewrites | ✓ WIRED | Verified in `vercel.json` and `tests/push/pipeline.test.cjs` |
| `vercel.json` | `luminosity/sw.js` | `Service-Worker-Allowed: /luminosity/` + `no-store` header | ✓ WIRED | Verified in `vercel.json` and `tests/push/pipeline.test.cjs` |
| `luminosity/scripts/push/client.js` | `luminosity/sw.js` | `navigator.serviceWorker.register('/luminosity/sw.js', { scope: '/luminosity/' })` | ✓ WIRED | Verified in `tests/push/client.test.cjs` |
| `api/_lib/push-dispatch.js` | `api/_lib/push.js` | `buildAlertPayload()` -> `buildNotificationPayload()` with `/luminosity/tracker?project=<id>` | ✓ WIRED | Verified in `tests/push/dispatch.test.cjs` |
| `package.json` | `tests/push/*.test.cjs` | `npm test` / `npm run test:push` | ✓ WIRED | Executed directly; 103/103 passing |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full automated test suite (`npm test`) | `npm test` | `103` tests, `103` pass, `0` fail, `0` skipped | ✓ PASS |
| Push test script (`npm run test:push`) | `npm run test:push` | `103` tests, `103` pass, `0` fail, `0` skipped | ✓ PASS |
| Independent static & structural audit | Node audit across 56 source files | `ALL_CHECKS_PASSED` (43 required files, 0 leftover roots, 0 stale refs, 0 debt markers) | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| `MIGR-01` | 08-01 | Relocate Luminosity under `luminosity/`, keep `admin.html` & `api/` at root, move `database/schema.sql` | ✓ SATISFIED | All 43 required files verified; 0 leftover root files |
| `MIGR-02` | 08-01 | Root-absolute `/luminosity/...` paths; zero storage key renames | ✓ SATISFIED | 56-file static scan: 0 non-root-abs HTML links, 0 stale refs, 8/8 storage keys intact |
| `MIGR-03` | 08-02 | `vercel.json` rewrites & `308` legacy redirects preserving query strings | ✓ SATISFIED | `vercel.json` parsed & verified in `tests/push/pipeline.test.cjs` |
| `MIGR-04` | 08-02 | `/luminosity/` PWA manifest, SW headers, and `/luminosity/login` auth scope | ✓ SATISFIED | `luminosity/manifest.webmanifest`, `vercel.json`, `auth.js`, and `push/client.js` verified |
| `MIGR-05` | 08-02 | 4-layer Web Push URL & icon alignment with SSRF/open-redirect hardening | ✓ SATISFIED | `luminosity/sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js` verified |
| `MIGR-06` | 08-03 | `tests/push/*.test.cjs` + `package.json` scripts passing 100% | ✓ SATISFIED | `npm test` and `npm run test:push`: 103/103 passing |
| `DOCS-01` | 08-01 | Delete obsolete `builds/` directory and update `.vercelignore` | ✓ SATISFIED | `builds/` absent; `.vercelignore` updated |

### Anti-Patterns Found

None. Zero `TBD`, `FIXME`, or `XXX` debt markers found across all 56 scanned source files.

### Pre-Merge Operational Note (D-02 — Live Vercel Preview)

All Phase 8 code, configuration, routing, security, and automated test invariants are 100% verified locally. Per locked decision **D-02** (costly reversibility of `308` permanent redirects), run `curl -I` against a Vercel Preview deployment URL before merging to production to confirm live edge responses:

- `curl -I "<PREVIEW_URL>/tracker?project=prj_1"` → `308`, `Location: /luminosity/tracker?project=prj_1`
- `curl -I "<PREVIEW_URL>/tracker.html"` → `308`, `Location: /luminosity/tracker`
- `curl -I "<PREVIEW_URL>/invoices"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/invoices.html"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/luminosity/sw.js"` → `200`, `Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`
- `curl -I "<PREVIEW_URL>/luminosity/manifest.webmanifest"` → `200`, `Content-Type: application/manifest+json; charset=utf-8`

### Gaps Summary

No gaps found. All 7 requirements (`MIGR-01`–`MIGR-06`, `DOCS-01`), all 7 locked decisions (`D-01`–`D-07`), and all 4 Roadmap Success Criteria are verified.

---

_Verified: 2026-12-24T07:25:00Z_
_Verifier: the agent (gsd-verifier)_
