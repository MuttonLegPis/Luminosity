---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
verified: 2026-12-23T17:31:18Z
status: human_needed
score: 10/10 must-haves verified
covered_files:
  - ".gitignore"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-01-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-01-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-02-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-02-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-03-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-03-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-04-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-04-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-05-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-05-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-06-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-06-SUMMARY.md"
  - ".vercelignore"
  - "api/_lib/auth.js"
  - "api/_lib/push.js"
  - "api/config.js"
  - "api/push/subscriptions.js"
  - "assets/images/icons/apple-touch-icon-180.png"
  - "assets/images/icons/badge-72.png"
  - "assets/images/icons/icon-192.png"
  - "assets/images/icons/icon-512.png"
  - "assets/js/auth.js"
  - "assets/js/invoices.js"
  - "assets/js/push.js"
  - "assets/js/tracker-app.js"
  - "assets/js/tracker-reminders.js"
  - "index.html"
  - "invoices.html"
  - "manifest.webmanifest"
  - "package-lock.json"
  - "package.json"
  - "supabase-schema.sql"
  - "sw.js"
  - "tests/push-client.test.cjs"
  - "tests/push-pipeline.test.cjs"
  - "tests/push-sw.test.cjs"
  - "tracker.html"
  - "vercel.json"
covered_digest: "v4:sha256:2aefc9457c652acbadee3e4132b5ddc39d880c5d95949f65179931aa4967841f"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 8/10
  gaps_closed:
    - "Root sw.js registers install, activate, push (registration.showNotification inside event.waitUntil with privacy-safe fallback & relative URL validation), notificationclick, and pushsubscriptionchange with zero fetch listeners and zero IndexedDB auth storage"
    - "Default notification payloads built by api/_lib/push.js exclude client PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Apply updated supabase-schema.sql in the Supabase SQL Editor, generate VAPID keys via `npx web-push generate-vapid-keys`, configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT in Vercel Project Settings, and deploy. Verify GET /api/config returns 200 with pushConfigured: true and vapidPublicKey (zero private key/subject fields), verify pg_constraint shows all three chk_push_subscriptions_% constraints, and confirm an authenticated user cannot read/delete another user's rows or directly INSERT/UPDATE public.push_subscriptions."
    expected: "public.push_subscriptions exists with strict auth.uid() = user_id RLS, updated host-boundary-anchored CHECK constraints, and revoked direct authenticated writes; /api/config exposes public VAPID metadata cleanly; /sw.js serves with Cache-Control: no-cache, no-store, must-revalidate."
    why_human: "Requires live Supabase PostgreSQL instance and Vercel production environment variables."
  - test: "On HTTPS deployment, sign in across two browsers/devices (e.g., Desktop Chrome + Mobile Android/iOS Home Screen PWA), enable push subscription, close all Luminosity tabs completely, and dispatch a push via sendPushToUser (or Phase 6 Send Test Notification). Click Log Out on Device 1 and confirm Device 1 stops receiving pushes while Device 2 continues receiving them."
    expected: "OS notification displays with dark-theme 'L' monogram icon/badge and privacy-safe copy while all tabs are closed; tapping focuses or opens /tracker; logging out of Device 1 removes only Device 1's subscription."
    why_human: "Real push service delivery (FCM/APNs/Mozilla Autopush), OS-level closed-app Service Worker wake-up, and multi-device browser subscription lifecycle cannot be proven in Node VM mocks."
  - test: "Open deployed Luminosity on iOS Safari, tap Share -> Add to Home Screen, verify the opaque apple-touch-icon-180.png dark obsidian/gold 'L' monogram renders cleanly without black transparency artifacts, launch in standalone mode (start_url: /tracker), and verify LuminosityPush.isIosNeedsInstall() transitions from true (in Safari tab) to false (in Home Screen PWA)."
    expected: "Standalone launch opens /tracker with #12100e chrome and enables Web Push capability on iOS 16.4+."
    why_human: "iOS Safari PWA install UX, icon visual quality, and standalone display mode require physical iOS device inspection."
---

# Phase 05: Web Push Foundation, Schema & VAPID Delivery Pipeline Verification Report

**Phase Goal:** Users have a secure, multi-device Web Push infrastructure with a root service worker, RLS-scoped subscription storage, VAPID-signed fan-out delivery, automatic stale endpoint pruning, and safe logout cleanup.
**Verified:** 2026-12-23T17:31:18Z
**Status:** human_needed
**Re-verification:** Yes — after gap closure (`05-06`)

## Goal Achievement

Gap-closure plan `05-06` closed **both remaining verification blockers** (`CR-01` WHATWG dot-segment open-redirect bypass in `sw.js` and `api/_lib/push.js`) as well as all bundled review warnings (`WR-01` SQL `chk_push_subscriptions_endpoint_https` host-boundary parity, `WR-02` `validateSubscriptionInput()` control-char/raw-`@`/empty-DNS-label hardening, and `IN-01` early HTTP `500` `SUPABASE_SERVICE_ROLE_KEY` check in `api/_lib/auth.js` + dead-branch removal in `api/push/subscriptions.js`).

All **10/10 Observable Truths**, **11/11 Prohibitions**, **4/4 Phase Requirements (`PUSH-01`–`PUSH-04`)**, and **54/54 automated Node tests** (`npm run test:push`) now pass with **0 failures, 0 skipped, and 0 regressions**. Live Node adversarial spot-checks independently confirmed all `CR-01`, `WR-01`, `WR-02`, and `IN-01` mitigations. Overall status is `human_needed` strictly because 3 post-deploy real-browser, live-Supabase, and physical iOS Home Screen UAT checks remain for human verification.

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Root `sw.js` registers `install`, `activate`, `push` (`registration.showNotification` inside `event.waitUntil` with privacy-safe fallback & relative URL validation), `notificationclick`, and `pushsubscriptionchange` with zero `fetch` listeners and zero IndexedDB auth storage (SC-1 / PUSH-01) | ✓ VERIFIED | **Gap closed (`CR-01`):** `sw.js:44-50` rejects `parsed.pathname.startsWith('//')`, `normalized.startsWith('//')`, and `new URL(normalized, sentinel).origin !== sentinel`. Independently verified via live Node VM dispatch across 10 adversarial URL payloads (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`, `/a/b/../../..//evil.example`, `/.//evil.example?x=1#y`, `/%2e//evil.example`, `/%2e%2e//evil.example`, `///evil.example`, `/\evil.example`, `/\t/evil.example`) in both `push` and `notificationclick` — all resolve to `'/tracker'`. Zero `fetch`/`caches.`/`indexedDB` calls in `sw.js`; `10/10` SW tests pass. |
| 2 | `manifest.webmanifest` (`start_url: '/tracker'`, `scope: '/'`, `display: 'standalone'`, `#12100e`) and dedicated dark-theme "L" monogram PNG icons (`192x192`, `512x512`, opaque `180x180`, monochrome `72x72`) exist and are linked across `index.html`, `tracker.html`, `invoices.html`, with `assets/js/push.js` loaded only on authenticated pages before `requireSession()` (05-02 T1/T2, 05-03 T5) | ✓ VERIFIED | Regression check passed: all 4 PNG icons, `manifest.webmanifest`, and HTML links verified via `verify.artifacts` and passing tests in `tests/push-sw.test.cjs` & `tests/push-client.test.cjs`. |
| 3 | `GET /api/config` returns 200 with `vapidPublicKey` and `pushConfigured: true` when `VAPID_*` env vars are set, degrades to 200 `pushConfigured: false` with empty `vapidPublicKey` when absent, and never exposes `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` (05-01 T1) | ✓ VERIFIED | Regression check passed: `api/config.js` verified and all 3 `/api/config` tests pass in `tests/push-pipeline.test.cjs`. |
| 4 | Authenticated users can register and delete browser push subscriptions via `/api/push/subscriptions` backed by `public.push_subscriptions` (`auth.uid() = user_id` RLS, minimal columns, anon revocation), enforcing `studio_profiles.is_active` and safely validating HTTPS endpoints (SC-2 / PUSH-02) | ✓ VERIFIED | **Warnings & Info closed (`WR-01`, `WR-02`, `IN-01`):** `api/_lib/push.js:54-101` rejects ASCII control/whitespace chars, non-lowercase `https://`, raw `@` in `rawAuthority`, and empty DNS labels via `hostLabels.some(...)`; `supabase-schema.sql:124-132` anchors `chk_push_subscriptions_endpoint_https` to host boundaries and rejects `[[:cntrl:][:space:]]` and empty labels in 100% parity with JS (verified by live extracted-regex test in `tests/push-pipeline.test.cjs`); `api/_lib/auth.js:182` fails closed with HTTP `500` up front on missing `SUPABASE_SERVICE_ROLE_KEY` with zero outbound fetches, and dead post-auth guard removed from `api/push/subscriptions.js`. Proven by `28/28` backend tests. |
| 5 | Idempotent composite-key upsert (`on_conflict=user_id,endpoint`), cross-user stale endpoint cleanup on `POST`, idempotent `DELETE`, clean zero-subscription fan-out, and deterministic `created_at.asc,endpoint.asc` ordering (05-01 T3–T6) | ✓ VERIFIED | Regression check passed: verified in `api/push/subscriptions.js`, `api/_lib/push.js`, and `tests/push-pipeline.test.cjs` (including idempotent re-registration under the 20-device cap). |
| 6 | Multi-device fan-out via `api/_lib/push.js` sends to every active subscription independently with `Promise.allSettled` and `TTL: 86400`, isolates per-device failures, and automatically prunes stale `404`/`410` rows without pruning transient errors (SC-3 / PUSH-03) | ✓ VERIFIED | Regression check passed: DB row re-validation before `webPush.sendNotification()`, accurate `pruneFailed` accounting, and deterministic ordering verified by `tests/push-pipeline.test.cjs`. |
| 7 | Default notification payloads built by `api/_lib/push.js` use alert type title and `<Project Title> — <generic status>` body, exclude client contact PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes (SC-4 / PUSH-04) | ✓ VERIFIED | **Gap closed (`CR-01`):** `api/_lib/push.js:126-133` rejects `parsed.pathname.startsWith('//')`, `normalized.startsWith('//')`, and `new URL(normalized, sentinel).origin !== sentinel`. Independently verified live across 10 adversarial URL payloads (all returning `'/tracker'`) while preserving `'/tracker?project=prj_1#top'`. PII/amount stripping and `< 4096` encrypted RFC 8291 size ceiling (`MAX_PLAINTEXT_PAYLOAD_BYTES = 3850`) verified in `tests/push-pipeline.test.cjs`. |
| 8 | Root `package.json` declares CommonJS-compatible `web-push@^3.6.7`, `vercel.json` removes `installCommand: null` while keeping static build settings and adding `/sw.js` and `/manifest.webmanifest` headers, and `.gitignore`/`.vercelignore` exclude `node_modules/` and `tests` (05-01 T10) | ✓ VERIFIED | Regression check passed: verified in `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, and `tests/push-pipeline.test.cjs`. |
| 9 | `window.LuminosityPush` registers `/sw.js` cleanly on authenticated pages, never auto-prompts, handles `pushsubscriptionchange`, and performs non-blocking boot/tray reconciliation and first-visit `subscribe()` (SC-3 / 05-03 T1–T2) | ✓ VERIFIED | Regression check passed: active-SW wait (`WR-02`), non-blocking `bootTracker()` (`WR-03`), unowned `localSub` isolation (`CR-04`), offline `/api/config` `reconnect-error` (`WR-05`), and fallback `previousEndpoint` rotation cleanup (`WR-08`) all pass in `16/16` tests in `tests/push-client.test.cjs`. |
| 10 | Explicit Log Out and disabled account (`403`) delete the server subscription row before revoking JWT and unsubscribe locally (preserving subscription on `401`), and shared-device user switching immediately unsubscribes any prior user's `PushSubscription` (SC-4 / 05-03 T3–T4) | ✓ VERIFIED | Regression check passed: `allowInactive: method === 'DELETE'` (`WR-01`), logout ordering/timeout, `401` preservation, and shared-device isolation verified in `tests/push-pipeline.test.cjs` & `tests/push-client.test.cjs`. |

**Score:** 10/10 truths verified (0 present, behavior-unverified)

### Prohibitions Verification

| # | Prohibition | Tier | Status | Evidence |
|---|-------------|------|--------|----------|
| P1 | MUST NOT include client contact PII (email, phone, billing contact name) or raw financial amounts/balances in default Web Push notification payloads (05-01, D-04, PUSH-04) | test | ✓ VERIFIED | Strict field whitelist in `api/_lib/push.js`; verified by `tests/push-pipeline.test.cjs`. |
| P2 | MUST NOT trigger `Notification.requestPermission()` automatically during page load, service worker registration, or boot/tray reconciliation (05-03, PUSH-01) | test | ✓ VERIFIED | `Notification.requestPermission()` appears exclusively inside `subscribe()` (`assets/js/push.js`); verified by `tests/push-client.test.cjs`. |
| P3 | MUST NOT leave a prior studio user's browser `PushSubscription` active after explicit logout, account deactivation (`403`), or another studio user signing in on the same browser, and MUST NOT store auth tokens in IndexedDB (05-03, D-06, D-08, D-14, PUSH-04) | test | ✓ VERIFIED | Zero `indexedDB` calls in `sw.js` & `assets/js/push.js`; `403` deactivation `DELETE` succeeds (`200`); unowned/mismatched `localSub` immediately unsubscribed (`tests/push-client.test.cjs`). |
| P4 | MUST NOT authorize disabled studio accounts (`studio_profiles.is_active = false`) on `GET` or `POST /api/push/subscriptions` or fail open when `studio_profiles` verification errors (05-04) | test | ✓ VERIFIED | `api/_lib/auth.js` fails closed with `502` on lookup failure, `500` on missing `serviceRoleKey`, and `403` on inactive `GET`/`POST`; verified by `tests/push-pipeline.test.cjs`. |
| P5 | MUST NOT emit outbound VAPID-signed HTTP requests to non-HTTPS, credentialed, non-443, IP-literal, loopback, link-local, or private/internal host endpoints (05-04) | test | ✓ VERIFIED | Enforced on both `POST` ingest and `sendPushToUser` DB row re-validation (`api/_lib/push.js`); verified by `tests/push-pipeline.test.cjs`. |
| P6 | MUST NOT report a failed `404`/`410` prune attempt as status `'pruned'` or produce RFC 8291 encrypted notification bodies `>= 4096` bytes (05-04) | test | ✓ VERIFIED | Verified against real `web-push.generateRequestDetails()` (`< 4096` bytes) and `pruneFailed: true` test in `tests/push-pipeline.test.cjs`. |
| P7 | MUST NOT allow relative-URL variants (including dot-segment collapses) in `sw.js` or `api/_lib/push.js` to navigate `notificationclick` targets to an external origin (05-05, 05-06) | test | ✓ VERIFIED | **Previously failed, now closed:** `sw.js:44-50` & `api/_lib/push.js:126-133` reject `parsed.pathname.startsWith('//')` and verify post-normalization sentinel origin; proven by live VM/unit checks and `tests/push-sw.test.cjs` & `tests/push-pipeline.test.cjs`. |
| P8 | MUST NOT block Tracker `renderAll()` on Service Worker registration or push network calls during `bootTracker()` (05-05) | test | ✓ VERIFIED | `assets/js/tracker-app.js` invokes `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget outside `Promise.all`; verified by `tests/push-client.test.cjs`. |
| P9 | MUST NOT accept Web Push subscription endpoints containing ASCII control/whitespace characters, raw `@` authority tokens, or empty DNS labels in `validateSubscriptionInput()` or `public.push_subscriptions` `CHECK` constraints (05-06) | test | ✓ VERIFIED | Enforced in `api/_lib/push.js:54-101` and `supabase-schema.sql:124-132`; verified by `WR-02` and `WR-01` parity tests in `tests/push-pipeline.test.cjs`. |
| P10 | MUST NOT falsely reject valid public HTTPS push endpoints whose public domain labels or query parameters happen to contain `.local`, `.internal`, or `localhost` substrings in `chk_push_subscriptions_endpoint_https` (05-06) | test | ✓ VERIFIED | Host-boundary-anchored negative regex in `supabase-schema.sql:130`; verified by extracted-regex `WR-01` parity test across 10 valid public endpoints in `tests/push-pipeline.test.cjs`. |

### Advisory (New Scope, Unevidenced)

None.

### Required Artifacts

All planned artifacts across `05-01` through `05-06` exist, are substantive, wired, and verified. *(Note: `gsd-tools query verify.artifacts` flagged `Missing export: default` on `api/push/subscriptions.js` in `05-04`/`05-06` solely because the script uses CommonJS `module.exports = async function handler(req, res)` per project Vercel convention rather than ESM `export default`; runtime CommonJS export is proven by `tests/push-pipeline.test.cjs`.)*

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `sw.js` | Post-normalization same-origin & double-slash hardened `sanitizeRelativeUrl()`, push-only SW | ✓ VERIFIED | `parsed.pathname.startsWith('//')` and sentinel origin check verified at `lines 44-50`; zero `fetch`/Cache/IndexedDB. |
| `api/_lib/push.js` | Hardened `sanitizeRelativeUrl()`, `WR-02` `validateSubscriptionInput()`, 3850B cap, DB re-validation, prune accounting | ✓ VERIFIED | `lines 54-101, 126-133` verified by live Node checks and `tests/push-pipeline.test.cjs`. |
| `supabase-schema.sql` | Host-boundary-anchored, control-char-safe, empty-label-rejecting `chk_push_subscriptions_endpoint_https` + RLS & grants | ✓ VERIFIED | `lines 124-132` verified for 100% JS/SQL parity via extracted-regex test in `tests/push-pipeline.test.cjs`. |
| `api/_lib/auth.js` | Early HTTP `500` `!supabaseConfig.serviceRoleKey` check in `authenticateRequest()` + fail-closed `checkProfileActive()` + UTF-8/Buffer `readJsonBody()` | ✓ VERIFIED | `line 182` verified live and by `IN-01` test in `tests/push-pipeline.test.cjs`. |
| `api/push/subscriptions.js` | Authenticated CRUD handler with 20-device cap, `allowInactive: method === 'DELETE'`, and dead `serviceRoleKey` branch removed | ✓ VERIFIED | `lines 155-193` verified; CommonJS `module.exports` exercised by `tests/push-pipeline.test.cjs`. |
| `api/config.js` | Public VAPID config with graceful degradation | ✓ VERIFIED | Unchanged regression check passed. |
| `assets/js/push.js`, `assets/js/auth.js`, `assets/js/tracker-app.js`, `assets/js/tracker-reminders.js`, `assets/js/invoices.js` | Client push lifecycle, logout ordering, non-blocking boot, tray reconcile | ✓ VERIFIED | Regression check passed (`16/16` client tests). |
| `manifest.webmanifest`, `assets/images/icons/*.png`, `index.html`, `tracker.html`, `invoices.html`, `package.json`, `vercel.json` | PWA identity, icons, HTML tags, `web-push`, Vercel headers | ✓ VERIFIED | Regression check passed. |
| `tests/push-{pipeline,sw,client}.test.cjs` | Automated Node test suites covering all Phase 5 requirements & gap closures | ✓ VERIFIED | `54/54` tests pass (`28` pipeline, `10` SW, `16` client), `0` failed, `0` skipped. |

### Key Link Verification

All key links across `05-01` through `05-06` passed `gsd-tools query verify.key-links` (`all_verified: true` on all 6 plans):

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `sw.js` | `tests/push-sw.test.cjs` | `sanitizeRelativeUrl()` post-normalization double-slash and same-origin checks verified across `push` and `notificationclick` VM dispatch | ✓ WIRED | Verified (`sw.js:44-50`). |
| `api/_lib/push.js` | `supabase-schema.sql` | `validateSubscriptionInput()` and `chk_push_subscriptions_endpoint_https` enforcing matching HTTPS, control-char, authority, DNS-label, and host-boundary rules | ✓ WIRED | Verified (`api/_lib/push.js:54-101`, `supabase-schema.sql:124-132`, parity test in `tests/push-pipeline.test.cjs`). |
| `api/push/subscriptions.js` | `api/_lib/auth.js` | `authenticateRequest(req, { fetchImpl, allowInactive: method === 'DELETE' })` checking `!supabaseConfig.serviceRoleKey` up front | ✓ WIRED | Verified (`api/_lib/auth.js:182`, `api/push/subscriptions.js:167-170`). |
| `api/push/subscriptions.js` | `api/_lib/push.js` | `MAX_SUBSCRIPTIONS_PER_USER`, `getVapidConfig`, `validateSubscriptionInput`, `listUserSubscriptions` | ✓ WIRED | Verified. |
| `api/config.js` | `api/_lib/push.js` | `require('./_lib/push').getVapidConfig()` | ✓ WIRED | Verified. |
| `api/_lib/push.js` | `package.json` (`web-push`) | `require('web-push')` + re-validated DB rows + `MAX_PLAINTEXT_PAYLOAD_BYTES` (`3850`) + `TTL: 86400` | ✓ WIRED | Verified. |
| `sw.js` | `assets/js/push.js` | `postMessage({ type: 'luminosity:push-subscription-changed', ... })` + `previousEndpoint` fallback | ✓ WIRED | Verified. |
| `assets/js/auth.js` | `assets/js/push.js` | `LuminosityPush.cleanupOnLogout(session)` before `/api/auth/logout` | ✓ WIRED | Verified. |
| `assets/js/tracker-app.js` | `assets/js/push.js` | Non-blocking `LuminosityPush.initOnBoot().catch(() => {})` after `renderAll()` | ✓ WIRED | Verified. |
| `assets/js/tracker-reminders.js` | `assets/js/push.js` | `LuminosityPush.reconcile({ reason: 'tray-open' })` | ✓ WIRED | Verified. |
| `assets/js/push.js` | `sw.js` | `register('/sw.js', { scope: '/' })` + `navigator.serviceWorker.ready` active wait | ✓ WIRED | Verified. |
| `assets/js/push.js` | `api/push/subscriptions.js` | `fetch('/api/push/subscriptions')` `GET`/`POST`/`DELETE` with Bearer JWT | ✓ WIRED | Verified. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `api/config.js` | `vapidPublicKey`, `pushConfigured` | `process.env.VAPID_*` via `getVapidConfig()` | Yes (env-backed, no hardcoded fallback) | ✓ FLOWING |
| `api/push/subscriptions.js` | `rows`, `endpoints`, `registered` | Supabase PostgREST `public.push_subscriptions` via `listUserSubscriptions()` | Yes (real DB query/cap/upsert/delete) | ✓ FLOWING |
| `api/_lib/push.js` | `subscriptions`, `results` | Supabase PostgREST `public.push_subscriptions` + re-validation + `web-push.sendNotification` | Yes (real DB read + real VAPID send + accurate prune accounting) | ✓ FLOWING |
| `assets/js/push.js` | `state` (`studio:push-state-change`) | `/api/config` (`{ ok }` distinction), `registration.pushManager.getSubscription()`, `/api/push/subscriptions` | Yes (real browser + API state) | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full Phase 5 automated test suite | `npm run test:push` | `54/54` passed, `0` failed, `0` skipped (`3.46s`) | ✓ PASS |
| `CR-01` dot-segment & control-char URL sanitization in `api/_lib/push.js` | Live Node check across 10 adversarial URLs (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`, `/%2e//evil.example`, etc.) + valid `/tracker?project=prj_1#top` | All 10 blocked -> `'/tracker'`; valid relative path preserved | ✓ PASS |
| `CR-01` dot-segment & control-char URL sanitization in `sw.js` | Live Node VM dispatch of `sw.js` `push` + `notificationclick` across all 10 adversarial URLs | All 10 sanitized to `'/tracker'` in both `showNotification` and `openWindow` | ✓ PASS |
| `WR-02` malformed endpoint rejection & public substring host acceptance | Live Node check against 8 malformed endpoints (`\r\n`, `\t`, space, `@`, `.com`, `..`, `HTTPS://`) & 6 valid public substring hosts (`.local.example.com`, `?region=us.local`, etc.) | 8/8 rejected (`valid: false`), 6/6 accepted (`valid: true`) | ✓ PASS |
| `IN-01` missing `SUPABASE_SERVICE_ROLE_KEY` fail-closed `500` | Live Node call to `authenticateRequest()` with empty `serviceRoleKey` and throwing `fetchImpl` | Returned `{ ok: false, status: 500 }` with zero outbound fetches | ✓ PASS |
| Syntax & commit integrity | `node --check sw.js api/_lib/push.js api/_lib/auth.js api/push/subscriptions.js` + `verify.commits ab98561 95f0c3f 48280ce` | All 4 files syntactically valid; all 3 commits valid | ✓ PASS |

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes exist or were declared for Phase 5 (`Step 7c: N/A`).

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|-------------|--------|----------|
| `PUSH-01` | `05-02`, `05-03`, `05-05`, `05-06` | Root `sw.js` handles `push`, `notificationclick`, `pushsubscriptionchange` with `showNotification` inside `waitUntil`, short TTL, and Web App Manifest for iOS Home Screen | ✓ SATISFIED (automated; live browser/iOS UAT queued) | Manifest/icons, active-SW wait, `focus()` fallback, `waitUntil(skipWaiting)`, zero `fetch`/Cache/IndexedDB, and closed `CR-01` dot-segment URL sanitization all verified by `10/10` SW tests + `16/16` client tests. |
| `PUSH-02` | `05-01`, `05-04`, `05-06` | VAPID env-only pipeline + `public.push_subscriptions` per-device rows scoped by `user_id` with `auth.uid() = user_id` RLS | ✓ SATISFIED (automated; live Supabase/Vercel UAT queued) | Schema/RLS, host-boundary-anchored `CHECK` constraints (`WR-01`), `WR-02` endpoint hardening, early `500` `serviceRoleKey` check (`IN-01`), fail-closed `studio_profiles` auth, 20-device cap, and env-only VAPID keys all verified by `28/28` backend tests. |
| `PUSH-03` | `05-01`, `05-03`, `05-04`, `05-05` | Multi-device fan-out isolates failures, reconciles on load/tray open, and auto-prunes `404`/`410` | ✓ SATISFIED (automated; live multi-device UAT queued) | DB row re-validation, accurate `pruneFailed` accounting, non-blocking `bootTracker()` + tray-open reconcile, offline `/api/config` `reconnect-error`, and fallback `previousEndpoint` rotation cleanup all verified. |
| `PUSH-04` | `05-01`, `05-02`, `05-03`, `05-04`, `05-05`, `05-06` | Logout unsubscribes device & deletes server row before cache wipe; privacy-safe payloads `< 4 KB` | ✓ SATISFIED (automated; live logout/delivery UAT queued) | Explicit logout ordering/timeout, `403` disabled-account `DELETE` (`200`), unowned shared-device isolation, PII/amount stripping, `< 4096` encrypted RFC 8291 payload size, and closed `CR-01` URL sanitization all verified. |

**Orphaned requirements:** None (all 4 Phase 5 requirements `PUSH-01`, `PUSH-02`, `PUSH-03`, `PUSH-04` are mapped across plans `05-01` through `05-06` and accounted for).

### Anti-Patterns Found

Zero `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/`PLACEHOLDER` markers, zero `console.log` calls, zero stub files, zero `fetch`/`caches.`/`indexedDB` calls in `sw.js`, and zero code-review blockers or warnings remain across all Phase 5 files.

### Human Verification Required

All automated checks passed (`54/54` tests, `10/10` truths, `0` gaps). The following 3 post-deploy real-browser, live-Supabase, and physical iOS checks require human verification (documented in `05-USER-SETUP.md`):

### 1. External Supabase Schema & Vercel VAPID Environment Provisioning

**Test:** Apply updated `supabase-schema.sql` in the Supabase SQL Editor, generate VAPID keys via `npx web-push generate-vapid-keys`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in Vercel Project Settings, and deploy. Verify `GET /api/config` returns `200` with `pushConfigured: true` and `vapidPublicKey` (and zero private key/subject fields), verify `pg_constraint` shows all three `chk_push_subscriptions_%` constraints, and confirm an authenticated user cannot read/delete another user's rows or directly `INSERT`/`UPDATE` `public.push_subscriptions`.
**Expected:** `public.push_subscriptions` exists with strict `auth.uid() = user_id` RLS, updated host-boundary-anchored `CHECK` constraints, and revoked direct `authenticated` writes; `/api/config` exposes public VAPID metadata cleanly; `/sw.js` serves with `Cache-Control: no-cache, no-store, must-revalidate`.
**Why human:** Requires live Supabase PostgreSQL instance and Vercel production environment variables.

### 2. Real-Browser Service Worker Registration, Closed-App Push Delivery & Multi-Device Fan-Out

**Test:** On HTTPS deployment, sign in across two browsers/devices (e.g., Desktop Chrome + Mobile Android/iOS Home Screen PWA), enable push subscription, close all Luminosity tabs completely, and dispatch a push via `sendPushToUser` (or Phase 6 Send Test Notification). Also click Log Out on Device 1 and confirm Device 1 stops receiving pushes while Device 2 continues receiving them.
**Expected:** OS notification displays with dark-theme "L" monogram icon/badge and privacy-safe copy while all tabs are closed; tapping focuses or opens `/tracker`; logging out of Device 1 removes only Device 1's subscription.
**Why human:** Real push service delivery (FCM/APNs/Mozilla Autopush), OS-level closed-app Service Worker wake-up, and multi-device browser subscription lifecycle cannot be verified in Node VM mocks.

### 3. iOS Safari Home Screen Standalone Install & Monogram Icon Visual Check

**Test:** Open deployed Luminosity on iOS Safari, tap Share -> Add to Home Screen, verify the opaque `apple-touch-icon-180.png` dark obsidian/gold "L" monogram renders cleanly without black transparency artifacts, launch in standalone mode (`start_url: /tracker`), and verify `LuminosityPush.isIosNeedsInstall()` transitions from `true` (in Safari tab) to `false` (in Home Screen PWA).
**Expected:** Standalone launch opens `/tracker` with `#12100e` chrome and enables Web Push capability on iOS 16.4+.
**Why human:** iOS Safari PWA install UX, icon visual quality, and standalone display mode require physical iOS device inspection.

### Gaps Summary

No automated gaps remain. Plan `05-06` closed the final `CR-01` dot-segment open-redirect blocker in both `sw.js` and `api/_lib/push.js`, aligned `WR-01`/`WR-02` JS/SQL endpoint validation with 100% parity, and cleaned up `IN-01` early `serviceRoleKey` validation (`54/54` tests passing, `0` regressions). Phase 05 is ready for human UAT on live Supabase/Vercel/iOS environments or progression to Phase 06.

---

_Verified: 2026-12-23T17:31:18Z_
_Verifier: the agent (gsd-verifier)_
