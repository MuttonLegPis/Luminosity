---
phase: 13-security-hardening
plan: 02
subsystem: security
tags: [csp, security, vendor, supabase-js, html2pdf, inline-scripts, vercel]
status: complete
requirements: [SECR-04, SECR-05]
dependency_graph:
  requires: []
  provides:
    - Self-hosted @supabase/supabase-js@2.120.1 UMD bundle at luminosity/scripts/vendor/supabase.min.js
    - Externalized session guard scripts (luminosity/scripts/core/clear-session.js, luminosity/scripts/core/require-session.js)
    - Externalized portal client controller (luminosity/scripts/portal/app.js)
    - Strict script-src 'self' Content-Security-Policy in vercel.json
    - Permanent static CSP, inline-script, event-handler, CDN, and vendor SHA-384 regression tests
  affects:
    - luminosity/index.html
    - luminosity/tracker.html
    - luminosity/invoices.html
    - vercel.json
    - tests/_paths.cjs
    - tests/push/client.test.cjs
    - tests/push/deeplink.test.cjs
    - tests/site/script-order.test.cjs
tech-stack:
  added: []
  patterns:
    - Self-hosted vendor UMD bundles verified against pinned SHA-384 digest
    - Zero-build synchronous root-absolute IIFE <script src="/luminosity/scripts/..."> tags
    - Strict script-src 'self' CSP with style-src 'unsafe-inline' and worker-src blob: preserved
key-files:
  created:
    - luminosity/scripts/vendor/supabase.min.js
    - luminosity/scripts/core/clear-session.js
    - luminosity/scripts/core/require-session.js
    - luminosity/scripts/portal/app.js
  modified:
    - luminosity/index.html
    - luminosity/tracker.html
    - luminosity/invoices.html
    - vercel.json
    - tests/_paths.cjs
    - tests/push/client.test.cjs
    - tests/push/deeplink.test.cjs
    - tests/site/script-order.test.cjs
decisions:
  - "Downloaded @supabase/supabase-js@2.120.1 dist/umd/supabase.min.js directly and verified its SHA-384 digest (V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ) without running npm install."
  - "Removed the cdnjs.cloudflare.com html2pdf fallback block from luminosity/invoices.html while retaining the already-vendored /luminosity/scripts/vendor/html2pdf.bundle.min.js script."
  - "Preserved style-src 'self' 'unsafe-inline' https://fonts.googleapis.com and worker-src 'self' blob: in vercel.json while tightening script-src to strictly 'self'."
metrics:
  tasks_completed: 3
  tasks_total: 3
  completed: "2026-12-30"
commits: 3
plan_head_before: 4be5f6949772282604add80075efe474bcd41919
plan_head_after: c22ba7ee3148c07cf9dbec3ee89d64997502d058
actuals:
  tasks: 3
  commits: 3
coverage:
  - deliverable: "Self-hosted @supabase/supabase-js@2.120.1 UMD bundle at luminosity/scripts/vendor/supabase.min.js with pinned SHA-384 and CDN script tags/fallback removed"
    human_judgment: false
    verification:
      - command: "node -e \"const fs=require('node:fs'),c=require('node:crypto'); const h=c.createHash('sha384').update(fs.readFileSync('luminosity/scripts/vendor/supabase.min.js')).digest('base64'); if(h!=='V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ'){process.exit(1);} console.log('SHA384 OK');\""
        result: pass
      - command: "npm run test:site"
        result: pass
  - deliverable: "Externalized inline scripts (core/clear-session.js, core/require-session.js, portal/app.js) with zero inline <script> blocks across all five HTML pages and updated push/deep-link tests"
    human_judgment: false
    verification:
      - command: "npm run test:push && npm run test:site"
        result: pass
  - deliverable: "Strict script-src 'self' Content-Security-Policy in vercel.json and permanent CSP/inline/CDN/SHA-384 regression tests in tests/site/script-order.test.cjs"
    human_judgment: false
    verification:
      - command: "npm run test:site && npm test"
        result: pass
---

# Phase 13 Plan 02: Self-Hosted Vendor Scripts, Inline Script Externalization, and Strict CSP Summary

**Self-hosted `@supabase/supabase-js@2.120.1` with verified SHA-384 integrity, externalized all five remaining inline `<script>` blocks across Portal, Tracker, and Invoice Studio, removed all CDN script hosts, and tightened `vercel.json` CSP to `script-src 'self'`.**

## Accomplishments

- **Self-Hosted Vendor Bundle & CDN Removal (`luminosity/scripts/vendor/supabase.min.js`, `luminosity/tracker.html`, `luminosity/invoices.html`, `tests/_paths.cjs`):** Downloaded the exact `@supabase/supabase-js@2.120.1` UMD bundle (223,654 bytes), verified its SHA-384 digest matches `V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ`, replaced `cdn.jsdelivr.net` `<script>` tags in `tracker.html` and `invoices.html` with `/luminosity/scripts/vendor/supabase.min.js`, deleted the `cdnjs.cloudflare.com` `html2pdf` fallback block in `invoices.html` (keeping `/luminosity/scripts/vendor/html2pdf.bundle.min.js`), and exported `CLEAR_SESSION_JS`, `REQUIRE_SESSION_JS`, `PORTAL_APP_JS`, and `SUPABASE_VENDOR_JS` in `tests/_paths.cjs`.
- **Inline Script Externalization (`luminosity/scripts/core/clear-session.js`, `luminosity/scripts/core/require-session.js`, `luminosity/scripts/portal/app.js`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`):** Moved the portal head `clearSession()` guard, tracker/invoices head `requireSession()` guard (loaded synchronously strictly after `/luminosity/scripts/push/client.js`), and portal canvas/login/shutter/deep-link IIFE into standalone plain IIFE scripts. Updated `tests/push/client.test.cjs` and `tests/push/deeplink.test.cjs` to validate the externalized files and load order.
- **Strict CSP & Regression Tests (`vercel.json`, `tests/site/script-order.test.cjs`):** Tightened `vercel.json` `Content-Security-Policy` `script-src` to `'self'` (removing `'unsafe-inline'`, `https://cdn.jsdelivr.net`, and `https://cdnjs.cloudflare.com`) while preserving `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` and `worker-src 'self' blob:`. Added permanent static regression tests across all five HTML pages asserting zero inline `<script>` blocks, zero inline `on*=` event handlers, zero external/CDN script URLs, pinned SHA-384 for `supabase.min.js`, and exact `script-src 'self'` in `vercel.json`.

## Task Commits

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | Vendor `supabase-js` UMD bundle, remove CDN script tags and `html2pdf` fallback, and register paths | `6f32bf8` | `luminosity/scripts/vendor/supabase.min.js`, `luminosity/tracker.html`, `luminosity/invoices.html`, `tests/_paths.cjs` |
| 2 | Externalize all remaining inline scripts from Portal, Tracker, and Invoice Studio and update push/deep-link tests | `51ccf45` | `luminosity/scripts/core/clear-session.js`, `luminosity/scripts/core/require-session.js`, `luminosity/scripts/portal/app.js`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`, `tests/push/client.test.cjs`, `tests/push/deeplink.test.cjs` |
| 3 | Tighten `vercel.json` CSP to `script-src 'self'` and add permanent CSP/inline/CDN regression tests | `c22ba7e` | `vercel.json`, `tests/site/script-order.test.cjs` |

## Verification

- SHA-384 digest check on `luminosity/scripts/vendor/supabase.min.js` — **SHA384 OK** (`V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ`).
- `npm run test:site` — **27/27 passed** (0 failed).
- `npm run test:push` — **119/119 passed** (0 failed).
- `npm test` (full suite: `test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`) — **all suites passed** (0 failed).

## Deviations from Plan

None — plan executed exactly as written.

## Post-Deploy Manual Verification

After deploying to Vercel, open Portal (`/luminosity`), Tracker (`/luminosity/tracker`), Invoice Studio (`/luminosity/invoices`), and Admin (`/admin`) with browser DevTools Console and Network tabs open to verify zero CSP violations, confirm `supabase.min.js` and `html2pdf.bundle.min.js` load strictly from the app's own domain, and export an A4 PDF invoice to confirm PDF export works cleanly.

## Self-Check: PASSED

- Created files verified on disk: `luminosity/scripts/vendor/supabase.min.js`, `luminosity/scripts/core/clear-session.js`, `luminosity/scripts/core/require-session.js`, `luminosity/scripts/portal/app.js`.
- Commits verified in git history: `6f32bf8`, `51ccf45`, `c22ba7e`.
- Working tree contains only pre-existing unrelated user modifications (never staged).
