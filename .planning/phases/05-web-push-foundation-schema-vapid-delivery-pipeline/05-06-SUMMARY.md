---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 06
subsystem: api
tags: [web-push, service-worker, security, postgres, validation, regression-tests]

# Dependency graph
requires:
  - phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
    provides: "Hardened push pipeline (05-04) and client/SW push lifecycle (05-05)"
provides:
  - "Post-normalization double-slash and same-origin hardened sanitizeRelativeUrl() in sw.js and api/_lib/push.js closing CR-01 dot-segment open redirects"
  - "Aligned JS validateSubscriptionInput() and PostgreSQL chk_push_subscriptions_endpoint_https rules closing WR-01 and WR-02"
  - "Early HTTP 500 SUPABASE_SERVICE_ROLE_KEY validation in api/_lib/auth.js authenticateRequest() and dead-branch cleanup in api/push/subscriptions.js (IN-01)"
  - "Automated regression coverage for CR-01, WR-01 SQL parity, WR-02 endpoint hardening, and IN-01 early-500 behavior"
affects: [phase-06-push-settings-triggers, verification, security]

# Actuals (#2632)
actuals:
  tokens: 4114
  tasks: 3
  commits: 3
plan_head_before: a72b3afa938ef202398e72888f6facc968719271
plan_head_after: 48280ce2ca04781e423879c9e7a4e10cbae53725

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Post-normalization URL verification: reject parsed.pathname.startsWith('//') and re-verify new URL(normalized, sentinel).origin === sentinel"
    - "JS/SQL endpoint validation parity: reject control/whitespace chars, non-lowercase https://, raw @ authority, empty DNS labels, and host-boundary-anchored private hosts"
    - "Fail-closed early server config check: validate SUPABASE_SERVICE_ROLE_KEY in authenticateRequest() prior to /auth/v1/user lookup"

key-files:
  created: []
  modified:
    - sw.js
    - api/_lib/push.js
    - api/_lib/auth.js
    - api/push/subscriptions.js
    - supabase-schema.sql
    - tests/push-sw.test.cjs
    - tests/push-pipeline.test.cjs

key-decisions:
  - "Reject parsed.pathname.startsWith('//') and re-verify normalized URL origin against sentinel in both sw.js and api/_lib/push.js so WHATWG dot-segment collapse cannot produce protocol-relative open redirects"
  - "Anchor chk_push_subscriptions_endpoint_https private-host exclusions to host boundaries and reject [[:cntrl:][:space:]] and empty DNS labels in exact parity with validateSubscriptionInput()"
  - "Check SUPABASE_SERVICE_ROLE_KEY up front in authenticateRequest() returning HTTP 500 before any outbound fetch and remove the unreachable post-auth check in api/push/subscriptions.js"

patterns-established:
  - "SQL CHECK parity testing: extract regex literals directly from supabase-schema.sql in node:test and assert 100% pass/fail parity against JS validators"

requirements-completed:
  - PUSH-01
  - PUSH-02
  - PUSH-04

coverage:
  - id: D1
    description: "Close CR-01 WHATWG dot-segment open-redirect bypass in sw.js and api/_lib/push.js sanitizeRelativeUrl()"
    requirement: "PUSH-01"
    verification:
      - kind: unit
        ref: "tests/push-sw.test.cjs#push falls back safely on empty/malformed payload and blocks external/protocol-relative URLs"
        status: pass
      - kind: unit
        ref: "tests/push-sw.test.cjs#notificationclick opens a new window when no Tracker tab is open and sanitizes external URLs"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#CR-02: sanitizeRelativeUrl and buildNotificationPayload block backslash, control-char, dot-segment, and external open redirects"
        status: pass
    human_judgment: false
  - id: D2
    description: "Align JS validateSubscriptionInput() and PostgreSQL chk_push_subscriptions_endpoint_https rules (WR-01, WR-02) for control/whitespace chars, raw @ authority, empty DNS labels, and host-boundary private host checks"
    requirement: "PUSH-02"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#WR-02: validateSubscriptionInput and POST /api/push/subscriptions reject control chars, uppercase scheme, empty @ authority, and empty DNS labels while accepting public substring hosts"
        status: pass
      - kind: integration
        ref: "tests/push-pipeline.test.cjs#WR-01: supabase-schema.sql chk_push_subscriptions_endpoint_https maintains 100% parity with validateSubscriptionInput()"
        status: pass
    human_judgment: false
  - id: D3
    description: "Fail closed with HTTP 500 on missing SUPABASE_SERVICE_ROLE_KEY in authenticateRequest() and remove unreachable serviceRoleKey guard in api/push/subscriptions.js (IN-01)"
    requirement: "PUSH-02"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#IN-01: missing SUPABASE_SERVICE_ROLE_KEY returns 500 immediately without calling /auth/v1/user and subscriptions.js has no dead serviceRoleKey branch"
        status: pass
    human_judgment: false
  - id: D4
    description: "End-to-end live browser closed-app Service Worker delivery, iOS Home Screen standalone install, and live Supabase SQL execution of updated chk_push_subscriptions_endpoint_https"
    requirement: "PUSH-04"
    verification: []
    human_judgment: true
    rationale: "Requires real browser PushManager/OS notification delivery, iOS Safari standalone PWA install, and operator execution of supabase-schema.sql in Supabase SQL Editor (tracked in 05-USER-SETUP.md)"

# Metrics
duration: 2min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 06: Gap Closure — Open-Redirect, Endpoint Validation Parity & Auth Config Hardening Summary

**Closed the CR-01 WHATWG dot-segment open-redirect bypass across `sw.js` and `api/_lib/push.js`, aligned JS/SQL Web Push endpoint validation rules (`WR-01`/`WR-02`), and moved missing `SUPABASE_SERVICE_ROLE_KEY` fail-closed handling to `authenticateRequest()` (`IN-01`) with 54 passing automated tests.**

## Performance

- **Duration:** 2 min
- **Started:** 2026-12-23T17:24:41Z
- **Completed:** 2026-12-23T17:26:45Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments
- Hardened `sanitizeRelativeUrl()` in both `sw.js` and `api/_lib/push.js` to reject `parsed.pathname.startsWith('//')`, `normalized.startsWith('//')`, and any post-normalization cross-origin resolution against the sentinel origin, closing WHATWG dot-segment collapse open redirects (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`, `/a/b/../../..//evil.example`, `/.//evil.example?x=1#y`).
- Hardened `validateSubscriptionInput()` in `api/_lib/push.js` to reject ASCII control/whitespace characters, non-lowercase `https://` schemes, raw `@` anywhere in the authority segment, and empty DNS labels (stripping at most one trailing FQDN dot) while accepting legitimate public endpoints containing `.local`, `.internal`, or `localhost` substrings.
- Updated `chk_push_subscriptions_endpoint_https` in `supabase-schema.sql` to reject `[[:cntrl:][:space:]]` and empty DNS labels and anchor private/local/IPv4/IPv6 host rejections strictly to host boundaries, achieving 100% pass/fail parity with `validateSubscriptionInput()`.
- Expanded `authenticateRequest()` in `api/_lib/auth.js` to return HTTP `500` immediately when `SUPABASE_SERVICE_ROLE_KEY` is missing (before any `/auth/v1/user` call) while keeping `checkProfileActive()` fail-closed, and removed the unreachable post-auth `serviceRoleKey` branch in `api/push/subscriptions.js`.
- Added automated regression tests in `tests/push-sw.test.cjs` and `tests/push-pipeline.test.cjs`, bringing the Phase 5 suite (`npm run test:push`) to 54 passing tests, 0 failures, and 0 skipped.

## Task Commits

Each task was committed atomically:

1. **Task 1: Close CR-01 dot-segment open-redirect bypass in sw.js and api/_lib/push.js with end-to-end regression tests** - `ab98561` (fix)
2. **Task 2: Align JS/SQL endpoint validation (WR-01, WR-02) and remove unreachable serviceRoleKey check (IN-01)** - `95f0c3f` (fix)
3. **Task 3: Add WR-01/WR-02/IN-01 parity and config regression tests and run full Phase 5 suite** - `48280ce` (test)

## Files Created/Modified
- `sw.js` - Added post-normalization `parsed.pathname.startsWith('//')` and sentinel origin re-verification in `sanitizeRelativeUrl()`
- `api/_lib/push.js` - Added identical dot-segment URL hardening in `sanitizeRelativeUrl()` and control-char, scheme, raw-`@` authority, single-trailing-dot, and empty-DNS-label checks in `validateSubscriptionInput()`
- `supabase-schema.sql` - Updated `chk_push_subscriptions_endpoint_https` with `[[:cntrl:][:space:]]`, empty-DNS-label, and host-boundary-anchored private-host predicates
- `api/_lib/auth.js` - Added `!supabaseConfig.serviceRoleKey` to early HTTP `500` configuration guard in `authenticateRequest()`
- `api/push/subscriptions.js` - Removed unreachable post-auth `!auth.supabaseConfig.serviceRoleKey` guard
- `tests/push-sw.test.cjs` - Added dot-segment collapse payloads to `push` and `notificationclick` URL sanitization suites
- `tests/push-pipeline.test.cjs` - Added dot-segment collapse assertions plus `WR-02`, `WR-01` extracted SQL regex parity, and `IN-01` early-500 regression tests

## Decisions Made
None - followed plan as specified.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required

None - no new external service configuration required beyond the existing `05-USER-SETUP.md` instructions to re-run idempotent `supabase-schema.sql` in Supabase SQL Editor.

## Next Phase Readiness
- All Phase 05 automated verification blockers (`CR-01`) and review warnings (`WR-01`, `WR-02`, `IN-01`) are closed and verified (`npm run test:push`: 54 pass, 0 fail, 0 skipped).
- Ready for Phase 05 re-verification and progression to Phase 06 (Push Settings UI & Reminder Triggers).

## Self-Check: PASSED

- Verified all 7 modified files exist on disk (`sw.js`, `api/_lib/push.js`, `api/_lib/auth.js`, `api/push/subscriptions.js`, `supabase-schema.sql`, `tests/push-sw.test.cjs`, `tests/push-pipeline.test.cjs`).
- Verified all 3 task commits exist in HEAD history (`ab98561`, `95f0c3f`, `48280ce`).
- Verified `npm run test:push` passes with 54/54 tests, 0 failures, 0 skipped.

---
*Phase: 05-web-push-foundation-schema-vapid-delivery-pipeline*
*Completed: 2026-12-23*
