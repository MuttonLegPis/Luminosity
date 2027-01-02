---
phase: 16-live-browser-e2e-safety-net
plan: 03
subsystem: e2e-testing
tags: [playwright, mobile, responsive, e2e, documentation, csp]
requires:
  - phase: 16-01
    provides: Playwright config, local CSP-mirroring static server, offline mocks, and shared fixtures
provides:
  - Mobile viewport (390x844) E2E smoke suite covering all 5 routes
  - Updated README.md documenting Playwright E2E commands and offline harness
affects: [tests/e2e/mobile.spec.cjs, README.md]
key-files:
  created:
    - tests/e2e/mobile.spec.cjs
  modified:
    - README.md
key-decisions:
  - "Verified Invoice Studio mobile chrome via Phase 14's 4-tab bottom bar (#mobileTabBar, #mobilePreviewBtn, #mobileExportBtn) rather than the desktop/hidden #mobileModeControlsBtn, and checked overflow on both edit and preview tabs."
  - "Opted into allowExpected401(page, '/api/admin/users') for the locked /admin bootstrap check while keeping all other console errors, pageerrors, and CSP violations as hard failures."
status: complete
coverage:
  - deliverable: "Mobile viewport (390x844) E2E smoke suite across /, /luminosity/login, /luminosity/tracker, /luminosity/invoices, and /admin"
    requirement: E2ET-02
    verification: pass
    evidence: "npx playwright test tests/e2e/mobile.spec.cjs --project=mobile (5/5 passed in 4.1s)"
  - deliverable: "README.md documentation for npm run test:e2e, npm run test:e2e:headed, and offline tests/e2e/ harness"
    requirement: E2ET-02
    verification: pass
    evidence: "npm run test:site (38/38 passed, including tests/site/readme.test.cjs)"
completed: 2027-01-02
---

# Phase 16 Plan 03: Mobile E2E Smoke Suite & README Docs Summary

**Mobile viewport (`390x844`) Playwright smoke suite covering all 5 routes with zero horizontal overflow, console errors, page errors, or CSP violations, plus scoped `README.md` documentation for the offline E2E harness.**

## Accomplishments

- Created `tests/e2e/mobile.spec.cjs` importing shared `{ test, expect, seedAuthenticatedSession, allowExpected401 }` from `./fixtures.cjs` (never directly from `@playwright/test`), with a reusable `assertNoHorizontalOverflow(page, routeLabel)` helper checking `scrollWidth <= clientWidth + 1`.
- Covered all 5 routes on Chromium `390x844`:
  1. Landing page (`/`) — Studio Portal link visible, zero overflow.
  2. Portal login (`/luminosity/login`) — `#loginForm` and `#loginBtn` visible, zero overflow.
  3. Tracker (`/luminosity/tracker`) — `#trackerProgressBar` cleared, `#fabBtn` visible, seeded project `Autumn Campaign Film` rendered, zero overflow.
  4. Invoice Studio (`/luminosity/invoices`) — `#invoiceProgressBar` cleared, `#mobileTabBar` edit/preview tabs and `#mobilePreviewBtn` visible, `#btnExportPdf` enabled, switching to Preview shows `#mobileExportBtn` enabled, zero overflow on both edit and preview tabs.
  5. Admin console (`/admin`) — locked `#adminGateView` renders with zero overflow, mock unlock submits `e2e-admin-secret`, `#adminConsoleView` renders with `#adminProgressBar` cleared and first `#usersTableBody tr` visible, zero overflow.
- Updated `README.md` (`## Directory Structure` and `## Testing`) to document `playwright.config.cjs`, `tests/e2e/`, `npm run test:e2e`, and `npm run test:e2e:headed`, keeping all `tests/site/readme.test.cjs` invariants green and only backticking guaranteed on-disk paths (`tests/e2e/server.cjs`, `tests/e2e/mocks.cjs`, `tests/e2e/fixtures.cjs`, `tests/e2e/mobile.spec.cjs`, `playwright.config.cjs`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated Invoice Studio mobile chrome assertions**
- **Found during:** Task 1 verification
- **Issue:** On `390x844` mobile, `#mobileModeControlsBtn` is intentionally hidden in favor of Phase 14's 4-tab bottom bar (`#mobileTabBar`).
- **Fix:** Asserted `#mobileTabBar`, `[data-mobile-tab="edit"]`, `[data-mobile-tab="preview"]`, `#mobilePreviewBtn`, and `#btnExportPdf` (enabled), then clicked the Preview tab and verified `#mobileExportBtn` is visible/enabled with zero horizontal overflow.
- **Files modified:** `tests/e2e/mobile.spec.cjs`

**2. [External coordination] Allowed expected unauthenticated `/api/admin/users` 401 console error**
- **Found during:** Task 1 verification
- **Issue:** `bootstrapAdminSession()` on `/admin` intentionally checks `GET /api/admin/users` on initial locked load; the HTTP `401` caused Chromium to emit a `console.error`, failing `tests/e2e/fixtures.cjs`.
- **Resolution:** Parent updated `tests/e2e/fixtures.cjs` (outside 16-03 file ownership) with opt-in `allowExpected401(page, urlPathSubstring)`; `tests/e2e/mobile.spec.cjs` calls `allowExpected401(page, '/api/admin/users')` before `page.goto('/admin')`. Parent also updated `buildMockSession()` in `tests/e2e/mocks.cjs` to return a structurally valid 3-part base64url mock JWT.

## Verification Results

- `npx playwright test tests/e2e/mobile.spec.cjs --project=mobile` — **PASS (5/5, 4129ms)**
- `npm run test:site` — **PASS (38/38, 221.6ms)**

## Self-Check: PASSED

- `tests/e2e/mobile.spec.cjs` created and passing on Chromium `390x844`.
- `README.md` updated and passing `tests/site/readme.test.cjs`.
- Only Plan 16-03 owned files modified/committed.
