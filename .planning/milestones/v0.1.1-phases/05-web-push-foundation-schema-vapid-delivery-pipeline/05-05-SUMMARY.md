---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 05
subsystem: pwa-client
tags: [web-push, service-worker, open-redirect, shared-device-isolation, offline-resilience, gap-closure]

requires:
  - phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
    provides: "Baseline sw.js, manifest/icons, assets/js/push.js, and Tracker/Invoices integration from Plans 05-02 and 05-03"
provides:
  - "WHATWG same-origin sanitizeRelativeUrl() blocking ASCII control-char and backslash open redirects in sw.js (CR-02)"
  - "Resilient notificationclick focus()/postMessage() try/catch with clients.openWindow() fallback and waitUntil-wrapped skipWaiting() in sw.js (WR-06, IN-01)"
  - "Strict unowned browser PushSubscription unsubscribe in enforceSharedDeviceIsolation() and exact owner matching in reconcile() in assets/js/push.js (CR-04)"
  - "Active Service Worker wait via navigator.serviceWorker.ready before pushManager.subscribe() in assets/js/push.js (WR-02)"
  - "Uncached { ok: false } offline/5xx /api/config classification preserving owned local subscription state as reconnect-error in assets/js/push.js (WR-05)"
  - "Pre-overwrite previousEndpoint preservation on pushsubscriptionchange rotation when oldEndpoint is empty in assets/js/push.js (WR-08)"
  - "Non-blocking fire-and-forget LuminosityPush.initOnBoot() outside Promise.all in bootTracker() in assets/js/tracker-app.js (WR-03)"
  - "Expanded SW (10 tests) and client push (16 tests) regression suites in tests/push-sw.test.cjs and tests/push-client.test.cjs (51/51 total Phase 5 tests passing)"
affects:
  - 06-reminders-tray-opt-in-preferences-test-notification
  - 07-daily-scheduled-dispatch-notification-deep-link

actuals:
  tokens: 6578
  tasks: 3
  commits: 3
  plan_head_before: "ab63e087e84e4da5995e1ad99d7bf905f2601c2e"
  plan_head_after: "1d6489f08025fd988864330962c7d6f6bae76686"

tech-stack:
  added: []
  patterns:
    - "Service Worker URL sanitizer rejects ASCII control characters and backslashes and validates WHATWG URL same-origin resolution against a fixed sentinel origin"
    - "Shared-device push isolation treats any local PushSubscription lacking an exact storedOwner === activeUserId match as unowned and unsubscribes it immediately"
    - "First-visit subscribe() waits for navigator.serviceWorker.ready when registration.active is null before calling pushManager.subscribe()"
    - "loadPushConfig() distinguishes transport/5xx errors ({ ok: false }, uncached) from genuine 200 { pushConfigured: false } responses so offline states map to reconnect-error instead of unconfigured"

key-files:
  created: []
  modified:
    - sw.js
    - assets/js/push.js
    - assets/js/tracker-app.js
    - tests/push-sw.test.cjs
    - tests/push-client.test.cjs

key-decisions:
  - "Reject ASCII control chars (\\u0000-\\u001f, \\u007f) and backslashes in sw.js sanitizeRelativeUrl() and verify parsed.origin === 'https://luminosity.local' before accepting notification target URLs"
  - "Treat any pre-existing local PushSubscription without a matching luminosity:push_owner_user_id as stale/unowned in enforceSharedDeviceIsolation() and require exact storedOwner === activeUser.id in reconcile()"
  - "Invoke LuminosityPush.initOnBoot().catch(() => {}) fire-and-forget outside Promise.all after renderAll() in bootTracker() so slow SW/push network calls never stall Tracker hydration"
  - "Return uncached { ok: false } from loadPushConfig() on network or 5xx errors and map !cfg.ok to reconnect-error (preserving owned localSub subscribed: true) in reconcile() and subscribe()"

patterns-established:
  - "notificationclick wraps trackerClient.focus() and postMessage() independently in try/catch and falls back to clients.openWindow(targetUrl) only when both fail"
  - "handleSubscriptionChangedMessage() snapshots previousEndpoint from PUSH_REGISTERED_ENDPOINT_KEY before writing nextEndpoint so Firefox/Safari rotations with empty oldEndpoint still prune orphaned server rows"

requirements-completed:
  - PUSH-01
  - PUSH-03
  - PUSH-04

coverage:
  - deliverable: "WHATWG same-origin sanitizeRelativeUrl(), resilient notificationclick focus/openWindow fallback, and waitUntil-wrapped skipWaiting()"
    file: "sw.js"
    status: verified
    verification: "node --check sw.js && node --test tests/push-sw.test.cjs (10/10 passing covering CR-02, WR-06, IN-01)"
  - deliverable: "Strict unowned localSub isolation, active-SW ready wait, offline /api/config reconnect-error handling, and pre-overwrite previousEndpoint rotation cleanup"
    file: "assets/js/push.js"
    status: verified
    verification: "node --check assets/js/push.js && node --test tests/push-client.test.cjs (16/16 passing covering CR-04, WR-02, WR-05, WR-08)"
  - deliverable: "Non-blocking fire-and-forget LuminosityPush.initOnBoot() outside Promise.all in bootTracker()"
    file: "assets/js/tracker-app.js"
    status: verified
    verification: "node --check assets/js/tracker-app.js && node --test tests/push-client.test.cjs (WR-03 bootTracker static/structural test passing)"
  - deliverable: "Service Worker regression tests for CR-02, WR-06, and IN-01"
    file: "tests/push-sw.test.cjs"
    status: verified
    verification: "node --test tests/push-sw.test.cjs — 10 pass, 0 fail, 0 skipped"
  - deliverable: "Client push regression tests for CR-04, WR-02, WR-03, WR-05, and WR-08"
    file: "tests/push-client.test.cjs"
    status: verified
    verification: "node --test tests/push-client.test.cjs (16 pass, 0 fail) && npm run test:push (51 pass, 0 fail, 0 skipped)"

duration: 4min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 05: Service Worker & Client Push Gap-Closure Hardening Summary

**WHATWG same-origin `sw.js` URL sanitizer blocking control-character/backslash open redirects, resilient `notificationclick` focus/openWindow fallback, strict unowned shared-device `PushSubscription` isolation, active-SW wait before `subscribe()`, non-blocking `bootTracker()` hydration, offline `/api/config` `reconnect-error` recovery, and fallback rotation `previousEndpoint` server cleanup**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-23T17:00:50Z
- **Completed:** 2026-12-23T17:04:28Z
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments

- Hardened `sw.js` (`CR-02`, `WR-06`, `IN-01`) while keeping it strictly push-only (zero `fetch` listeners, zero Cache API/IndexedDB): `sanitizeRelativeUrl()` rejects ASCII control characters (`\u0000-\u001f`, `\u007f`) and backslashes and validates same-origin WHATWG URL resolution against `https://luminosity.local`, `notificationclick` isolates `trackerClient.focus()` and `postMessage()` inside `try/catch` with `clients.openWindow(targetUrl)` fallback when both fail, and `install` passes `sw.skipWaiting()` into `event.waitUntil()`.
- Hardened `assets/js/push.js` and `assets/js/tracker-app.js` (`CR-04`, `WR-02`, `WR-03`, `WR-05`, `WR-08`): `enforceSharedDeviceIsolation()` unsubscribes any pre-existing browser `PushSubscription` lacking an exact `storedOwner === activeUserId` match and `reconcile()` requires `storedOwner === activeUser.id`; `subscribe()` awaits `navigator.serviceWorker.ready` when `registration.active` is null; `bootTracker()` invokes `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget outside `Promise.all` after `renderAll()`; `loadPushConfig()` returns uncached `{ ok: false }` on network/5xx errors mapped to `reconnect-error` (preserving owned `subscribed: true`); and `handleSubscriptionChangedMessage()` reads `previousEndpoint` before overwriting `PUSH_REGISTERED_ENDPOINT_KEY`.
- Expanded automated regression suites in `tests/push-sw.test.cjs` (10 passing tests) and `tests/push-client.test.cjs` (16 passing tests), passing the full Phase 5 suite (`npm run test:push` — 51/51 pass, 0 fail, 0 skipped).

## Task Commits

Each task was committed atomically:

1. **Task 1 (tracer): Harden sw.js URL sanitization, notificationclick focus fallback, and install waitUntil with regression tests** - `0b06348` (fix)
2. **Task 2: Fix unowned shared-device isolation, active-SW wait, non-blocking Tracker boot, offline /api/config state, and rotation oldEndpoint capture** - `f9839fc` (fix)
3. **Task 3: Add client regression tests for CR-04, WR-02, WR-03, WR-05, and WR-08 in tests/push-client.test.cjs and run full Phase 5 suite** - `1d6489f` (test)

## Files Created/Modified

- `sw.js` - Hardened `sanitizeRelativeUrl()` (control-char/backslash + WHATWG sentinel origin check), `event.waitUntil(skipPromise)` in `install`, and `try/catch`-isolated `focus()`/`postMessage()` with `openWindow()` fallback in `notificationclick`.
- `assets/js/push.js` - Strict unowned `PushSubscription` cleanup in `enforceSharedDeviceIsolation()` + `storedOwner === activeUser.id` in `reconcile()`, `navigator.serviceWorker.ready` active-SW wait in `subscribe()`, `{ ok: true | false }` uncached failure handling in `loadPushConfig()` + `reconnect-error` classification in `reconcile()`/`subscribe()`, and pre-overwrite `previousEndpoint` snapshot in `handleSubscriptionChangedMessage()`.
- `assets/js/tracker-app.js` - Moved `window.LuminosityPush.initOnBoot().catch(() => {})` outside `await Promise.all([...])` in `bootTracker()` so `renderAll()` is never blocked by push/SW initialization.
- `tests/push-sw.test.cjs` - Asserted `installRes.waitCount === 1`, added control-char/backslash URL bypass assertions across `push` and `notificationclick`, and added `trackerClient.focus()` rejection + `openWindow()` fallback tests.
- `tests/push-client.test.cjs` - Extended `createBrowserEnv()` with `registrationActive` and `serviceWorkerReady` options and added 5 dedicated regression tests covering `CR-04`, `WR-02`, `WR-03`, `WR-05`, and `WR-08`.

## Decisions Made

- Kept `sw.js` strictly push-only (zero `fetch` listeners, zero Cache API/IndexedDB) while normalizing sanitized relative paths via `new URL(trimmed, 'https://luminosity.local')` capped at 512 chars.
- Preserved `state.pushConfigured` and `hasOwnedSub` (`subscribed: true`, `endpoint: localSub.endpoint`, `serverSynced: false`) on transient offline/5xx `/api/config` failures so Phase 6 UI displays a reconnect state instead of falsely showing notifications as unconfigured.
- Invoked `LuminosityPush.initOnBoot().catch(() => {})` immediately after `renderAll()` outside `Promise.all` in `bootTracker()`, matching `assets/js/invoices.js`'s fire-and-forget pattern.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no additional external configuration beyond `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md`. Real-device closed-app push delivery, iOS Home Screen standalone install/badge rendering, and live cross-account shared-browser testing remain queued for post-deploy human verification.

## Next Phase Readiness

- All Service Worker and client push gaps from `05-VERIFICATION.md` and `05-REVIEW.md` (`CR-02` SW, `CR-04`, `WR-02`, `WR-03`, `WR-05`, `WR-06`, `WR-08`, `IN-01`) are closed and verified with 51/51 passing tests across `tests/push-pipeline.test.cjs`, `tests/push-sw.test.cjs`, and `tests/push-client.test.cjs`.
- Phase 5 gap-closure plans (`05-04` and `05-05`) are complete; ready for Phase 5 re-verification and Phase 6 Reminders tray opt-in/preferences/test-send UI.

## Self-Check: PASSED

- Files verified present: `sw.js`, `assets/js/push.js`, `assets/js/tracker-app.js`, `tests/push-sw.test.cjs`, `tests/push-client.test.cjs`.
- Commits verified ancestors of `HEAD`: `0b06348`, `f9839fc`, `1d6489f`.
- Verification commands passed: `node --check sw.js && node --check assets/js/push.js && node --check assets/js/tracker-app.js`, `node --test tests/push-sw.test.cjs` (10 pass, 0 fail), `node --test tests/push-client.test.cjs` (16 pass, 0 fail), `npm run test:push` (51 pass, 0 fail, 0 skipped).
