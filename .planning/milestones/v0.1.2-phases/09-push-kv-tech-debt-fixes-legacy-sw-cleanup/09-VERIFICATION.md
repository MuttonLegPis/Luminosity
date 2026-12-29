---
phase: 09-push-kv-tech-debt-fixes-legacy-sw-cleanup
verified: 2026-12-24T07:50:00Z
status: passed
score: 9/9 must-haves verified
behavior_unverified: 0
overrides_applied: 0
---

# Phase 09: Push & KV Tech-Debt Fixes & Legacy SW Cleanup Verification Report

**Phase Goal:** Close all non-blocking tech debt identified during v0.1.1/v0.1.2 verification: preserve `push:prefs` and `reminders:prefs` across full studio backup restores (`DEBT-01`), preserve `luminosity:pending_project_id` on passive `401` session expiry while clearing on explicit logout/`403` (`DEBT-02`), eliminate warm-tab reload on `notificationclick` when `postMessage` succeeds (`DEBT-03`), and enforce strict `/luminosity/` SW lookup with one-time legacy root `/sw.js` cleanup (`DEBT-04`).
**Verified:** 2026-12-24T07:50:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Restoring a full studio backup (`replace_invoice_kv` with `p_replace_existing => true`) preserves `push:prefs` and `reminders:prefs` in PostgreSQL, browser `localStorage`, and the REST fallback delete path while still replacing ordinary `invoiceApp:*` keys. | ✓ VERIFIED | `database/schema.sql:655` (`delete from public.studio_kv where user_id = v_uid and key not in ('push:prefs', 'reminders:prefs')`), `luminosity/scripts/core/db.js:25` (`PROTECTED_KV_KEYS`), `db.js:1964-1968` (`localStorage` wipe), `db.js:2022-2027` (PostgREST fallback `.neq('key', 'push:prefs').neq('key', 'reminders:prefs')`); verified by 4 passing tests in `tests/push/kv-restore.test.cjs`. |
| 2 | Stale backup JSON payloads containing `push:prefs` or `reminders:prefs` cannot overwrite active push or reminder preferences. | ✓ VERIFIED | `database/schema.sql:672` (`and r.key not in ('push:prefs', 'reminders:prefs')`) and `luminosity/scripts/core/db.js:1980` (`PROTECTED_KV_KEYS.has(relKey)` skip in `invMap` loop); verified by `tests/push/kv-restore.test.cjs`. |
| 3 | Passive `401` session or refresh-token expiry preserves a sanitized `luminosity:pending_project_id` and redirects to `/luminosity/login?project=<id>` so re-login still opens the target project. | ✓ VERIFIED | `luminosity/scripts/core/auth.js:450-457,493,517-519,616,725-727,745-747` (`preservePendingProject: true` on `401` and `pageshow` bfcache expiry); verified by `tests/push/deeplink.test.cjs`. |
| 4 | Explicit logout (`unsubscribePush: true` or default `logout()`) and `403` disabled-account revocation always clear `luminosity:pending_project_id` and redirect to `/luminosity/login` without `?project=`. | ✓ VERIFIED | `luminosity/scripts/core/auth.js:450-457` (`!shouldUnsubscribePush` defense-in-depth guard), `auth.js:522` (`403` in `refreshSession`), `auth.js:621` (`403` in `verifyServerSession`); verified by 6 negative/positive tests in `tests/push/deeplink.test.cjs`. |
| 5 | Clicking a Web Push notification while a same-origin `/luminosity/tracker` tab is already open focuses the tab and posts `luminosity:notification-click` without calling `trackerClient.navigate(targetUrl)` when `postMessage` succeeds. | ✓ VERIFIED | `luminosity/sw.js:239-247` (`if (!messaged && typeof trackerClient.navigate === 'function' && hasDifferentQuery(trackerClient.url, targetUrl))`); verified by `tests/push/sw.test.cjs`. |
| 6 | When an open Tracker tab is focused but `postMessage` throws or is unavailable, `notificationclick` falls back to `trackerClient.navigate(targetUrl)` using the sanitized relative URL, and falls back to `clients.openWindow(targetUrl)` when both focus and `postMessage` fail. | ✓ VERIFIED | `luminosity/sw.js:198,239-253` (`sanitizeRelativeUrl(rawData.url)`, `!messaged` navigate fallback, `openWindow(targetUrl)`); verified by `tests/push/sw.test.cjs`. |
| 7 | `LuminosityPush.getExistingRegistration()` queries `navigator.serviceWorker.getRegistration('/luminosity/')` strictly with zero unscoped `getRegistration()` fallback and ignores any legacy root scope registration. | ✓ VERIFIED | `luminosity/scripts/push/client.js:196-219` (`isLegacyRootRegistration`, strict `getRegistration(SW_SCOPE)`, zero unscoped `getRegistration()` calls); verified by `tests/push/client.test.cjs`. |
| 8 | `LuminosityPush.initOnBoot()` performs a safe, one-time cleanup of any legacy root `/sw.js` registration (`scope === origin + '/'`) without touching `/luminosity/` or other scoped registrations and without throwing when `getRegistrations()` is unavailable. | ✓ VERIFIED | `luminosity/scripts/push/client.js:221-290,1356-1363` (`cleanupLegacyRootServiceWorker` invoked in `initOnBoot()` before `registerServiceWorker()`, exported on `window.LuminosityPush`); verified by 4 tests in `tests/push/client.test.cjs`. |
| 9 | The full `npm test` and `npm run test:push` suite passes 100% across all Phase 9 fixes with zero regressions. | ✓ VERIFIED | Independently executed `npm test` and `npm run test:push` — **118/118 passed, 0 failed, 0 skipped**. |

**Score:** 9/9 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `database/schema.sql` | Multi-tenant `public.replace_invoice_kv` RPC excluding `push:prefs` and `reminders:prefs` from delete and insert | ✓ VERIFIED | Lines 637-675: `v_uid := auth.uid()`, `user_id = v_uid`, `not in ('push:prefs', 'reminders:prefs')` in both delete and insert. |
| `luminosity/scripts/core/db.js` | `PROTECTED_KV_KEYS` exclusion in `replaceInvoiceKV` localStorage wipe, `invMap` ingestion, and PostgREST fallback delete | ✓ VERIFIED | Lines 25, 1953-2045: all three layers preserve `push:prefs` and `reminders:prefs` while maintaining `user_id` scoping. |
| `luminosity/scripts/core/auth.js` | `logout({ preservePendingProject })` strictly on passive `401` expiry with `!shouldUnsubscribePush` guard | ✓ VERIFIED | Lines 448-495, 517-524, 613-623, 725-748: passive `401` preserves sanitized `?project=`; explicit logout and `403` clear it. |
| `luminosity/sw.js` | Warm-tab `notificationclick` skips `navigate()` when `messaged === true` while keeping `!messaged` fallback | ✓ VERIFIED | Lines 239-253: guarded by `!messaged && typeof trackerClient.navigate === 'function' && hasDifferentQuery(...)`. |
| `luminosity/scripts/push/client.js` | Strict `getRegistration(SW_SCOPE)` and one-time `cleanupLegacyRootServiceWorker()` in `initOnBoot()` | ✓ VERIFIED | Lines 196-290, 1356-1366: zero unscoped `getRegistration()` calls; legacy root cleanup wired in `initOnBoot()`. |
| `tests/push/kv-restore.test.cjs` | SQL contract + VM behavioral tests for `DEBT-01` | ✓ VERIFIED | 4/4 tests passing. |
| `tests/push/deeplink.test.cjs` | Positive passive-`401` and negative shared-device security tests for `DEBT-02` | ✓ VERIFIED | 10/10 tests passing (6 new DEBT-02 tests). |
| `tests/push/sw.test.cjs` | Warm-tab no-reload and `!messaged` navigate fallback tests for `DEBT-03` | ✓ VERIFIED | 11/11 tests passing. |
| `tests/push/client.test.cjs` | Strict `/luminosity/` lookup and legacy root SW cleanup tests for `DEBT-04` | ✓ VERIFIED | 21/21 tests passing (4 new DEBT-04 tests). |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `luminosity/scripts/core/db.js` | `database/schema.sql` | `replaceInvoiceKV` calls `rpc('replace_invoice_kv')` and mirrors key exclusion in `localStorage` + PostgREST fallback | ✓ WIRED | Verified at `db.js:2010-2030` and `schema.sql:655,672`. |
| `luminosity/scripts/core/auth.js` | `luminosity/index.html` | Passive `401` logout redirects to `PORTAL_URL + '?project=' + encodeURIComponent(pendingId)` while explicit logout and `403` redirect to `PORTAL_URL` | ✓ WIRED | Verified at `auth.js:493`. |
| `luminosity/sw.js` | `luminosity/scripts/tracker/app.js` | Warm-tab `notificationclick` posts `SW_MESSAGE_NOTIFICATION_CLICK` without calling `navigate()` | ✓ WIRED | Verified at `sw.js:228-247`. |
| `luminosity/scripts/push/client.js` | `luminosity/sw.js` | `initOnBoot()` runs `cleanupLegacyRootServiceWorker()` once before `registerServiceWorker()` | ✓ WIRED | Verified at `client.js:1356-1363`. |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full unit test suite | `npm test` | `118 pass, 0 fail, 0 skipped` | ✓ PASS |
| Push test suite | `npm run test:push` | `118 pass, 0 fail, 0 skipped` | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| `DEBT-01` | `09-01-PLAN.md` | Preserve `push:prefs` and `reminders:prefs` across full studio backup restores (`database/schema.sql` + `db.js`) | ✓ SATISFIED | Verified in `database/schema.sql`, `luminosity/scripts/core/db.js`, and `tests/push/kv-restore.test.cjs`. |
| `DEBT-02` | `09-01-PLAN.md` | Preserve `luminosity:pending_project_id` on passive `401` expiry; clear on explicit logout and `403` | ✓ SATISFIED | Verified in `luminosity/scripts/core/auth.js` and `tests/push/deeplink.test.cjs`. |
| `DEBT-03` | `09-02-PLAN.md` | Eliminate warm-tab `notificationclick` reload when `postMessage` succeeds while keeping `!messaged` `navigate()` fallback | ✓ SATISFIED | Verified in `luminosity/sw.js` and `tests/push/sw.test.cjs`. |
| `DEBT-04` | `09-02-PLAN.md` | Strict `getRegistration('/luminosity/')` lookup and one-time legacy root `/sw.js` cleanup | ✓ SATISFIED | Verified in `luminosity/scripts/push/client.js` and `tests/push/client.test.cjs`. |

### Anti-Patterns Found

None. Zero stubs, zero unresolved debt markers (`TBD`/`FIXME`/`XXX`), zero unscoped `getRegistration()` calls, and zero regressions across all 118 tests.

### Operational Deployment Note (Supabase SQL Editor)

> **Manual production step required:** Re-run the idempotent `database/schema.sql` script in the production **Supabase Dashboard -> SQL Editor -> New query -> Run**. Because `public.replace_invoice_kv` uses `create or replace function`, it updates in-place with zero downtime so production PostgreSQL preserves `push:prefs` and `reminders:prefs` during full studio backup restores.

### Gaps Summary

No gaps found. All 4 Phase 09 requirements (`DEBT-01`, `DEBT-02`, `DEBT-03`, `DEBT-04`) and all 9 observable truths are verified against the live codebase with 118/118 automated tests passing.

---

_Verified: 2026-12-24T07:50:00Z_
_Verifier: the agent (gsd-verifier)_
