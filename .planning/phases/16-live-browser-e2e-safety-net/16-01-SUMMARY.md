---
phase: 16-live-browser-e2e-safety-net
plan: 01
subsystem: testing
tags: [playwright, e2e, csp, mocks, offline-harness]
requires: []
provides:
  - Pinned `@playwright/test@1.66.1` devDependency with `test:e2e` and `test:e2e:headed` scripts
  - CommonJS `playwright.config.cjs` with `desktop` (`1280x800`) and `mobile` (`390x844`) Chromium projects
  - Zero-dependency local HTTP server (`tests/e2e/server.cjs`) mirroring `vercel.json` redirects, rewrites, and exact CSP/SW/manifest headers
  - Stateful offline route and WebSocket mocks (`tests/e2e/mocks.cjs`) for `/api/*`, `e2e-mock.supabase.co`, and Google Fonts
  - Shared Playwright fixture (`tests/e2e/fixtures.cjs`) with automatic mocks and teardown assertions for `console.error`, `pageerror`, and `securitypolicyviolation`
affects: [16-02, 16-03]
tech-stack:
  added: ["@playwright/test@1.66.1"]
  patterns: [offline-route-mocking, vercel-json-single-source-csp, fixture-error-gate]
key-files:
  created:
    - playwright.config.cjs
    - tests/e2e/server.cjs
    - tests/e2e/mocks.cjs
    - tests/e2e/fixtures.cjs
  modified:
    - package.json
    - package-lock.json
    - .gitignore
    - .vercelignore
decisions:
  - "Exact pin `@playwright/test` to `1.66.1` (removed npm caret) to match cached `chromium-1260` with zero extra browser downloads."
  - "Used `https://e2e-mock.supabase.co` and `wss://e2e-mock.supabase.co` so mocked Supabase traffic satisfies `vercel.json` `connect-src 'self' https://*.supabase.co wss://*.supabase.co`."
  - "Used a `WeakMap` in `tests/e2e/fixtures.cjs` so `mockState` and `page` share a single mock installation per `BrowserContext`."
status: complete
coverage:
  - deliverable: "Pinned @playwright/test@1.66.1 and E2E npm scripts without modifying npm test"
    verification: pass
  - deliverable: "playwright.config.cjs with desktop (1280x800) and mobile (390x844) Chromium projects"
    verification: pass
  - deliverable: "tests/e2e/server.cjs mirroring vercel.json routes, CSP, SW, and manifest headers with path traversal protection"
    verification: pass
  - deliverable: "tests/e2e/mocks.cjs stateful offline mocks for /api/*, Supabase REST/RPC/Auth/Realtime, and Google Fonts"
    verification: pass
  - deliverable: "tests/e2e/fixtures.cjs shared error-gate fixture and seedAuthenticatedSession helper"
    verification: pass
  - deliverable: ".gitignore and .vercelignore updated without ! negations"
    verification: pass
---

# Phase 16 Plan 01: Playwright Offline Harness & CSP-Mirroring Server Summary

Pinned `@playwright/test@1.66.1` with a zero-dependency CSP-mirroring static server (`tests/e2e/server.cjs`), deterministic offline HTTP/WebSocket mocks (`tests/e2e/mocks.cjs`), and a strict console/pageerror/CSP error-gate fixture (`tests/e2e/fixtures.cjs`).

## Accomplishments

- Installed `@playwright/test@1.66.1` in `package.json` `devDependencies` (exact pin) and added `test:e2e` and `test:e2e:headed` scripts without changing `npm test` or any existing unit test script.
- Added Playwright output directories (`test-results/`, `playwright-report/`, `blob-report/`, `playwright/.cache/`) to `.gitignore` and excluded `playwright.config.cjs` in `.vercelignore` (no `!` negations).
- Created `playwright.config.cjs` configuring Chromium-only `desktop` (`1280x800`, `**/smoke.spec.cjs`) and `mobile` (`390x844`, `**/mobile.spec.cjs`) projects against `node tests/e2e/server.cjs`.
- Created `tests/e2e/server.cjs` reading `vercel.json` directly for redirects, local rewrites (skipping external `/special/*` proxy routes), and exact security headers (`script-src 'self'`, `Service-Worker-Allowed: /luminosity/`, manifest `Content-Type`), with path-traversal protection (`403`) and graceful `SIGINT`/`SIGTERM` shutdown.
- Created `tests/e2e/mocks.cjs` with deterministic per-test in-memory studio state (`clients`, `projects`, `kv`, `invoices`, `adminUsers`), offline Google Fonts stubs, `/api/*` handlers, PostgREST table/RPC handlers, CORS preflight handling, and Realtime WebSocket `phx_reply` mock.
- Created `tests/e2e/fixtures.cjs` exporting `{ test, expect, seedAuthenticatedSession, buildMockSession, MOCK_USER }` with automatic mock installation and teardown assertions failing on any `console.error`, `pageerror`, or `securitypolicyviolation`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed caret from `@playwright/test` version pin in `package.json`**
- **Found during:** Task 1 verification
- **Issue:** `npm install --save-dev @playwright/test@1.66.1` wrote `"^1.66.1"` instead of exact `"1.66.1"`.
- **Fix:** Edited `package.json` to pin `"@playwright/test": "1.66.1"` exactly.
- **Files modified:** `package.json`

## Verification Results

- `npm run test:site`: **38/38 passed** (hygiene, `.gitignore`, `.vercelignore`, script order, CSP, README accuracy all green).
- `node -e` checks on `package.json`, `playwright.config.cjs`, `tests/e2e/mocks.cjs`, and `tests/e2e/fixtures.cjs`: **passed**.
- `node --check` on `playwright.config.cjs`, `tests/e2e/server.cjs`, `tests/e2e/mocks.cjs`, and `tests/e2e/fixtures.cjs`: **exit 0**.
- Live server smoke test (`tests/e2e/server.cjs` on `http://127.0.0.1:4173`):
  - `GET /` → `200`, `Content-Security-Policy` includes `script-src 'self'`
  - `GET /luminosity/sw.js` → `200`, `Service-Worker-Allowed: /luminosity/`, `Cache-Control: no-cache, no-store, must-revalidate`
  - `GET /api/config` → `200`, `supabaseUrl: "https://e2e-mock.supabase.co"`
  - `GET /tracker` → `308`, `Location: /luminosity/tracker`
  - `GET /luminosity/manifest.webmanifest` → `200`, `Content-Type: application/manifest+json; charset=utf-8`

## Self-Check: PASSED

- All created files exist: `playwright.config.cjs`, `tests/e2e/server.cjs`, `tests/e2e/mocks.cjs`, `tests/e2e/fixtures.cjs`, `.planning/phases/16-live-browser-e2e-safety-net/16-01-SUMMARY.md`.
- All modified files are strictly within Plan 16-01 ownership.
