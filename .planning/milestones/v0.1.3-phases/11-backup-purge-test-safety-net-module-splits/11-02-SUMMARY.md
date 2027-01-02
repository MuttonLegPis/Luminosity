---
phase: 11-backup-purge-test-safety-net-module-splits
plan: 02
subsystem: testing
tags: [node-test, characterization-tests, vm-sandbox, git-ignore, vercelignore, service-worker, web-push]

# Dependency graph
requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: "11-01: gated purge of backups/ and Exported JSONs/ from all branches and tags — clean tree for test work"
provides:
  - "Shared test loader in tests/_paths.cjs: DB_SCRIPTS, INVOICES_SCRIPTS, PUSH_CLIENT_SCRIPTS, ADMIN_SCRIPTS, TRACKER_RENDER_JS, TRACKER_MODALS_JS, readScripts, runScripts (D-12)"
  - "Per-domain npm scripts (test:core, test:invoices, test:tracker, test:admin, test:auth) with npm test chaining all seven suites (D-09)"
  - "tests/core/db.test.cjs: 26 characterization tests pinning db.js sync, pending deletes, legacy migration and RPC error branches (TEST-01)"
  - "tests/site/hygiene.test.cjs: SECR-06 guards — no tracked env/client-data file, .gitignore is the ignore source, .vercelignore entries present"
  - "tests/site/script-order.test.cjs: D-10/D-12 guards — pinned script lists appear once per page in order as plain tags; local assets resolve"
  - "Strengthened tests/push/sw.test.cjs: exact five-listener set, zero fetch listeners, whole-word caches/onfetch ban (DEBT-09)"
  - "23-key window.LuminosityPush public surface pinned in tests/push/client.test.cjs"
affects: [11-03-invoice-tracker-characterization, 11-04-admin-characterization, 11-05-db-push-splits, 11-06-invoices-admin-splits]

# Actuals (#2632) — estimateTokens scale (chars/4) over diff + files read + verification output.
actuals:
  tokens: 78000
  basis: touched
  tasks: 3
  commits: 3
  plan_head_before: f671f4c609a5c43e0524102777bbd6ff436bb55d
  plan_head_after: 60fda2ff780a489192a3fa5329fb3cdafb4ca22a

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Script lists live only in tests/_paths.cjs; a future split changes one place, not every test (D-12)"
    - "vm-realm values round-trip through JSON.parse(JSON.stringify()) before deepEqual; surprising pins carry PINNED: comments"
    - "Guard tests acceptance-verified against temporary regressions (.gitignore line removal, sw.js fetch listener append), then reverted"

key-files:
  created:
    - tests/core/db.test.cjs
    - tests/site/hygiene.test.cjs
    - tests/site/script-order.test.cjs
  modified:
    - tests/_paths.cjs
    - package.json
    - tests/push/kv-restore.test.cjs
    - tests/push/client.test.cjs
    - tests/push/tray-prefs.test.cjs
    - tests/push/sw.test.cjs
    - README.md

key-decisions:
  - "D-12 loader is the single source of truth: db/invoices/push/admin tests take file lists from tests/_paths.cjs via readScripts/runScripts; kv-restore, client and tray-prefs suites migrated off per-test fs reads"
  - "Characterization-first: db.js behaviour is pinned against the unsplit file (bugs included); surprising assertions carry PINNED: comments and are listed below"
  - "Hygiene guard asserts the ignore SOURCE via git check-ignore --no-index -v and accepts both verbose output formats (classic 3-field and this machine's combined source:line:pattern)"
  - "sw.js guard pins the exact five-listener key set and bans caches/onfetch at word boundaries, not just caches. property access"

patterns-established:
  - "One npm script per test domain folder; npm test chains all seven (D-09)"
  - "Temporary-failure acceptance: each new guard was proven to fail on an injected regression before being trusted"

requirements-completed: [TEST-01, SECR-06, DEBT-09]

# Coverage metadata (#1602) — one entry per shipped deliverable.
coverage:
  - id: D1
    description: "npm test chains all seven domain suites (test:core, test:invoices, test:tracker, test:admin, test:auth, test:push, test:site) and every test executing db/invoices/push/admin scripts takes its file list from tests/_paths.cjs (D-09/D-12)"
    requirement: TEST-01
    verification:
      - kind: unit
        ref: "npm test (exit 0: push 119, site 23, core 26; empty domains 0 as baseline)"
        status: pass
    human_judgment: false
  - id: D2
    description: "tests/core/db.test.cjs pins db.js sync, pending-delete, legacy-migration and RPC-error behaviour (26 tests) against the unsplit file"
    requirement: TEST-01
    verification:
      - kind: unit
        ref: "tests/core/db.test.cjs (26/26 pass)"
        status: pass
    human_judgment: false
  - id: D3
    description: "tests/site/hygiene.test.cjs guards the secret/client-data boundary: no tracked env or export file, .gitignore is the ignore source for every probe (un-negated), .vercelignore entries present with no negations"
    requirement: SECR-06
    verification:
      - kind: unit
        ref: "tests/site/hygiene.test.cjs (3/3 pass); acceptance: removing the backups/ line from .gitignore fails the test (source falls back to .git/info/exclude), line restored after"
        status: pass
    human_judgment: false
  - id: D4
    description: "tests/push/sw.test.cjs pins the service worker as push-only: exactly five listener types, zero fetch listeners, no caches/onfetch/IndexedDB references (DEBT-09)"
    requirement: DEBT-09
    verification:
      - kind: unit
        ref: "tests/push/sw.test.cjs (11/11 pass); acceptance: appending a temp fetch listener to sw.js fails the test, listener reverted after"
        status: pass
    human_judgment: false
  - id: D5
    description: "tests/site/script-order.test.cjs pins per-page script order for core/db, push and invoices scripts, forbids unlisted sensitive-dir srcs, verifies every local script/stylesheet resolves, and the 23-key LuminosityPush surface is pinned in client.test.cjs"
    requirement: TEST-01
    verification:
      - kind: unit
        ref: "tests/site/script-order.test.cjs and tests/push/client.test.cjs 23-key pin (all pass)"
        status: pass
    human_judgment: false

# Metrics
duration: 25min
completed: 2026-12-30
status: complete
---

# Phase 11 Plan 02: Backup Purge, Test Safety Net & Module Splits Summary

**Shared vm-based test loader with per-domain npm scripts, a 26-test db.js characterization suite, and temporary-failure-verified guards for secret hygiene, script order and the push-only service worker**

## Performance

- **Duration:** ~25 min (estimate; first task artifact 06:06 +05:30, completion 06:25 +05:30)
- **Started:** ~2026-12-30T06:00:00+05:30 (approximate — no exact start timestamp recorded)
- **Completed:** 2026-12-30T06:25:00+05:30
- **Tasks:** 3
- **Files modified:** 10 (diff vs plan base f671f4c: +1283 / −14)

## Accomplishments

- Extended `tests/_paths.cjs` into the single source of truth for script lists (D-12): `DB_SCRIPTS`, `INVOICES_SCRIPTS`, `PUSH_CLIENT_SCRIPTS`, `ADMIN_SCRIPTS`, `TRACKER_RENDER_JS`, `TRACKER_MODALS_JS`, plus `readScripts`/`runScripts` helpers that execute listed files in order inside a vm context (inline `<script>` support for `.html` entries).
- Added per-domain npm scripts (`test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`) and chained all seven suites under `npm test` (D-09).
- Created `tests/core/db.test.cjs` (26 tests): pins db.js user-scoped key layout, sync upsert/delete paths, pending-delete tombstone-and-flush ordering, legacy migration, `clearAllProjects` cloud-failure path, RPC-error classification (`isMissingRpcError`) and timestamp handling — all against the unsplit file, so the 11-05 split is provable without editing these tests.
- Migrated `tests/push/kv-restore.test.cjs`, `client.test.cjs` and `tray-prefs.test.cjs` onto the shared loader; pinned the 23-key `window.LuminosityPush` public surface.
- Added `tests/site/hygiene.test.cjs` (SECR-06): tracked-file audit (no env file, `env variables.txt`, `backups/` or `Exported JSONs/` path), `.gitignore` ignore-source probes for six invented paths, `.vercelignore` entry check with no negations. Names only — never opens an env or export file.
- Added `tests/site/script-order.test.cjs` (D-10/D-12): pinned lists appear exactly once per page in list order as plain (no defer/async/module) root-absolute script tags; no unlisted `core/db`, `push/` (except `tray-state.js`), `invoices/` or `admin/` src; every local script src and stylesheet href in the five pages resolves.
- Strengthened `tests/push/sw.test.cjs` (DEBT-09): exact five-listener key set (`activate`, `install`, `notificationclick`, `push`, `pushsubscriptionchange`), zero fetch listeners, whole-word `caches`/`onfetch` bans.
- Updated README: `tests/` layout line and `npm test` comment ("runs every suite").

## Task Commits

Each task was committed atomically:

1. **Task 1: End to end: loader to one db test to npm test (D-09, D-12)** (tracer) - `67d0ad1` (feat)
2. **Task 2: Characterize db.js sync, pending deletes, migration and RPC errors (TEST-01)** - `d21abe0` (test)
3. **Task 3: Guards: hygiene, push-only worker, script order, push tests on the loader (SECR-06, DEBT-09, D-10)** - `60fda2f` (test)

## Files Created/Modified

- `tests/_paths.cjs` - added D-12 script lists and `readScripts`/`runScripts` loader helpers
- `package.json` - five new domain test scripts; `test` chains all seven
- `tests/core/db.test.cjs` - created; 26 characterization tests for db.js
- `tests/push/kv-restore.test.cjs` - migrated to shared loader (dropped `DB_JS`/`dbSource`/`runInContext` local)
- `tests/push/client.test.cjs` - migrated to `runScripts(PUSH_CLIENT_SCRIPTS)`; 23-key LuminosityPush pin
- `tests/push/tray-prefs.test.cjs` - migrated to `runScripts(PUSH_CLIENT_SCRIPTS)`
- `tests/push/sw.test.cjs` - stricter listener-set and Cache/onfetch assertions
- `tests/site/hygiene.test.cjs` - created; SECR-06 boundary guards
- `tests/site/script-order.test.cjs` - created; D-10/D-12 order and resolution guards
- `README.md` - tests/ layout line, npm test comment

## Pinned (PINNED:) Assertions

Characterization surprises marked in `tests/core/db.test.cjs`:

1. Line 473 — pending-delete flush `in()` filter `vals` round-trips through JSON before `deepEqual` (vm-realm prototype mismatch would otherwise fail an identical-value comparison).
2. Line 509 — same round-trip pattern for the client tombstone flush.
3. Line 536 — the cleared-sync `[]` literal originates inside the vm realm; round-tripped before comparison.

## Decisions Made

- Kept `vm.createContext(sandbox)` in the kv-restore refactor; deleted the now-redundant `dbSource` variable.
- Extended the db.test.cjs harness mock with an ordered `opLog` (select/upsert/delete ops) to pin "the next load upserts cached rows before selecting" — a test-harness addition, no plan violation.
- Hygiene test parses both `git check-ignore -v` verbose formats (see Deviations).
- Script-order test concatenates per-page ordered lists (tracker: push client then db; invoices: + invoices; admin: ADMIN_SCRIPTS `.js` entries, currently none); `push/tray-state.js` exempt from the push/ negative rule; only `rel="stylesheet"` links counted for asset resolution; external CDN srcs skipped.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] hygiene.test.cjs check-ignore parsing assumed the classic 3-field format**
- **Found during:** Task 3 (hygiene guard verify)
- **Issue:** git in this environment emits the combined verbose format `<source>:<linenum>:<pattern>\t<path>`, so the initial parser read the whole meta field as the source and failed with "ignore source must be .gitignore, got .gitignore:29:.env*".
- **Fix:** parser now accepts both the classic `<source>\t<pattern>\t<path>` and the combined `<source>:<line>:<pattern>\t<path>` forms, asserting a numeric line number in the combined form.
- **Files modified:** tests/site/hygiene.test.cjs
- **Verification:** hygiene suite 3/3 pass; temporary-failure acceptance still fails as required.
- **Committed in:** `60fda2f` (part of task commit)

---

**Total deviations:** 1 auto-fixed (Rule 1)
**Impact on plan:** None on scope — the fix was inside new test code written by this plan. No files under `luminosity/` or `api/` were modified in the final tree (verified with `git diff --quiet`; the only temporary sw.js edit was the acceptance check and was reverted).

## Issues Encountered

- `.git/info/exclude` also lists `backups/` and `Exported JSONs/`; verified the hygiene test's source assertion is not masked by it (with the `.gitignore` line removed, the test fails with source `.git/info/exclude` — exactly the required behaviour).
- PowerShell `$()` subexpression interpolation silently broke the first `git rev-list --count` measurement (returned 0); re-measured with the explicit base hash `f671f4c…` → 3 commits.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- 11-03 (invoice + tracker characterization) and 11-04 (admin/API characterization) can build directly on the loader and domain folder layout.
- 11-05/11-06 splits are provable behaviour-neutral: update only the list in `tests/_paths.cjs` when files split; `db.test.cjs`, `script-order.test.cjs` and the hygiene guards stay untouched.
- No blockers.

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*

## Self-Check: PASSED

- Files exist: tests/core/db.test.cjs, tests/site/hygiene.test.cjs, tests/site/script-order.test.cjs, this SUMMARY
- Commits exist and are ancestors of HEAD: 67d0ad1, d21abe0, 60fda2f
- Measured commits: `git rev-list --count f671f4c609a5c43e0524102777bbd6ff436bb55d..HEAD` = 3 (matches frontmatter `commits: 3`)
- Coverage classification: `uat.classify-coverage` exit 0, 5 deliverables, errors [] (all automated, human_judgment: false)
- Requirement ready-ids: TEST-01, SECR-06, DEBT-09 all ready (blocked: [])