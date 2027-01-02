---
phase: 11-backup-purge-test-safety-net-module-splits
plan: 03
subsystem: testing
tags: [node-test, vm-characterization, invoices, tracker, safety-net]

# Dependency graph
requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: 11-02 shared test harness foundations (tests/_paths.cjs loaders, vm realm conventions)
provides:
  - Invoice page characterization suite (boot, money math, ID generation, settings persistence, save flow)
  - Tracker state helper characterization (formatting, dates, totals, filtering, sorting, seq numbering, reminders)
  - Tracker render + invoice handoff characterization (escaping, status change, 13-key staging payload)
  - PINNED defect register for Phases 12-14 (INV-01, INV-02, INV-05 + id-retry collision)
affects: [12-invoicing-fixes, 13-tracker-fixes, 14-module-splits, verify-work]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 51000
  basis: touched
  tasks: 3
  commits: 3

# Tech tracking
tech-stack:
  added: []
  patterns:
    - vm-realm loading of browser scripts via tests/_paths.cjs runScripts with window-as-global
    - controllable timer queues and storage stubs for deterministic DOM-event tests
    - cross-realm comparison normalization (JSON round-trip / Array.from) before deepStrictEqual
    - PINNED markers for current defects, asserted as-is for later phases

key-files:
  created:
    - tests/invoices/app.test.cjs
    - tests/tracker/state.test.cjs
    - tests/tracker/handoff.test.cjs
  modified: []

key-decisions:
  - "Characterization discipline: assert state changes, rendered values, stored payloads and calls — never whole-page HTML snapshots"
  - "Current defects pinned as-is with PINNED markers and listed for Phases 12-14 instead of fixed"
  - "Tracker harness overrides (saveProject stub) land between state.js and render.js loads because render.js destructures TrackerApp at load time"
  - "vm-realm objects/arrays normalized through JSON before deepStrictEqual (foreign prototypes fail strict equality)"
  - "Desc-sort quirk (undated projects jump to the front) pinned as-is after reading the comparator at state.js:445-449"

patterns-established:
  - "vm realm + window-as-global loading of legacy browser scripts for node:test"
  - "Controllable timer queue (fireMatching) and throwing-storage stubs for transition tests"

requirements-completed: [TEST-02, TEST-03]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "Invoice page characterized end to end in a vm realm: boot, money math, invoice ID generation, settings persistence and the save flow — all passing against the unsplit invoices/app.js"
    requirement: TEST-02
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs — npm run test:invoices (21 tests, 21 pass)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Tracker state helpers pinned: fmtMoney/fmtDateSingle/fmtDateRange, getProjectDates incl. legacy dates array, paid/remaining/expenses totals, getFilteredProjects (status, search fields, date range, default sort), getProjectSeq numbering, classifyProjectReminders, normalizeReminderPrefs, escapeHTML, saveProject routing"
    requirement: TEST-03
    verification:
      - kind: unit
        ref: "tests/tracker/state.test.cjs — npm run test:tracker (pass)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Tracker render + invoice handoff pinned: table row/grid card escaping, updateProjectStatus (no pending date recorded — INV-01), openInInvoiceGenerator exact 13-key payload in user-scoped localStorage + sessionStorage, storage-throw still navigates (INV-05), unknown-id no-op"
    requirement: TEST-03
    verification:
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs — npm run test:tracker (pass)"
        status: pass
    human_judgment: false

# Metrics
duration: 15min
completed: 2026-12-30
status: complete
commits: 3
plan_head_before: e358fd71
plan_head_after: 1dba7df
---

# Phase 11 Plan 03: Backup Purge, Test Safety Net & Module Splits — Characterization Summary

**Invoice and tracker behaviour pinned by 44 node:vm characterization tests (21 invoice + 23 tracker) against the unsplit files, with 8 current defects marked PINNED for Phases 12-14**

## Performance

- **Duration:** 15 min
- **Started:** 2026-12-30T00:57:49Z
- **Completed:** 2026-12-30T01:13:00Z
- **Tasks:** 3
- **Files modified:** 3 created

## Accomplishments

- **Task 1 (tracer):** `tests/invoices/app.test.cjs` boots the real invoice page in a `node:vm` realm (window-as-global, `tests/_paths.cjs` loaders) and saves one invoice end to end through DOM events only — the tracer gate re-ran the full chain green before expansion.
- **Task 2:** Characterized invoice money math, ID generation (including the 5-retry collision defect), settings persistence and the cloud-offline/unparseable-staging handoff paths — 21 tests, all passing against the unsplit `invoices/app.js`.
- **Task 3:** Pinned tracker state helpers (formatting, dates incl. legacy array, totals with floor-at-zero, filtering/search/sort, seq numbering, reminders, prefs normalization, escaping, saveProject routing) and the render/handoff layer (row + card escaping, `updateProjectStatus`, the exact 13-key `openInInvoiceGenerator` payload in both storages) — 23 tests.
- Full suite green: push 119, site 23, core 26, invoices 21, tracker 23, admin/auth 0 — `npm test` exit 0; `git diff --quiet -- luminosity` confirms zero source changes.

## Pinned Defects (for Phases 12-14)

Asserted as-is, not fixed — each carries a `PINNED:` marker in the test file:

| # | Defect | Pinned in | Phase target |
|---|--------|-----------|--------------|
| 1 | Invoice id collides with history after 5 retries — duplicate id returned as-is | `tests/invoices/app.test.cjs:540` | 12 |
| 2 | Remove-logo clears stored logo but preview shows the brand fallback image (INV-02) | `tests/invoices/app.test.cjs:690` | 12 |
| 3 | Handoff with refusing cloud store still drafts locally and warns 'Cloud sync offline — staged invoice draft saved on this device.' (INV-05) | `tests/invoices/app.test.cjs:799` | 12 |
| 4 | Unparseable staging JSON is ignored silently and the page still boots (INV-05) | `tests/invoices/app.test.cjs:816` | 12 |
| 5 | `slideTransitionToTracker` navigates even when storage throws (INV-05) | `tests/invoices/app.test.cjs:977` | 12 |
| 6 | Moving a project to "Payment Pending" records no date anywhere — the moment payment became pending is lost (INV-01) | `tests/tracker/handoff.test.cjs:187` | 12/13 |
| 7 | Invoice handoff: storage that throws still navigates to `/luminosity/invoices` (INV-05) | `tests/tracker/handoff.test.cjs:319` | 12 |
| 8 | Behavior pin (not a defect): desc sort reverses every branch — undated projects jump to the front | `tests/tracker/state.test.cjs:286` | 13 |

## Task Commits

Each task was committed atomically:

1. **Task 1: Boot invoice page in vm and save one invoice end to end** (tracer) - `e1e2ad5` (test)
2. **Task 2: Characterize invoice page behaviour with pinned defect markers** - `4d66433` (test)
3. **Task 3: Characterize tracker state helpers and invoice handoff payload** - `1dba7df` (test)

## Files Created/Modified

- `tests/invoices/app.test.cjs` - vm-realm invoice harness + 21 characterization tests (Tasks 1-2)
- `tests/tracker/state.test.cjs` - 15 tracker state-helper tests (Task 3)
- `tests/tracker/handoff.test.cjs` - 8 render + handoff tests incl. exact 13-key payload assertion (Task 3)

## Decisions Made

- Characterization discipline held throughout: assertions target state changes, rendered values, stored payloads and calls — no whole-page HTML snapshots.
- Defects pinned as-is with `PINNED:` markers rather than fixed, per plan truth #4.
- Tracker harness stubs `saveProject` between the state.js and render.js loads (render.js destructures `TrackerApp` at load time, so later overrides would not take effect).
- vm-realm values normalized (JSON round-trip / `Array.from`) before `deepStrictEqual` — foreign prototypes otherwise fail strict equality.
- Desc-sort expectation corrected against the real comparator (`state.js:445-449`) and pinned as actual behavior.

## Deviations from Plan

None - plan executed exactly as written.

**Total deviations:** 0
**Impact on plan:** No scope creep; `luminosity/` untouched throughout (verified with `git diff --quiet -- luminosity` after every task).

## Issues Encountered

- Cross-realm comparison failures (`deepStrictEqual` prototype checks) resolved with the `plain()` JSON-round-trip helper and `Array.from` — no source changes needed.
- One initial test expectation (desc sort order) was wrong; read the comparator and pinned the real behavior instead.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- The split (Phase 14 module splits) and Phase 12-14 fixes can now be validated against this safety net: any behaviour change must either update a PINNED marker deliberately or break the suite.
- Threat model honoured: T-11-11 (escaping + CSV formula guard pinned in tests), T-11-12 (invented fixture values only — no real client data or secrets), T-11-SC (no package installs in this plan).

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*

## Self-Check: PASSED

- All 3 created test files exist on disk.
- All task commits (`e1e2ad5`, `4d66433`, `1dba7df`) are ancestors of HEAD.
- Coverage classified: 3 deliverables, `all_auto_covered: true`, no errors (`gsd_run query uat.classify-coverage`).