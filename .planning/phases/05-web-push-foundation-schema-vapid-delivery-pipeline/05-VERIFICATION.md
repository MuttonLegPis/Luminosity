---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
verified: 2026-12-23T17:13:59Z
status: gaps_found
score: 8/10 must-haves verified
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
covered_digest: "v4:sha256:1cd98a59c859efac4cbbea107c1be7b36fa04549ee04c61e19fa4371badd1dcd"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 4/10
  gaps_closed:
    - "Authenticated users can register and delete browser push subscriptions via serverless endpoints backed by public.push_subscriptions with auth.uid() = user_id RLS, enforcing studio_profiles.is_active and validating HTTPS endpoints safely"
    - "Multi-device fan-out via api/_lib/push.js sends to every active subscription independently with Promise.allSettled and TTL 86400, isolates per-device failures, and automatically prunes stale 404/410 rows"
    - "window.LuminosityPush registers /sw.js cleanly on authenticated pages, never auto-prompts, handles rotation messages, and performs non-blocking boot/tray reconciliation and first-visit subscribe"
    - "Explicit Log Out and disabled account (403) remove the server subscription row before revoking JWT and unsubscribe locally, and shared-device user switches immediately unsubscribe any prior user's PushSubscription"
  gaps_remaining:
    - "Root sw.js registers install, activate, push (registration.showNotification inside event.waitUntil with privacy-safe fallback & relative URL validation), notificationclick, and pushsubscriptionchange with zero fetch listeners and zero IndexedDB auth storage"
    - "Default notification payloads built by api/_lib/push.js exclude client PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes"
  regressions: []
gaps:
  - truth: "Root sw.js registers install, activate, push (registration.showNotification inside event.waitUntil with privacy-safe fallback & relative URL validation), notificationclick, and pushsubscriptionchange with zero fetch listeners and zero IndexedDB auth storage"
    status: failed
    reason: "Residual open-redirect bypass (05-REVIEW CR-01) in sw.js sanitizeRelativeUrl(): dot-segment normalization collapses '/.//evil.example', '/..//evil.example', and '/a/..//evil.example' into parsed.pathname === '//evil.example', which is returned verbatim and resolves cross-origin to https://evil.example/ when passed to clients.openWindow() or trackerClient.navigate()"
    artifacts:
      - path: "sw.js"
        issue: "Lines 33-52 sanitizeRelativeUrl() checks /^\\/[\\/\\\\]/ before WHATWG URL resolution but never checks parsed.pathname.startsWith('//') or final same-origin resolution after new URL(trimmed, sentinel) (reproduced live: sw.js push + notificationclick calls clients.openWindow('//evil.example') -> origin https://evil.example)"
    missing:
      - "Reject parsed.pathname.startsWith('//') after new URL(trimmed, sentinel) and verify the normalized return string does not start with '//' and resolves same-origin against sentinel in sw.js sanitizeRelativeUrl()"
      - "Add '/.//evil.example', '/..//evil.example', and '/a/..//evil.example' regression assertions to tests/push-sw.test.cjs"
  - truth: "Default notification payloads built by api/_lib/push.js exclude client PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes"
    status: failed
    reason: "Residual open-redirect bypass (05-REVIEW CR-01) in api/_lib/push.js sanitizeRelativeUrl(): dot-segment normalization collapses '/.//evil.example', '/..//evil.example', and '/a/..//evil.example' into '//evil.example', which resolves cross-origin to https://evil.example/"
    artifacts:
      - path: "api/_lib/push.js"
        issue: "Lines 108-127 sanitizeRelativeUrl() checks /^\\/[\\/\\\\]/ before WHATWG URL resolution but never checks parsed.pathname.startsWith('//') or final same-origin resolution after new URL(trimmed, sentinel) (reproduced live: push.sanitizeRelativeUrl('/.//evil.example') === '//evil.example' -> https://evil.example/)"
    missing:
      - "Reject parsed.pathname.startsWith('//') after new URL(trimmed, sentinel) and verify the normalized return string does not start with '//' and resolves same-origin against sentinel in api/_lib/push.js sanitizeRelativeUrl()"
      - "Add '/.//evil.example', '/..//evil.example', and '/a/..//evil.example' regression assertions to tests/push-pipeline.test.cjs"
---

# Phase 05: Web Push Foundation, Schema & VAPID Delivery Pipeline Verification Report

**Phase Goal:** Users have a secure, multi-device Web Push infrastructure with a root service worker, RLS-scoped subscription storage, VAPID-signed fan-out delivery, automatic stale endpoint pruning, and safe logout cleanup.
**Verified:** 2026-12-23T17:13:59Z
**Status:** gaps_found
**Re-verification:** Yes — after gap closure (`05-04` and `05-05`)

## Goal Achievement

Gap-closure plans `05-04` and `05-05` closed **4 of the 6 previously failed truths** (`CR-01` SSRF/DB-layer bypass, `CR-03` fail-open `studio_profiles`, `CR-04` unowned shared-device takeover, `WR-01` disabled-account `DELETE`, `WR-02` active-SW wait, `WR-03` non-blocking `bootTracker()`, `WR-04` RFC 8291 `< 4096`-byte encrypted payload ceiling, `WR-05` offline `/api/config` state, `WR-06` `notificationclick` `focus()` fallback, `WR-07` prune failure accounting, `WR-08` fallback `previousEndpoint` rotation cleanup, `WR-09` Buffer/UTF-8 `readJsonBody()`, and `IN-01` `waitUntil(skipWaiting)`), expanding automated test coverage to **51/51 passing tests** (`npm run test:push`) with **zero regressions**.

However, live Node reproduction confirmed **1 residual Critical (BLOCKER) security defect** identified in the post-gap-closure `05-REVIEW.md` (`CR-01`), which re-opens the relative-URL open-redirect gap across both `sw.js` (Truth 1 / `PUSH-01`) and `api/_lib/push.js` (Truth 7 / `PUSH-04`): WHATWG dot-segment normalization collapses `'/.//evil.example'`, `'/..//evil.example'`, and `'/a/..//evil.example'` into `parsed.pathname === '//evil.example'`, which both `sanitizeRelativeUrl()` functions return verbatim and which resolves cross-origin to `https://evil.example/`. Two non-blocking validation warnings (`WR-01` in `supabase-schema.sql` and `WR-02` in `api/_lib/push.js`) were also reproduced live and are documented below to fix cleanly alongside `CR-01`.

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Root `sw.js` registers `install`, `activate`, `push` (`registration.showNotification` inside `event.waitUntil` with privacy-safe fallback & relative URL validation), `notificationclick`, and `pushsubscriptionchange` with zero `fetch` listeners and zero IndexedDB auth storage (SC-1 / PUSH-01) | ✗ FAILED | Prior `/\t/`/`/\` bypasses, `WR-06` `focus()` fallback, and `IN-01` `waitUntil(skipWaiting)` are closed (`10/10` SW tests pass). **Residual BLOCKER (`CR-01`):** `sw.js:33-52` `sanitizeRelativeUrl()` does not reject `parsed.pathname.startsWith('//')` after `new URL(trimmed, sentinel)`. Reproduced live in VM: `push` + `notificationclick` on `'/.//evil.example'`, `'/..//evil.example'`, and `'/a/..//evil.example'` set `data.url = '//evil.example'` and invoke `clients.openWindow('//evil.example')` -> origin `https://evil.example`. |
| 2 | `manifest.webmanifest` (`start_url: '/tracker'`, `scope: '/'`, `display: 'standalone'`, `#12100e`) and dedicated dark-theme "L" monogram PNG icons (`192x192`, `512x512`, opaque `180x180`, monochrome `72x72`) exist and are linked across `index.html`, `tracker.html`, `invoices.html`, with `assets/js/push.js` loaded only on authenticated pages before `requireSession()` (05-02 T1/T2, 05-03 T5) | ✓ VERIFIED | Regression check passed: all 4 PNG icons, `manifest.webmanifest`, and HTML links verified via `verify.artifacts` and passing tests in `tests/push-sw.test.cjs` & `tests/push-client.test.cjs`. |
| 3 | `GET /api/config` returns 200 with `vapidPublicKey` and `pushConfigured: true` when `VAPID_*` env vars are set, degrades to 200 `pushConfigured: false` with empty `vapidPublicKey` when absent, and never exposes `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` (05-01 T1) | ✓ VERIFIED | Regression check passed: `api/config.js` verified and all 3 `/api/config` tests pass in `tests/push-pipeline.test.cjs`. |
| 4 | Authenticated users can register and delete browser push subscriptions via `/api/push/subscriptions` backed by `public.push_subscriptions` (`auth.uid() = user_id` RLS, minimal columns, anon revocation), enforcing `studio_profiles.is_active` and safely validating HTTPS endpoints (SC-2 / PUSH-02) | ✓ VERIFIED | **Gap closed:** `api/_lib/auth.js:110-242` fails closed (`502`) on `studio_profiles` errors/missing `serviceRoleKey` and parses `Buffer`/split-UTF-8 bodies (`WR-09`); `api/_lib/push.js:38-106` blocks loopback/private/link-local IPs via `node:net` `isIP`, non-443 ports, credentials, single-label hosts, and `.localhost`/`.local`/`.internal`/`.home.arpa`; `api/push/subscriptions.js:61-72` enforces 20-device per-user cap; `supabase-schema.sql:124-142, 333-334` adds `CHECK` constraints and revokes direct `authenticated` `INSERT`/`UPDATE`. Proven by `25/25` backend tests. *(Non-blocking warnings `WR-01` and `WR-02` noted in Anti-Patterns Found.)* |
| 5 | Idempotent composite-key upsert (`on_conflict=user_id,endpoint`), cross-user stale endpoint cleanup on `POST`, idempotent `DELETE`, clean zero-subscription fan-out, and deterministic `created_at.asc,endpoint.asc` ordering (05-01 T3–T6) | ✓ VERIFIED | Regression check passed: verified in `api/push/subscriptions.js`, `api/_lib/push.js`, and `tests/push-pipeline.test.cjs` (including idempotent re-registration under the 20-device cap). |
| 6 | Multi-device fan-out via `api/_lib/push.js` sends to every active subscription independently with `Promise.allSettled` and `TTL: 86400`, isolates per-device failures, and automatically prunes stale `404`/`410` rows without pruning transient errors (SC-3 / PUSH-03) | ✓ VERIFIED | **Gap closed:** `api/_lib/push.js:322-337` re-validates every DB row via `validateSubscriptionInput()` before calling `webPush.sendNotification()`, and `api/_lib/push.js:358-395` only reports `status: 'pruned'` / increments `pruned` when `pruneSubscription()` returns `true` (otherwise `status: 'failed', pruneFailed: true`) and logs delivery/prune warnings without secrets. Proven by passing `CR-01` and `WR-07` tests in `tests/push-pipeline.test.cjs`. |
| 7 | Default notification payloads built by `api/_lib/push.js` use alert type title and `<Project Title> — <generic status>` body, exclude client contact PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes (SC-4 / PUSH-04) | ✗ FAILED | PII/amount whitelisting and `WR-04` encrypted RFC 8291 size ceiling (`MAX_PLAINTEXT_PAYLOAD_BYTES = 3850`, verified via live `web-push.generateRequestDetails` `< 4096` bytes) are closed. **Residual BLOCKER (`CR-01`):** `api/_lib/push.js:108-127` `sanitizeRelativeUrl()` does not reject `parsed.pathname.startsWith('//')` after `new URL(trimmed, sentinel)`. Reproduced live: `push.sanitizeRelativeUrl('/.//evil.example') === '//evil.example'` -> `new URL('//evil.example', 'https://studio.luminosity.app').href === 'https://evil.example/'`. |
| 8 | Root `package.json` declares CommonJS-compatible `web-push@^3.6.7`, `vercel.json` removes `installCommand: null` while keeping static build settings and adding `/sw.js` and `/manifest.webmanifest` headers, and `.gitignore`/`.vercelignore` exclude `node_modules/` and `tests` (05-01 T10) | ✓ VERIFIED | Regression check passed: verified in `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, and `tests/push-pipeline.test.cjs`. |
| 9 | `window.LuminosityPush` registers `/sw.js` cleanly on authenticated pages, never auto-prompts, handles `pushsubscriptionchange`, and performs non-blocking boot/tray reconciliation and first-visit `subscribe()` (SC-3 / 05-03 T1–T2) | ✓ VERIFIED | **Gap closed:** `assets/js/push.js:813-827` awaits `navigator.serviceWorker.ready` when `!registration.active` (`WR-02`); `assets/js/tracker-app.js:886-899` calls `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget outside `Promise.all` after `renderAll()` (`WR-03`); `assets/js/push.js:317-341, 612` unsubscribes unowned `localSub` (`CR-04`); `assets/js/push.js:270-315, 558-574, 755-768` returns uncached `{ ok: false }` mapped to `reconnect-error` on offline/5xx `/api/config` (`WR-05`); `assets/js/push.js:1032-1041` captures `previousEndpoint` before overwriting `PUSH_REGISTERED_ENDPOINT_KEY` (`WR-08`). Proven by `16/16` client tests in `tests/push-client.test.cjs`. |
| 10 | Explicit Log Out and disabled account (`403`) delete the server subscription row before revoking JWT and unsubscribe locally (preserving subscription on `401`), and shared-device user switching immediately unsubscribes any prior user's `PushSubscription` (SC-4 / 05-03 T3–T4) | ✓ VERIFIED | **Gap closed:** `api/_lib/auth.js:235-242` and `api/push/subscriptions.js:167-170` pass `allowInactive: method === 'DELETE'` so disabled accounts receive `200` on `DELETE /api/push/subscriptions` while `GET`/`POST` remain `403` (`WR-01`, proven by real backend test in `tests/push-pipeline.test.cjs`); `assets/js/push.js:317-341, 612` unsubscribes any pre-existing `localSub` lacking an exact `storedOwner === activeUserId` match (`CR-04`, proven by `tests/push-client.test.cjs`). |

**Score:** 8/10 truths verified (0 present, behavior-unverified)

### Prohibitions Verification

| # | Prohibition | Tier | Status | Evidence |
|---|-------------|------|--------|----------|
| P1 | MUST NOT include client contact PII (email, phone, billing contact name) or raw financial amounts/balances in default Web Push notification payloads (05-01, D-04, PUSH-04) | test | ✓ VERIFIED | Strict field whitelist in `api/_lib/push.js:154-205`; verified by `tests/push-pipeline.test.cjs`. |
| P2 | MUST NOT trigger `Notification.requestPermission()` automatically during page load, service worker registration, or boot/tray reconciliation (05-03, PUSH-01) | test | ✓ VERIFIED | `Notification.requestPermission()` appears exclusively inside `subscribe()` (`assets/js/push.js:786`); verified by `tests/push-client.test.cjs`. |
| P3 | MUST NOT leave a prior studio user's browser `PushSubscription` active after explicit logout, account deactivation (`403`), or another studio user signing in on the same browser, and MUST NOT store auth tokens in IndexedDB (05-03, D-06, D-08, D-14, PUSH-04) | test | ✓ VERIFIED | **Previously failed, now closed:** zero `indexedDB` calls in `sw.js` & `assets/js/push.js`; `403` deactivation `DELETE` succeeds (`200`) on backend (`tests/push-pipeline.test.cjs`); unowned/mismatched `localSub` is immediately unsubscribed (`tests/push-client.test.cjs`). |
| P4 | MUST NOT authorize disabled studio accounts (`studio_profiles.is_active = false`) on `GET` or `POST /api/push/subscriptions` or fail open when `studio_profiles` verification errors (05-04) | test | ✓ VERIFIED | `api/_lib/auth.js:110-242` fails closed with `502` on lookup failure and blocks inactive accounts on `GET`/`POST` with `403`; verified by `tests/push-pipeline.test.cjs`. |
| P5 | MUST NOT emit outbound VAPID-signed HTTP requests to non-HTTPS, credentialed, non-443, IP-literal, loopback, link-local, or private/internal host endpoints (05-04) | test | ✓ VERIFIED | Enforced on both `POST` ingest (`validateSubscriptionInput`) and `sendPushToUser` DB row re-validation (`api/_lib/push.js:38-106, 322-337`); verified by `tests/push-pipeline.test.cjs`. |
| P6 | MUST NOT report a failed `404`/`410` prune attempt as status `'pruned'` or produce RFC 8291 encrypted notification bodies `>= 4096` bytes (05-04) | test | ✓ VERIFIED | `api/_lib/push.js:14, 369-384`; verified against real `web-push.generateRequestDetails()` (`< 4096` bytes) and `pruneFailed: true` test in `tests/push-pipeline.test.cjs`. |
| P7 | MUST NOT allow relative-URL variants in `sw.js` to navigate `notificationclick` targets to an external origin (05-05) | test | ✗ FAILED | Reproduced live in Node VM: `sw.js:33-52` `sanitizeRelativeUrl('/.//evil.example')` returns `'//evil.example'`, navigating `clients.openWindow()` to `https://evil.example/` (`CR-01`). |
| P8 | MUST NOT block Tracker `renderAll()` on Service Worker registration or push network calls during `bootTracker()` (05-05) | test | ✓ VERIFIED | `assets/js/tracker-app.js:886-899` invokes `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget outside `Promise.all` after `renderAll()`; verified by `tests/push-client.test.cjs`. |

### Advisory (New Scope, Unevidenced)

None. (Every blocker and warning finding below is on files modified since the prior verification pass `2026-12-23T10:45:29Z` and backed by deterministic Node reproduction.)

### Required Artifacts

All planned artifacts across `05-01` through `05-05` passed `gsd-tools query verify.artifacts` (`all_passed: true` on all 5 plans). Code-level verification status:

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `package.json` & `package-lock.json` | Root CommonJS manifest with `web-push@^3.6.7` | ✓ VERIFIED | Present, CommonJS-compatible, `web-push` installed and exercised live. |
| `api/_lib/auth.js` | Fail-closed `checkProfileActive()`, `allowInactive` option, UTF-8/Buffer `readJsonBody()` | ✓ VERIFIED | All 3 gap fixes (`CR-03`, `WR-01`, `WR-09`) verified in code and tests. |
| `api/_lib/push.js` | SSRF validation, same-origin `sanitizeRelativeUrl()`, 3850B cap, DB re-validation, prune accounting | ✗ FAILED (`CR-01`) | SSRF (`CR-01`), encrypted size (`WR-04`), and prune accounting (`WR-07`) verified; **dot-segment bypass in `sanitizeRelativeUrl()` (`CR-01`) remains open** + `WR-02` warning on raw control chars/empty `@`/empty DNS labels in `validateSubscriptionInput()`. |
| `api/push/subscriptions.js` | 20-device cap on `POST` + `allowInactive: method === 'DELETE'` | ✓ VERIFIED | Verified in code (`lines 61-72, 167-170`) and `tests/push-pipeline.test.cjs`. *(Info `IN-01`: dead `500` `serviceRoleKey` branch at lines 176-180.)* |
| `api/config.js` | Public VAPID config with graceful degradation | ✓ VERIFIED | Unchanged and verified. |
| `supabase-schema.sql` | `public.push_subscriptions` DDL, RLS, `CHECK` constraints, revoked `authenticated` `INSERT`/`UPDATE` | ⚠️ WARNING (`WR-01`) | `CHECK` constraints and revoked `authenticated` `INSERT`/`UPDATE` present (`lines 124-142, 333-334`); negative hostname regex over-blocks valid public hosts/queries containing `.local`/`.internal`/`localhost` (`WR-01`). |
| `sw.js` | Push-only root Service Worker | ✗ FAILED (`CR-01`) | Zero `fetch`/Cache/IndexedDB, `waitUntil(skipWaiting)` (`IN-01`), `focus()` fallback (`WR-06`) verified; **dot-segment open-redirect bypass in `sanitizeRelativeUrl()` (`CR-01`) remains open**. |
| `assets/js/push.js` | `window.LuminosityPush` client lifecycle manager | ✓ VERIFIED | All 4 client gaps (`CR-04`, `WR-02`, `WR-05`, `WR-08`) verified in code and `16/16` client tests. |
| `assets/js/tracker-app.js` | Non-blocking `initOnBoot()` outside `Promise.all` | ✓ VERIFIED | Verified at `lines 886-899` and by `tests/push-client.test.cjs`. |
| `assets/js/auth.js`, `assets/js/tracker-reminders.js`, `assets/js/invoices.js` | Logout ordering, tray-open reconcile, Invoices boot | ✓ VERIFIED | Unchanged regression check passed. |
| `manifest.webmanifest`, `assets/images/icons/*.png`, `index.html`, `tracker.html`, `invoices.html`, `vercel.json` | PWA identity, icons, HTML tags, Vercel headers | ✓ VERIFIED | Unchanged regression check passed. |
| `.planning/phases/05-.../05-USER-SETUP.md` | Updated Supabase SQL constraint/grant verification docs | ✓ VERIFIED | Documents `chk_push_subscriptions_%` constraints, revoked `authenticated` writes, and `pg_constraint` verification query. |
| `tests/push-{pipeline,sw,client}.test.cjs` | Automated Node test suites | ✓ VERIFIED | `51/51` tests pass (`25` pipeline, `10` SW, `16` client), 0 failed, 0 skipped; missing dot-segment URL bypass test cases (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`). |

### Key Link Verification

All key links across `05-01` through `05-05` passed `gsd-tools query verify.key-links` (`all_verified: true` on all 5 plans):

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `api/push/subscriptions.js` | `api/_lib/auth.js` | `authenticateRequest(req, { fetchImpl, allowInactive: method === 'DELETE' })` | ✓ WIRED | Verified (`lines 167-170`). |
| `api/push/subscriptions.js` | `api/_lib/push.js` | `MAX_SUBSCRIPTIONS_PER_USER`, `getVapidConfig`, `validateSubscriptionInput`, `listUserSubscriptions` | ✓ WIRED | Verified (`lines 9-14, 52, 61-72`). |
| `api/config.js` | `api/_lib/push.js` | `require('./_lib/push').getVapidConfig()` | ✓ WIRED | Verified (`lines 4, 27`). |
| `api/_lib/push.js` | `package.json` (`web-push`) | `require('web-push')` + re-validated DB rows + `MAX_PLAINTEXT_PAYLOAD_BYTES` (`3850`) + `TTL: 86400` | ✓ WIRED | Verified (`lines 14, 282, 322-352`). |
| `sw.js` | `assets/js/push.js` | `postMessage({ type: 'luminosity:push-subscription-changed', ... })` + `previousEndpoint` fallback | ✓ WIRED | Verified (`sw.js:299-303`, `assets/js/push.js:1032-1043`). |
| `assets/js/auth.js` | `assets/js/push.js` | `LuminosityPush.cleanupOnLogout(session)` before `/api/auth/logout` | ✓ WIRED | Verified (`assets/js/auth.js:450-463`). |
| `assets/js/tracker-app.js` | `assets/js/push.js` | Non-blocking `LuminosityPush.initOnBoot().catch(() => {})` after `renderAll()` | ✓ WIRED | Verified (`assets/js/tracker-app.js:897-899`). |
| `assets/js/tracker-reminders.js` | `assets/js/push.js` | `LuminosityPush.reconcile({ reason: 'tray-open' })` | ✓ WIRED | Verified (`assets/js/tracker-reminders.js:147-149`). |
| `assets/js/push.js` | `sw.js` | `register('/sw.js', { scope: '/' })` + `navigator.serviceWorker.ready` active wait | ✓ WIRED | Verified (`assets/js/push.js:256, 813-827`). |
| `assets/js/push.js` | `api/push/subscriptions.js` | `fetch('/api/push/subscriptions')` `GET`/`POST`/`DELETE` with Bearer JWT | ✓ WIRED | Verified (`assets/js/push.js:353, 419, 454`). |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `api/config.js` | `vapidPublicKey`, `pushConfigured` | `process.env.VAPID_*` via `getVapidConfig()` | Yes (env-backed, no hardcoded fallback) | ✓ FLOWING |
| `api/push/subscriptions.js` | `rows`, `endpoints`, `registered` | Supabase PostgREST `public.push_subscriptions` via `listUserSubscriptions()` | Yes (real DB query/cap/upsert/delete) | ✓ FLOWING |
| `api/_lib/push.js` | `subscriptions`, `results` | Supabase PostgREST `public.push_subscriptions` + re-validation + `web-push.sendNotification` | Yes (real DB read + real VAPID send + accurate prune accounting) | ✓ FLOWING |
| `assets/js/push.js` | `state` (`studio:push-state-change`) | `/api/config` (`{ ok }` distinction), `registration.pushManager.getSubscription()`, `/api/push/subscriptions` | Yes (real browser + API state; offline `/api/config` now maps to `reconnect-error`) | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full Phase 5 automated test suite | `npm run test:push` | `51/51` passed, `0` failed, `0` skipped (`3.48s`) | ✓ PASS |
| Prior SSRF IP/metadata checks (`CR-01` SSRF) | `node -e "... push.validateSubscriptionInput({ endpoint: 'https://127.0.0.1/push', ... })"` & `169.254.169.254` | Both returned `{ valid: false }` | ✓ PASS |
| Residual dot-segment open-redirect in `api/_lib/push.js` (`05-REVIEW CR-01`) | `node -e "const p=require('./api/_lib/push'); console.log(p.sanitizeRelativeUrl('/.//evil.example'), new URL(p.sanitizeRelativeUrl('/.//evil.example'), 'https://studio.luminosity.app').href)"` | Returned `'//evil.example'` -> `'https://evil.example/'` (same for `'/..//evil.example'` and `'/a/..//evil.example'`) | ✗ FAIL |
| Residual dot-segment open-redirect in `sw.js` (`05-REVIEW CR-01`) | Node VM execution of `sw.js` `push` + `notificationclick` with `data.url = '/.//evil.example'` | `swPushUrl: '//evil.example'`, `swOpenWindowUrl: '//evil.example'`, `resolvedOrigin: 'https://evil.example'` | ✗ FAIL |
| SQL `chk_push_subscriptions_endpoint_https` regex check (`05-REVIEW WR-01`) | Node regex simulation of `supabase-schema.sql:128-129` against valid public endpoints | `https://push.local.example.com/sub`, `https://push.internal-cdn.example.com/sub`, `https://localhosted.example.com/sub`, and `https://push.example.com?region=us.local` all return `jsValid: true, sqlPass: false` | ⚠️ WARNING |
| `validateSubscriptionInput()` raw control chars / empty `@` / empty DNS labels (`05-REVIEW WR-02`) | `node -e "... push.validateSubscriptionInput({ endpoint: 'https://fcm.googleapis.com/\\r\\nX-Injected: 1', ... })"` & `'https://@fcm.googleapis.com/push'`, `'https://.com/push'`, `'https://foo..bar/push'` | All 4 returned `{ valid: true }` with raw un-normalized endpoint strings | ⚠️ WARNING |

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes exist or were declared for Phase 5 (`Step 7c: N/A`).

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|-------------|--------|----------|
| `PUSH-01` | `05-02`, `05-03`, `05-05` | Root `sw.js` handles `push`, `notificationclick`, `pushsubscriptionchange` with `showNotification` inside `waitUntil`, short TTL, and Web App Manifest for iOS Home Screen | ✗ BLOCKED | Manifest/icons, active-SW wait (`WR-02`), `focus()` fallback (`WR-06`), `waitUntil(skipWaiting)` (`IN-01`), and zero `fetch`/Cache/IndexedDB all verified. Blocked by residual `CR-01` dot-segment open-redirect bypass in `sw.js:33-52`. |
| `PUSH-02` | `05-01`, `05-04` | VAPID env-only pipeline + `public.push_subscriptions` per-device rows scoped by `user_id` with `auth.uid() = user_id` RLS | ✓ SATISFIED | Schema/RLS/`CHECK` constraints/revoked direct `authenticated` writes, fail-closed `studio_profiles` auth (`502`), SSRF IP/port/credential rejection, 20-device cap, and env-only VAPID keys all verified by `25/25` tests. *(Non-blocking warnings `WR-01`/`WR-02` noted for cleanup.)* |
| `PUSH-03` | `05-01`, `05-03`, `05-04`, `05-05` | Multi-device fan-out isolates failures, reconciles on load/tray open, and auto-prunes `404`/`410` | ✓ SATISFIED | DB row re-validation in `sendPushToUser()`, accurate `pruneFailed` accounting, non-blocking `bootTracker()` + tray-open reconcile, offline `/api/config` `reconnect-error` state, and fallback `previousEndpoint` rotation cleanup all verified. |
| `PUSH-04` | `05-01`, `05-02`, `05-03`, `05-04`, `05-05` | Logout unsubscribes device & deletes server row before cache wipe; privacy-safe payloads `< 4 KB` | ✗ BLOCKED | Explicit logout ordering/timeout, `403` disabled-account `DELETE` (`200`), unowned shared-device isolation, PII/amount stripping, and `< 4096` encrypted RFC 8291 payload size (`3953 B`) all verified. Blocked by residual `CR-01` dot-segment open-redirect bypass in `api/_lib/push.js:108-127` & `sw.js:33-52`. |

**Orphaned requirements:** None (all 4 Phase 5 requirements `PUSH-01`, `PUSH-02`, `PUSH-03`, `PUSH-04` are mapped across plans and accounted for).

### Anti-Patterns Found

Zero `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/`PLACEHOLDER` markers, zero `console.log` calls, zero stub files, and zero `fetch`/`caches.`/`indexedDB` calls in `sw.js` were found across all Phase 5 source files. Active code defects verified in this re-verification pass:

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `sw.js` & `api/_lib/push.js` | `sw.js:33-52`, `api/_lib/push.js:108-127` | Missing `parsed.pathname.startsWith('//')` & post-normalization same-origin check in `sanitizeRelativeUrl()` (`05-REVIEW CR-01`) | 🛑 Blocker | Dot-segment payloads (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`) collapse to `'//evil.example'` and open-redirect notification clicks to `https://evil.example/`. |
| `supabase-schema.sql` | 124-131 | Unanchored negative hostname regex using `[^/]*` in `chk_push_subscriptions_endpoint_https` (`05-REVIEW WR-01`) | ⚠️ Warning | Falsely rejects valid public endpoints containing `.local`/`.internal`/`localhost` substrings or query params (`502` on valid JS input). Recommended to fix alongside `CR-01`. |
| `api/_lib/push.js` | 51-106 | `validateSubscriptionInput()` accepts raw `\r\n`/control chars, empty `@` authority (`https://@host/push`), and empty DNS labels (`https://.com/push`, `https://foo..bar/push`) (`05-REVIEW WR-02`) | ⚠️ Warning | Stores un-normalized control chars or drifts from SQL `CHECK` (`502` instead of `400`). Recommended to fix alongside `CR-01`. |
| `api/push/subscriptions.js` | 176-180 | Unreachable `if (!auth.supabaseConfig.serviceRoleKey)` `500` branch (`05-REVIEW IN-01`) | ℹ️ Info | Dead code; missing `SUPABASE_SERVICE_ROLE_KEY` returns `502` from `authenticateRequest()` instead of `500`. |

### Human Verification Required

Once `CR-01` (and optionally `WR-01`/`WR-02`) is closed, the following real-device and deployment checks cannot be proven by Node VM tests and will require human verification (documented in `05-USER-SETUP.md`):

### 1. External Supabase Schema & Vercel VAPID Environment Provisioning

**Test:** Apply updated `supabase-schema.sql` in the Supabase SQL Editor, generate VAPID keys via `npx web-push generate-vapid-keys`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in Vercel Project Settings, and deploy. Verify `GET /api/config` returns `200` with `pushConfigured: true` and `vapidPublicKey` (and zero private key/subject fields), verify `pg_constraint` shows all three `chk_push_subscriptions_%` constraints, and confirm an authenticated user cannot read/delete another user's rows or directly `INSERT`/`UPDATE` `public.push_subscriptions`.
**Expected:** `public.push_subscriptions` exists with strict `auth.uid() = user_id` RLS, `CHECK` constraints, and revoked direct `authenticated` writes; `/api/config` exposes public VAPID metadata cleanly; `/sw.js` serves with `Cache-Control: no-cache, no-store, must-revalidate`.
**Why human:** Requires live Supabase PostgreSQL instance and Vercel production environment variables.

### 2. Real-Browser Service Worker Registration, Closed-App Push Delivery & Multi-Device Fan-Out

**Test:** On HTTPS deployment, sign in across two browsers/devices (e.g., Desktop Chrome + Mobile Android/iOS Home Screen PWA), enable push subscription, close all Luminosity tabs completely, and dispatch a push via `sendPushToUser` (or Phase 6 Send Test Notification). Also click Log Out on Device 1 and confirm Device 1 stops receiving pushes while Device 2 continues receiving them.
**Expected:** OS notification displays with dark-theme "L" monogram icon/badge and privacy-safe copy while all tabs are closed; tapping focuses or opens `/tracker`; logging out of Device 1 removes only Device 1's subscription.
**Why human:** Real push service delivery (FCM/APNs/Mozilla Autopush), OS-level closed-app Service Worker wake-up, and iOS Home Screen standalone Web Push cannot be verified in Node VM mocks.

### 3. iOS Safari Home Screen Standalone Install & Monogram Icon Visual Check

**Test:** Open deployed Luminosity on iOS Safari, tap Share -> Add to Home Screen, verify the opaque `apple-touch-icon-180.png` dark obsidian/gold "L" monogram renders cleanly without black transparency artifacts, launch in standalone mode (`start_url: /tracker`), and verify `LuminosityPush.isIosNeedsInstall()` transitions from `true` (in Safari tab) to `false` (in Home Screen PWA).
**Expected:** Standalone launch opens `/tracker` with `#12100e` chrome and enables Web Push capability on iOS 16.4+.
**Why human:** iOS Safari PWA install UX, icon visual quality, and standalone display mode require physical iOS device inspection.

### Gaps Summary

Plans `05-04` and `05-05` closed 4 of 6 previously failing truths (score rose from **4/10** to **8/10**, with **51/51** automated tests passing and **0 regressions**). One single shared root-cause blocker remains open:

- **`CR-01` (BLOCKER — fails Truth 1 / `PUSH-01`, Truth 7 / `PUSH-04`, and Prohibition P7):** Both `sw.js:33-52` and `api/_lib/push.js:108-127` `sanitizeRelativeUrl()` allow WHATWG dot-segment collapse inputs (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`) to normalize into `parsed.pathname === '//evil.example'`, which resolves cross-origin to `https://evil.example/` when passed to `clients.openWindow()` or `trackerClient.navigate()`. Fixing both functions to reject `parsed.pathname.startsWith('//')` and verify post-normalization same-origin resolution against `sentinel` (plus adding dot-segment regression tests to `tests/push-sw.test.cjs` and `tests/push-pipeline.test.cjs`) closes the final Phase 5 blocker.
- **Recommended bundle (`WR-01` & `WR-02`, WARNING):** Tightening `chk_push_subscriptions_endpoint_https` in `supabase-schema.sql:124-131` (anchoring blocked suffixes to host boundary and rejecting control/whitespace chars) and tightening `validateSubscriptionInput()` in `api/_lib/push.js:51-106` (rejecting ASCII control/whitespace chars, raw `@` in authority, and empty DNS labels) eliminates JS/SQL validation drift in the same quick patch.

---

_Verified: 2026-12-23T17:13:59Z_
_Verifier: the agent (gsd-verifier)_
