---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
plan: 05
subsystem: push-notifications
tags: [supabase, web-push, error-handling, brave, gap-closure]
gap_closure: true
gap_ids: [G-06-1]
requires:
  - PREF-01
  - PREF-02
  - PREF-04
provides:
  - Structured Supabase PGRST205/42P01 missing-table error classification (HTTP 503 PUSH_SCHEMA_MISSING)
  - Server-side PostgREST error logging without leaking secrets
  - Actionable Brave, AbortError, and NotAllowedError push subscription guidance in client UI
  - Verified live public.push_subscriptions table on Supabase project gtffdgujtkoqaprkohca
affects:
  - api/_lib/push.js
  - api/push/subscriptions.js
  - api/push/test.js
  - assets/js/push.js
  - tests/push-pipeline.test.cjs
  - tests/push-test-endpoint.test.cjs
  - tests/push-client.test.cjs
tech-stack:
  added: []
  patterns:
    - Structured Supabase error helper (createSupabaseError / isSchemaMissingError)
    - Browser-specific push error formatting (isBraveBrowser / formatSubscribeError)
key-files:
  created: []
  modified:
    - api/_lib/push.js
    - api/push/subscriptions.js
    - api/push/test.js
    - assets/js/push.js
    - tests/push-pipeline.test.cjs
    - tests/push-test-endpoint.test.cjs
    - tests/push-client.test.cjs
decisions:
  - Map PostgREST PGRST205 / 42P01 missing-table errors to HTTP 503 with code PUSH_SCHEMA_MISSING and fixed static migration copy instead of generic HTTP 502.
  - Keep HTTP 502 for non-schema 5xx and network failures.
  - Keep all error strings static and textContent-safe in assets/js/push.js.
metrics:
  tasks_completed: 3
  commits: 2
  tests_passed: 91
completed: 2026-12-24
---

# Phase 06 Plan 05: Gap-Closure Summary (`G-06-1`)

Closed Phase 06 UAT gap `G-06-1` across both server/client error observability and the missing live Supabase `public.push_subscriptions` migration.

## Tasks Completed

| Task | Name | Commit | Status |
|------|------|--------|--------|
| 1 | Log Supabase error details and distinguish `PGRST205` missing-table errors from generic `502` outages | `5c366b9` | Complete |
| 2 | Surface actionable Brave, `AbortError`, and `NotAllowedError` guidance in `assets/js/push.js` | `2822d49` | Complete |
| 3 | Apply `public.push_subscriptions` migration to live Supabase project and verify push delivery | *(human-action)* | Complete |

## Key Changes

- **`api/_lib/push.js`:** Added `PUSH_SCHEMA_MISSING_CODE`, `PUSH_SCHEMA_MISSING_MESSAGE`, `isSchemaMissingError(input)`, and `createSupabaseError(operation, res, parsedBody)`. Updated `listUserSubscriptions()` to parse error JSON, log status/code/message server-side (never logging keys, headers, or subscription secrets), and throw structured errors.
- **`api/push/subscriptions.js` & `api/push/test.js`:** Logged Supabase write/fetch failures and returned HTTP `503` `{ error: PUSH_SCHEMA_MISSING_MESSAGE, code: 'PUSH_SCHEMA_MISSING' }` on `PGRST205`/`42P01`, while preserving HTTP `502` for non-schema failures.
- **`assets/js/push.js`:** Added `isBraveBrowser(nav)` and `formatSubscribeError(err, isBrave)` to surface actionable guidance for Brave (`brave://settings/privacy` → *"Use Google services for push messaging"*), non-Brave `AbortError`, and `NotAllowedError`.
- **Tests:** Expanded `tests/push-pipeline.test.cjs`, `tests/push-test-endpoint.test.cjs`, and `tests/push-client.test.cjs`.

## Verification

- `npm run test:push`: **91/91 passing** (0 failed).
- Live Supabase probe (`GET /rest/v1/push_subscriptions?select=user_id&limit=1` on `gtffdgujtkoqaprkohca`): **HTTP 200** with live subscription row `[{"user_id":"611553e8-7bca-4d8d-a089-19f287f45eaa"}]`.
- User confirmed Task 3 migration applied, Brave push setting enabled, and two-device Chrome + Brave delivery verified (`done`).

## Self-Check: PASSED

- All 7 modified files exist and match commits `5c366b9` and `2822d49`.
- `public.push_subscriptions` returns HTTP `200` on live Supabase project `gtffdgujtkoqaprkohca`.
- `G-06-1` root causes are resolved.
