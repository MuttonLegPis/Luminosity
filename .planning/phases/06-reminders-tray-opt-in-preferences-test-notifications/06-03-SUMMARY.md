---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
plan: 03
subsystem: ui
tags: [web-push, preferences, test-notification, timezone, reminders-tray]
requires:
  - 06-01
  - 06-02
provides:
  - LuminosityPush.sendTest(), getPreferences(), savePreferences(), and syncTimezone()
  - Per-type alert toggles (Shoot & Delivery, Payment / Invoice Due) and Send Test Notification button in #remindersTray
  - Unit, tray UI, and static wiring tests in tests/push-tray-prefs.test.cjs
affects:
  - assets/js/push.js
  - assets/js/tracker-reminders.js
  - tracker.html
  - tests/push-tray-prefs.test.cjs
  - 07
actuals:
  tokens: 8565
  tasks: 3
  commits: 2
plan_head_before: 07fdf6075f086053b500fa0b9c8abf610f651c69
plan_head_after: 06caa2a99e0ac0fc59fa936e645c0448ed8d2bf4
tech-stack:
  added: []
  patterns:
    - Bearer-authenticated same-origin /api/push/test and /api/push/preferences helpers in LuminosityPush
    - Optimistic per-key switch toggling with in-flight guard and revert-on-failure inline error
    - Once-per-user-load IANA timezone sync on boot and tray open without requiring push enabled
key-files:
  created:
    - tests/push-tray-prefs.test.cjs
  modified:
    - assets/js/push.js
    - assets/js/tracker-reminders.js
    - tracker.html
key-decisions:
  - "Sync detected IANA timezone on both initOnBoot() and tray open (deduplicated once per user session) so Phase 7 scheduled dispatch has accurate timezone even if push is not yet enabled or tray is never opened."
  - "Load persisted preferences both on tray open and immediately after master toggle enable so nested switches always match server state."
  - "Guard each per-type preference toggle with per-key in-flight busy state and try/catch so rapid clicks cannot race and any network/server failure cleanly reverts aria-checked with an inline textContent error."
requirements-completed: [PREF-03, PREF-04]
duration: 2min
completed: 2026-12-24
status: complete
---

# Phase 06 Plan 03: Tray Preferences & Test Notification Summary

**Per-type push alert toggles (Shoot & Delivery, Payment / Invoice Due), once-per-load IANA timezone sync, and a debounced Send Test Notification control wired into `#remindersTray` with full unit, UI, and static tests.**

## Performance

- **Duration:** 2 min
- **Started:** 2026-12-24T03:38:43Z
- **Completed:** 2026-12-24T03:39:48Z
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments

- Added `sendTest()`, `getPreferences()`, `savePreferences(patch)`, and `syncTimezone()` to `window.LuminosityPush` in `assets/js/push.js`, with in-flight promise deduplication, 5-second client cooldown matching the server's `429` window, and fire-and-forget timezone sync during `initOnBoot()`.
- Rendered `#pushEnabledOptions` (hidden by default, shown only when derived tray state is `enabled`) inside `#deviceNotificationsSection` in `tracker.html` containing two indented switches (`#pushPrefShoot`, `#pushPrefPayment`), `#pushPrefError`, and `#pushSendTestBtn` with `#pushTestSpinner` and `#pushTestResult`.
- Wired `assets/js/tracker-reminders.js` for optimistic per-type toggle persistence with revert-on-failure, preference hydration on tray open and enable, debounced Send Test dispatch showing `"Sent to N device(s)"` or verbatim server error via `textContent`, and zero `Notification.requestPermission()` calls.
- Added 10 unit, tray UI, and static wiring/CSP/XSS-safety tests in `tests/push-tray-prefs.test.cjs` and verified the full `npm run test:push` suite (85/85 passing).

## Task Commits

Each task group was committed atomically:

1. **Tasks 1 & 2 (Implementation): Send Test Notification, per-type preference toggles, and timezone sync** - `e223af9` (`feat`)
2. **Tasks 1, 2 & 3 (Tests & Static Checks): Unit, tray UI, and static wiring tests** - `06caa2a` (`test`)

## Files Created/Modified

- `assets/js/push.js` - Added `sendTest`, `getPreferences`, `savePreferences`, `syncTimezone`, `TEST_COOLDOWN_MS`, and boot-time timezone sync
- `assets/js/tracker-reminders.js` - Wired `#pushEnabledOptions` visibility, `#pushPrefShoot`/`#pushPrefPayment` optimistic persistence with revert, `#pushSendTestBtn` spinner/result handling, and tray-open/enable preference loading
- `tracker.html` - Added `#pushEnabledOptions` markup (two indented toggles + Send Test button) inside `#deviceNotificationsSection` and scoped styles
- `tests/push-tray-prefs.test.cjs` - Added 10 tests covering `sendTest`, `getPreferences`, `savePreferences`, `syncTimezone`, tray UI interactions, `tracker.html` static wiring, `vercel.json` CSP, and `textContent` safety

## Decisions Made

- Sync detected IANA timezone on both `initOnBoot()` and tray open (deduplicated once per user session) so Phase 7 has timezone data for any logged-in user without requiring push to be enabled.
- Hydrate preferences both on tray open and immediately after enabling the master toggle.
- Guard per-type switches with per-key busy state and `try/catch` to prevent concurrent click races and ensure clean revert on failure.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added boot-time timezone sync, post-enable preference hydration, and per-key toggle busy/error guards**
- **Found during:** Task 2 review of pre-existing working tree changes
- **Issue:** `initOnBoot()` did not trigger `syncTimezone()`, enabling the master toggle did not refresh persisted preferences, and `handlePrefToggle()` lacked a per-key in-flight guard and `try/catch`.
- **Fix:** Added fire-and-forget `syncTimezone().catch(...)` in `initOnBoot()`, called `loadPrefs().catch(...)` after successful `subscribe()`, and added `prefBusy` + `try/catch` in `handlePrefToggle()`.
- **Files modified:** `assets/js/push.js`, `assets/js/tracker-reminders.js`
- **Verification:** `node --test tests/push-tray-prefs.test.cjs` (10/10) and `npm run test:push` (85/85)
- **Committed in:** `e223af9`

---

**Total deviations:** 1 auto-fixed (1 missing critical)
**Impact on plan:** Improved correctness and race-condition safety with zero scope creep.

## Threat Model Check

- **T-06-07 (Send Test DoS):** Mitigated via in-flight promise deduplication (`sendTestInFlightPromise`), UI button disable (`testBusy`), 5s client cooldown (`TEST_COOLDOWN_MS`), and server 429 enforcement.
- **T-06-08 (Server error text in DOM):** Mitigated by rendering all server errors and status messages exclusively with `textContent` (verified by automated UI + static tests).
- **T-06-SC (npm installs):** Zero packages added or modified.

## Known Stubs

None.

## Self-Check: PASSED

- Created/modified files verified: `assets/js/push.js`, `assets/js/tracker-reminders.js`, `tracker.html`, `tests/push-tray-prefs.test.cjs`
- Commits verified on `v0.1.1-alpha`: `e223af9`, `06caa2a`
- Verification commands passed: `node --test tests/push-tray-prefs.test.cjs` (10/10), `npm run test:push` (85/85)

---
*Phase: 06-reminders-tray-opt-in-preferences-test-notifications*
*Completed: 2026-12-24*
