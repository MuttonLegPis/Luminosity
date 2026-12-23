---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 04
subsystem: api
tags: [web-push, vapid, ssrf, rls, postgres-check, auth, rfc8291, gap-closure]

requires:
  - phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
    provides: "Baseline push_subscriptions schema, /api/push/subscriptions endpoint, and api/_lib/auth.js + api/_lib/push.js from Plans 05-01 and 05-03"
provides:
  - "Fail-closed studio_profiles authorization (HTTP 502 on lookup failure) and allowInactive option for disabled-account DELETE cleanup in api/_lib/auth.js"
  - "Buffer- and split-UTF-8-safe readJsonBody() in api/_lib/auth.js"
  - "SSRF-hardened validateSubscriptionInput(), DB row re-validation in sendPushToUser(), WHATWG same-origin sanitizeRelativeUrl(), 3850-byte plaintext payload ceiling (RFC 8291 < 4096 encrypted bytes), and accurate pruneFailed accounting in api/_lib/push.js"
  - "20-device per-user cap on POST and allowInactive: method === 'DELETE' in api/push/subscriptions.js"
  - "Idempotent SQL CHECK constraints and revoked direct authenticated INSERT/UPDATE grants on public.push_subscriptions in supabase-schema.sql"
  - "25-test automated backend regression suite in tests/push-pipeline.test.cjs"
affects:
  - 06-reminders-tray-opt-in-preferences-test-notification
  - 07-daily-scheduled-dispatch-notification-deep-link

actuals:
  tokens: 10229
  tasks: 3
  commits: 3
  plan_head_before: "5c128ab86355186ccf15e2c3535b146c59d5cd90"
  plan_head_after: "f7ab31298cd3c5d8753993f4d8aa996a46fc3313"

tech-stack:
  added: []
  patterns:
    - "Fail-closed PostgREST profile lookup returning { ok, isActive, user } and mapping lookup errors to HTTP 502"
    - "allowInactive auth flag permitting verified deactivated users to execute DELETE /api/push/subscriptions cleanup while blocking GET/POST with 403"
    - "Defense-in-depth SSRF endpoint validation using node:net isIP on ingest, database CHECK constraints, and fan-out DB row re-validation"
    - "RFC 8291 plaintext ceiling (MAX_PLAINTEXT_PAYLOAD_BYTES = 3850) verified against live web-push.generateRequestDetails()"

key-files:
  created: []
  modified:
    - api/_lib/auth.js
    - api/_lib/push.js
    - api/push/subscriptions.js
    - supabase-schema.sql
    - .planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md
    - tests/push-pipeline.test.cjs

key-decisions:
  - "Fail closed with HTTP 502 on any studio_profiles query error, non-OK HTTP status, non-array response, or missing serviceRoleKey — even when allowInactive is true"
  - "Allow verified inactive accounts (studio_profiles.is_active = false) to call DELETE /api/push/subscriptions via allowInactive: method === 'DELETE' so 403 deactivation logout removes server rows cleanly"
  - "Revoke direct authenticated INSERT/UPDATE on public.push_subscriptions while retaining auth.uid() = user_id RLS and SELECT/DELETE grants so all writes flow through /api/push/subscriptions"
  - "Cap plaintext notification JSON at 3850 UTF-8 bytes (MAX_PLAINTEXT_PAYLOAD_BYTES) so RFC 8291 aes128gcm encrypted bodies stay strictly under 4096 bytes"
  - "Cap per-user push subscriptions at 20 distinct endpoints (MAX_SUBSCRIPTIONS_PER_USER) while allowing idempotent re-registration of already-registered endpoints"

patterns-established:
  - "Server-side URL sanitization rejects ASCII control chars/backslashes and validates same-origin resolution against a fixed sentinel origin via WHATWG URL"
  - "Failed 404/410 subscription prunes report status: 'failed' with pruneFailed: true instead of miscounting as pruned"

requirements-completed:
  - PUSH-02
  - PUSH-03
  - PUSH-04

coverage:
  - deliverable: "Fail-closed checkProfileActive, allowInactive DELETE auth, Buffer/UTF-8 readJsonBody"
    file: "api/_lib/auth.js"
    status: verified
    verification: "node --check api/_lib/auth.js && node --test tests/push-pipeline.test.cjs (CR-03, WR-01, WR-09 tests passing)"
  - deliverable: "SSRF-hardened validateSubscriptionInput, WHATWG sanitizeRelativeUrl, 3850-byte plaintext cap, DB row re-validation, prune failure accounting"
    file: "api/_lib/push.js"
    status: verified
    verification: "node --test tests/push-pipeline.test.cjs (CR-01, CR-02, WR-04 real web-push generateRequestDetails 3953B < 4096B, WR-07 tests passing)"
  - deliverable: "20-device per-user cap on POST and allowInactive DELETE flow"
    file: "api/push/subscriptions.js"
    status: verified
    verification: "node --test tests/push-pipeline.test.cjs (CR-01 20-device cap and WR-01 disabled-account DELETE tests passing)"
  - deliverable: "Idempotent CHECK constraints and revoked direct authenticated INSERT/UPDATE grants"
    file: "supabase-schema.sql"
    status: verified
    verification: "grep constraint/grant checks + tests/push-pipeline.test.cjs static DDL assertions passing"
  - deliverable: "Updated Supabase SQL setup and constraint verification docs"
    file: ".planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md"
    status: verified
    verification: "grep chk_push_subscriptions_endpoint_https and pg_constraint verification query present"
  - deliverable: "Backend security and robustness regression tests"
    file: "tests/push-pipeline.test.cjs"
    status: verified
    verification: "node --test tests/push-pipeline.test.cjs — 25/25 passing, 0 failed, 0 skipped"

duration: 4min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 04: Backend Push Gap-Closure Hardening Summary

**Fail-closed `studio_profiles` authorization (502), disabled-account `DELETE` cleanup, SSRF/DB-layer endpoint hardening with 20-device cap, WHATWG same-origin URL sanitization, 3850-byte RFC 8291 plaintext ceiling, and accurate `404`/`410` prune failure accounting**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-23T16:54:46Z
- **Completed:** 2026-12-23T16:58:30Z
- **Tasks:** 3
- **Files modified:** 6

## Accomplishments

- Hardened `api/_lib/auth.js` so `checkProfileActive()` fails closed (`{ ok: false, isActive: false, user: null }`) and `authenticateRequest()` returns HTTP `502` on PostgREST failures/missing service keys (`CR-03`), added `allowInactive` support for disabled-account `DELETE` cleanup (`WR-01`), and fixed `readJsonBody()` to parse raw `Buffer` bodies and concatenate stream chunks before UTF-8 decoding (`WR-09`).
- Hardened `api/_lib/push.js` and `api/push/subscriptions.js` against SSRF and request amplification (`CR-01`) via `node:net` `isIP` checks, credential/non-443/private-suffix rejection on both ingest and `sendPushToUser()` DB row fan-out, and a 20-device per-user cap with idempotent re-registration; closed server open-redirect bypasses (`CR-02`), lowered plaintext payload cap to `3850` bytes so RFC 8291 encrypted bodies stay strictly under `4096` bytes (`WR-04`), and fixed `404`/`410` prune failure accounting + non-404/410 `console.warn` logging (`WR-07`).
- Hardened `supabase-schema.sql` with idempotent `CHECK` constraints (`chk_push_subscriptions_endpoint_https`, `chk_push_subscriptions_p256dh_format`, `chk_push_subscriptions_auth_format`), revoked direct `authenticated` `INSERT`/`UPDATE` grants while keeping `auth.uid() = user_id` RLS and `service_role` privileges, updated `05-USER-SETUP.md`, and expanded `tests/push-pipeline.test.cjs` to 25 passing tests (45/45 across all push test suites).

## Task Commits

Each task was committed atomically:

1. **Task 1 (tracer): Harden backend auth fail-closed checks, disabled-account DELETE, SSRF/URL sanitization, encrypted payload sizing, and prune accounting** - `fd2b410` (fix)
2. **Task 2: Harden public.push_subscriptions SQL CHECK constraints and authenticated grants in supabase-schema.sql and update 05-USER-SETUP.md** - `2797ba3` (fix)
3. **Task 3: Add backend regression tests for CR-01, CR-02, CR-03, WR-01, WR-04, WR-07, and WR-09 in tests/push-pipeline.test.cjs** - `f7ab312` (test)

## Files Created/Modified

- `api/_lib/auth.js` - Fail-closed `checkProfileActive()`, `allowInactive` option on `authenticateRequest()`, and Buffer/chunk-concatenated UTF-8 `readJsonBody()`.
- `api/_lib/push.js` - `MAX_PLAINTEXT_PAYLOAD_BYTES` (`3850`), `MAX_SUBSCRIPTIONS_PER_USER` (`20`), SSRF-hardened `validateSubscriptionInput()`, exported WHATWG same-origin `sanitizeRelativeUrl()`, DB row re-validation in `sendPushToUser()`, accurate `pruneFailed` reporting, and `console.warn` send error logging.
- `api/push/subscriptions.js` - `allowInactive: method === 'DELETE'` auth flow and 20-device per-user cap check in `handlePost()`.
- `supabase-schema.sql` - Idempotent `CHECK` constraints on `public.push_subscriptions` and `revoke insert, update on table public.push_subscriptions from authenticated;` + `grant select, delete on table public.push_subscriptions to authenticated;`.
- `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md` - Updated Section 1 with constraint/grant instructions and `pg_constraint` verification query.
- `tests/push-pipeline.test.cjs` - Updated POST cap-check ordering & schema assertions and added 9 regression tests covering `CR-01`, `CR-02`, `CR-03`, `WR-01`, `WR-04` (real `web-push.generateRequestDetails`), `WR-07`, and `WR-09`.

## Decisions Made

- Kept `MAX_PUSH_PAYLOAD_BYTES = 4096` exported alongside `MAX_PLAINTEXT_PAYLOAD_BYTES = 3850` for backward compatibility with existing callers/tests while enforcing the 3850-byte plaintext limit in both `buildNotificationPayload()` and `sendPushToUser()`.
- Required `profile.ok === true` even when `allowInactive: true` so `DELETE /api/push/subscriptions` still fails closed with `502` on transient PostgREST outages rather than permitting unverified requests.
- Enforced the 20-device cap via `listUserSubscriptions()` before cross-user cleanup and upsert so existing endpoints remain idempotent while 21st distinct endpoints are rejected with HTTP `400`.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

Updated `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md` — re-run idempotent `supabase-schema.sql` in the Supabase SQL Editor to apply the hardened `CHECK` constraints and revoked direct `authenticated` `INSERT`/`UPDATE` grants on `public.push_subscriptions`.

## Next Phase Readiness

- All backend and database gaps from `05-VERIFICATION.md` and `05-REVIEW.md` (`CR-01`, `CR-02` server, `CR-03`, `WR-01`, `WR-04`, `WR-07`, `WR-09`) are closed and verified with 25/25 passing backend tests (and 45/45 across all Phase 5 suites).
- Remaining client/service-worker gap closure (`CR-02` SW, `CR-04`, `WR-02`, `WR-03`, `WR-05`, `WR-06`, `WR-08`) is queued in Plan `05-05`.

## Self-Check: PASSED

- Files verified present: `api/_lib/auth.js`, `api/_lib/push.js`, `api/push/subscriptions.js`, `supabase-schema.sql`, `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md`, `tests/push-pipeline.test.cjs`.
- Commits verified ancestors of `HEAD`: `fd2b410`, `2797ba3`, `f7ab312`.
- Verification commands passed: `node --check api/_lib/auth.js api/_lib/push.js api/push/subscriptions.js`, `node --test tests/push-pipeline.test.cjs` (25 pass, 0 fail, 0 skipped).
