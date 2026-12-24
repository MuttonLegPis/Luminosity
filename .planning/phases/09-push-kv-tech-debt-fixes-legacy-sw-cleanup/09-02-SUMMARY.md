---
phase: 09-push-kv-tech-debt-fixes-legacy-sw-cleanup
plan: 02
subsystem: service-worker-and-push-client
tags: [service-worker, web-push, notificationclick, legacy-sw-cleanup, scope-isolation]
status: complete
one_liner: "Eliminated warm-tab reload on notificationclick when postMessage succeeds while keeping sanitized !messaged navigate fallback (DEBT-03), and enforced strict /luminosity/ SW lookup with one-time legacy root /sw.js cleanup (DEBT-04)."
requirements_completed:
  - DEBT-03
  - DEBT-04
files_modified:
  - luminosity/sw.js
  - luminosity/scripts/push/client.js
  - tests/push/sw.test.cjs
  - tests/push/client.test.cjs
commits: 2
plan_head_before: 2780b3cf39ad5659ae9d8b6b0d460fc8db4f8616
plan_head_after: 8cf06a0e3e3b4f2ad780441a6e8719feca77ae3d
actuals:
  tokens: 5779
  tasks: 3
  commits: 2
deviations: []
verification:
  command: "npm test && npm run test:push && Phase 09 static contract audit"
  passed: 118
  failed: 0
  skipped: 0
  audit: "PHASE_09_AUDIT_OK"
completed: "2026-12-24"
---

# Phase 09 Plan 02: SW Warm-Tab Click & Legacy Root SW Cleanup Summary

## One-Liner

Eliminated warm-tab reload on `notificationclick` when `postMessage` succeeds while keeping sanitized `!messaged` `navigate()` fallback (`DEBT-03`), and enforced strict `/luminosity/` Service Worker lookup with one-time legacy root `/sw.js` cleanup (`DEBT-04`).

## Tasks Completed

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Eliminate warm-tab reload on `notificationclick` when `postMessage` succeeds while keeping `!messaged` `navigate()` fallback (`DEBT-03`) | `034fb61` | `luminosity/sw.js`, `tests/push/sw.test.cjs` |
| 2 | Enforce strict `getRegistration('/luminosity/')` and one-time legacy root `/sw.js` cleanup (`DEBT-04`) | `8cf06a0` | `luminosity/scripts/push/client.js`, `tests/push/client.test.cjs` |
| 3 | Run full Phase 9 regression suite and static contract verification (`DEBT-01..DEBT-04`) | *(verification only)* | `npm test`, `npm run test:push`, static audit |

## What Was Built

### DEBT-03: Warm-Tab `notificationclick` No-Reload with `!messaged` Fallback
- **`luminosity/sw.js`**: Guarded `trackerClient.navigate(targetUrl)` inside `if (focused || messaged)` behind `!messaged && typeof trackerClient.navigate === 'function' && hasDifferentQuery(trackerClient.url, targetUrl)`. When `postMessage` succeeds on an open `/luminosity/tracker` tab, `tracker/app.js` handles the deep link in-place with zero full-page reload. When `focus()` succeeds but `postMessage` throws or is unavailable, `navigate(targetUrl)` runs with the already-sanitized relative URL from `sanitizeRelativeUrl(rawData.url)`. When both fail, `clients.openWindow(targetUrl)` remains the fallback.
- **`tests/push/sw.test.cjs`**: Updated warm-tab and `focus()`-rejection assertions to verify `navigatedUrls` is `[]` when `postMessage` succeeds, and added a 4-case fallback regression test covering throwing `postMessage`, missing `postMessage`, unsafe external/protocol-relative URL sanitization, and same-query skip.

### DEBT-04: Strict `/luminosity/` SW Lookup & One-Time Legacy Root `/sw.js` Cleanup
- **`luminosity/scripts/push/client.js`**:
  - Added `isLegacyRootRegistration(reg)` matching strictly `origin + '/'` (or `'/'` when origin is absent), never `/luminosity/` or sibling scopes like `/special/`.
  - Removed the unscoped `navigator.serviceWorker.getRegistration()` fallback from `getExistingRegistration()`, querying strictly `getRegistration(SW_SCOPE)` and returning `null` if a legacy root registration is matched.
  - Added idempotent one-time `cleanupLegacyRootServiceWorker()` (exported on `window.LuminosityPush` and invoked from `initOnBoot()` before `registerServiceWorker()`), which best-effort deletes and unsubscribes any legacy root push subscription, clears `luminosity:push_registered_endpoint` / `luminosity:push_owner_user_id` only if they matched that legacy endpoint, and unregisters the legacy root Service Worker without throwing when `getRegistrations` is missing or rejects.
- **`tests/push/client.test.cjs`**: Updated mock `location.origin` and default registration scope to `https://luminavfilms.com/luminosity/`, tracked `getRegistrationCalls`, and added 4 TDD regression tests covering strict `/luminosity/` lookup, legacy root cleanup with `/luminosity/` and `/special/` non-interference plus one-time idempotency, active `/luminosity/` localStorage marker preservation, and graceful degradation when `getRegistrations` is absent/rejects or `unregister()` rejects.

## Verification

- `node --test tests/push/sw.test.cjs` — **11/11 passed, 0 failed, 0 skipped**
- `node --test tests/push/client.test.cjs` — **21/21 passed, 0 failed, 0 skipped**
- `npm test` — **118/118 passed, 0 failed, 0 skipped**
- `npm run test:push` — **118/118 passed, 0 failed, 0 skipped**
- Cross-file Phase 09 static contract audit (`DEBT-01..DEBT-04` + persistent storage keys) — **`PHASE_09_AUDIT_OK`**

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- All modified files exist on disk (`luminosity/sw.js`, `luminosity/scripts/push/client.js`, `tests/push/sw.test.cjs`, `tests/push/client.test.cjs`).
- Both task commits (`034fb61`, `8cf06a0`) are ancestors of `HEAD`.
- Zero regressions across all 118 automated tests.
