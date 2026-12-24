---
phase: 08-subfolder-migration-domain-restructure-edge-routing
plan: 01
status: complete
subsystem: frontend-structure
one_liner: "Relocated Luminosity Portal, Tracker, Invoice Studio, styles, images, and domain-organized scripts under luminosity/ with root-absolute /luminosity/... paths and canonical PORTAL_URL = '/luminosity/login', installed interim root index.html, updated admin.html, moved database/schema.sql, deleted builds/, and aligned .vercelignore."
tags:
  - subfolder-migration
  - domain-restructure
  - root-absolute-paths
  - portal-url
  - vercelignore
requirements_completed:
  - MIGR-01
  - MIGR-02
  - DOCS-01
dependency_graph:
  requires: []
  provides:
    - "luminosity/ subfolder frontend tree with domain-organized styles, images, and scripts"
    - "Canonical PORTAL_URL = '/luminosity/login' redirect target in luminosity/scripts/core/auth.js"
    - "Standalone interim Luminav Films Coming Soon placeholder at root index.html"
    - "Relocated database/schema.sql and aligned .vercelignore without builds/"
  affects:
    - "08-02 (vercel.json routing, manifest.webmanifest, sw.js, and 4-layer Web Push paths)"
    - "08-03 (tests/push/*.test.cjs path restructure)"
tech_stack:
  added: []
  patterns:
    - "Root-absolute /luminosity/... asset and clean-URL navigation paths to prevent cleanUrls relative-path collapse"
    - "Domain-oriented script layout under luminosity/scripts/{core,push,tracker,invoices,vendor}/"
files_modified:
  - index.html
  - admin.html
  - .vercelignore
  - luminosity/index.html
  - luminosity/tracker.html
  - luminosity/invoices.html
  - luminosity/styles/tracker.css
  - luminosity/styles/invoices.css
  - luminosity/images/logo-dark.png
  - luminosity/images/icons/apple-touch-icon-180.png
  - luminosity/images/icons/badge-72.png
  - luminosity/images/icons/icon-192.png
  - luminosity/images/icons/icon-512.png
  - luminosity/scripts/core/auth.js
  - luminosity/scripts/core/db.js
  - luminosity/scripts/core/audio.js
  - luminosity/scripts/push/client.js
  - luminosity/scripts/push/tray-state.js
  - luminosity/scripts/tracker/state.js
  - luminosity/scripts/tracker/render.js
  - luminosity/scripts/tracker/modals.js
  - luminosity/scripts/tracker/clients.js
  - luminosity/scripts/tracker/reminders.js
  - luminosity/scripts/tracker/io.js
  - luminosity/scripts/tracker/app.js
  - luminosity/scripts/invoices/app.js
  - luminosity/scripts/vendor/html2pdf.bundle.min.js
  - database/schema.sql
key_decisions:
  - "Defined module-level PORTAL_URL = '/luminosity/login' in luminosity/scripts/core/auth.js so all unauthenticated and logout redirects stay within PWA scope '/luminosity/'."
  - "Kept root index.html 100% standalone (zero Luminosity JS/CSS/manifest, zero inline on* handlers, zero /admin links) with a discreet Studio Portal link to /luminosity."
  - "Preserved all localStorage, sessionStorage, studio_kv, and PostgreSQL table/column names untouched."
commits: 3
plan_head_before: 9bc9f6afcb537832ef09fc9382eef893d0b5525e
plan_head_after: fae3958a647a12091aab796e25788d5a6cc52e3e
commit_shas:
  - cff742b
  - 55a4ff2
  - fae3958
deviations: "None - plan executed exactly as written."
verification:
  status: passed
  checks:
    - "Task 1 tracer VM & path check: TRACER_OK (relocated files, root-absolute /luminosity/... paths, root index.html isolation, auth.js requireSession redirects to /luminosity/login and /luminosity/login?project=prj_1)"
    - "Task 2 Invoice Studio check: INVOICES_OK (assets/ and root invoices.html removed, all luminosity/invoices.html & luminosity/scripts/invoices/app.js paths root-absolute, invoiceApp: keys intact)"
    - "Task 3 cleanup & root files check: CLEANUP_OK / ALL_08_01_CHECKS_OK (admin.html updated, database/schema.sql relocated with updated notices, builds/ deleted, backups/ preserved, .vercelignore aligned)"
metrics:
  duration: 4m
  completed_date: "2026-12-24"
actuals:
  tokens: 114096
  tasks: 3
  commits: 3
---

# Phase 08 Plan 01: Subfolder Migration & Domain Restructure Summary

## One-Liner

Relocated the entire Luminosity studio frontend (Portal, Tracker, Invoice Studio, styles, images, and domain-organized scripts) under `luminosity/` with root-absolute `/luminosity/...` paths and canonical `PORTAL_URL = '/luminosity/login'`, installed the standalone interim root `index.html`, updated root `admin.html`, moved `supabase-schema.sql` to `database/schema.sql`, deleted `builds/`, and aligned `.vercelignore`.

## Tasks Completed

| Task | Name | Commit | Key Artifacts |
|------|------|--------|---------------|
| 1 | Relocate Portal and Tracker vertical slice under `luminosity/`, wire `PORTAL_URL = '/luminosity/login'`, and add interim root `index.html` | `cff742b` | `index.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/styles/tracker.css`, `luminosity/images/**`, `luminosity/scripts/{core,push,tracker}/**` |
| 2 | Relocate Invoice Studio and vendor bundle under `luminosity/`, rewrite Invoice paths, and remove empty `assets/` | `55a4ff2` | `luminosity/invoices.html`, `luminosity/styles/invoices.css`, `luminosity/scripts/invoices/app.js`, `luminosity/scripts/vendor/html2pdf.bundle.min.js` (removed `assets/`) |
| 3 | Update root `admin.html`, relocate `database/schema.sql`, delete `builds/`, and update `.vercelignore` | `fae3958` | `admin.html`, `database/schema.sql`, `.vercelignore` (removed `builds/` and root `supabase-schema.sql`) |

## Verification Results

- **Task 1 (Tracer):** `TRACER_OK` — verified all 21 relocated/created files exist, all non-CDN `src`/`href` attributes in `luminosity/index.html` and `luminosity/tracker.html` are root-absolute `/luminosity/...` and resolve cleanly, root `index.html` is isolated from auth/manifest/admin, and Node VM execution of `luminosity/scripts/core/auth.js` confirms `requireSession()` redirects to `/luminosity/login?project=prj_1` (with `?project=`) and `/luminosity/login` (clean).
- **Task 2 (Invoice Studio):** `INVOICES_OK` — verified `assets/` and root `invoices.html` are gone, all `luminosity/invoices.html` asset/navigation links use `/luminosity/...`, and `luminosity/scripts/invoices/app.js` references `/luminosity/images/logo-dark.png`, `/luminosity/tracker`, `/luminosity/login`, and preserves `invoiceApp:` storage keys.
- **Task 3 (Root Files & Cleanup):** `ALL_08_01_CHECKS_OK` — verified `admin.html` has 2x `/luminosity/images/logo-dark.png` and 2x `/luminosity` portal links with zero legacy paths, `database/schema.sql` has updated `database/schema.sql` raise notices, `builds/` is deleted, `backups/` remains intact, and `.vercelignore` excludes `database`, `.agents`, `graphify-out`, `backups`, and `tests` while omitting `builds` and `supabase-schema.sql`.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None. (Root `index.html` is the intentional interim Luminav Films Coming Soon placeholder specified by D-05 and scheduled for full landing-page polish in Phase 10.)

## Self-Check: PASSED

- All created/relocated files verified present on disk.
- All 3 task commits (`cff742b`, `55a4ff2`, `fae3958`) verified as ancestors of `HEAD`.
- All 3 automated verification gates passed (`ALL_08_01_CHECKS_OK`).
