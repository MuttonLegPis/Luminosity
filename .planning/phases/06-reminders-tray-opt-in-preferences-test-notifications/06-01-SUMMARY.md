---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
plan: 01
subsystem: api-push
tags: [web-push, preferences, test-notification, supabase, serverless]
requires:
  - 05-01
  - 05-02
provides:
  - POST /api/push/test endpoint with per-user cooldown and accurate delivery counts
  - GET/PUT /api/push/preferences endpoint storing {shoot,payment,timezone,updatedAt} in studio_kv key reminders:prefs
affects:
  - 06-02
  - 06-03
  - 07
tech-stack:
  added: []
  patterns:
    - CommonJS Vercel serverless handlers mirroring api/push/subscriptions.js
    - Injectable _fetchImpl, _webPushClient, _env, and _now test hooks
    - Service-role studio_kv upsert on (user_id,key) preserving unrelated client keys
key-files:
  created:
    - api/push/test.js
    - api/push/preferences.js
    - tests/push-test-endpoint.test.cjs
    - tests/push-preferences.test.cjs
  modified: []
key-decisions:
  - Stored push preferences in existing public.studio_kv key reminders:prefs without schema changes, merging on PUT to preserve unrelated fields like dismissed reminders written by tracker-state.js.
  - Enforced a 5-second in-memory per-user cooldown on POST /api/push/test returning 429 with Retry-After header.
  - Mapped zero subscriptions to 404 and all-failed sends (sent === 0) to 502 so the endpoint never reports fake success.
status: complete
actuals:
  tasks: 3
  commits: 2
plan_head_before: 46618599e7a5df3960e0b820ecef7a4052101eb7
plan_head_after: 03831cad4ba1098fbd35184ecdfe1db62d0654d2
completed: 2026-12-23
---

# Phase 06 Plan 01: Push Test & Preferences Endpoints Summary

Added authenticated `POST /api/push/test` (PREF-04, D-09) and `GET/PUT /api/push/preferences` (PREF-03, D-08) Vercel serverless endpoints with full `node:test` coverage wired into `npm run test:push`.

## Tasks Completed

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | POST /api/push/test end-to-end | `0240469` | `api/push/test.js`, `tests/push-test-endpoint.test.cjs` |
| 2 | GET/PUT /api/push/preferences (TDD) | `03831ca` | `api/push/preferences.js`, `tests/push-preferences.test.cjs` |
| 3 | Wire into test:push suite | verified | `npm run test:push` (66/66 passed) |

## Verification Results

- `node --test tests/push-test-endpoint.test.cjs`: 7/7 passed
- `node --test tests/push-preferences.test.cjs`: 5/5 passed
- `npm run test:push`: 66/66 passed (including all Phase 5 tests)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Data Integrity] Preserved unrelated keys in `studio_kv` `reminders:prefs` on PUT**
- **Found during:** Task 2
- **Issue:** `assets/js/tracker-state.js` already stores dismissed reminder state under `studio_kv` key `reminders:prefs`. Overwriting the JSON value with only `{shoot, payment, timezone, updatedAt}` would have clobbered existing dismissed reminders.
- **Fix:** `api/push/preferences.js` shallow-merges `{shoot, payment, timezone, updatedAt}` into the existing JSON object while still returning `{shoot, payment, timezone}` cleanly from GET/PUT.
- **Files modified:** `api/push/preferences.js`, `tests/push-preferences.test.cjs`
- **Commit:** `03831ca`

## Self-Check: PASSED

- Created files exist: `api/push/test.js`, `api/push/preferences.js`, `tests/push-test-endpoint.test.cjs`, `tests/push-preferences.test.cjs`
- Commits exist on branch `v0.1.1-alpha`: `0240469`, `03831ca`
- No new npm dependencies added
- Full `npm run test:push` suite green (66/66)
