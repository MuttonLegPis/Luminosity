---
phase: 01-multi-user-auth-data-isolation-security-foundation
plan: 01
subsystem: auth
tags: [supabase-auth, jwt, rls, multi-tenant, vercel-serverless, sessionStorage]

# Dependency graph
requires: []
provides:
  - "Multi-tenant PostgreSQL schema migration with public.studio_profiles, user_id backfill, composite (user_id, key) PK on studio_kv, strict auth.uid() = user_id RLS, anon privilege revocations, and user_id-scoped RPCs"
  - "Environment-only /api/config serverless endpoint returning HTTP 500 when Supabase env vars are missing"
  - "Server-side Studio User ID + password authentication endpoints (/api/auth/login, /api/auth/session, /api/auth/logout)"
  - "Client JWT session lifecycle and active-user localStorage cache isolation in window.LuminosityAuth"
  - "Hardcoded-key-free StudioDB repository hydrating authenticated JWT sessions and scoping all table/RPC/Realtime operations to user_id"
  - "2-field Studio User ID + Password login portal UI on index.html with VERIFYING... loading state"
affects:
  - 01-02-admin-provisioning-console
  - 01-03-workspace-guards-sri-csp-headers
  - 02-hardening-and-bug-fixes
  - 03-client-management-and-reminders

# Actuals (#2632)
actuals:
  tokens: 20588
  tasks: 2
  commits: 2
commits: 2
plan_head_before: 26446793bf1c282e9f0f26592365f2a26d474b03
plan_head_after: affb74e512564732ed7814ca78a86da42e801b9e

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Synthetic internal email mapping (<studioUserId>@users.luminosity.internal) backed by Supabase Auth REST and public.studio_profiles"
    - "Tab-scoped sessionStorage JWT storage paired with localStorage active_user_id cache isolation"
    - "Composite (user_id, key) primary key on studio_kv and SECURITY INVOKER auth.uid()-guarded RPCs"

key-files:
  created:
    - api/auth/login.js
    - api/auth/logout.js
    - api/auth/session.js
  modified:
    - supabase-schema.sql
    - api/config.js
    - assets/js/auth.js
    - assets/js/db.js
    - index.html

key-decisions:
  - "Mapped Studio User ID handles server-side to <studioUserId>@users.luminosity.internal for Supabase Auth password grant while validating is_active against studio_profiles when SUPABASE_SERVICE_ROLE_KEY is configured"
  - "Removed localStorage Supabase URL/key overrides in StudioDB so /api/config is the sole credential source and authenticated JWTs cannot be redirected to an untrusted host"
  - "Tracked initInFlight alongside initPromise in StudioDB and transitioned status to connecting before awaiting /api/config so concurrent ensureReady() calls share a single initialization attempt"

patterns-established:
  - "All serverless auth handlers enforce Cache-Control: no-store and validate HTTP methods before reading request bodies"
  - "LuminosityAuth.ensureUserCacheIsolation() wipes user-scoped localStorage keys whenever active_user_id differs from the active session user"

requirements-completed: [AUTH-02, AUTH-04, SEC-05, FIX-01]

coverage:
  - id: D1
    description: "Idempotent multi-tenant PostgreSQL schema, studio_profiles table, user_id backfill, composite (user_id, key) PK on studio_kv, strict auth.uid() = user_id RLS, anon revocations, and user_id-scoped RPCs"
    requirement: "AUTH-04"
    verification:
      - kind: unit
        ref: "01-01-PLAN.md#task-1-verify (supabase-schema.sql assertions)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Environment-only /api/config and server-side /api/auth/login, /api/auth/session, /api/auth/logout endpoints removing hardcoded credentials"
    requirement: "SEC-05"
    verification:
      - kind: unit
        ref: "01-01-PLAN.md#task-1-verify & task-2-verify (mocked HTTP + Supabase Auth fetch assertions)"
        status: pass
    human_judgment: false
  - id: D3
    description: "LuminosityAuth JWT session lifecycle, 2-field index.html portal UI, and user_id-scoped StudioDB client hydration with active-user cache isolation"
    requirement: "AUTH-02"
    verification:
      - kind: integration
        ref: "Node VM smoke test (concurrent ensureReady, unauthenticated fail-closed, cross-user localStorage wipe)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Verification that DEFAULT_STUDIO_BACKUP and the 4 pruned legacy StudioDB methods remain permanently absent"
    requirement: "FIX-01"
    verification:
      - kind: unit
        ref: "01-01-PLAN.md#task-2-verify (FIX-01 regex assertion on assets/js/db.js)"
        status: pass
    human_judgment: false

# Metrics
duration: 5 min
completed: 2026-12-16
status: complete
---

# Phase 01 Plan 01: Studio User ID Auth, Env-Only Config & User-Scoped RLS Summary

**Server-verified Studio User ID login via Supabase Auth JWTs, env-only `/api/config`, active-user cache isolation, and strict `auth.uid() = user_id` PostgreSQL RLS + RPCs**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-16T16:17:04Z
- **Completed:** 2026-12-16T16:22:20Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Migrated `supabase-schema.sql` idempotently to add `public.studio_profiles`, `user_id` columns with earliest-owner backfill + `NOT NULL` + `default auth.uid()`, composite `(user_id, key)` PK on `studio_kv`, strict `auth.uid() = user_id` RLS policies, `anon`/`public` privilege revocations, and `auth.uid()`-guarded transactional RPCs (`next_invoice_seq`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`).
- Removed all hardcoded Supabase credentials and fallback literals from `api/config.js` and `assets/js/db.js` (`SEC-05`), and removed the hardcoded `STUDIO_PASSCODE` from `assets/js/auth.js`.
- Implemented `/api/auth/login`, `/api/auth/session`, and `/api/auth/logout` Vercel serverless endpoints backed by Supabase Auth REST and `studio_profiles.is_active` checks.
- Updated `index.html` with the 2-field `#studioUserId` + `#passKey` login portal (`VERIFYING...` loading state, `44px` `#togglePassBtn`, `role="alert"` error wrapping, and admin-provisioned caption) and wired `StudioDB` to hydrate JWT sessions, isolate per-user `localStorage` caches, and scope all queries/upserts/deletes/Realtime events to `user_id`.

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end Studio User ID login, env-only config, and user_id RLS schema tracer** - `3841fca` (feat)
2. **Task 2: Wire StudioDB JWT session hydration, user_id write scoping, /api/auth/session + /api/auth/logout, and SEC-05/FIX-01 verification** - `affb74e` (feat)

## Files Created/Modified
- `supabase-schema.sql` - Multi-tenant schema migration, `studio_profiles`, bootstrap backfill, composite PK `(user_id, key)`, strict RLS, `anon` revocations, and `user_id`-scoped RPCs
- `api/config.js` - Env-only Supabase config endpoint returning HTTP `500` when env vars are absent
- `api/auth/login.js` - `POST /api/auth/login` exchanging Studio User ID + password via Supabase Auth
- `api/auth/session.js` - `GET`/`POST /api/auth/session` verifying Bearer JWTs and rotating refresh tokens
- `api/auth/logout.js` - `POST /api/auth/logout` revoking Supabase Auth sessions server-side
- `assets/js/auth.js` - `LuminosityAuth` JWT session manager, `login()`, `logout()`, `verifyServerSession()`, and `ensureUserCacheIsolation()`
- `assets/js/db.js` - Hardcoded-key-free `StudioDB` hydrating `client.auth.setSession()`, enforcing `user_id` scoping, and preserving `FIX-01` cleanup
- `index.html` - 2-field Studio User ID + Password login portal form with accessible alert feedback and `VERIFYING...` loading state

## Decisions Made
- Mapped Studio User ID handles server-side to `${studioUserId}@users.luminosity.internal` for Supabase Auth password grants and validated `studio_profiles.is_active` when `SUPABASE_SERVICE_ROLE_KEY` is configured.
- Removed `localStorage` Supabase URL/key overrides (`luminosity_supabase_url` / `luminosity_supabase_key`) in `assets/js/db.js` so `/api/config` is the sole credential source.
- Guarded `ensureReady()` with `initInFlight` and set `state.status = 'connecting'` prior to `fetch('/api/config')` so concurrent `ensureReady()` calls cannot clear an in-flight `initPromise` after an earlier `'error'` state.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed concurrent `StudioDB.ensureReady()` race after a failed `init()`**
- **Found during:** Task 2 verification (Node VM smoke test)
- **Issue:** When `state.status` was `'error'` (e.g., prior unauthenticated init), two concurrent `StudioDB.ensureReady()` calls on the same tick both saw `state.status === 'error'` before `await fetch('/api/config')` transitioned status to `'connecting'`, causing the second call to clear `initPromise = null` and trigger a duplicate `/api/config` fetch.
- **Fix:** Added an `initInFlight` flag checked by `ensureReady()` before clearing `initPromise`, and set `setStatus('connecting', ...)` synchronously before `await fetch('/api/config')`.
- **Files modified:** `assets/js/db.js`
- **Verification:** Node VM smoke test confirmed `Promise.all([StudioDB.ensureReady(), StudioDB.ensureReady()])` triggers exactly 1 `/api/config` fetch (`VM_SMOKE_OK`).
- **Committed in:** `affb74e` (part of Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 Rule 1 bug)
**Impact on plan:** Auto-fix ensures concurrent `StudioDB.ensureReady()` calls strictly share the active `initPromise` as specified in plan `must_haves`. No scope creep.

## Issues Encountered
None.

## User Setup Required

Before deploying or testing against a live Supabase project, ensure Vercel / environment variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` (and `SUPABASE_SERVICE_ROLE_KEY` for `is_active` profile checks) are configured, and execute the updated `supabase-schema.sql` in the Supabase SQL Editor.

## Next Phase Readiness
- Plan `01-01` foundation (`AUTH-02`, `AUTH-04`, `SEC-05`, `FIX-01`) is complete and committed.
- Ready for Plan `01-02` (`/admin` provisioning console and `/api/admin/users` endpoint) and Plan `01-03` (protected workspace logout/user-chip wiring, SRI pinning, and CSP/security headers).

## Self-Check: PASSED
- All 8 deliverable files and `01-01-SUMMARY.md` verified present on disk.
- Task commits `3841fca` and `affb74e` verified as ancestors of `HEAD`.
