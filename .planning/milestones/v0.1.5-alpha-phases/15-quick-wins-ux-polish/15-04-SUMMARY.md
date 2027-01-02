---
phase: 15-quick-wins-ux-polish
plan: 04
subsystem: ui
tags: [loading, css, skeleton, admin, invoices, accessibility, csp]
requires:
  - phase: 15-01
    provides: Invoice Studio autofill sanitization, client fallback, and warning notices
  - phase: 15-02
    provides: Admin reset-password confirm field and validation tests
  - phase: 15-03
    provides: Shared CSS-only loading.css primitives across Portal, Tracker, and Invoices
provides:
  - Admin console loading.css link, #adminProgressBar, and 3-row CSS-only skeleton table markup
  - Deterministic .is-loading, .is-active, and aria-busy cleanup in admin/users.js and admin/app.js
  - Invoice Studio #invoiceProgressBar and aria-busy hydration indicator in invoices/app.js
  - Expanded tests/site/loading.test.cjs covering all 4 HTML screens
affects:
  - admin.html
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/admin/app.js
  - luminosity/scripts/invoices/app.js
  - tests/site/loading.test.cjs
tech-stack:
  added: []
  patterns:
    - Defensive DOM capability checks (typeof ... === 'function') for zero-build VM test harness compatibility
    - Deterministic finally cleanup of .is-loading, .is-active, and aria-busy
key-files:
  created:
    - .planning/phases/15-quick-wins-ux-polish/15-04-SUMMARY.md
  modified:
    - admin.html
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/admin/app.js
    - luminosity/scripts/invoices/app.js
    - tests/site/loading.test.cjs
key-decisions:
  - Guarded optional DOM methods (getElementById, setAttribute, removeAttribute, classList) so minimal VM test harnesses pass without altering existing test files
  - Left luminosity/scripts/tracker/app.js untouched to respect strict file ownership; documented the 1 pre-existing Plan 15-03 failure in tests/push/deeplink.test.cjs
status: complete
completed: 2027-01-02
coverage:
  - deliverable: "admin.html links /luminosity/styles/loading.css with #adminProgressBar and zero inline styles, <style>, or on* handlers"
    covered: true
    verification:
      - command: "node --test tests/site/loading.test.cjs tests/site/script-order.test.cjs"
        result: pass
  - deliverable: "Admin users table renders 3 CSS-only .skeleton-row rows while loading and clears progress/aria-busy in finally"
    covered: true
    verification:
      - command: "node --test tests/admin/console.test.cjs tests/site/loading.test.cjs"
        result: pass
  - deliverable: "Admin async action buttons toggle .is-loading and aria-busy and clear deterministically in finally"
    covered: true
    verification:
      - command: "node --test tests/admin/console.test.cjs tests/site/loading.test.cjs"
        result: pass
  - deliverable: "Invoice Studio setFormHydrating() toggles #invoiceProgressBar and aria-busy during init() hydration and clears in finally"
    covered: true
    verification:
      - command: "node --test tests/invoices/app.test.cjs tests/site/loading.test.cjs"
        result: pass
---

# Phase 15 Plan 04: Admin & Invoice Hydration Loading States Summary

Wired the shared CSS-only `loading.css` system into the Admin Console (`admin.html`, `admin/users.js`, `admin/app.js`) and Invoice Studio hydration (`invoices/app.js`), completing the 4-screen loading rollout with deterministic `finally` cleanup and strict CSP hygiene.

## Accomplishments

- Linked `/luminosity/styles/loading.css` in [admin.html](file:///D:/Codespace/Luminosity/admin.html) between `admin.css` and `mobile.css`, added `#adminProgressBar` (`role="progressbar"`), and replaced the initial plain text loading row with 3 static `.skeleton-row` placeholder rows (zero inline `style=`, zero `<style>`, zero `on*=`, zero inline `<script>`).
- Updated [luminosity/scripts/admin/users.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/users.js):
  - Replaced `renderLoadingRow()` plain text cell with 3 CSS-only `.skeleton-row` rows using `.skeleton`, `.skeleton-cell`, and `.skeleton-line--{sm,md}`.
  - Added `setAdminProgress(active)` toggling `#adminProgressBar.is-active`, `aria-hidden`, and `aria-busy` on `#usersTableWrapper` / `document.body`, wired into `fetchUsersList()` with `finally` cleanup.
  - Wired `.is-loading` and `aria-busy` on the action button in `handleStatusToggle()`, cleared in `finally`.
- Updated [luminosity/scripts/admin/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/app.js):
  - Added `setBtnLoading(btn, loading)` helper and wired it with `finally` cleanup across `adminGateForm`, `bootstrapAdminSession`, `createUserForm`, `resetPasswordForm`, `confirmDeleteUserBtn`, and `refreshUsersBtn`.
- Updated [luminosity/scripts/invoices/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/invoices/app.js):
  - Extended `setFormHydrating(hydrating)` to toggle `#invoiceProgressBar.is-active`, `aria-hidden`, and `aria-busy` on `#stageInvoiceView` / `document.body`, cleared deterministically in `init()`'s `finally` block.
- Expanded [tests/site/loading.test.cjs](file:///D:/Codespace/Luminosity/tests/site/loading.test.cjs) to assert `admin.html` links `loading.css`, has zero inline `style=` / `<style>`, renders `.loading-progress-bar`, and that `admin/users.js`, `admin/app.js`, and `invoices/app.js` wire the expected loading classes and `finally` cleanups.

## Verification

- `npm run test:site`: 38/38 passed
- `npm run test:invoices`: 57/57 passed
- `npm run test:admin`: 66/66 passed
- `npm run test:core`: 34/34 passed
- `npm run test:tracker`: 48/48 passed
- `npm run test:auth`: 31/31 passed
- `npm run test:push`: 118/119 passed (1 pre-existing failure outside strict file ownership — see below)

## Deferred / Pre-existing Issues

- **`tests/push/deeplink.test.cjs:97`** (`tracker/app.js handles deep-link consume, deleted toast, test ignore, SW message, and never dismisses reminders`): fails with `TypeError: document.getElementById is not a function` at `luminosity/scripts/tracker/app.js:103` inside `renderTrackerTableSkeletons()` (introduced in Plan `15-03`). Outside Plan `15-04`'s strict file ownership; guarding `typeof document.getElementById === 'function' ? document.getElementById('tableBody') : null` in `tracker/app.js` will restore `npm test` to 393/393 green.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Guarded optional DOM methods in loading state helpers for VM test harnesses**
- **Found during:** Verification (`npm test`)
- **Issue:** Minimal DOM stubs in `tests/invoices/app.test.cjs` and `tests/admin/console.test.cjs` omit `setAttribute`, `removeAttribute`, `getElementById`, or `classList` on synthetic elements, causing `TypeError` inside `setFormHydrating()`, `setAdminProgress()`, and `handleStatusToggle()`.
- **Fix:** Added defensive `typeof ... === 'function'` and truthiness checks in `luminosity/scripts/invoices/app.js`, `luminosity/scripts/admin/users.js`, and `luminosity/scripts/admin/app.js` without modifying existing test files.
- **Files modified:** `luminosity/scripts/invoices/app.js`, `luminosity/scripts/admin/users.js`, `luminosity/scripts/admin/app.js`

## Self-Check: PASSED

- All modified files exist and pass `test:site`, `test:invoices`, `test:admin`, `test:core`, `test:tracker`, and `test:auth` cleanly.
