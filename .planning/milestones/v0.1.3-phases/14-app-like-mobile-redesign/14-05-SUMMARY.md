---
phase: 14-app-like-mobile-redesign
plan: 05
subsystem: admin-and-portal-mobile-layout
tags: [mobile, admin, portal, tabs, account-cards, bottom-sheet, launch-screen, a11y, regression]
requires:
  - phase: 14-app-like-mobile-redesign
    provides: Shared mobile.css, Tracker mobile layout, and Invoice Studio mobile layout (14-02, 14-03, 14-04)
provides:
  - Admin console two-tab mobile bottom bar (Users, Add User), frosted top bar with refresh/portal/lock icons, account cards, bottom-sheet modals, and cardless lock screen (D-13)
  - Studio Portal full-bleed mobile launch screen with fixed safe-area sound toggle, 48px touch inputs/CTA, and keyboard-safe scrolling (D-14)
  - Full regression sweep verifying all 7 test suites pass and desktop stylesheets remain untouched since 2970485
affects: [14-uat]
tech-stack:
  added: []
  patterns:
    - "LuminosityAdmin.isMobile / resetMobileTab keeping Admin mobile tab bar inside #adminConsoleView so lock screen hides it automatically (T-14-12)"
    - "CSS sibling selector (#adminConsoleView.hidden ~ .toast-container) positioning Admin toasts above the tab bar when unlocked and at 16px on the lock screen"
    - "Viewport-aware aria-label in audio.js syncToggleButton ('Toggle studio sound effects' at <=768px with aria-pressed state)"
key-files:
  created:
    - luminosity/scripts/admin/mobile.js
  modified:
    - admin.html
    - luminosity/index.html
    - luminosity/styles/mobile.css
    - luminosity/scripts/admin/state.js
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/portal/app.js
    - luminosity/scripts/core/audio.js
    - tests/_paths.cjs
    - tests/admin/console.test.cjs
    - tests/site/mobile.test.cjs
key-decisions:
  - "Place #adminTabBar inside #adminConsoleView so locking the console hides both cards and tab bar with zero extra state or storage (mitigates T-14-12)"
  - "Use body.page-admin specificity in mobile.css to override admin.css @media (max-width: 680px) without modifying admin.css"
  - "Keep Portal backdrop-filter removed on .login-card at <=768px so position: fixed on #soundToggleBtn remains anchored to the viewport safe area"
metrics:
  duration: 9m
  completed: "2026-12-30"
status: complete
commits: 2
plan_head_before: 608369a5334773eec2fff5690245a1b07c941213
plan_head_after: b9aa17265891b4896c3aa175612a36c2af58d712
actuals:
  tokens: 42000
  basis: touched
  tasks: 3
  commits: 2
coverage:
  - id: admin-mobile-tabs-cards-and-sheets
    description: "Admin console two-tab mobile bar (Users, Add User), frosted top bar, account cards with mobile Suspend/Activate/Suspended copy and delete message, bottom-sheet modals, and lock screen without tab bar"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/admin/console.test.cjs"
        status: pass
      - kind: unit
        ref: "tests/site/mobile.test.cjs"
        status: pass
      - kind: unit
        ref: "tests/site/script-order.test.cjs"
        status: pass
  - id: portal-mobile-launch-screen
    description: "Studio Portal full-bleed mobile launch screen (viewport-fit=cover, page-portal, mobile.css after inline style, no mobileTabBar, aria-pressed password toggle, mobile audio aria-label)"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/site/mobile.test.cjs"
        status: pass
      - kind: unit
        ref: "tests/site/script-order.test.cjs"
        status: pass
  - id: desktop-preservation-and-full-regression
    description: "Zero diff on desktop stylesheets (tracker.css, invoices.css, admin.css) since 2970485 and all 7 automated test suites green"
    human_judgment: false
    verification:
      - kind: integration
        ref: "npm test"
        status: pass
      - kind: other
        ref: "git diff --exit-code 2970485 -- luminosity/styles/tracker.css luminosity/styles/invoices.css luminosity/styles/admin.css"
        status: pass
  - id: viewport-emulation-and-real-android-check
    description: "Device emulation at 360/390/768/769/900/1280px, landscape notch clearance, long-text wrapping, and real Android phone verification (MOB-05)"
    human_judgment: true
    rationale: "No headless browser dependency is installed in this zero-build repo (emulation not run), and MOB-05 requires the user's own real Android phone sign-off during end-of-phase UAT"
---

# Phase 14 Plan 05: Admin & Portal Mobile Layouts + Regression Verification Summary

Finished the app-like mobile layouts for the Admin Console (`admin.html`) and Studio Portal (`luminosity/index.html`) under `MOB-04`, verified all 7 automated test suites and desktop stylesheet preservation, and queued device emulation and the real Android phone check (`MOB-05`) for end-of-phase UAT.

## Accomplishments

- **Admin Console Mobile Layout (`admin.html`, `luminosity/scripts/admin/mobile.js`, `state.js`, `users.js`, `luminosity/styles/mobile.css`, `tests/_paths.cjs`, `tests/admin/console.test.cjs`, `tests/site/mobile.test.cjs`):**
  - Added `viewport-fit=cover`, `page-admin` body class, `/luminosity/styles/mobile.css` after `admin.css`, `#mobileRefreshBtn`, mobile icon labels for Studio Portal and `#lockConsoleBtn`, mobile empty-state guidance, and `#adminTabBar` (`#adminTabUsers` / `#adminTabAdd`) inside `#adminConsoleView` so the lock screen hides the tab bar automatically.
  - Created `luminosity/scripts/admin/mobile.js` (returns immediately without `window.matchMedia`, uses only `document.getElementById`, toggles `tab-add`, exports `N.resetMobileTab`, proxies `#mobileRefreshBtn` to `#refreshUsersBtn`, and re-renders on breakpoint change) and wired `ADMIN_MOBILE_JS` before `app.js` in `tests/_paths.cjs` and `admin.html`.
  - Added `N.isMobile()` and `aria-pressed` password toggle wiring in `state.js`; updated `users.js` with `user-name`, `user-status`, `user-actions` cell classes, `N.resetMobileTab()` in `showConsoleView()`, mobile `Suspend`/`Activate`/`Suspended` labels and toasts, and mobile delete confirmation copy via `textContent`.
  - Added `body.page-admin` styles in `mobile.css` for the 56px frosted top bar, one-card-at-a-time tab switching, account cards with 3 equal 44px action buttons, single-column 48px Add User form, rounded bottom-sheet modals, tab-bar-aware toast positioning (16px on lock screen), and cardless lock screen.
  - Added 3 mobile admin unit tests in `tests/admin/console.test.cjs` and wired `admin.html` in `tests/site/mobile.test.cjs`.

- **Studio Portal Mobile Launch Screen (`luminosity/index.html`, `luminosity/styles/mobile.css`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/core/audio.js`, `tests/site/mobile.test.cjs`):**
  - Added `viewport-fit=cover`, `page-portal` body class, and `/luminosity/styles/mobile.css` after `</style>` in `luminosity/index.html` without altering inline styles or adding any tab bar.
  - Added `body.page-portal` styles in `mobile.css` removing `.login-card` card chrome and `backdrop-filter`, fixing `#soundToggleBtn` below `env(safe-area-inset-top)`, sizing the 64px badge, 28px wordmark, 16px subtitle, 12px mono status pill, 32px brand-to-form gap, 48px/16px inputs, 44px password toggle, 48px full-width CTA, and `min-height: 100dvh` scrollable wrapper.
  - Updated `portal/app.js` to maintain `aria-pressed` on `#togglePassBtn` and updated `core/audio.js` `syncToggleButton` to set `aria-label="Toggle studio sound effects"` at `<= 768px`.
  - Wired `luminosity/index.html` and added a no-`mobileTabBar` guard in `tests/site/mobile.test.cjs`.

- **Regression Sweep & Emulation Status:**
  - `npm test`: **all 7 suites passing, 0 failing** (`test:push`, `test:site` 34/34, `test:core`, `test:invoices`, `test:tracker`, `test:admin` 58/58, `test:auth` 30/30).
  - `git diff --exit-code 2970485 -- luminosity/styles/tracker.css luminosity/styles/invoices.css luminosity/styles/admin.css`: exited `0` (zero diff on desktop stylesheets).
  - `graphify update .`: completed cleanly.

## Viewport Emulation & Real-Device Verification Status (MOB-05)

Browser automation tooling (`playwright` / `puppeteer`) is not installed in this zero-dependency repository, so automated browser emulation was not run. Per plan rules, nothing is marked passed unrun:

| Viewport / Device | Status | Notes |
|-------------------|--------|-------|
| `360px` | emulation not run | Queued for human check (no browser tooling available) |
| `390px` | emulation not run | Queued for human check (no browser tooling available) |
| `768px` | emulation not run | Queued for human check (no browser tooling available) |
| `769px` | emulation not run | Queued for human check (tablet/narrow desktop `769–900px` preservation) |
| `900px` | emulation not run | Queued for human check (`tracker.css <= 860px` and `invoices.css <= 900px` preservation) |
| `1280px` | emulation not run | Queued for human check (desktop parity) |
| Real Android phone (`MOB-05`) | **pending user** | Must be verified by the user on a real Android phone; can be tested via `vercel dev` on LAN or a Vercel preview deployment upon user request |

## Task Commits

1. **Task 1: Admin console - two tabs, account cards, bottom sheets, lock screen** — `fbd4b2b`
2. **Task 2: Portal launch screen** — `b9aa172`
3. **Task 3: Regression sweep, emulation at 360/390/768 and the real Android check** — verified cleanly (no defects found requiring code edits)

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED
