---
phase: 08-subfolder-migration-domain-restructure-edge-routing
plan: 02
status: complete
subsystem: edge-routing-and-push
one_liner: "Configured vercel.json /luminosity/* rewrites, 308 legacy redirects, and SW/manifest scope headers; relocated luminosity/manifest.webmanifest and luminosity/sw.js; scoped push/client.js to /luminosity/; and aligned all 4 Web Push payload layers to /luminosity/tracker and /luminosity/images/icons/*."
tags:
  - vercel-routing
  - permanent-redirects
  - pwa-manifest
  - service-worker-scope
  - web-push
requirements_completed:
  - MIGR-03
  - MIGR-04
  - MIGR-05
dependency_graph:
  requires:
    - "08-01 (luminosity/ subfolder tree and /luminosity/images/icons/* assets)"
  provides:
    - "vercel.json cleanUrls routing for /, /admin, /luminosity, /luminosity/, /luminosity/login, /luminosity/tracker, /luminosity/invoices, /special/*"
    - "308 permanent legacy redirects (/tracker, /tracker.html, /invoices, /invoices.html -> /luminosity/*) preserving query strings"
    - "Subfolder-scoped luminosity/manifest.webmanifest and luminosity/sw.js with Service-Worker-Allowed: /luminosity/ header"
    - "Four-layer Web Push alignment (luminosity/sw.js, api/_lib/push.js, api/_lib/push-dispatch.js, api/push/test.js) and push/client.js SW scope"
  affects:
    - "08-03 (tests/push/*.test.cjs assertions updated for /luminosity/ paths)"
    - "Phase 9 (warm-tab sw.js no-reload and legacy root /sw.js unregistration)"
tech_stack:
  added: []
  patterns:
    - "Vercel 308 permanent redirects with no static query string so ?project=<id> is preserved automatically"
    - "Subfolder-scoped PWA manifest and Service-Worker-Allowed: /luminosity/ header confining SW control strictly to /luminosity/"
    - "Four-layer Web Push URL and icon alignment preserving WHATWG relative-URL sanitization, anchored icon allowlist regex, and SSRF endpoint validation"
files_modified:
  - vercel.json
  - luminosity/manifest.webmanifest
  - luminosity/sw.js
  - luminosity/scripts/push/client.js
  - api/_lib/push.js
  - api/_lib/push-dispatch.js
  - api/push/test.js
  - api/push/preferences.js
key_decisions:
  - "Configured 308 permanent redirects for /tracker, /tracker.html, /invoices, and /invoices.html with clean /luminosity/* destinations and no query strings so ?project=<id> deep-links survive automatically (D-02)."
  - "Scoped Service-Worker-Allowed and manifest scope strictly to /luminosity/ so / and /admin remain uncontrolled."
  - "Updated all four Web Push payload/navigation layers atomically while keeping all v0.1.1 SSRF, open-redirect, icon allowlist, and shared-device isolation storage keys intact."
commits: 2
plan_head_before: 9ace5e3f4af783b24f97c0774bb8547ecc8d678b
plan_head_after: 31dd1519786f3a20a81b4318bd12212003ce7eb9
commit_shas:
  - 788d147
  - 31dd151
deviations: "None - plan executed exactly as written."
verification:
  status: passed
  checks:
    - "Task 1 edge & PWA check: EDGE_PWA_OK (root manifest.webmanifest removed, luminosity/manifest.webmanifest scoped to /luminosity/ with existing icon assets, vercel.json redirects/rewrites/headers/crons verified)"
    - "Task 2 SW & 4-layer Web Push check: PUSH_4LAYER_OK (root sw.js removed, luminosity/sw.js defaults/regex/client matcher updated, push/client.js SW_URL/SW_SCOPE updated with storage keys preserved, api/_lib/push.js, api/_lib/push-dispatch.js, api/push/test.js, and api/push/preferences.js aligned with SSRF and open-redirect protections intact)"
metrics:
  duration: 2m
  completed_date: "2026-12-24"
actuals:
  tokens: 2796
  tasks: 2
  commits: 2
---

# Phase 08 Plan 02: Edge Routing, PWA Scope & 4-Layer Web Push Alignment Summary

## One-Liner

Configured `vercel.json` `/luminosity/*` rewrites, 308 permanent legacy redirects, and `/luminosity/sw.js` & `/luminosity/manifest.webmanifest` headers; relocated `luminosity/manifest.webmanifest` and `luminosity/sw.js`; scoped `luminosity/scripts/push/client.js` to `/luminosity/`; and aligned all four Web Push payload layers to `/luminosity/tracker` and `/luminosity/images/icons/*`.

## Tasks Completed

| Task | Name | Commit | Key Artifacts |
|------|------|--------|---------------|
| 1 | Update `vercel.json` edge routing, 308 legacy redirects, and SW/manifest headers, and move `luminosity/manifest.webmanifest` | `788d147` | `vercel.json`, `luminosity/manifest.webmanifest` (removed root `manifest.webmanifest`) |
| 2 | Relocate `luminosity/sw.js`, align `push/client.js` SW scope, and update all 4 Web Push payload layers | `31dd151` | `luminosity/sw.js` (removed root `sw.js`), `luminosity/scripts/push/client.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`, `api/push/preferences.js` |

## Verification Results

- **Task 1 (`EDGE_PWA_OK`):** Verified root `manifest.webmanifest` no longer exists, `luminosity/manifest.webmanifest` parses cleanly with `id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`, and all 3 icon paths resolving to existing files under `luminosity/images/icons/`; verified `vercel.json` has `cleanUrls: true`, no `installCommand`, all 5 `permanent: true` redirects (`/special`, `/tracker`, `/tracker.html`, `/invoices`, `/invoices.html`), all required rewrites (`/`, `/admin`, `/luminosity`, `/luminosity/`, `/luminosity/login`, `/luminosity/tracker`, `/luminosity/invoices`, `/special/`, `/special/:path*`), no stale `/tracker` or `/invoices` rewrites, `/luminosity/sw.js` headers (`Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`), `/luminosity/manifest.webmanifest` `Content-Type` header, intact global CSP/security headers, and intact `/api/push/dispatch` cron.
- **Task 2 (`PUSH_4LAYER_OK`):** Verified root `sw.js` no longer exists; `luminosity/sw.js` sets `/luminosity/tracker` defaults, `/luminosity/images/icons/` anchored icon allowlist regex, and `/luminosity/tracker` + `/luminosity/tracker.html` window client matching; `luminosity/scripts/push/client.js` sets `SW_URL = '/luminosity/sw.js'` and `SW_SCOPE = '/luminosity/'` while keeping `luminosity:push_owner_user_id` and `luminosity:push_registered_endpoint` untouched; `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js` emit `/luminosity/tracker`, `/luminosity/tracker?project=<id>`, `/luminosity/images/icons/*`, and `database/schema.sql` error text while still blocking external/protocol-relative URLs and `127.0.0.1` SSRF endpoints; `api/push/preferences.js` comment updated to `luminosity/scripts/tracker/state.js`.

## Pre-Merge Vercel Preview Verification Checklist (D-02)

Before merging to production (308 permanent redirects are aggressively cached by browsers), run `curl -I` against the Vercel Preview deployment URL:
- `curl -I "<PREVIEW_URL>/tracker?project=prj_1"` → `308`, `Location: /luminosity/tracker?project=prj_1`
- `curl -I "<PREVIEW_URL>/tracker.html"` → `308`, `Location: /luminosity/tracker`
- `curl -I "<PREVIEW_URL>/invoices"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/invoices.html"` → `308`, `Location: /luminosity/invoices`
- `curl -I "<PREVIEW_URL>/luminosity/sw.js"` → `200`, `Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`
- `curl -I "<PREVIEW_URL>/luminosity/manifest.webmanifest"` → `200`, `Content-Type: application/manifest+json; charset=utf-8`

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- All created/relocated/modified files verified present on disk (`vercel.json`, `luminosity/manifest.webmanifest`, `luminosity/sw.js`, `luminosity/scripts/push/client.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`, `api/push/preferences.js`).
- Root `manifest.webmanifest` and `sw.js` confirmed removed.
- Both task commits (`788d147`, `31dd151`) verified as ancestors of `HEAD`.
- Both automated verification gates passed (`EDGE_PWA_OK`, `PUSH_4LAYER_OK`).
