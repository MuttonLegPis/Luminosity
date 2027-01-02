---
phase: 12-invoicing-fixes
plan: 01
subsystem: database
tags: [supabase, postgres, tdd, pending-date, offline-first]

requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: tests/_paths.cjs contract registry, db.js/invoices split facades, PINNED characterization tests
provides:
  - "Project property pendingDate (YYYY-MM-DD) stamped by the Tracker"
  - "Column public.projects.pending_date + updated replace_all_projects function"
  - "upsertProjectRows missing-column retry in luminosity/scripts/core/db/projects.js"
  - "mapDbToProject(row, prior) preserving the cached pendingDate"
affects: [12-invoicing-fixes, 13-security, invoicing]

actuals:
  tokens: 79190
  basis: touched
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns: [offline-first upsert with missing-column retry, cached-prior preservation on cloud pull and realtime]

key-files:
  created: [.planning/phases/12-invoicing-fixes/12-USER-SETUP.md]
  modified:
    - luminosity/scripts/tracker/render.js
    - luminosity/scripts/tracker/app.js
    - luminosity/scripts/tracker/modals.js
    - tests/tracker/handoff.test.cjs
    - luminosity/scripts/core/db/projects.js
    - luminosity/scripts/core/db.js
    - database/schema.sql
    - tests/core/db.test.cjs

key-decisions:
  - "upsertProjectRows is module-local; the retry fires only on error code PGRST204/42703 whose message names pending_date"
  - "mapDbToProject takes an optional prior; a missing or empty cloud pending_date never erases the cached pendingDate"
  - "replace_all_projects carries pending_date; auth.uid() scoping, invoker rights and grants left unchanged (T-12-02)"

patterns-established:
  - "Missing-column retry: strip the offending key and upsert once more, so saves survive a database that has not re-run schema.sql"
  - "Cached-prior preservation: cloud pull and realtime map rows against the local cache so empty cloud values do not clobber local dates"

requirements-completed: [INV-01]

coverage:
  - id: D1
    description: "Official Invoice dates to the day a project last became Pending, else to the start date (INV-01)"
    requirement: INV-01
    verification:
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs#updateProjectStatus stamps the Pending day, keeps it when leaving, replaces it on re-entry (PINNED INV-01)"
        status: pass
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs#openInInvoiceGenerator stages pendingDate over startDate as the invoice date (INV-01)"
        status: pass
    human_judgment: false
  - id: D2
    description: "pendingDate persists in Supabase (public.projects.pending_date) and survives a database without the column"
    requirement: INV-01
    verification:
      - kind: unit
        ref: "tests/core/db.test.cjs#saveProject retries once without pending_date when the column is missing"
        status: pass
      - kind: unit
        ref: "tests/core/db.test.cjs#a cloud row without pending_date keeps the cached pendingDate through loadProjects"
        status: pass
      - kind: manual_procedural
        ref: "Re-run database/schema.sql in Supabase SQL Editor (see 12-USER-SETUP.md); cross-device sync cannot be verified until the column exists"
        status: unknown
    human_judgment: true
    rationale: "Cross-device sync depends on the live Supabase column, which the executor cannot create; a human must re-run schema.sql and confirm the recorded day syncs across devices."

duration: 104min
completed: 2026-12-30
status: complete
commits: 3
plan_head_before: 2b551bee28f03262618759ae0e04f3c60575fbcf
plan_head_after: 132c33a2b0aa9ee978101033733c4d288f25efe1
---

# Phase 12 Plan 01: Pending-Date Invoicing Summary

**Official Invoice dates to the day a project becomes Pending, carried through the handoff and persisted in Supabase with a missing-column retry so saves never break before the schema is applied**

## Performance

- **Duration:** ~1h 44m wall-clock (includes a safe-resume recovery pause — see Issues Encountered)
- **Started:** 2026-12-30T09:38:48Z
- **Completed:** 2026-12-30T11:23:12Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments

- **Task 1 (tracer):** a move to Pending stamps `project.pendingDate` with the device's local today; the Official Invoice handoff stages that day, falling back to the start date. Committed `d07f8b3` in the prior (interrupted) run.
- **Task 2 (TDD):** `pendingDate` persists to `public.projects.pending_date`. Project upserts retry once without the column so nothing breaks or is lost before `schema.sql` is re-run; cloud pull and realtime preserve the cached day. RED `e50085a` → GREEN `132c33a`.
- Full suite green: **289/289** across all 7 suites (`npm test`, exit 0).

## Task Commits

Each task was committed atomically:

1. **Task 1: date Official Invoice to the day a project becomes Pending** — `d07f8b3` (feat) — completed in the prior run
2. **Task 2 RED: add failing tests for pendingDate persistence and missing-column retry** — `e50085a` (test)
3. **Task 2 GREEN: persist pendingDate with missing-column retry** — `132c33a` (feat)

**Plan metadata:** captured by the final docs commit (see below)

_TDD note: Task 2 followed RED→GREEN. RED evidence was recorded under `.gsd/tdd-evidence/12-01/` and the classifier passed (`gsd_run check tdd-red-evidence` → RED_EVIDENCE_OK, reason `target_test_failed`, "GREEN authorized"). No REFACTOR commit was needed — the retry helper and mapper changes are minimal and conventional._

## Files Created/Modified

- `luminosity/scripts/tracker/render.js` — `updateProjectStatus` stamps `pendingDate` on entry to Pending
- `luminosity/scripts/tracker/app.js` — form submit stamps `pendingDate` for new/edited Pending projects
- `luminosity/scripts/tracker/modals.js` — `openInInvoiceGenerator` stages `pendingDate` over `startDate`
- `tests/tracker/handoff.test.cjs` — PINNED rewrite + handoff/form-submit INV-01 tests
- `luminosity/scripts/core/db/projects.js` — `mapDbToProject(row, prior)`, `mapProjectToDb` emits `pending_date`, `upsertProjectRows` retry, cloud-pull prior Map
- `luminosity/scripts/core/db.js` — realtime handler passes the cached project as `prior`
- `database/schema.sql` — `pending_date` column, idempotent alter, `replace_all_projects` carries it
- `tests/core/db.test.cjs` — INV-01 retry/preservation/realtime/schema tests + pinned mapping edit
- `.planning/phases/12-invoicing-fixes/12-USER-SETUP.md` — Supabase SQL re-run instructions (created)

## Decisions Made

- `upsertProjectRows` stays module-local in `projects.js`; the retry condition is error code `PGRST204` or `42703` **and** a message naming `pending_date` (a separate check from `isMissingRpcError`, which covers RPC absence).
- `mapDbToProject` gained an optional second `prior` parameter; the bare `.map(mapDbToProject)` in the cloud pull was replaced with a Map-by-id lookup so the array index is never passed as `prior`.
- `replace_all_projects` was updated to carry `pending_date` (insert column, `coalesce(r.pending_date, '')`, recordset definition, conflict update) while leaving `auth.uid()` scoping, invoker rights and grants untouched (T-12-02).

## Deviations from Plan

None — the plan executed exactly as written. The safe-resume recovery (Task 1 + Task 2 RED committed in a prior interrupted run) is a context note, not a deviation from plan content.

## Issues Encountered

- The session was interrupted after Task 1 and Task 2's RED commit. This run resumed safely at Task 2 GREEN, verifying the prior commits (`d07f8b3`, `e50085a`) existed and were clean before proceeding — no committed work was redone or reverted.
- Node 24 forces the spec test reporter even when output is piped; RED evidence runs used `--test-reporter=tap` per the TDD contract.
- The working tree carries unrelated dirty files (`.planning/config.json`, `.planning/state.json`, a HANDOFF json, `AGENTS.md`, `Master-plan.md`, `temp.txt`); none were staged. Only this plan's files plus the protocol tracking files were committed.

## User Setup Required

**External services require manual configuration.** See [12-USER-SETUP.md](./12-USER-SETUP.md) for:
- Re-running `database/schema.sql` in the Supabase Dashboard → SQL Editor to add `public.projects.pending_date` and update `replace_all_projects`
- Verification commands to confirm the column exists and the date syncs across devices

Until this is done the app keeps working: saves retry once without the column and the locally recorded day survives cloud reloads and realtime updates — it just does not travel between devices.

## Next Phase Readiness

- `pendingDate` persistence and the missing-column fallback are complete and tested; cross-device sync completes once `schema.sql` is re-run on the live Supabase project.
- Phase 12 plans 12-02 and 12-03 remain.

## Self-Check: PASSED

- Files: SUMMARY.md, 12-USER-SETUP.md, and all 8 modified source/test files exist.
- Commits: `d07f8b3`, `e50085a`, `132c33a` are all ancestors of HEAD.
- Coverage: `gsd_run query uat.classify-coverage` → `errors: []`; D1 auto-covered, D2 routed to human judgment (cross-device sync needs the live Supabase column).

---
*Phase: 12-invoicing-fixes*
*Completed: 2026-12-30*