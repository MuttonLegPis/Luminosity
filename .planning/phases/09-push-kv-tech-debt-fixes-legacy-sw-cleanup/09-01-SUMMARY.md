---
phase: 09-push-kv-tech-debt-fixes-legacy-sw-cleanup
plan: 01
subsystem: database-and-auth
tags: [supabase, rpc, studio_kv, push-prefs, reminders-prefs, auth, deeplink, security]
status: complete
one_liner: "Preserved push:prefs and reminders:prefs across SQL RPC, localStorage, and PostgREST backup-restore layers (DEBT-01) and scoped pending project deep-link preservation strictly to passive 401 session expiry (DEBT-02)."
requirements_completed:
  - DEBT-01
  - DEBT-02
files_modified:
  - database/schema.sql
  - luminosity/scripts/core/db.js
  - luminosity/scripts/core/auth.js
  - tests/push/kv-restore.test.cjs
  - tests/push/deeplink.test.cjs
commits: 2
plan_head_before: 770c2ba8b5e0e8db3f0b513e42a75b6a01e15fb5
plan_head_after: 80939ff0a87be363f36369f7089e07cfeb9080d3
actuals:
  tokens: 8043
  tasks: 2
  commits: 2
deviations: []
verification:
  command: "node --test tests/push/kv-restore.test.cjs tests/push/deeplink.test.cjs tests/push/client.test.cjs"
  passed: 31
  failed: 0
completed: "2026-12-24"
---

# Phase 09 Plan 01: Push & KV Tech-Debt Fixes Summary

## One-Liner

Preserved `push:prefs` and `reminders:prefs` across SQL RPC, `localStorage`, and PostgREST backup-restore layers (`DEBT-01`) and scoped `luminosity:pending_project_id` deep-link preservation strictly to passive `401` session expiry (`DEBT-02`).

## Tasks Completed

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Preserve `push:prefs` and `reminders:prefs` across all 3 backup-restore layers (`DEBT-01`) | `8ef2c52` | `database/schema.sql`, `luminosity/scripts/core/db.js`, `tests/push/kv-restore.test.cjs` |
| 2 | Preserve `luminosity:pending_project_id` strictly on passive 401 expiry and clear on explicit logout or 403 (`DEBT-02`) | `80939ff` | `luminosity/scripts/core/auth.js`, `tests/push/deeplink.test.cjs` |

## What Was Built

### DEBT-01: Backup Restore Preference Preservation
- **`database/schema.sql`**: Updated `public.replace_invoice_kv` to exclude `('push:prefs', 'reminders:prefs')` from `delete from public.studio_kv where user_id = v_uid` and reject `r.key in ('push:prefs', 'reminders:prefs')` in `insert into public.studio_kv`, keeping strict `v_uid := auth.uid()` tenant isolation and `delete from public.invoices where user_id = v_uid` intact.
- **`luminosity/scripts/core/db.js`**: Added `PROTECTED_KV_KEYS = new Set(['push:prefs', 'reminders:prefs'])` and enforced exclusion across all three `StudioDB.replaceInvoiceKV()` surfaces: `localStorage` wipe loop, `invMap` ingestion loop, and PostgREST fallback delete (`.eq('user_id', state.userId).neq('key', 'push:prefs').neq('key', 'reminders:prefs')`).
- **`tests/push/kv-restore.test.cjs`**: Added 4 automated tests (SQL contract, RPC path, PostgREST fallback path with multi-tenant isolation, and empty clear-all flow).

### DEBT-02: Passive 401 Deep-Link Preservation with Shared-Device Isolation
- **`luminosity/scripts/core/auth.js`**:
  - Added `preservePendingProject?: boolean` to `logout(options)` with a defense-in-depth guard (`options.preservePendingProject === true && !shouldUnsubscribePush`).
  - When preserved, captures and sanitizes `?project=` via `capturePendingProjectFromUrl()` (`SAFE_PROJECT_ID_RE`) and redirects to `/luminosity/login?project=<encoded>`.
  - Split `401` vs `403` handling in `refreshSession()` and `verifyServerSession()` so passive `401` passes `{ unsubscribePush: false, preservePendingProject: true }` while `403` disabled-account revocation passes `{ unsubscribePush: true, preservePendingProject: false }`.
  - Updated the second `pageshow` bfcache expiry fallback in `requireSession()` to preserve sanitized `?project=` on passive expiry without refresh token.
- **`tests/push/deeplink.test.cjs`**: Added 6 TDD regression tests covering passive `401` in `refreshSession` and `verifyServerSession` (direct and via refresh fallback), malicious `?project=../../evil` rejection, explicit/default `logout()` clearing, `403` clearing + push cleanup, and defense-in-depth `unsubscribePush: true` override.

## Operational Reminder (Manual Supabase Step Required)

> **Action required before/during production deployment:** Re-run the idempotent `database/schema.sql` script in the production **Supabase Dashboard -> SQL Editor -> New query -> Run**. Because `public.replace_invoice_kv` uses `create or replace function`, it updates in-place with zero downtime so production PostgreSQL preserves `push:prefs` and `reminders:prefs` during full studio backup restores.

## Verification

- `node --test tests/push/kv-restore.test.cjs` — **4/4 passed**
- `node --test tests/push/deeplink.test.cjs tests/push/client.test.cjs` — **27/27 passed** (10 deeplink + 17 client)
- Combined verification command: `node --test tests/push/kv-restore.test.cjs tests/push/deeplink.test.cjs tests/push/client.test.cjs` — **31/31 passed, 0 failed**.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- All created/modified files exist on disk (`database/schema.sql`, `luminosity/scripts/core/db.js`, `luminosity/scripts/core/auth.js`, `tests/push/kv-restore.test.cjs`, `tests/push/deeplink.test.cjs`).
- Both task commits (`8ef2c52`, `80939ff`) are ancestors of `HEAD`.
