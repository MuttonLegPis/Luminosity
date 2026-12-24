---
phase: 07-daily-scheduled-dispatch-notification-deep-linking
plan: 01
subsystem: push-dispatch
tags: [web-push, vercel-cron, supabase, rls, idempotency, timezone]
requires: [06-01, 06-02, 06-03]
provides:
  - public.push_dispatch_log schema with composite PK and RLS
  - api/_lib/push-dispatch.js evaluators and idempotency helpers
  - api/push/dispatch.js CRON_SECRET-authenticated Vercel Cron endpoint
  - vercel.json daily cron schedule (0 8 * * *)
  - tests/push-dispatch.test.cjs
affects: [supabase-schema.sql, vercel.json]
tech-stack:
  added: []
  patterns: [timing-safe-bearer-auth, postgrest-409-idempotency, per-user-error-isolation]
key-files:
  created:
    - api/_lib/push-dispatch.js
    - api/push/dispatch.js
    - tests/push-dispatch.test.cjs
  modified:
    - supabase-schema.sql
    - vercel.json
key-decisions:
  - "Store daily dispatch idempotency keys in service-role-only public.push_dispatch_log with composite PK (user_id, project_id, alert_type, local_date) and release slots only on transient zero-sent failures"
  - "Authenticate /api/push/dispatch strictly via SHA-256 + crypto.timingSafeEqual against CRON_SECRET"
  - "Schedule Vercel Cron daily at 08:00 UTC (0 8 * * *)"
requirements-completed: [DISP-01, DISP-02, DISP-03]
completed: 2026-12-24
---

# Phase 07 Plan 01: Daily Scheduled Dispatch, Schema & Idempotency Summary

**Implemented the daily Vercel Cron Web Push dispatcher with exact Shoot & Delivery parity, Payment Due overdue alerts, IANA timezone rollover, service-role idempotency logging, and privacy-safe deep-link payloads.**

## What Was Built
- Added `public.push_dispatch_log` to `supabase-schema.sql` with composite PK `(user_id, project_id, alert_type, local_date)`, `CHECK` constraints, index on `(user_id, local_date)`, RLS enabled, and `service_role`-only grants.
- Created `api/_lib/push-dispatch.js` implementing `parseISODateUTC`, `getLocalDateInTimeZone`, `normalizeReminderPrefs`, `normalizePushPrefs`, `getProjectRemaining`, `evaluateShootReminders` (exact `tracker-state.js` parity), `evaluatePaymentAlerts` (includes completed-but-unpaid, excludes paid/undated/future), `buildAlertPayload` (privacy-safe, deterministic `tag`, `/tracker?project=<id>`), `claimDispatchSlot`, and `releaseDispatchSlot`.
- Created `api/push/dispatch.js` enforcing `GET`/`POST`, timing-safe `CRON_SECRET` Bearer auth, VAPID config guard, `studio_profiles.is_active` gating, `push:prefs` per-type opt-outs, per-user error isolation, and transient failure slot release.
- Added daily `"crons"` entry (`0 8 * * *`) for `/api/push/dispatch` in `vercel.json`.
- Created `tests/push-dispatch.test.cjs` covering DISP-01, DISP-02, DISP-03, auth guards, privacy, and schema checks.

## Verification
- `npm run test:push` — 98/98 tests passed (0 failed).
