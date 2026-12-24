---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 03
subsystem: client-web-push
tags: [web-push, service-worker, pwa, auth, logout, multi-device, reconciliation, node-test]

# Dependency graph
requires:
  - phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
    plan: 01
    provides: Authenticated /api/push/subscriptions CRUD endpoint and extended GET /api/config with vapidPublicKey + pushConfigured
  - phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
    plan: 02
    provides: Standalone manifest.webmanifest, dark-theme L monogram icon set, and root push-only sw.js broadcasting luminosity:push-subscription-changed
provides:
  - Client Web Push lifecycle manager (assets/js/push.js exposing window.LuminosityPush) with SW registration, VAPID config loading, iOS standalone detection, shared-device isolation, deduplicated boot/tray reconciliation, rotation message sync, explicit user-gesture subscribe/unsubscribe, and timeout-guarded logout cleanup
  - Ordered logout push cleanup (DELETE /api/push/subscriptions before POST /api/auth/logout) and 403-vs-401 differentiation in assets/js/auth.js
  - Explicit logout { unsubscribePush: true } and non-blocking LuminosityPush.initOnBoot() hooks in Tracker (assets/js/tracker-app.js) and Invoices (assets/js/invoices.js)
  - Reminders tray-open LuminosityPush.reconcile({ reason: 'tray-open' }) hook in assets/js/tracker-reminders.js
  - PWA manifest and Apple Home Screen meta/icon links across index.html, tracker.html, and invoices.html, with assets/js/push.js loaded strictly on authenticated pages prior to requireSession()
  - Automated 11-test Node VM client Web Push lifecycle suite (tests/push-client.test.cjs), bringing Phase 5 total to 36 passing tests
affects:
  - Phase 06 (Reminders bell/tray push opt-in toggle, preference controls, and Send Test Notification UI consuming window.LuminosityPush and studio:push-state-change)
  - Phase 07 (Scheduled daily dispatch and notificationclick deep-link focus handling)

# Actuals (#2632, #3968)
actuals:
  tokens: 17979
  tasks: 3
  commits: 3
plan_head_before: 4bd65fee89aceb8db228612d87107d2fa48b3b36
plan_head_after: ffcbf6ab5f1de07d0d6f2dd6e1b6142dcfead45d

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Browser-level localStorage keys (luminosity:push_owner_user_id, luminosity:push_registered_endpoint) outside per-user namespace to detect shared-browser user switches across sessions
    - Timeout-guarded DELETE /api/push/subscriptions (3000ms AbortController + Promise.race) executed strictly before POST /api/auth/logout with unconditional local unsubscribe() in finally
    - Deduplicated in-flight reconcile() promise sharing concurrent boot and Reminders tray-open checks without ever auto-prompting Notification.requestPermission()
    - CustomEvent state stream (studio:push-state-change) decoupling client push lifecycle state from Phase 6 tray UI

key-files:
  created:
    - assets/js/push.js
    - tests/push-client.test.cjs
  modified:
    - assets/js/auth.js
    - assets/js/tracker-app.js
    - assets/js/tracker-reminders.js
    - assets/js/invoices.js
    - index.html
    - tracker.html
    - invoices.html

key-decisions:
  - "Combined AbortController.abort() with Promise.race(fetchPromise, timeoutPromise) in deleteFromServer() so stalled or offline DELETE /api/push/subscriptions calls never block user logout past 3000ms even if a runtime ignores AbortSignal"
  - "Executed enforceSharedDeviceIsolation() during reconcile() prior to pushConfigured or permission checks so a prior user's browser PushSubscription is always unsubscribed immediately when another studio user signs in"
  - "Loaded assets/js/push.js before inline LuminosityAuth.requireSession() on tracker.html and invoices.html so 403 account-deactivation logouts triggered during initial session verification can clean up push subscriptions immediately"

patterns-established:
  - "window.LuminosityPush: Single client push lifecycle facade exposing initOnBoot, registerServiceWorker, loadPushConfig, reconcile, subscribe, unsubscribe, cleanupOnLogout, getState, and iOS/capability predicates"
  - "LuminosityAuth.logout({ unsubscribePush: boolean }): Explicit opt-in flag separating user Log Out and 403 disabled accounts from routine 401 token expiry"

requirements-completed:
  - PUSH-01
  - PUSH-03
  - PUSH-04

coverage:
  - id: client-push-manager
    description: "window.LuminosityPush module handling root /sw.js registration on authenticated pages, /api/config VAPID discovery, iOS standalone detection, rotation message sync, and explicit user-gesture subscribe/unsubscribe without auto-prompting"
    requirement: PUSH-01
    verification:
      - kind: automated-test
        ref: "node --test tests/push-client.test.cjs"
        status: passed
    human_judgment: false
  - id: multi-device-reconciliation
    description: "Deduplicated boot and Reminders tray-open reconciliation silently auto-re-registering missing server rows and transitioning to reconnect-error on failure or unexpected subscription drop"
    requirement: PUSH-03
    verification:
      - kind: automated-test
        ref: "node --test tests/push-client.test.cjs"
        status: passed
    human_judgment: false
  - id: logout-403-shared-device-isolation
    description: "Ordered DELETE /api/push/subscriptions (3s timeout) before POST /api/auth/logout + unconditional local unsubscribe on explicit logout and 403 disabled account, 401 subscription preservation, and cross-user shared-device auto-unsubscribe"
    requirement: PUSH-04
    verification:
      - kind: automated-test
        ref: "node --test tests/push-client.test.cjs"
        status: passed
    human_judgment: false
  - id: pwa-html-wiring
    description: "Web App Manifest and Apple Home Screen meta/icon links across index.html, tracker.html, and invoices.html, with assets/js/push.js loaded only on authenticated pages before requireSession()"
    requirement: PUSH-01
    verification:
      - kind: automated-test
        ref: "node --test tests/push-client.test.cjs"
        status: passed
    human_judgment: false

# Metrics
duration: 5min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 03: Client Web Push Lifecycle & HTML Wiring Summary

**Client Web Push manager (`window.LuminosityPush`), ordered logout/`403` subscription cleanup with `401` preservation, shared-device browser isolation, deduplicated boot/tray reconciliation, PWA manifest/Apple Home Screen HTML wiring, and 36/36 passing Phase 5 automated tests**

## Performance

- **Duration:** 5 min (289s)
- **Started:** 2026-12-23T10:26:34Z
- **Completed:** 2026-12-23T10:31:23Z
- **Tasks:** 3
- **Files created:** 2
- **Files modified:** 7

## Accomplishments

- Created `assets/js/push.js` (`window.LuminosityPush`) following Luminosity's zero-build ES6+ IIFE pattern with browser-level `luminosity:push_owner_user_id` / `luminosity:push_registered_endpoint` tracking, `/sw.js` registration, `/api/config` VAPID discovery, iOS standalone detection, shared-device isolation, deduplicated boot/tray reconciliation with silent server auto-re-registration and `reconnect-error` fallback, `luminosity:push-subscription-changed` rotation sync, explicit user-gesture `subscribe()`/`unsubscribe()` (with local rollback on server failure), and 3000ms timeout-guarded `cleanupOnLogout()`.
- Updated `assets/js/auth.js` so `logout({ unsubscribePush: true })` runs `LuminosityPush.cleanupOnLogout(session)` strictly before `POST /api/auth/logout` and local cache wipes; differentiated `403` disabled accounts (`unsubscribePush: true`) from routine `401` expiry (`unsubscribePush: false`) in `refreshSession()` and `verifyServerSession()`.
- Wired `{ unsubscribePush: true }` logout clicks and non-blocking `LuminosityPush.initOnBoot()` into `assets/js/tracker-app.js` and `assets/js/invoices.js`, and added `LuminosityPush.reconcile({ reason: 'tray-open' })` to `toggleRemindersTray()` in `assets/js/tracker-reminders.js`.
- Added `/manifest.webmanifest`, `theme-color` (`#12100e`), and Apple Home Screen meta/icon links (`apple-touch-icon-180.png`, `icon-192.png`) across `index.html`, `tracker.html`, and `invoices.html`, loading `assets/js/push.js` exclusively on authenticated pages (`tracker.html`, `invoices.html`) strictly before `LuminosityAuth.requireSession()`.
- Created an 11-test Node VM client suite (`tests/push-client.test.cjs`) and verified all 36 tests pass across the complete Phase 5 suite (`tests/push-pipeline.test.cjs`, `tests/push-sw.test.cjs`, `tests/push-client.test.cjs`) via both `node --test` and `npm run test:push`.

## Task Commits

Each task was committed atomically:

1. **Task 1: Create client Web Push manager module (assets/js/push.js)** - `361ab67` (`feat`)
2. **Task 2: Wire logout/403/401 push cleanup in auth.js and boot/tray hooks in Tracker and Invoices** - `bfc65ed` (`feat`)
3. **Task 3: Add PWA manifest/Apple tags to HTML entry points and create client push test suite** - `ffcbf6a` (`feat`)

## Files Created/Modified

- `assets/js/push.js` — Browser Web Push lifecycle manager (`window.LuminosityPush`) handling SW registration, VAPID config, iOS standalone checks, shared-device isolation, boot/tray reconciliation, rotation sync, explicit subscribe/unsubscribe, and timeout-guarded logout cleanup.
- `assets/js/auth.js` — Added `options.unsubscribePush` cleanup ordering before `POST /api/auth/logout` and separated `403` account deactivation from routine `401` expiry in `refreshSession()` and `verifyServerSession()`.
- `assets/js/tracker-app.js` — Passed `{ unsubscribePush: true }` on `#logoutBtn` click and invoked non-blocking `LuminosityPush.initOnBoot()` in `bootTracker()`.
- `assets/js/tracker-reminders.js` — Triggered non-blocking `LuminosityPush.reconcile({ reason: 'tray-open' })` when opening the Reminders tray.
- `assets/js/invoices.js` — Passed `{ unsubscribePush: true }` on `#logoutBtn` click and invoked non-blocking `LuminosityPush.initOnBoot()` in `init()`.
- `index.html` — Linked `/manifest.webmanifest`, `theme-color`, and Apple Home Screen meta/icon tags without loading `assets/js/push.js` or registering `/sw.js`.
- `tracker.html` — Linked `/manifest.webmanifest`, `theme-color`, Apple Home Screen meta/icon tags, and `<script src="assets/js/push.js"></script>` prior to `requireSession()`.
- `invoices.html` — Linked `/manifest.webmanifest`, `theme-color`, Apple Home Screen meta/icon tags, and `<script src="assets/js/push.js"></script>` prior to `requireSession()`.
- `tests/push-client.test.cjs` — Automated 11-test Node VM client push verification suite covering logout ordering/offline/timeout, `401` vs `403`, shared-device isolation, concurrent reconciliation & failure/drop recovery, rotation message sync, explicit subscribe/rollback/unsubscribe, and HTML wiring.

## Decisions Made

- Combined `AbortController` abort signaling with `Promise.race(fetchPromise, timeoutPromise)` inside `deleteFromServer()` so logout cleanup is guaranteed to finish within ~3000ms and execute local `subscription.unsubscribe()` in `finally` regardless of offline state or stalled network responses.
- Ran `enforceSharedDeviceIsolation()` before VAPID config or permission checks inside `reconcile()` so switching users on a shared browser always unsubscribes the prior user's local `PushSubscription` immediately even if the server config is temporarily unavailable.
- Placed `<script src="assets/js/push.js"></script>` before the inline `LuminosityAuth.requireSession()` script in `tracker.html` and `invoices.html` so a `403` disabled-account logout during initial page guard can invoke `LuminosityPush.cleanupOnLogout()` cleanly.

## Deviations from Plan

None - plan executed exactly as written. (Added one extra unit test in `tests/push-client.test.cjs` verifying explicit `subscribe()` rollback and `unsubscribe()` behavior alongside all required test scenarios.)

## Issues Encountered

None.

## User Setup Required

None for this plan (manual Supabase SQL execution and Vercel `VAPID_*` environment variables were documented in `05-USER-SETUP.md` during Plan 05-01).

## Next Phase Readiness

- Phase 5 Web Push foundation (backend schema + VAPID fan-out + PWA manifest/icons + root push-only `/sw.js` + client `window.LuminosityPush` lifecycle + 36 automated tests) is complete and ready for Phase 6 (Reminders bell/tray opt-in controls, per-type preference toggles, and Send Test Notification UI).
- Phase 6 UI can bind directly to `window.LuminosityPush.getState()`, `studio:push-state-change`, `window.LuminosityPush.subscribe()`, `window.LuminosityPush.unsubscribe()`, and `window.LuminosityPush.isIosNeedsInstall()`.

## Self-Check: PASSED

- Verified all created and modified files (`assets/js/push.js`, `assets/js/auth.js`, `assets/js/tracker-app.js`, `assets/js/tracker-reminders.js`, `assets/js/invoices.js`, `index.html`, `tracker.html`, `invoices.html`, `tests/push-client.test.cjs`) exist on disk.
- Verified all 3 task commits (`361ab67`, `bfc65ed`, `ffcbf6a`) are ancestors of `HEAD` on `v0.1.0-alpha`.
- Verified `node --test tests/push-pipeline.test.cjs tests/push-sw.test.cjs tests/push-client.test.cjs` and `npm run test:push` exit 0 with 36/36 tests passing (0 failed, 0 skipped).
- Verified zero stubs, zero `indexedDB` accesses, and zero undocumented threat surfaces.

---
*Phase: 05-web-push-foundation-schema-vapid-delivery-pipeline*
*Completed: 2026-12-23*
