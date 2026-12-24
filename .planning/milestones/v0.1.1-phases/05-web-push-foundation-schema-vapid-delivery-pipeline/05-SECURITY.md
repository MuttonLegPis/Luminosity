---
phase: "05"
slug: "web-push-foundation-schema-vapid-delivery-pipeline"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-23"
---

# Phase 05 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser -> `/api/config` | Unauthenticated public read returning only public Supabase/VAPID config; must never leak `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` | Public URL, anon key, VAPID public key, boolean flags |
| Browser -> `/api/push/subscriptions` | Untrusted client HTTP requests carrying Bearer JWTs and browser push endpoint/key material | Bearer JWT, `endpoint`, `p256dh`, `auth`, raw HTTP body |
| Serverless -> Supabase PostgreSQL (`public.push_subscriptions`) | Multi-tenant persistence boundary enforcing `auth.uid() = user_id` RLS, `CHECK` constraints, revoked direct writes, and controlled `service_role` cross-user cleanup | User ID, push endpoint URL, encryption keys |
| Serverless (`api/_lib/auth.js`) -> Supabase `studio_profiles` | Account activation status check enforcing admin-disabled account revocations (fail closed on lookup error or missing `serviceRoleKey`) | User ID, `is_active` flag |
| Serverless (`api/_lib/push.js`) -> External Push Service (`web-push`) | Outbound RFC 8291/8292 encrypted push requests signed with server-only VAPID private key; DB rows re-validated against SSRF rules before send | Encrypted notification payload (< 4 KB), VAPID JWT |
| Push Service -> `sw.js` (`push` / `notificationclick`) | Decrypted push payload JSON enters the service worker and controls notification display and click navigation target | Notification title/body/tag, relative `data.url` |
| `sw.js` -> Open Browser Windows (`postMessage`) | Rotated push subscription metadata and click messages cross from Service Worker scope to page windows | Subscription endpoint/keys, `previousEndpoint`, notification target URL |
| Shared Browser `PushManager` / `localStorage` -> `assets/js/push.js` | Browser-level `PushSubscription` persists across sessions/users on shared devices unless explicitly unsubscribed | `PushSubscription`, `luminosity:push_owner_user_id` |
| Client Auth Logout -> `/api/push/subscriptions` & `/api/auth/logout` | Session revocation race: server subscription delete must run before JWT invalidation without trapping user if offline | Bearer JWT, current device `endpoint` |
| Package Manager -> `node_modules` | Third-party npm dependency installation (`web-push@^3.6.7`) into Vercel serverless bundle | Package tarball + `package-lock.json` |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-05-01 | Spoofing | `api/push/subscriptions.js`, `api/_lib/auth.js` | high | mitigate | `authenticateRequest()` verifies Bearer JWT via `/auth/v1/user` and checks `studio_profiles.is_active` (`401`/`403`) before read/write | closed |
| T-05-02 | Elevation of Privilege | `supabase-schema.sql` (`public.push_subscriptions`) | high | mitigate | `anon`/`public` revoked, RLS policy `(auth.uid() = user_id)` enabled, direct `authenticated` `INSERT`/`UPDATE` revoked, `user_id` bound from verified JWT | closed |
| T-05-03 | Information Disclosure | `api/config.js`, `api/_lib/push.js` | high | mitigate | `VAPID_*` read strictly from `process.env`; `/api/config` returns only `vapidPublicKey` and `pushConfigured` (zero `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` references in `api/config.js`) | closed |
| T-05-04 | Information Disclosure | `api/_lib/push.js` (`buildNotificationPayload`) | high | mitigate | Privacy-safe alert payloads omit client PII and raw financial amounts; plaintext capped at `MAX_PLAINTEXT_PAYLOAD_BYTES` (3850 bytes) to keep encrypted RFC 8291 bodies `< 4096` bytes | closed |
| T-05-05 | Information Disclosure | `api/push/subscriptions.js` (shared browser endpoint reuse) | high | mitigate | `POST /api/push/subscriptions` deletes conflicting `endpoint=eq.<endpoint>&user_id=neq.<uid>` rows via `service_role` before upserting | closed |
| T-05-06 | Tampering / SSRF | `api/push/subscriptions.js`, `api/_lib/push.js` | medium | mitigate | Strict HTTPS endpoint validation (`<= 2048` chars), base64url key validation, body cap (65536 bytes), relative URL sanitization | closed |
| T-05-07 | Tampering / Open Redirect | `sw.js` (`push`, `notificationclick`) | high | mitigate | `sanitizeRelativeUrl()` rejects protocol-relative, backslash, control-char, and dot-segment collapse URLs, defaulting to `/tracker` (`tests/push-sw.test.cjs` passing) | closed |
| T-05-08 | Information Disclosure | `sw.js` (`pushsubscriptionchange`) | high | mitigate | Zero `indexedDB` token storage in `sw.js`; re-subscribes using public `applicationServerKey` only and delegates server sync to open window/boot reconcile | closed |
| T-05-09 | Denial of Service | `sw.js` (`push` event) | medium | mitigate | `event.data.json()` wrapped in `try/catch` with safe fallback copy; `registration.showNotification()` always invoked inside `event.waitUntil()` | closed |
| T-05-10 | Tampering / Stale Assets | `sw.js` (`install` / `activate`) | low | accept | No `fetch` interception or Cache API storage in `sw.js`; `skipWaiting()` + `clients.claim()` and `/sw.js` no-cache headers prevent stale SW pinning (see Accepted Risks Log) | closed |
| T-05-11 | Information Disclosure | `assets/js/push.js` (shared-device browser) | high | mitigate | `luminosity:push_owner_user_id` stored outside per-user namespace; `enforceSharedDeviceIsolation()` unsubscribes on user mismatch (`tests/push-client.test.cjs` passing) | closed |
| T-05-12 | Information Disclosure | `assets/js/auth.js`, `assets/js/push.js` | high | mitigate | `LuminosityPush.cleanupOnLogout(session)` runs `DELETE /api/push/subscriptions` + local `unsubscribe()` before `/api/auth/logout` and cache wipe on logout and `403` deactivation | closed |
| T-05-13 | Denial of Service | `assets/js/push.js` (`cleanupOnLogout`) | medium | mitigate | `AbortController` + 3000ms timeout guards server `DELETE`; local `unsubscribe()` and logout complete even when offline or stalled | closed |
| T-05-14 | Tampering | `assets/js/push.js` (SW `message` handler) | medium | mitigate | Validates `luminosity:push-subscription-changed` event type, checks active authenticated session and owner match, and relies on server-side endpoint/key validation | closed |
| T-05-15 | Tampering / Information Disclosure | `api/_lib/push.js`, `supabase-schema.sql` | critical | mitigate | Blocks credentials, non-443 ports, IPv4/IPv6 literals (`isIP`), `localhost`, single-label hosts, and private suffixes on ingest and DB row re-validation; SQL `CHECK` constraints enforce parity and direct `authenticated` writes revoked | closed |
| T-05-16 | Elevation of Privilege | `api/_lib/auth.js` | critical | mitigate | `checkProfileActive()` and `authenticateRequest()` fail closed (`502` on lookup error, `500` on missing `serviceRoleKey`, `403` on inactive `GET`/`POST`) | closed |
| T-05-17 | Tampering | `api/_lib/push.js` (`sanitizeRelativeUrl`) | high | mitigate | Rejects ASCII control chars, backslashes, and verifies WHATWG same-origin URL resolution against sentinel origin | closed |
| T-05-18 | Denial of Service | `api/push/subscriptions.js`, `api/_lib/push.js` | medium | mitigate | `MAX_SUBSCRIPTIONS_PER_USER = 20` cap (preserving idempotent re-registration) and `MAX_PLAINTEXT_PAYLOAD_BYTES = 3850` RFC 8291 ceiling | closed |
| T-05-19 | Information Disclosure / Repudiation | `api/push/subscriptions.js`, `api/_lib/push.js` | high | mitigate | `allowInactive: method === 'DELETE'` allows deactivated (`403`) users to remove own push row on forced logout; `pruneFailed: true` accurately reports failed `404`/`410` deletes | closed |
| T-05-20 | Tampering | `sw.js` (`sanitizeRelativeUrl`) | high | mitigate | Control-character, backslash, and WHATWG origin checks block `/\t/evil.example` and `/\evil.example` redirects | closed |
| T-05-21 | Elevation of Privilege / Information Disclosure | `assets/js/push.js` | high | mitigate | `enforceSharedDeviceIsolation()` unsubscribes unowned `localSub` whenever `!storedOwner \|\| storedOwner !== activeUserId`; `reconcile()` forbids unowned auto-registration | closed |
| T-05-22 | Denial of Service | `assets/js/tracker-app.js`, `sw.js`, `assets/js/push.js` | medium | mitigate | Non-blocking `initOnBoot()` outside `Promise.all`; `focus()`/`postMessage()` wrapped with `openWindow()` fallback; awaits `navigator.serviceWorker.ready`; captures `previousEndpoint` before overwrite; offline `/api/config` classified as `'reconnect-error'` | closed |
| T-05-23 | Tampering | `sw.js`, `api/_lib/push.js` (`sanitizeRelativeUrl`) | high | mitigate | Rejects `parsed.pathname.startsWith('//')` and `normalized.startsWith('//')` and re-verifies sentinel origin post-normalization, closing dot-segment collapse open redirects (`05-06` `CR-01`) | closed |
| T-05-24 | Tampering / Denial of Service | `api/_lib/push.js`, `supabase-schema.sql` | medium | mitigate | Rejects control/whitespace, non-lowercase `https://`, raw `@`, and empty DNS labels in JS & SQL; SQL private-host checks anchored to host boundaries (`05-06` `WR-01`/`WR-02`) | closed |
| T-05-25 | Elevation of Privilege / Denial of Service | `api/_lib/auth.js`, `api/push/subscriptions.js` | medium | mitigate | Early HTTP `500` on missing `SUPABASE_SERVICE_ROLE_KEY` before `/auth/v1/user` call; dead post-auth guard removed (`05-06` `IN-01`) | closed |
| T-05-SC | Tampering | `package.json`, `package-lock.json` | high | mitigate | `web-push@^3.6.7` (CommonJS 3.x line) passed blocking-human package-legitimacy verification in Plan `05-01` with committed `package-lock.json`; no new packages added in Plans `05-02`–`05-06` | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-05-01 | T-05-10 | `sw.js` implements zero `fetch` interception and zero Cache API storage (per D-16), and `skipWaiting()` + `clients.claim()` plus Vercel `Cache-Control: no-cache, no-store, must-revalidate` headers on `/sw.js` prevent stale service worker pinning. | Plan 05-02 threat register (`disposition: accept`) | 2026-12-23 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-23 | 26 | 26 | 0 | gsd-secure-phase (ASVS L1 grep-depth + automated test suite) |

*Note on local test execution during this audit: `tests/push-client.test.cjs` (16/16) and `tests/push-sw.test.cjs` (10/10) passed in this checkout. `tests/push-pipeline.test.cjs` requires `node_modules/` (`web-push`) which is not installed in this working copy; its 28/28 passing run was verified prior to `05-06` completion in `05-VERIFICATION.md` and `05-REVIEW.md`.*

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-23
