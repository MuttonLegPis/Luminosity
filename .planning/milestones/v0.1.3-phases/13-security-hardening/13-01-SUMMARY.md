---
phase: 13-security-hardening
plan: 01
subsystem: auth
tags: [security, lockout, brute-force, supabase, postgrest, rpc, vercel]
status: complete
requirements: [SECR-03]
dependency_graph:
  requires: []
  provides:
    - public.auth_lockouts table and public.record_auth_failure RPC (database/schema.sql Section 11)
    - Shared api/_lib/lockout.js helper (IP normalization, lock keys, check/record/clear)
    - Brute-force lockout throttling on POST /api/auth/login
  affects:
    - api/auth/login.js
    - api/admin/session.js (Plan 13-03 consumer of api/_lib/lockout.js)
tech-stack:
  added: []
  patterns:
    - Service-role-only PostgreSQL table with RLS enabled and zero anon/authenticated policies
    - Atomic INSERT ... ON CONFLICT (lock_key) DO UPDATE PL/pgSQL RPC for race-free failure counting
    - Vercel edge IP extraction preferring x-vercel-forwarded-for over x-forwarded-for/x-real-ip
    - Fail-open error handling on missing lockout table (PGRST205/42P01) or transient DB errors
key-files:
  created:
    - api/_lib/lockout.js
  modified:
    - database/schema.sql
    - api/auth/login.js
    - tests/auth/login.test.cjs
decisions:
  - "Pass supabaseUrl and serviceRoleKey as parameters into api/_lib/lockout.js rather than reading process.env directly so no undocumented env vars are introduced and tests/site/readme.test.cjs stays green."
  - "Fail open with console.error on lockout DB errors (including PGRST205 before schema Section 11 is applied) so deployments never lock out studio users during schema rollout."
  - "No-op lockout queries when SUPABASE_SERVICE_ROLE_KEY is absent, matching existing studio_profiles enrichment behavior."
metrics:
  tasks_completed: 2
  tasks_total: 2
  completed: "2026-12-30"
commits: 2
plan_head_before: 00c9f3b327440b1fc027f78b7b0340aeeb3f3a2b
plan_head_after: c9c6b740e77c4543439ac358a12b4add21936b0f
actuals:
  tasks: 2
  commits: 2
coverage:
  - deliverable: "PostgreSQL public.auth_lockouts table and atomic public.record_auth_failure RPC (Section 11)"
    human_judgment: false
    verification:
      - command: "node --test tests/auth/login.test.cjs"
        result: pass
  - deliverable: "Shared api/_lib/lockout.js helper (IP normalization, lock keys, check/record/clear)"
    human_judgment: false
    verification:
      - command: "node --test tests/auth/login.test.cjs"
        result: pass
  - deliverable: "Brute-force lockout throttling on POST /api/auth/login (5 failures -> 15m 429 + Retry-After, reset on success)"
    human_judgment: false
    verification:
      - command: "npm test"
        result: pass
---

# Phase 13 Plan 01: Supabase-Backed Login Brute-Force Lockout Summary

**Supabase-backed 5-failure / 15-minute brute-force lockout per Studio User ID + IP wired into `POST /api/auth/login` via a shared `api/_lib/lockout.js` helper and atomic `public.record_auth_failure` PostgreSQL RPC.**

## Accomplishments

- **Database Schema (`database/schema.sql` Section 11):** Added idempotent DDL for `public.auth_lockouts` (`lock_key` PK, `failed_attempts`, `first_failed_at`, `locked_until`, `updated_at`), `idx_auth_lockouts_locked_until`, RLS enabled with zero anon/authenticated policies, `service_role`-only table grants, and the atomic `public.record_auth_failure(text, integer, integer, integer)` PL/pgSQL RPC (`set search_path = public`, `INSERT ... ON CONFLICT (lock_key) DO UPDATE`) with `service_role`-only execute grant.
- **Shared Lockout Module (`api/_lib/lockout.js`):** Created a reusable CommonJS module (ready for Plan 13-03's `api/admin/session.js`) exporting `MAX_FAILED_ATTEMPTS` (5), `LOCKOUT_SECONDS` (900), `getClientIp`, `buildLockKey`, `formatLockoutError`, `checkLockout`, `recordFailure`, and `clearLockout`. Prefers `x-vercel-forwarded-for`, normalizes IPv6-mapped IPv4 (`::ffff:`), reuses `serviceHeaders`/`parseJsonSafe` from `api/_lib/auth.js`, reads zero `process.env` variables, and fails open with `console.error` on missing tables or transient network errors.
- **Login Handler Integration (`api/auth/login.js`):** Added pre-auth `checkLockout` returning HTTP `429` with `Retry-After` and `{ error, retryAfter }` before invoking `/auth/v1/token`, `recordFailure` on `400`/`401` password rejections, and best-effort `clearLockout` on valid sign-in.
- **Test Coverage (`tests/auth/login.test.cjs`):** Updated existing service-role login tests to dispatch stubbed fetches by URL and added 6 SECR-03 tests covering 5-failure -> 429 lockout, ID + IP bucket isolation, IP extraction & key normalization, lockout expiry & reset-on-success (`DELETE`), fail-open safety (`PGRST205` + network error), and static SQL privilege/RLS guards.

## Task Commits

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | End-to-end login lockout — schema Section 11, shared lockout helper, and login endpoint wiring | `eea6707` | `database/schema.sql`, `api/_lib/lockout.js`, `api/auth/login.js`, `tests/auth/login.test.cjs` |
| 2 | Verify lockout isolation, IP normalization, expiry, clear-on-success, fail-open safety, and schema SQL guards | `c9c6b74` | `tests/auth/login.test.cjs` |

## Verification

- `node --test tests/auth/login.test.cjs` — **16/16 passed** (0 failed).
- `npm test` (full suite: `test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`) — **all suites passed** (0 failed, including `tests/site/readme.test.cjs`).

## Deviations from Plan

None — plan executed as written.

## User Setup Required

Re-run `database/schema.sql` (idempotent) in **Supabase Dashboard → SQL Editor** so Section 11 (`public.auth_lockouts` table, RLS, `service_role` grants, and `public.record_auth_failure` RPC) exists on the live project. Until applied, login logs `console.error` and fails open so studio users are not locked out.

## Self-Check: PASSED

- Created/modified files verified on disk: `api/_lib/lockout.js`, `database/schema.sql`, `api/auth/login.js`, `tests/auth/login.test.cjs`.
- Commits verified in git history: `eea6707`, `c9c6b74`.
- Working tree contains only pre-existing unrelated user modifications (never staged).
