---
phase: 11-backup-purge-test-safety-net-module-splits
plan: 04
subsystem: testing
tags: [node-test, characterization-tests, vm-sandbox, admin-console, supabase-auth, serverless-api]

# Dependency graph
requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: "11-02: shared test loader tests/_paths.cjs (ADMIN_SCRIPTS, runScripts) and per-domain npm scripts incl. test:admin/test:auth with npm test chaining all seven suites (D-09, D-12)"
provides:
  - "tests/admin/console.test.cjs: 19 characterization tests pinning the admin console unlock, boot-restore, lock, create, reset-password, toggle-status and delete flows through DOM events and fetch calls on the unextracted admin.html (D-11)"
  - "tests/admin/users-api.test.cjs: 22 characterization tests pinning api/admin/users.js status codes, payloads, rollback behaviour and the 401-before-upstream ordering for every method (T-11-13)"
  - "tests/auth/login.test.cjs + logout.test.cjs + session.test.cjs: 24 characterization tests pinning the three auth API contracts — status codes, success payload shapes, env handling and idempotent logout (TEST-04)"
affects: [11-06-invoices-admin-splits, phase-13-security-model]

# Actuals (#2632) — estimateTokens scale (chars/4) over diff + files read + verification output.
actuals:
  tokens: 52000
  basis: touched
  tasks: 3
  commits: 3
  plan_head_before: 7abc7f32e1dcdc938ec1b9f8bb1d71500472dad4
  plan_head_after: 9a93b79175ac007fcabca320fa568bb7b8565502

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Console tests load the page IIFE via runScripts(context, ADMIN_SCRIPTS); no assertion reads a closure variable — every pin goes through element state or a recorded fetch call"
    - "Row actions are driven by dispatching click on usersTableBody with a target whose closest() returns a button stub; fire-and-forget listeners are awaited via flushMicrotasks()"
    - "API tests stub process.env and globalThis.fetch per test and restore both in t.after; the env manager snapshots the real env once and never prints it (T-11-14)"
    - "Surprising pins carry a 'Pinned as-is' comment and are listed under Pinned behaviour that looks like a bug for later phases"

key-files:
  created:
    - tests/admin/users-api.test.cjs
    - tests/auth/login.test.cjs
    - tests/auth/logout.test.cjs
    - tests/auth/session.test.cjs
  modified:
    - tests/admin/console.test.cjs

key-decisions:
  - "Characterization only: defects are pinned as-is and listed for later phases instead of being fixed inside this safety-net plan"
  - "No seams added to admin.html or api/ — handlers read process.env at call time, so tests stub env and fetch themselves"
  - "Tracer gate (Task 1): auto mode off, human_verify_mode=end-of-phase, no gate attribute — re-ran the automated verify, it passed, continued without a checkpoint"

requirements-completed: [TEST-04]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "Admin console characterization suite: unlock, boot restore, lock, create, reset, toggle, delete, 401 re-lock, Escape, escaping and empty-state flows pinned on the unextracted admin.html"
    requirement: TEST-04
    verification:
      - kind: unit
        ref: "tests/admin/console.test.cjs#npm run test:admin (19 tests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Admin users API characterization suite: env/secret/method check order, GET mapping, POST pre-check + rollback, PATCH isActive/password + rollback, DELETE userId sources, 502 on throwing fetch, no-store everywhere"
    requirement: TEST-04
    verification:
      - kind: unit
        ref: "tests/admin/users-api.test.cjs#npm run test:admin (22 tests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Auth API characterization suite: login (405/400/500/401/502/403/200 + best-effort profile enrichment), logout (405 + always-200 idempotency), session (405/500/401/403/502/200 bearer + refresh paths)"
    requirement: TEST-04
    verification:
      - kind: unit
        ref: "tests/auth/*.test.cjs#npm run test:auth (24 tests)"
        status: pass
    human_judgment: false

# Metrics
duration: 9min
completed: 2026-12-30
status: complete
---

# Phase 11 Plan 04: Admin & Auth Characterization Safety Net Summary

**65 characterization tests (19 console + 22 admin users API + 24 auth APIs) pinning the admin console and the admin/auth serverless contracts on the unextracted page and unmodified handlers, so the 11-06 admin split and the Phase 13 security-model change have a passing test floor to break against**

## Performance

- **Duration:** 9 min
- **Started:** 2026-12-30T01:15:18Z
- **Completed:** 2026-12-30T01:24:14Z
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments

- Admin console unlock/restore/lock/create/reset/toggle/delete flows pinned end-to-end through a vm harness over `runScripts(context, ADMIN_SCRIPTS)` — every assertion reads element state or a recorded fetch call, never a closure variable; the unlock button's disabled-while-in-flight state is pinned (must-have)
- `api/admin/users.js` pinned across every status path, including the T-11-13 guarantee that a wrong/missing admin secret answers 401 before any upstream call for GET/POST/PATCH/DELETE, plus the create/patch rollback sequences
- `api/auth/login.js`, `logout.js` and `session.js` pinned across all listed status codes, the 200 payload shapes, token-rotation echo behaviour and best-effort profile enrichment; `npm test` green across all seven suites (119+23+26+21+23+41+24 = 277 tests)
- `admin.html` and `api/` verified byte-identical after every task (`git diff --quiet`)

## Task Commits

Each task was committed atomically:

1. **Task 1: Pin admin console unlock flow end to end in vm harness** (tracer) — `5dd7dc9` (test)
2. **Task 2: Pin remaining admin console flows in characterization tests** — `80fdd52` (test)
3. **Task 3: Characterize admin users API and the three auth APIs** — `9a93b79` (test)

**Plan metadata:** committed separately as `docs(11-04): complete admin & auth characterization plan`

## Files Created/Modified

- `tests/admin/console.test.cjs` — vm harness (per-id element stubs, sessionStorage, dispatch/focus, recording fetch that rejects unexpected calls) + 19 console characterization tests
- `tests/admin/users-api.test.cjs` — 22 tests for `api/admin/users.js` with per-test env/fetch stubbing
- `tests/auth/login.test.cjs` — 10 tests for `api/auth/login.js`
- `tests/auth/logout.test.cjs` — 4 tests for `api/auth/logout.js`
- `tests/auth/session.test.cjs` — 10 tests for `api/auth/session.js`

## Pinned behaviour that looks like a bug

Characterization pins current behaviour, including these quirks. They are listed for later phases (not fixed here, per plan scope):

1. **Boot restore keeps the saved secret on network error** (`console.test.cjs`): a transport failure during boot restore leaves the stored admin secret in sessionStorage and prefills the input; only a 401 clears it.
2. **Logout never checks the upstream response** (`logout.test.cjs`): a failed Supabase revocation (5xx) still returns `200 { success: true }` — idempotent by design comment, but the caller cannot distinguish success from silent failure.
3. **Logout only reads `authorization`/`Authorization` header keys** — any other casing is treated as "no token".
4. **Inconsistent 403 copy**: login says "Your studio account has been disabled. Contact a studio administrator." while session says "Your studio account has been disabled." with no suffix.
5. **Session POST without a usable refresh token silently falls through to the bearer path** instead of answering 400; a whitespace-only token trims to empty and behaves the same.
6. **Session treats a missing `req.method` as GET** rather than rejecting the request.
7. **Login `displayName` falls back to the studio user id** when no display name resolves anywhere — users can see their handle as their name.
8. **Session refresh echoes the old refresh token** when upstream does not rotate one (`refresh_token: refreshData.refresh_token || refreshToken`).
9. **Login answers "Invalid JSON request body." for a valid-JSON non-object body** (e.g. `123`) — message does not match the cause.
10. **Users GET answers `200 { users: [] }` when upstream rows are not an array** — a schema break upstream would look like "no users" to the console.
11. **Login profile enrichment is best-effort**: a failing or non-ok profile lookup still signs the user in with metadata-only values (documented in the handler).

## Decisions Made

- Characterization-only stance: quirks above are pinned, not fixed — the plan's purpose is a safety net before extraction, and fixing inside it would make the "passes before and after extraction" guarantee ambiguous.
- No seams in `admin.html` or `api/`: handlers read `process.env` at call time, so tests stub env and `globalThis.fetch` per test and restore both in `t.after` (T-11-14: fake values only, real env never printed).
- Row-action tests dispatch clicks on `usersTableBody` with a `closest()`-returning button stub instead of reaching for harness internals, keeping the pin at the DOM-event level the real page uses.
- Tracer gate resolved via precedence (auto mode off, end-of-phase verify mode): re-ran the automated verify after Task 1, passed, expanded without a checkpoint.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Wrong fetch-call index in the delete characterization test**
- **Found during:** Task 2 (verification run, 18/19 passing)
- **Issue:** The test asserted the DELETE call at `fetchCalls[2]`, but the sequence is unlock GET (0), DELETE (1), refresh GET (2).
- **Fix:** Corrected the index to `fetchCalls[1]`.
- **Files modified:** tests/admin/console.test.cjs
- **Verification:** `npm run test:admin` 19/19 pass.
- **Committed in:** `80fdd52` (part of task commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 — test-code index error, caught by the task's own verification)
**Impact on plan:** None — no product code touched; all pins reflect verified handler behaviour.

## Issues Encountered

None beyond the deviation above. Note for later tooling: a PowerShell `$(git rev-list --count $base..HEAD)` expansion once reported a bogus 0; re-measuring with the literal hash gave the correct 3 (recorded in frontmatter).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- 11-06 can extract the admin console and split `api/admin/users.js` against this floor: any behaviour change turns a named test red.
- Phase 13's security-model changes must consciously re-pin the admin-secret gate tests (users API 401 ordering, console unlock/lock flows) rather than discover breakage late.
- The pinned-quirk list above is the agenda for "fix what the safety net now exposes" work.

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*

## Self-Check: PASSED

- All five test files and this SUMMARY exist on disk.
- Task commits `5dd7dc9`, `80fdd52`, `9a93b79` are ancestors of HEAD.
- `uat.classify-coverage`: 3/3 deliverables auto-passed, `all_auto_covered: true`, no errors.
