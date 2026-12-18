# Phase 1: Multi-User Auth, Data Isolation & Security Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-16
**Phase:** 1-Multi-User Auth, Data Isolation & Security Foundation
**Areas discussed:** Auth Architecture & Data Migration, Admin Provisioning & Portal UX

---

## Auth Architecture & Data Migration

| Option | Description | Selected |
|--------|-------------|----------|
| Supabase Auth + Vercel Admin Serverless API (`api/admin/*.js`) | Native Supabase JWTs enforce `auth.uid() = user_id` RLS + Realtime; admin provisioning runs server-side with `SUPABASE_SERVICE_ROLE_KEY` | ✓ |
| Custom `studio_users` table + Vercel-minted JWTs | Store password hashes in SQL table and sign custom JWTs with `SUPABASE_JWT_SECRET` | |
| Vercel-proxied CRUD API | Proxy all reads/writes through serverless functions (loses direct Realtime) | |

| Option | Description | Selected |
|--------|-------------|----------|
| Composite `(user_id, key)` on `studio_kv` + backfill existing rows to bootstrap admin UUID | Preserves existing studio data under initial admin account and isolates per-user KV rows | ✓ |
| Leave existing rows unowned/hidden | Existing rows inaccessible until manually reassigned in SQL | |

**User's choice:** Use the recommended options for auth architecture and data migration
**Notes:** User accepted both recommended hard-to-reverse architectural choices.

---

## Admin Provisioning & Portal UX

| Option | Description | Selected |
|--------|-------------|----------|
| In-app Admin Users modal/view | Admin-role users manage accounts inside Tracker/Portal via `/api/admin/users` | |
| Dedicated `/admin` page or secret-gated `/api/admin/users` endpoint | Keeps Tracker/Portal UI uncluttered; requires visiting `/admin` or calling endpoint directly | ✓ |
| You decide | Defer choice to agent | |

| Option | Description | Selected |
|--------|-------------|----------|
| Studio User ID handle (e.g. `alex`) + Password | Short memorable studio IDs mapped server-side to Supabase Auth accounts | ✓ |
| Email + Password | Standard email login with zero username-to-email mapping needed | |
| You decide | Defer choice to agent | |

**User's choice:** Dedicated `/admin` page or secret-gated `/api/admin/users` endpoint; Studio User ID handle + Password
**Notes:** User selected dedicated `/admin` provisioning UI and Studio User ID handle login.

---

## Decided autonomously

[auto] [Session & Cache] — Q: "How should logout clear user data? (AUTH-03)" → Selected: "Clear session token + wipe/namespace user-scoped localStorage keys (projects-data, invoiceApp:*, tombstones/dirty flags) on logout & user mismatch" (reversible technical — decided autonomously: isolated to client storage helpers in assets/js/auth.js and assets/js/db.js)
[auto] [Supply Chain & Headers] — Q: "How should external scripts and HTTP headers be hardened? (SEC-04)" → Selected: "Pin @supabase/supabase-js to an exact version with SRI integrity + crossorigin=anonymous and add Content-Security-Policy, Referrer-Policy, and Strict-Transport-Security in vercel.json" (reversible technical — decided autonomously: declarative header and HTML script attribute changes)
[auto] [Client Credentials] — Q: "How should hardcoded Supabase fallback keys be removed? (SEC-05)" → Selected: "Remove HARDCODED_SUPABASE_URL / HARDCODED_SUPABASE_KEY from assets/js/db.js (and fallback literals in api/config.js when env vars are required) so /api/config supplies runtime public config" (reversible technical — decided autonomously: single config lookup path in db.js and api/config.js)

## the agent's Discretion

Internal helper names, synthetic email / profile mapping details, admin page auth gating UX, and verification scripts.

## Deferred Ideas

None.
