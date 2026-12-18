---
phase: 01-multi-user-auth-data-isolation-security-foundation
plan: 02
subsystem: auth
tags: [admin-console, user-provisioning, supabase-auth-admin, timingSafeEqual, vercel-serverless]

# Dependency graph
requires:
  - phase: 01-multi-user-auth-data-isolation-security-foundation
    provides: "public.studio_profiles table and <studioUserId>@users.luminosity.internal Supabase Auth convention"
provides:
  - "Admin-secret-gated Vercel serverless CRUD endpoint (/api/admin/users) supporting GET, POST, PATCH, and DELETE"
  - "Dedicated /admin provisioning console (admin.html) with Admin Secret Gate, Create Studio User form, Provisioned Users table, Reset Password modal, status toggle, and Delete Studio User modal"
affects:
  - 01-03-workspace-guards-sri-csp-headers

# Actuals (#2632)
actuals:
  tokens: 16216
  tasks: 2
  commits: 2
commits: 2
plan_head_before: 58f505304958ea4af3f0d0ea24ef2ada10506aa2
plan_head_after: 6c28ce3b698c3144cc1ae376816d31a55575eb21

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Constant-time SHA-256 crypto.timingSafeEqual validation for x-admin-secret"
    - "Transactional rollback of auth.users if studio_profiles insert fails on duplicate/concurrent POST"
    - "Delegated data-* row action listeners and escapeHTML() output escaping in admin.html"

key-files:
  created:
    - api/admin/users.js
    - admin.html
  modified: []

key-decisions:
  - "Validated x-admin-secret against ADMIN_SECRET_KEY using crypto.timingSafeEqual over SHA-256 digests so comparison never leaks secret length"
  - "Deleted newly created auth.users record in POST /api/admin/users whenever studio_profiles insertion fails, preventing orphan auth accounts on concurrent 409 races"
  - "Preserved user_metadata.studio_user_id on password-only or status-only PATCH updates and persisted admin secret only in tab-scoped sessionStorage"

patterns-established:
  - "Admin serverless handlers enforce Cache-Control: no-store, check required env vars before auth, and never return password or service-role key material"
  - "Admin UI renders user-controlled fields through escapeHTML()/textContent and binds row actions via delegated listeners on data-* attributes"

requirements-completed: [AUTH-01]

coverage:
  - id: D1
    description: "Server-side /api/admin/users GET/POST/PATCH/DELETE endpoint with timingSafeEqual secret verification, duplicate handle conflict handling, auth.users rollback, password reset, status toggle, and cascade delete"
    requirement: "AUTH-01"
    verification:
      - kind: unit
        ref: "01-02-PLAN.md#task-1-verify & task-2-verify + rollback/PATCH edge-case assertions (ADMIN_TRACER_OK, ADMIN_LIFECYCLE_OK, EXTRA_EDGE_CASES_OK)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Dedicated admin.html console matching 01-UI-SPEC.md (Admin Secret Gate, Create Studio User card, Provisioned Users table with loading/empty/populated states, Reset Password modal, Disable/Enable toggle, and Delete Studio User confirmation modal)"
    requirement: "AUTH-01"
    verification:
      - kind: unit
        ref: "01-02-PLAN.md#task-1-verify & task-2-verify + Node vm.Script syntax & secret-leak check"
        status: pass
    human_judgment: true
    rationale: "Visual layout, responsive .table-wrapper horizontal scroll, modal focus/Escape UX, and live Vercel/Supabase end-to-end provisioning require browser verification"

# Metrics
duration: 3 min
completed: 2026-12-16
status: complete
---

# Phase 01 Plan 02: Admin User Provisioning API & Console Summary

**Admin-secret-gated `/api/admin/users` CRUD endpoint using `crypto.timingSafeEqual` + Supabase Auth Admin API, paired with the dark-obsidian `/admin` provisioning console (`admin.html`)**

## Performance

- **Duration:** 3 min
- **Started:** 2026-12-16T16:24:03Z
- **Completed:** 2026-12-16T16:27:54Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Implemented `api/admin/users.js` with `GET`, `POST`, `PATCH`, and `DELETE` handlers gated behind SHA-256 `crypto.timingSafeEqual` comparison against `process.env.ADMIN_SECRET_KEY`, using `SUPABASE_SERVICE_ROLE_KEY` exclusively server-side with `Cache-Control: no-store`.
- Added strict Studio User ID validation (`^[a-z0-9][a-z0-9_-]{1,31}$`), >= 8-char password validation, HTTP `409` duplicate handle detection, and automatic `auth.users` rollback when `studio_profiles` insertion fails.
- Built `admin.html` matching `01-UI-SPEC.md`: View 1 Admin Secret Gate (`UNLOCK ADMIN CONSOLE`, `44px` visibility toggle, `sessionStorage` tab session) and View 2 Studio Users Management Console (`Create Studio User` 3-column grid, `Provisioned Users` `.table` inside `.table-wrapper` with loading/empty/populated states, `Reset Password` modal, `Disable`/`Enable` status toggle, `Delete Studio User` `.confirm-box`, Escape/backdrop dismissal, and `escapeHTML()` XSS protection).

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end Admin Secret Gate, /api/admin/users GET+POST provisioning, and Provisioned Users table tracer** - `1c63e11` (feat)
2. **Task 2: Add Admin PATCH (password reset & status toggle) and DELETE user lifecycle with modals** - `6c28ce3` (feat)

## Files Created/Modified
- `api/admin/users.js` - Admin-secret-protected Vercel serverless CRUD handler (`GET`, `POST`, `PATCH`, `DELETE`) backed by Supabase Auth Admin REST and `public.studio_profiles`
- `admin.html` - Dedicated `/admin` provisioning console with Admin Secret Gate, Create Studio User form, Provisioned Users table, Reset Password modal, and Delete Studio User confirmation modal

## Decisions Made
- Validated `x-admin-secret` via `crypto.timingSafeEqual` over SHA-256 digests so comparison is constant-time and never leaks `ADMIN_SECRET_KEY` length.
- Rolled back newly created `auth.users` records if `studio_profiles` insert fails so duplicate or concurrent `POST /api/admin/users` requests leave zero orphan rows.
- Scoped `PATCH` `user_metadata` updates to only when `displayName` is explicitly provided so password resets and active-status toggles preserve `studio_user_id` metadata.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required
None - `ADMIN_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` environment variables are required at runtime in Vercel / local env when running against a live Supabase project.

## Next Phase Readiness
- Plan `01-02` (`AUTH-01`) is complete and committed.
- Ready for Plan `01-03` (`tracker.html` / `invoices.html` logout & active user chip wiring, SRI script pinning, and `vercel.json` `/admin` rewrite + CSP/security headers).

## Self-Check: PASSED
- `api/admin/users.js` and `admin.html` verified present on disk.
- Task commits `1c63e11` and `6c28ce3` verified as ancestors of `HEAD`.
