---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
verified: 2026-12-23T10:45:29Z
status: gaps_found
score: 4/10 must-haves verified
covered_files:
  - ".gitignore"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-01-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-01-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-02-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-02-SUMMARY.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-03-PLAN.md"
  - ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-03-SUMMARY.md"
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
covered_digest: "v4:sha256:2f1c1bc869f15baa705ee4024dfbda437fbb468d2b960c5038d2a31f2ac28061"
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "Root sw.js registers install, activate, push (registration.showNotification inside event.waitUntil with privacy-safe fallback & relative URL validation), notificationclick, and pushsubscriptionchange with zero fetch listeners and zero IndexedDB auth storage"
    status: failed
    reason: "Open-redirect bypass in sw.js sanitizeRelativeUrl() accepts control-character-prefixed URLs (/\\t/evil.example, /\\n/evil.example, /\\r/evil.example) which WHATWG URL resolves to https://evil.example/; trackerClient.focus() rejection also aborts notificationclick fallback"
    artifacts:
      - path: "sw.js"
        issue: "Line 37 regex /^\\/(?!\\/|\\\\)/ allows tab/CR/LF between leading slashes (reproduced: new URL('/\\t/evil.example', 'https://luminosity.app').href === 'https://evil.example/'); line 203 awaits trackerClient.focus() without try/catch"
    missing:
      - "Reject ASCII control chars ([\\u0000-\\u001f\\u007f\\\\]) and validate parsed.origin === baseOrigin via WHATWG URL in sw.js sanitizeRelativeUrl()"
      - "Wrap trackerClient.focus() in try/catch with openWindow() fallback on focus/message failure in sw.js notificationclick"
      - "Add regression tests in tests/push-sw.test.cjs covering /\\t/evil.example, /\\n/evil.example, /\\evil.example, and focus() rejection"
  - truth: "Authenticated users can register and delete browser push subscriptions via serverless endpoints backed by public.push_subscriptions with auth.uid() = user_id RLS, enforcing studio_profiles.is_active and validating HTTPS endpoints safely"
    status: failed
    reason: "Fail-open disabled-account authorization bypass in checkProfileActive() (CR-03) plus SSRF and unvalidated direct PostgREST write bypass on push_subscriptions (CR-01)"
    artifacts:
      - path: "api/_lib/auth.js"
        issue: "Lines 90-128 initialize isActive = true and swallow non-OK HTTP responses and network exceptions from studio_profiles, authorizing disabled accounts during transient PostgREST errors (reproduced: 500 -> { ok: true })"
      - path: "api/_lib/push.js"
        issue: "Lines 55-64 validateSubscriptionInput() accepts loopback/private/link-local HTTPS targets (reproduced: https://127.0.0.1/push and https://169.254.169.254/latest/meta-data/ return valid: true), credentialed URLs, and non-443 ports"
      - path: "supabase-schema.sql"
        issue: "Lines 111-119 and 311 grant authenticated direct INSERT/UPDATE on public.push_subscriptions with zero CHECK constraints on endpoint/p256dh/auth, allowing authenticated users to bypass /api/push/subscriptions via PostgREST"
    missing:
      - "Fail closed (return 502) in api/_lib/auth.js checkProfileActive() / authenticateRequest() when studio_profiles lookup fails or returns non-OK"
      - "Reject credentials, non-443 ports, IP literals, localhost, and .local/.internal hostnames in validateSubscriptionInput(), and enforce a per-user subscription cap in api/push/subscriptions.js"
      - "Add SQL CHECK constraints on public.push_subscriptions (and/or revoke direct authenticated INSERT/UPDATE if all writes flow through /api/push/subscriptions) in supabase-schema.sql"
      - "Add backend regression tests in tests/push-pipeline.test.cjs for studio_profiles 5xx fail-closed behavior and private/loopback/link-local SSRF rejection"
  - truth: "Multi-device fan-out via api/_lib/push.js sends to every active subscription independently with Promise.allSettled and TTL 86400, isolates per-device failures, and automatically prunes stale 404/410 rows"
    status: failed
    reason: "sendPushToUser() dispatches VAPID-signed outbound requests to DB endpoints without re-validating them (CR-01) and misreports failed 404/410 prune attempts as status 'pruned' / pruned += 1 (WR-07)"
    artifacts:
      - path: "api/_lib/push.js"
        issue: "Lines 297-318 send directly to DB row.endpoint without calling validateSubscriptionInput(); lines 322-365 return status: 'pruned' and increment pruned += 1 even when pruneSubscription() returns false or throws"
    missing:
      - "Re-validate each DB row with validateSubscriptionInput() in sendPushToUser() before invoking webPush.sendNotification()"
      - "Only report status: 'pruned' and increment pruned when pruneSubscription() returns true; otherwise report status: 'failed' with pruneFailed: true and log non-404/410 delivery errors via console.warn"
  - truth: "Default notification payloads built by api/_lib/push.js exclude client PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes"
    status: failed
    reason: "Open-redirect bypass in api/_lib/push.js sanitizeRelativeUrl() allows /\\evil.example (CR-02), and plaintext < 4096-byte cap encrypts to 4215 bytes under RFC 8291 aes128gcm (WR-04), exceeding the 4096-byte push service ceiling"
    artifacts:
      - path: "api/_lib/push.js"
        issue: "Line 84 allows '/\\evil.example' (reproduced: resolves to https://evil.example/); line 11 caps plaintext at 4096 bytes, which encrypts via web-push@3.6.7 to 4215 bytes (> 4096 byte limit)"
    missing:
      - "Harden api/_lib/push.js sanitizeRelativeUrl() to reject backslashes/control chars and verify same-origin URL resolution"
      - "Lower plaintext payload ceiling (e.g., <= 3850 UTF-8 bytes) so RFC 8291 aes128gcm encrypted HTTP bodies stay strictly under 4096 bytes, and add a web-push.generateRequestDetails encrypted-size assertion in tests/push-pipeline.test.cjs"
  - truth: "window.LuminosityPush registers /sw.js cleanly on authenticated pages, never auto-prompts, handles rotation messages, and performs non-blocking boot/tray reconciliation and first-visit subscribe"
    status: failed
    reason: "subscribe() calls pushManager.subscribe() without waiting for an active Service Worker (WR-02), bootTracker() blocks renderAll() on initOnBoot() (WR-03), reconcile() silently enrolls unowned browser subscriptions (CR-04), offline /api/config errors misclassify push as 'unconfigured' (WR-05), and handleSubscriptionChangedMessage() overwrites PUSH_REGISTERED_ENDPOINT_KEY before reading fallback oldEndpoint (WR-08)"
    artifacts:
      - path: "assets/js/push.js"
        issue: "Lines 292 & 537 allow unowned localSub (!storedOwner) to be silently registered to the active user; lines 765-795 do not wait for registration.active / navigator.serviceWorker.ready before pushManager.subscribe(); lines 244-286 conflate network/5xx /api/config errors with unconfigured; line 963 overwrites PUSH_REGISTERED_ENDPOINT_KEY before line 966 reads oldEndpoint"
      - path: "assets/js/tracker-app.js"
        issue: "Lines 893-903 await LuminosityPush.initOnBoot() inside Promise.all prior to renderAll(), blocking UI hydration on SW registration and push network calls"
    missing:
      - "Wait for registration.active / navigator.serviceWorker.ready in subscribe() before calling registration.pushManager.subscribe()"
      - "Run LuminosityPush.initOnBoot().catch(() => {}) fire-and-forget outside Promise.all in assets/js/tracker-app.js bootTracker() (matching assets/js/invoices.js)"
      - "Distinguish /api/config fetch errors from genuine pushConfigured: false in loadPushConfig() / reconcile()"
      - "Read previousEndpoint from PUSH_REGISTERED_ENDPOINT_KEY before overwriting it in handleSubscriptionChangedMessage()"
  - truth: "Explicit Log Out and disabled account (403) remove the server subscription row before revoking JWT and unsubscribe locally, and shared-device user switches immediately unsubscribe any prior user's PushSubscription"
    status: failed
    reason: "Disabled-account 403 DELETE /api/push/subscriptions always fails with 403 on the server (WR-01), and an unowned browser PushSubscription without luminosity:push_owner_user_id is silently taken over by the next user instead of unsubscribed (CR-04)"
    artifacts:
      - path: "api/push/subscriptions.js"
        issue: "Line 158 calls authenticateRequest(req) identically for DELETE, rejecting is_active === false accounts with 403 even when auth.js triggers 403 deactivation cleanup (reproduced live: status 403; masked in tests/push-client.test.cjs:531 via 200 mock)"
      - path: "assets/js/push.js"
        issue: "Lines 292 & 537 only unsubscribe a pre-existing localSub when storedOwner is truthy and differs from activeUserId; missing storedOwner causes silent cross-user auto-registration without opt-in"
    missing:
      - "Allow verified inactive accounts (allowInactive: method === 'DELETE') to delete their own subscription row on DELETE /api/push/subscriptions while keeping GET/POST blocked with 403, and add a real backend test in tests/push-pipeline.test.cjs"
      - "Unsubscribe any localSub when !storedOwner || storedOwner !== activeUserId in enforceSharedDeviceIsolation() and require storedOwner === activeUser.id in reconcile(), with regression test in tests/push-client.test.cjs"
---

# Phase 05: Web Push Foundation, Schema & VAPID Delivery Pipeline Verification Report

**Phase Goal:** Users have a secure, multi-device Web Push infrastructure with a root service worker, RLS-scoped subscription storage, VAPID-signed fan-out delivery, automatic stale endpoint pruning, and safe logout cleanup.
**Verified:** 2026-12-23T10:45:29Z
**Status:** gaps_found
**Re-verification:** No — initial verification

## Goal Achievement

All 36 automated tests across `tests/push-pipeline.test.cjs`, `tests/push-sw.test.cjs`, and `tests/push-client.test.cjs` execute and pass, and all planned files and wiring links exist without stubs or debt markers. However, adversarial code inspection and live Node spot-checks reproduced **four critical security/isolation defects (`CR-01`–`CR-04`)** and **five functional/integration defects (`WR-01`–`WR-04`, `WR-07`)** that break core Phase 5 guarantees (SSRF prevention, relative URL open-redirect defense, fail-closed disabled-account enforcement, 403 server-side subscription cleanup, unowned shared-device isolation, encrypted `< 4 KB` payload sizing, first-visit SW activation before `pushManager.subscribe()`, and non-blocking Tracker boot).

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Root `sw.js` registers `install`, `activate`, `push` (`registration.showNotification` inside `event.waitUntil` with privacy-safe fallback & relative URL validation), `notificationclick`, and `pushsubscriptionchange` with zero `fetch` listeners and zero IndexedDB auth storage (SC-1 / PUSH-01) | ✗ FAILED | `sw.js:37` `sanitizeRelativeUrl()` accepts `'/\t/evil.example'` (reproduced: `new URL('/\t/evil.example', 'https://luminosity.app').href === 'https://evil.example/'`, open-redirect bypass `CR-02`). Also `sw.js:203` awaits `trackerClient.focus()` without `try/catch` (`WR-06`). |
| 2 | `manifest.webmanifest` (`start_url: '/tracker'`, `scope: '/'`, `display: 'standalone'`, `#12100e`) and dedicated dark-theme "L" monogram PNG icons (`192x192`, `512x512`, opaque `180x180`, monochrome `72x72`) exist and are linked across `index.html`, `tracker.html`, `invoices.html`, with `assets/js/push.js` loaded only on authenticated pages before `requireSession()` (05-02 T1/T2, 05-03 T5) | ✓ VERIFIED | Verified `manifest.webmanifest`, PNG IHDR signatures/dimensions via `tests/push-sw.test.cjs`, `assets/images/logo-dark.png` untouched (`git diff` = 0 lines), and `<head>` links/script order in `index.html:6-15`, `tracker.html:6-18`, `invoices.html:7-19`. |
| 3 | `GET /api/config` returns 200 with `vapidPublicKey` and `pushConfigured: true` when `VAPID_*` env vars are set, degrades to 200 `pushConfigured: false` with empty `vapidPublicKey` when absent, and never exposes `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` (05-01 T1) | ✓ VERIFIED | Verified in `api/config.js:27-37`, `api/_lib/push.js:20-32`, and 3 passing tests in `tests/push-pipeline.test.cjs`. |
| 4 | Authenticated users can register and delete browser push subscriptions via `/api/push/subscriptions` backed by `public.push_subscriptions` (`auth.uid() = user_id` RLS, minimal columns, anon revocation), enforcing `studio_profiles.is_active` and safely validating HTTPS endpoints (SC-2 / PUSH-02) | ✗ FAILED | Reproduced live: (1) `api/_lib/auth.js:90-128` `checkProfileActive()` fails open (`{ ok: true }`) when `studio_profiles` returns `500` (`CR-03`); (2) `api/_lib/push.js:55-64` `validateSubscriptionInput()` accepts `https://127.0.0.1/push` and `https://169.254.169.254/latest/meta-data/` (`CR-01`); (3) `supabase-schema.sql:311` grants direct `authenticated` `INSERT`/`UPDATE` with zero `CHECK` constraints, enabling PostgREST bypass (`CR-01`). |
| 5 | Idempotent composite-key upsert (`on_conflict=user_id,endpoint`), cross-user stale endpoint cleanup on `POST`, idempotent `DELETE`, clean zero-subscription fan-out, and deterministic `created_at.asc,endpoint.asc` ordering (05-01 T3–T6) | ✓ VERIFIED | Verified in `api/push/subscriptions.js:61-99, 105-143`, `api/_lib/push.js:186-210, 267-276`, and passing unit tests in `tests/push-pipeline.test.cjs`. |
| 6 | Multi-device fan-out via `api/_lib/push.js` sends to every active subscription independently with `Promise.allSettled` and `TTL: 86400`, isolates per-device failures, and automatically prunes stale `404`/`410` rows without pruning transient errors (SC-3 / PUSH-03) | ✗ FAILED | `api/_lib/push.js:297-318` dispatches VAPID-signed requests to DB `row.endpoint` without re-validating endpoints (`CR-01`), and `api/_lib/push.js:322-365` reports `status: 'pruned'` and increments `pruned += 1` even when `pruneSubscription()` fails (`prunedOk === false`, `WR-07`). |
| 7 | Default notification payloads built by `api/_lib/push.js` use alert type title and `<Project Title> — <generic status>` body, exclude client contact PII and raw financial amounts, sanitize relative URLs, and stay strictly under 4096 bytes (SC-4 / PUSH-04) | ✗ FAILED | PII/amount whitelisting holds, but reproduced live: (1) `api/_lib/push.js:84` accepts `url: '/\\evil.example'` -> resolves to `https://evil.example/` (`CR-02`); (2) 4095-byte plaintext output encrypts to **4215 bytes** under `web-push@3.6.7` RFC 8291 `aes128gcm`, exceeding the 4096-byte push service ceiling (`WR-04`). |
| 8 | Root `package.json` declares CommonJS-compatible `web-push@^3.6.7`, `vercel.json` removes `installCommand: null` while keeping static build settings and adding `/sw.js` and `/manifest.webmanifest` headers, and `.gitignore`/`.vercelignore` exclude `node_modules/` and `tests` (05-01 T10) | ✓ VERIFIED | Verified in `package.json`, `package-lock.json`, `vercel.json:1-110`, `.gitignore:20-21`, `.vercelignore:8`, `require('web-push')`, and `tests/push-pipeline.test.cjs`. |
| 9 | `window.LuminosityPush` registers `/sw.js` cleanly on authenticated pages, never auto-prompts, handles `pushsubscriptionchange`, and performs non-blocking boot/tray reconciliation and first-visit `subscribe()` (SC-3 / 05-03 T1–T2) | ✗ FAILED | Concrete defects: (1) `assets/js/push.js:765-795` `subscribe()` calls `pushManager.subscribe()` without awaiting `registration.active` / `navigator.serviceWorker.ready` (`WR-02`); (2) `assets/js/tracker-app.js:893-903` awaits `LuminosityPush.initOnBoot()` inside `Promise.all` before `renderAll()` (`WR-03`); (3) `assets/js/push.js:537` silently registers unowned `localSub` when `!storedOwner` (`CR-04`); (4) offline `/api/config` failures misclassify state as `'unconfigured'` (`WR-05`) and `handleSubscriptionChangedMessage()` overwrites `PUSH_REGISTERED_ENDPOINT_KEY` before reading fallback `oldEndpoint` (`WR-08`). |
| 10 | Explicit Log Out and disabled account (`403`) delete the server subscription row before revoking JWT and unsubscribe locally (preserving subscription on `401`), and shared-device user switching immediately unsubscribes any prior user's `PushSubscription` (SC-4 / 05-03 T3–T4) | ✗ FAILED | Reproduced live: (1) `api/push/subscriptions.js:158` rejects `DELETE /api/push/subscriptions` with `403` when `studio_profiles.is_active === false`, breaking `assets/js/auth.js` 403 server-side cleanup (`WR-01`; masked in `tests/push-client.test.cjs:531` by stubbing `DELETE` -> `200`); (2) `assets/js/push.js:292, 537` leaves an unowned prior `PushSubscription` active and auto-registers it to the new user whenever `luminosity:push_owner_user_id` is absent from `localStorage` (`CR-04`). |

**Score:** 4/10 truths verified (0 present, behavior-unverified)

### Prohibitions Verification

| # | Prohibition | Tier | Status | Evidence |
|---|-------------|------|--------|----------|
| P1 | MUST NOT include client contact PII (email, phone, billing contact name) or raw financial amounts/balances in default Web Push notification payloads (05-01, D-04, PUSH-04) | test | ✓ VERIFIED | `api/_lib/push.js:116-166` constructs payloads from a strict field whitelist (`title`, `body`, `icon`, `badge`, `tag`, `renotify`, `data.{url,projectId,alertType}`) and ignores contact/amount inputs; verified by `tests/push-pipeline.test.cjs`. |
| P2 | MUST NOT trigger `Notification.requestPermission()` automatically during page load, service worker registration, or boot/tray reconciliation (05-03, PUSH-01) | test | ✓ VERIFIED | `Notification.requestPermission()` appears exclusively inside `subscribe()` (`assets/js/push.js:741`), never in `initOnBoot()` or `reconcile()`; verified by `tests/push-client.test.cjs`. |
| P3 | MUST NOT leave a prior studio user's browser `PushSubscription` active after explicit logout, account deactivation (`403`), or another studio user signing in on the same browser, and MUST NOT store auth tokens in IndexedDB (05-03, D-06, D-08, D-14, PUSH-04) | test | ✗ FAILED | Zero `indexedDB` usage verified across `sw.js` and `assets/js/push.js`, and explicit logout unsubscribes cleanly. However: (a) if `luminosity:push_owner_user_id` is missing from `localStorage`, a prior user's browser `PushSubscription` is NOT unsubscribed on user switch and is silently registered to the new user (`CR-04`, `assets/js/push.js:292, 537`); (b) on `403` deactivation, `DELETE /api/push/subscriptions` returns `403` so the server row stays orphaned (`WR-01`, `api/push/subscriptions.js:158`). |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `package.json` | Root CommonJS manifest with `web-push@^3.6.7` | ✓ VERIFIED | Exists (14 lines), pins `web-push@^3.6.7`, no `"type": "module"`, `require('web-push')` loads cleanly. |
| `package-lock.json` | Deterministic npm lockfile | ✓ VERIFIED | Exists and committed (`cecda43`). |
| `supabase-schema.sql` | `public.push_subscriptions` DDL, composite PK, RLS, grants | ⚠️ WARNING (CR-01) | Exists, wired, composite PK + `auth.uid() = user_id` RLS + anon revocation present, not in `supabase_realtime`; missing `CHECK` constraints while granting direct `authenticated` `INSERT`/`UPDATE`. |
| `api/_lib/auth.js` | Shared Bearer JWT + `studio_profiles.is_active` helper | ⚠️ WARNING (CR-03, WR-09) | Exists and imported by `api/push/subscriptions.js`; fails open on `studio_profiles` errors (`CR-03`) and splits multi-byte UTF-8 chunks / raw `Buffer` bodies in `readJsonBody()` (`WR-09`). |
| `api/_lib/push.js` | VAPID loader, `< 4 KB` payload builder, fan-out & 404/410 pruner | ⚠️ WARNING (CR-01, CR-02, WR-04, WR-07) | Exists and imported by `api/config.js` and `api/push/subscriptions.js`; SSRF endpoint validation gap, `/\evil.example` URL bypass, 4215-byte encrypted payload overflow, and failed-prune miscount. |
| `api/push/subscriptions.js` | Authenticated `GET`/`POST`/`DELETE` subscription endpoint | ⚠️ WARNING (WR-01) | Exists and enforces 503/401/403/400 + cross-user delete + composite upsert; rejects disabled-account `DELETE` with `403` breaking `auth.js` 403 cleanup. |
| `api/config.js` | Public config extended with `vapidPublicKey` & `pushConfigured` | ✓ VERIFIED | Exists, wired to `api/_lib/push.js`, graceful 200 degradation, zero private-key/subject leakage. |
| `vercel.json` | Serverless npm install + `/sw.js` and `/manifest.webmanifest` headers | ✓ VERIFIED | Valid JSON, `installCommand` removed, static settings preserved, `/sw.js` no-cache & `/manifest.webmanifest` headers present. |
| `manifest.webmanifest` | Standalone PWA manifest (`start_url: '/tracker'`, `scope: '/'`) | ✓ VERIFIED | Valid JSON, exact fields and valid icon references. |
| `assets/images/icons/{icon-192,icon-512,apple-touch-icon-180,badge-72}.png` | Dark-theme "L" monogram PNG icons & monochrome badge | ✓ VERIFIED | All 4 valid RGBA PNGs with verified exact dimensions (`192x192`, `512x512`, opaque `180x180`, transparent monochrome `72x72`); `logo-dark.png` untouched. |
| `sw.js` | Push-only root Service Worker | ⚠️ WARNING (CR-02, WR-06) | Zero `fetch`/Cache/IndexedDB usage, `showNotification` inside `waitUntil`; open-redirect bypass on `/\t/evil.example` and uncaught `focus()` rejection. |
| `assets/js/push.js` | `window.LuminosityPush` client lifecycle manager | ⚠️ WARNING (CR-04, WR-02, WR-05, WR-08) | Substantive (1049 lines), wired into `auth.js`, `tracker-app.js`, `tracker-reminders.js`, `invoices.js`; has unowned subscription takeover, missing SW active wait on `subscribe()`, offline `/api/config` misclassification, and `oldEndpoint` fallback overwrite. |
| `assets/js/auth.js` | Ordered logout push cleanup & `403`-vs-`401` distinction | ✓ VERIFIED | Calls `LuminosityPush.cleanupOnLogout(session)` strictly before `POST /api/auth/logout` on `unsubscribePush: true`; differentiates `403` vs `401`. |
| `assets/js/tracker-app.js` | `#logoutBtn` `{ unsubscribePush: true }` + `initOnBoot()` | ⚠️ WARNING (WR-03) | Wired, but `initOnBoot()` is awaited inside `Promise.all` before `renderAll()`, blocking Tracker UI render on push network calls. |
| `assets/js/tracker-reminders.js` | Tray-open `LuminosityPush.reconcile({ reason: 'tray-open' })` | ✓ VERIFIED | Wired in `toggleRemindersTray()` (`lines 147-149`), non-blocking. |
| `assets/js/invoices.js` | `#logoutBtn` `{ unsubscribePush: true }` + non-blocking `initOnBoot()` | ✓ VERIFIED | Wired at `lines 1638` and `1678-1680` (non-blocking). |
| `index.html`, `tracker.html`, `invoices.html` | PWA manifest/Apple tags + auth-only `push.js` script | ✓ VERIFIED | All 3 link manifest/icons; `tracker.html` & `invoices.html` load `assets/js/push.js` before `requireSession()`; `index.html` omits `push.js`. |
| `tests/push-{pipeline,sw,client}.test.cjs` | Automated Node test suites | ✓ VERIFIED | 36/36 tests execute and pass in ~3.5s (note: `tests/push-client.test.cjs:531` masks `WR-01` by stubbing `DELETE` -> `200` for the `403` flow). |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `api/push/subscriptions.js` | `api/_lib/auth.js` | `require('../_lib/auth').authenticateRequest(req)` | ✓ WIRED | Verified by `verify.key-links` and code inspection (`line 158`); note `WR-01` behavior on `DELETE` for inactive accounts. |
| `api/push/subscriptions.js` | `api/_lib/push.js` | `getVapidConfig`, `validateSubscriptionInput`, `listUserSubscriptions` | ✓ WIRED | Verified (`lines 9-13, 32, 52, 150`). |
| `api/config.js` | `api/_lib/push.js` | `require('./_lib/push').getVapidConfig()` | ✓ WIRED | Verified (`lines 4, 27`). |
| `api/_lib/push.js` | `package.json` (`web-push`) | `require('web-push')` + `sendNotification` (`TTL: 86400`, per-call `vapidDetails`) | ✓ WIRED | Verified (`lines 246, 278-308`). |
| `manifest.webmanifest` | `assets/images/icons/icon-192.png` | `icons[].src` | ✓ WIRED | Verified (`lines 13-29`), all target PNG files exist. |
| `sw.js` | `assets/images/icons/badge-72.png` | `registration.showNotification` `options.badge` | ✓ WIRED | Verified (`lines 18, 152`). |
| `sw.js` | `assets/js/push.js` | `postMessage({ type: 'luminosity:push-subscription-changed', ... })` | ✓ WIRED | Verified (`sw.js:269-273`, `assets/js/push.js:1004-1010`). |
| `assets/js/auth.js` | `assets/js/push.js` | `LuminosityPush.cleanupOnLogout(session)` before `/api/auth/logout` | ✓ WIRED | Verified (`assets/js/auth.js:450-463`). |
| `assets/js/tracker-app.js` | `assets/js/push.js` | `LuminosityPush.initOnBoot()` in `bootTracker()` | ✓ WIRED | Verified (`assets/js/tracker-app.js:900-902`; note blocking `Promise.all` `WR-03`). |
| `assets/js/tracker-reminders.js` | `assets/js/push.js` | `LuminosityPush.reconcile({ reason: 'tray-open' })` | ✓ WIRED | Verified (`assets/js/tracker-reminders.js:147-149`). |
| `assets/js/push.js` | `api/push/subscriptions.js` | `fetch('/api/push/subscriptions')` `GET`/`POST`/`DELETE` with Bearer JWT | ✓ WIRED | Verified (`assets/js/push.js:324, 389, 424`). |
| `assets/js/push.js` | `sw.js` | `navigator.serviceWorker.register('/sw.js', { scope: '/' })` | ✓ WIRED | Verified (`assets/js/push.js:230`). |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `api/config.js` | `vapidPublicKey`, `pushConfigured` | `process.env.VAPID_*` via `getVapidConfig()` | Yes (env-backed, no hardcoded fallback) | ✓ FLOWING |
| `api/push/subscriptions.js` | `rows`, `endpoints`, `registered` | Supabase PostgREST `public.push_subscriptions` via `listUserSubscriptions()` | Yes (real DB query/upsert/delete) | ✓ FLOWING |
| `api/_lib/push.js` | `subscriptions`, `results` | Supabase PostgREST `public.push_subscriptions` + `web-push.sendNotification` | Yes (real DB read + real VAPID send + real DB delete on 404/410) | ✓ FLOWING |
| `assets/js/push.js` | `state` (`studio:push-state-change`) | `/api/config`, `registration.pushManager.getSubscription()`, `/api/push/subscriptions` | Yes (real browser + API state; `WR-05` misclassifies offline `/api/config` as `'unconfigured'`) | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full Phase 5 automated test suite | `node --test tests/push-pipeline.test.cjs tests/push-sw.test.cjs tests/push-client.test.cjs` | 36/36 passed, 0 failed, 0 skipped (3.5s) | ✓ PASS |
| SSRF private/loopback/link-local endpoint rejection (`CR-01`) | `node -e "const p=require('./api/_lib/push'); console.log(p.validateSubscriptionInput({endpoint:'https://127.0.0.1/push',keys:{p256dh:'...',auth:'...'}}), p.validateSubscriptionInput({endpoint:'https://169.254.169.254/latest/meta-data/',...}))"` | Both returned `{ valid: true }` | ✗ FAIL |
| Open-redirect bypass check (`CR-02`) | `node -e "const p=require('./api/_lib/push'); console.log(new URL(p.buildNotificationPayload({url:'/\\\\evil.example'}).payload.data.url,'https://luminosity.app').href, /^\\/(?!\\/|\\\\)/.test('/\\t/evil.example'), new URL('/\\t/evil.example','https://luminosity.app').href)"` | `https://evil.example/`, `true`, `https://evil.example/` | ✗ FAIL |
| Encrypted RFC 8291 payload size `< 4096` bytes (`WR-04`) | `node -e "... wp.generateRequestDetails(sub, push.buildNotificationPayload({alertType:'shoot',projectTitle:'A'.repeat(5000),statusText:'due'}).serialized, ...).body.length"` | Plaintext `4095` bytes -> Encrypted body `4215` bytes (`> 4096`) | ✗ FAIL |
| Fail-closed `studio_profiles` lookup on 500 (`CR-03`) | `node -e "... auth.authenticateRequest(..., studio_profiles -> 500)"` | Returned `{ ok: true, ... }` (failed open) | ✗ FAIL |
| Disabled-account `403` `DELETE /api/push/subscriptions` (`WR-01`) | `node -e "... subHandler({ method: 'DELETE', ... is_active: false })"` | Returned `403 { error: 'Your studio account has been disabled.' }` | ✗ FAIL |

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes exist or were declared for Phase 5 (`Step 7c: N/A`).

### Requirements Coverage

| Requirement | Source Plan(s) | Description | Status | Evidence |
|-------------|----------------|-------------|--------|----------|
| `PUSH-01` | `05-02`, `05-03` | Root `sw.js` handles `push`, `notificationclick`, `pushsubscriptionchange` with `showNotification` inside `waitUntil`, short TTL, and Web App Manifest for iOS Home Screen | ✗ BLOCKED | Artifacts & 9/9 SW tests exist, but `sw.js:37` has open-redirect bypass (`CR-02`) and `assets/js/push.js:765-795` lacks active-SW wait before `pushManager.subscribe()` (`WR-02`); live closed-app/iOS delivery also requires real-device test. |
| `PUSH-02` | `05-01` | VAPID env-only pipeline + `public.push_subscriptions` per-device rows scoped by `user_id` with `auth.uid() = user_id` RLS | ✗ BLOCKED | Schema/RLS & `/api/config` exist and 16/16 backend tests pass, but `checkProfileActive()` fails open (`CR-03`) and `validateSubscriptionInput()` + unconstrained `authenticated` PostgREST grants permit SSRF (`CR-01`). |
| `PUSH-03` | `05-01`, `05-03` | Multi-device fan-out isolates failures, reconciles on load/tray open, and auto-prunes `404`/`410` | ✗ BLOCKED | Core fan-out/reconciliation exists, but `sendPushToUser()` lacks DB endpoint re-validation (`CR-01`) and miscounts failed prune calls (`WR-07`), `bootTracker()` blocks `renderAll()` on `initOnBoot()` (`WR-03`), and `reconcile()` enrolls unowned subscriptions (`CR-04`). |
| `PUSH-04` | `05-01`, `05-02`, `05-03` | Logout unsubscribes device & deletes server row before cache wipe; privacy-safe payloads `< 4 KB` | ✗ BLOCKED | Explicit logout ordering/timeout & PII stripping pass, but `403` disabled-account `DELETE` fails with `403` on the server (`WR-01`), unowned shared-device `PushSubscription` is taken over on missing `localStorage` owner (`CR-04`), and max payload encrypts to `4215` bytes (`WR-04`) with `/\evil.example` URL bypass (`CR-02`). |

**Orphaned requirements:** None (all 4 Phase 5 requirements `PUSH-01`, `PUSH-02`, `PUSH-03`, `PUSH-04` are mapped across plans and accounted for).

### Anti-Patterns Found

Zero `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`/`PLACEHOLDER` markers, zero `console.log` calls, and zero stub files were found across the 17 Phase 5 source files. Code-level security and robustness defects found:

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `api/_lib/push.js` | 55-64, 297-318 | Missing private/loopback/link-local SSRF host checks & no DB endpoint re-validation before `sendNotification` (`CR-01`) | 🛑 Blocker | SSRF with VAPID-signed outbound requests to internal/metadata HTTPS targets |
| `supabase-schema.sql` | 111-119, 311 | Direct `authenticated` `INSERT`/`UPDATE` grant on `public.push_subscriptions` with no `CHECK` constraints (`CR-01`) | 🛑 Blocker | Authenticated client can bypass `/api/push/subscriptions` validation via PostgREST |
| `sw.js` & `api/_lib/push.js` | `sw.js:37`, `push.js:84` | Incomplete relative-URL regex (`/\t/evil.example`, `/\evil.example` open redirects, `CR-02`) | 🛑 Blocker | Notification click can redirect users to external origin |
| `api/_lib/auth.js` | 90-128 | `checkProfileActive()` defaults `isActive = true` and swallows non-OK/thrown errors (`CR-03`) | 🛑 Blocker | Fail-open authorization allows disabled accounts through on transient PostgREST errors |
| `assets/js/push.js` | 292, 537 | `enforceSharedDeviceIsolation()` ignores `!storedOwner` and `reconcile()` auto-registers unowned `localSub` (`CR-04`) | 🛑 Blocker | Shared-browser user switch silently enrolls next user and overwrites prior user's endpoint |
| `api/push/subscriptions.js` | 158 | `DELETE` rejects `studio_profiles.is_active === false` with `403` (`WR-01`) | 🛑 Blocker | Breaks `auth.js` `403` disabled-account server-side subscription deletion |
| `assets/js/push.js` | 765-795 | `subscribe()` calls `pushManager.subscribe()` without awaiting `registration.active` / `serviceWorker.ready` (`WR-02`) | 🛑 Blocker | First-visit push opt-in throws `InvalidStateError` in real browsers |
| `api/_lib/push.js` | 11, 168-181 | Plaintext `4096`-byte cap exceeds RFC 8291 encrypted `4096`-byte limit (`4215` bytes, `WR-04`) | 🛑 Blocker | Max-length notifications rejected by push services with `413 Payload Too Large` |
| `assets/js/tracker-app.js` | 893-903 | `bootTracker()` awaits `LuminosityPush.initOnBoot()` inside `Promise.all` before `renderAll()` (`WR-03`) | ⚠️ Warning | Slow/stalled push endpoints delay Tracker project/client render |
| `api/_lib/push.js` | 322-365 | Failed `404`/`410` prune counted as `status: 'pruned'` (`pruned += 1`, `WR-07`) | ⚠️ Warning | Misreports failed DB cleanups as successful prunes and hides send errors |
| `assets/js/push.js` | 244-286, 501-516 | Offline/5xx `/api/config` errors mapped to `'unconfigured'` (`WR-05`) | ⚠️ Warning | Temporarily offline users appear as server-unconfigured instead of `reconnect-error` |
| `sw.js` | 201-220 | Uncaught `trackerClient.focus()` rejection (`WR-06`) | ⚠️ Warning | Focus failure skips `postMessage` and `openWindow` fallback |
| `assets/js/push.js` | 960-969 | `handleSubscriptionChangedMessage()` overwrites `PUSH_REGISTERED_ENDPOINT_KEY` before reading fallback `oldEndpoint` (`WR-08`) | ⚠️ Warning | Safari/Firefox rotations with null `oldSubscription` orphan old server rows |
| `api/_lib/auth.js` | 8, 35-46 | `readJsonBody()` skips `Buffer` parsing and decodes stream chunks per-chunk (`WR-09`) | ⚠️ Warning | Multi-byte UTF-8 characters split across chunks can corrupt JSON |

### Human Verification Required

Once the code gaps above are closed, the following real-device and deployment checks cannot be proven by Node VM tests and require human verification (also documented in `05-USER-SETUP.md` and `05-02-PLAN.md` Flagged Assumptions):

### 1. External Supabase Schema & Vercel VAPID Environment Provisioning

**Test:** Apply updated `supabase-schema.sql` in the Supabase SQL Editor, generate VAPID keys via `npx web-push generate-vapid-keys`, set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in Vercel Project Settings, and deploy. Verify `GET /api/config` returns `200` with `pushConfigured: true` and `vapidPublicKey` (and zero private key/subject fields), and verify an authenticated user cannot read/delete another user's rows in `public.push_subscriptions`.
**Expected:** `public.push_subscriptions` exists with strict `auth.uid() = user_id` RLS, `/api/config` exposes public VAPID metadata cleanly, and `/sw.js` serves with `Cache-Control: no-cache, no-store, must-revalidate`.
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

Phase 5 delivered the full architectural skeleton and 36 passing unit tests across the server VAPID pipeline, PWA manifest/icons, root push-only `sw.js`, and client `window.LuminosityPush` lifecycle. However, **6 must-have truths and 1 prohibition failed** due to concrete, reproducible security and integration defects uncovered in direct codebase verification (matching the open findings in `05-REVIEW.md`):

1. **Security & Isolation Blockers (`CR-01`, `CR-02`, `CR-03`, `CR-04`)**:
   - SSRF via private/loopback/link-local HTTPS endpoints in `validateSubscriptionInput()`, missing DB endpoint re-validation in `sendPushToUser()`, and unconstrained direct `authenticated` `INSERT`/`UPDATE` grants on `public.push_subscriptions`.
   - Open-redirect bypasses in both `sw.js` (`/\t/evil.example`) and `api/_lib/push.js` (`/\evil.example`).
   - Fail-open `studio_profiles.is_active` check in `api/_lib/auth.js` when PostgREST errors or returns non-OK.
   - Unowned browser `PushSubscription` (`!storedOwner`) silently taken over and auto-registered to the next user on a shared browser instead of being unsubscribed.
2. **Delivery & Lifecycle Integration Blockers (`WR-01`, `WR-02`, `WR-04`, plus `WR-03`/`WR-05`/`WR-06`/`WR-07`/`WR-08`/`WR-09`)**:
   - Disabled-account (`403`) cleanup calls `DELETE /api/push/subscriptions`, which the server rejects with `403`, leaving the server row orphaned.
   - `subscribe()` invokes `pushManager.subscribe()` without waiting for an active Service Worker (`registration.active` / `navigator.serviceWorker.ready`).
   - Plaintext `4096`-byte ceiling produces a `4215`-byte RFC 8291 encrypted payload (`> 4096` byte push service limit).
   - `sendPushToUser()` miscounts failed `404`/`410` prune calls as `pruned`, and `bootTracker()` awaits `initOnBoot()` inside `Promise.all` before `renderAll()`.

All gaps are localized to Phase 5 files and can be closed cleanly in a focused gap-closure plan before moving to Phase 6.

---

_Verified: 2026-12-23T10:45:29Z_
_Verifier: the agent (gsd-verifier)_
