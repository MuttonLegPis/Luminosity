# Phase 12: User Setup Required

**Phase:** 12-invoicing-fixes
**Status:** Complete (2026-12-30 — user confirmed `schema.sql` applied on the live Supabase project)
**Generated:** 2026-12-30

Complete this external service step so the Pending date syncs across devices. Until it is done, the app keeps working: project saves succeed without the column (they retry once without `pending_date`) and the locally recorded day survives cloud reloads and realtime updates — it just does not travel between devices.

---

## 1. Supabase — Add the `pending_date` Column to `public.projects`

**Why:** The Pending date syncs across devices only once `public.projects` has a `pending_date` column. Plan 12-01 ships the idempotent SQL; the live database has not had it applied yet.

**Steps:**

1. Open the Supabase Dashboard → **SQL Editor** for the project.
2. Re-run the entire contents of `database/schema.sql` (idempotent — safe on existing data).

This will:

- Add `pending_date text default ''` to `public.projects` via `alter table public.projects add column if not exists pending_date text default '';`
- Replace `public.replace_all_projects` so the atomic replace carries `pending_date` (insert column, `coalesce(r.pending_date, '')` select, recordset definition, and conflict update).

**Verification:**

- In the SQL Editor run:
  `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'pending_date';`
  — one row returned.
- Or in the app: save a project as Pending on one device, reload on another device, and confirm the recorded day is present.