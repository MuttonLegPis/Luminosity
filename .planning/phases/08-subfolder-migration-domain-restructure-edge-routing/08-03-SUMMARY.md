---
phase: 08-subfolder-migration-domain-restructure-edge-routing
plan: 03
status: complete
subsystem: automated-test-suite-and-audit
one_liner: "Created shared tests/_paths.cjs path registry, bumped package.json to 0.1.2 with npm test and npm run test:push targeting tests/push/*.test.cjs, migrated all 9 Node test suites to tests/push/ with /luminosity/ and D-01–D-07 assertions (103/103 passing), and passed a 56-file static zero-stale-path and storage-key preservation audit."
tags:
  - test-suite-migration
  - path-registry
  - regression-gate
  - static-audit
  - vercel-routing-tests
requirements_completed:
  - MIGR-06
dependency_graph:
  requires:
    - "08-01 (luminosity/ subfolder tree, root index.html, admin.html, database/schema.sql, builds/ deletion)"
    - "08-02 (vercel.json routing/308 redirects/headers, luminosity/manifest.webmanifest, luminosity/sw.js, 4-layer Web Push alignment)"
  provides:
    - "Shared canonical path registry at tests/_paths.cjs"
    - "All 9 automated Node test suites under tests/push/*.test.cjs passing 100% (103/103)"
    - "package.json v0.1.2 exposing npm test and npm run test:push"
    - "Zero-stale-path, root-absolute HTML link, and storage-key preservation static audit"
  affects:
    - "Phase 9 (Push & KV tech-debt fixes build on green tests/push/*.test.cjs regression gate)"
    - "Phase 10 (Root landing page & README.md rewrite)"
tech_stack:
  added: []
  patterns:
    - "Centralized tests/_paths.cjs registry resolving restructured luminosity/, database/, api/, and root files"
    - "Automated Node regression tests covering D-01 (/luminosity/login), D-02 (308 redirects), D-04 (portal rewrites), D-05 (root index.html isolation), D-06 (builds/ & .vercelignore), and D-07 (admin.html links)"
files_modified:
  - package.json
  - tests/_paths.cjs
  - tests/push/client.test.cjs
  - tests/push/deeplink.test.cjs
  - tests/push/dispatch.test.cjs
  - tests/push/pipeline.test.cjs
  - tests/push/preferences.test.cjs
  - tests/push/sw.test.cjs
  - tests/push/test-endpoint.test.cjs
  - tests/push/tray-prefs.test.cjs
  - tests/push/tray.test.cjs
key_decisions:
  - "Introduced shared tests/_paths.cjs helper so all 9 test suites resolve canonical luminosity/, database/, and root paths without fragile relative path literals."
  - "Added explicit automated contract tests for root index.html isolation (D-05), vercel.json 308 redirects/rewrites/SW headers (D-01, D-02, D-04), builds/ removal & .vercelignore alignment (D-06), and admin.html /luminosity references (D-07)."
  - "Preserved existing warm-tab sw.js navigate assertion in tests/push/sw.test.cjs pending Phase 9 DEBT-03."
commits: 2
plan_head_before: c534f53f1b088fc4380984666d13650ba003a0f2
plan_head_after: 19a614a7d585061df338c5cd6dcffea0da1bcf03
commit_shas:
  - c861f65
  - 19a614a
deviations: "None - plan executed exactly as written."
verification:
  status: passed
  checks:
    - "Task 1 (5 frontend/SW suites): 50/50 passing (0 fail, 0 skipped)"
    - "Task 2 (4 backend/pipeline suites): 53/53 passing (0 fail, 0 skipped)"
    - "Task 3 (npm test & npm run test:push): 103/103 passing (0 fail, 0 skipped)"
    - "Task 3 (Static migration audit): AUDIT_OK (56 files scanned — zero stale legacy assets/ or supabase-schema.sql references, zero bare relative HTML links, zero leftover root files/directories, 100% persistent storage keys intact)"
metrics:
  duration: 4m
  completed_date: "2026-12-24"
actuals:
  tokens: 13537
  tasks: 3
  commits: 2
---

# Phase 08 Plan 03: Test Suite Restructure & Migration Audit Summary

## One-Liner

Created shared `tests/_paths.cjs` path registry, bumped `package.json` to `0.1.2` with `npm test` and `npm run test:push` executing `node --test tests/push/*.test.cjs`, migrated all 9 automated Node test suites into `tests/push/` with `/luminosity/` and D-01–D-07 assertions (103/103 passing), and passed a 56-file static zero-stale-path and storage-key preservation audit.

## Tasks Completed

| Task | Name | Commit | Key Artifacts |
|------|------|--------|---------------|
| 1 | Create `tests/_paths.cjs`, update `package.json`, and migrate the 5 client/deeplink/SW/tray test suites into `tests/push/` | `c861f65` | `package.json`, `tests/_paths.cjs`, `tests/push/client.test.cjs`, `tests/push/deeplink.test.cjs`, `tests/push/sw.test.cjs`, `tests/push/tray.test.cjs`, `tests/push/tray-prefs.test.cjs` |
| 2 | Migrate the 4 server/API/pipeline/preferences test suites into `tests/push/` and enforce routing and cleanup contracts | `19a614a` | `tests/push/dispatch.test.cjs`, `tests/push/pipeline.test.cjs`, `tests/push/preferences.test.cjs`, `tests/push/test-endpoint.test.cjs` |
| 3 | Run full `npm test` / `npm run test:push` suite and execute zero-stale-path & storage-key preservation audit | *(verification-only — no code edits required)* | 103/103 tests passing + `AUDIT_OK (56 files scanned)` |

## Verification Results

- **`npm test`:** `103` tests, `103` passed, `0` failed, `0` skipped (`node --test tests/push/*.test.cjs`).
- **`npm run test:push`:** `103` tests, `103` passed, `0` failed, `0` skipped.
- **Static Migration Audit (`AUDIT_OK`, 56 files scanned):**
  - Zero leftover root entries (`tracker.html`, `invoices.html`, `sw.js`, `manifest.webmanifest`, `supabase-schema.sql`, `assets/`, `builds/`).
  - Zero leftover top-level `tests/push-*.test.cjs` files.
  - Zero stale `assets/` or `supabase-schema.sql` references across `index.html`, `admin.html`, `vercel.json`, `.vercelignore`, `luminosity/**`, `api/**`, `database/schema.sql`, and `tests/**`.
  - Zero non-root-absolute non-CDN `src`/`href` attributes across `index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, and `luminosity/invoices.html`.
  - 100% persistent storage keys preserved intact (`luminosity:auth_session`, `luminosity:pending_project_id`, `luminosity:push_owner_user_id`, `luminosity:push_registered_endpoint`, `projects-data`, `invoiceApp:`, `reminders:prefs`, `push:prefs`).

## Pre-Merge Vercel Preview Verification Checklist (D-02)

Because `308` permanent redirects are aggressively cached by browsers, verify these headers against a Vercel Preview deployment URL before merging to production:

- `curl -I "<PREVIEW_URL>/tracker?project=prj_1"` → `308`, `Location: /luminosity/tracker?project=prj_1`
- `curl -I "<PREVIEW_URL>/tracker.html"` → `308`, `Location: /luminosity/tracker`
- `curl -I "<PREVIEW_URL>/invoices"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/invoices.html"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/luminosity/sw.js"` → `200`, `Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`
- `curl -I "<PREVIEW_URL>/luminosity/manifest.webmanifest"` → `200`, `Content-Type: application/manifest+json; charset=utf-8`
- Standalone PWA check: install `/luminosity/tracker` to Home Screen / Desktop PWA, sign out, and confirm `/luminosity/login` stays inside standalone PWA scope (`/luminosity/`) without opening an in-app browser toolbar.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- All 11 created/relocated/modified files verified present on disk (`package.json`, `tests/_paths.cjs`, and all 9 `tests/push/*.test.cjs` suites).
- Both task commits (`c861f65`, `19a614a`) verified as ancestors of `HEAD`.
- Full test suite (`103/103` pass) and static migration audit (`AUDIT_OK`, 56 files scanned) passed with exit code 0.
