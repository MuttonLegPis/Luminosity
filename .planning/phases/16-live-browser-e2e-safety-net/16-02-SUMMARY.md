---
phase: 16-live-browser-e2e-safety-net
plan: 02
subsystem: testing
tags: [playwright, e2e, desktop, chromium, csp, pdf]
requires:
  - phase: 16-live-browser-e2e-safety-net
    provides: "Offline Playwright harness, vercel.json CSP static server, stateful mocks, and console/pageerror/CSP error gate (16-01)"
provides:
  - "Desktop Chromium E2E smoke suite covering login, Tracker, Clients, Official Invoice autofill handoff, real PDF export, landing page, and Admin unlock"
affects: [phase-16, v0.2.0-alpha]
tech-stack:
  added: []
  patterns: [playwright-page-fixture, force-click-animated-fab, allow-expected-401, pdf-magic-header-assertion]
key-files:
  created:
    - tests/e2e/smoke.spec.cjs
  modified: []
decisions:
  - "Use `{ force: true }` when clicking `#fabBtn` because its continuous `dropletIdleFloat` CSS transform animation blocks Playwright's actionability stability check."
  - "Use opt-in `allowExpected401(page, '/api/admin/users')` on the `/admin` lock-screen test so expected unauthenticated `401` probe does not fail the global error gate while all other console/page/CSP errors stay fatal."
metrics:
  completed: "2027-01-02"
  tasks: 2
  files: 1
status: complete
coverage:
  - deliverable: "Desktop full studio workflow E2E test (login -> Tracker -> Client -> Official Invoice handoff -> real PDF export)"
    verification: "npx playwright test tests/e2e/smoke.spec.cjs --project=desktop (PASS 3/3 in 6.0s)"
    status: pass
  - deliverable: "Secondary desktop smoke checks for `/` and `/admin`"
    verification: "npx playwright test tests/e2e/smoke.spec.cjs --project=desktop (PASS 3/3 in 6.0s)"
    status: pass
---

# Phase 16 Plan 02: Desktop E2E Workflow Smoke Suite Summary

**Desktop Chromium E2E smoke suite (`tests/e2e/smoke.spec.cjs`) passing 3/3 in 6.0s covering the full studio critical path through real `%PDF-` export plus `/` and `/admin` under strict `script-src 'self'` CSP.**

## Accomplishments

- **Task 1 (tracer):** Created `tests/e2e/smoke.spec.cjs` importing `{ test, expect, allowExpected401 }` exclusively from `./fixtures.cjs` (never directly from `@playwright/test`). Implemented `full studio workflow: login -> tracker -> client -> official invoice handoff -> PDF export`:
  1. Logs in at `/luminosity/login` with `#studioUserId` / `#passKey` / `#loginBtn` and waits for the `1280ms` shutter redirect to `/luminosity/tracker`.
  2. Verifies `#trackerProgressBar` clears and seeded project `Autumn Campaign Film` renders in the Tracker table.
  3. Opens Clients view (`#viewClientsBtn`), creates `Jordan Blake` (`Apex Cinema`, `jordan@apex.example`), and verifies `#clientsGrid` updates.
  4. Returns to Tracker table view, opens `#dropletOverlay` via `#fabBtn`, selects `Jordan Blake — Apex Cinema` in `#projectClientSelect`, creates `Winter Launch Spot` (`6200`, `Hero film + social reels`, `ongoing`), and verifies the row appears.
  5. Triggers `[data-action="open-invoice-generator"]` on the `Winter Launch Spot` row and waits for `/luminosity/invoices` hydration (`#btnExportPdf` enabled, `#invoiceProgressBar` cleared).
  6. Verifies Phase 15 autofill invariants: `#billName`, `#billCompany`, `#billEmail`, `#projectDetails`, `#invoiceDate` (`YYYY-MM-DD`), first `.item-price` matching `6200`, and zero literal `undefined`, `null`, or `NaN` values on `#sheet` or any form input.
  7. Triggers real PDF export via `#btnExportPdf` and asserts the downloaded file ends in `.pdf`, is `> 1000` bytes, and begins with `%PDF-`, then confirms `#btnExportPdf` returns to enabled state.
- **Task 2:** Added secondary desktop smoke tests in `tests/e2e/smoke.spec.cjs`:
  - `landing page loads cleanly with Studio Portal link and no admin link` (`/`)
  - `admin console shows lock screen on 401 and unlocks cleanly with mocked session` (`/admin`, using `allowExpected401(page, '/api/admin/users')`, asserting lock screen -> unlock -> `alex` / `Alex Rivera` row & `#adminUserCountPill` -> `#lockConsoleBtn` re-locks).

## Commits

- `eb92d16`: `test(16-02): add desktop E2E workflow smoke suite`

## Verification Results

Command: `npx playwright test tests/e2e/smoke.spec.cjs --project=desktop`

```text
PASS (3) FAIL (0)

Time: 6001ms
```

All 3 tests finished with zero unexpected `console.error`, zero `pageerror`, and zero `securitypolicyviolation` events. Verified zero imports from `@playwright/test` inside `tests/e2e/smoke.spec.cjs`.

## Deviations from Plan

### Escalated Wave 1 Blocker (Resolved by Orchestrator)

1. **`AuthInvalidJwtError` in `tests/e2e/mocks.cjs` (`buildMockSession`)**
   - **Found during:** Task 1 first run
   - **Issue:** Self-hosted `@supabase/supabase-js` v2.120.1 validates that `access_token` is a 3-part base64url JWT structure inside `setSession()`. The placeholder `'e2e-mock-access-token'` caused `setSession()` to throw synchronously, leaving `StudioDB` in `'error'` state with zero loaded projects.
   - **Resolution:** Escalated to the orchestrator without modifying Wave 1 files. Orchestrator updated `buildMockSession()` in `tests/e2e/mocks.cjs` to emit a valid 3-part base64url mock JWT and also added `allowExpected401(page, urlPathSubstring)` to `tests/e2e/fixtures.cjs` for `/admin`.

### Auto-fixed Issues

1. **[Rule 3 - Blocking] `#fabBtn` infinite float animation blocked Playwright click stability check**
   - **Found during:** Task 1 re-run after JWT fix
   - **Issue:** `.fab-water-btn` runs an infinite `@keyframes dropletIdleFloat` transform animation, causing Playwright's default `click()` to time out waiting for a stable bounding box.
   - **Fix:** Updated `#fabBtn.click()` to `#fabBtn.click({ force: true })` with an inline comment explaining why.
   - **Files modified:** `tests/e2e/smoke.spec.cjs`
   - **Commit:** `eb92d16`

## Self-Check: PASSED

- `tests/e2e/smoke.spec.cjs` exists and is committed (`eb92d16`).
- Zero `@playwright/test` imports in `tests/e2e/smoke.spec.cjs`.
- Full desktop suite passes cleanly (`PASS (3) FAIL (0)`, `6001ms`).
