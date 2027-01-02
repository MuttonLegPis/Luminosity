---
phase: 11-backup-purge-test-safety-net-module-splits
plan: 05
subsystem: infra
tags: [module-split, refactor, verbatim-move, indexeddb, supabase, push-notifications, service-worker]

# Dependency graph
requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: "11-02: shared test loader tests/_paths.cjs (DB_SCRIPTS, PUSH_CLIENT_SCRIPTS, runScripts), domain npm scripts and the 26-key window.StudioDB (67d0ad1) and 23-key window.LuminosityPush pins; 11-03/11-04: the remaining characterization suites completing the seven-suite 277-test floor"
provides:
  - "luminosity/scripts/core/db/{state,projects,clients,kv}.js responsibility helpers behind a 465-line core/db.js facade; window.StudioDBInternal carries the cross-file bindings; the 26-key window.StudioDB surface is unchanged (DEBT-05)"
  - "luminosity/scripts/push/{platform,server,subscription}.js responsibility helpers behind a 362-line push/client.js facade; window.LuminosityPushInternal namespace; the 23-key window.LuminosityPush surface is unchanged (DEBT-07)"
  - "Both pages load helpers before their entry file (db: state, projects, clients, kv, db; push: platform, server, subscription, client), all before requireSession(); DB_SCRIPTS and PUSH_CLIENT_SCRIPTS in tests/_paths.cjs extended to match"
affects: [11-06-invoices-admin-splits, future phases editing db or push code]

# Actuals (#2632) — estimateTokens scale (chars/4) over diff + files read + verification output.
actuals:
  tokens: 115000
  basis: touched
  tasks: 3
  commits: 3
  plan_head_before: b8a69e6b0c7f7d067d8719d7d9e609313f164089
  plan_head_after: 3c0f3325db12696d2aebe8fbb6d4f95c7be252bc

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Namespace chain: the first helper creates window.StudioDBInternal / window.LuminosityPushInternal; later helpers guard on it, destructure cross-file names, and publish back via Object.assign — mirrors tracker/state.js + render.js (D-06)"
    - "Verbatim line-slice moves: a throwaway builder outside the repo cuts exact line ranges with mustBe/mustContain/mustBlank anchor assertions; two independent throwaway checks (reference + line preservation) gate each split"
    - "Bindings reassigned across files live as namespace properties (N.name / P.name) — never copied locals or destructured copies"

key-files:
  created:
    - luminosity/scripts/core/db/state.js
    - luminosity/scripts/core/db/projects.js
    - luminosity/scripts/core/db/clients.js
    - luminosity/scripts/core/db/kv.js
    - luminosity/scripts/push/platform.js
    - luminosity/scripts/push/server.js
    - luminosity/scripts/push/subscription.js
  modified:
    - luminosity/scripts/core/db.js
    - luminosity/scripts/push/client.js
    - luminosity/tracker.html
    - luminosity/invoices.html
    - tests/_paths.cjs

key-decisions:
  - "Helper IIFE chain mirrors tracker/state.js: first helper creates the namespace, later helpers guard/destructure/assign, entry files stay the public facade loaded last"
  - "db: initPromise, initInFlight and lastSyncedAccessToken become StudioDBInternal properties read/written as N.name everywhere; push has no reassigned binding crossing files, so its 9 lets move beside their only user as plain lets"
  - "Code is moved, never retyped: throwaway builder slices exact line ranges with anchor assertions; reference + line-preservation checks prove the union equals the original"
  - "Tracer gate (Task 1): auto mode off, human_verify_mode=end-of-phase — re-ran the automated-only verify, it passed, continued without a checkpoint"
  - "Push state object is computed at platform.js load and shared by reference through the namespace (PATTERNS split-fact); object identity is stable so all files see the same state"

requirements-completed: [DEBT-05, DEBT-07]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "core/db.js (2,103 lines) split by responsibility into state/projects/clients/kv helpers behind a 465-line facade; window.StudioDBInternal carries the cross-file bindings; the 26-key window.StudioDB public surface unchanged"
    requirement: DEBT-05
    verification:
      - kind: unit
        ref: "tests/core/db.test.cjs#npm run test:core (26 tests, 26-key pin unchanged)"
        status: pass
    human_judgment: false
  - id: D2
    description: "push/client.js (1,390 lines) split into platform/server/subscription helpers behind a 362-line facade; window.LuminosityPushInternal namespace; the 23-key window.LuminosityPush surface unchanged and every push pin passes unmodified"
    requirement: DEBT-07
    verification:
      - kind: unit
        ref: "tests/push/client.test.cjs#npm run test:push (119 tests, 23-key pin unchanged)"
        status: pass
    human_judgment: false

# Metrics
duration: 22min
completed: 2026-12-30
status: complete
---

# Phase 11 Plan 05: DB & Push Client Module Splits Summary

**`core/db.js` (2,103 lines) and `push/client.js` (1,390 lines) split verbatim by responsibility into seven helper files behind two thin facades, with the 26-key `window.StudioDB` and 23-key `window.LuminosityPush` surfaces preserved and zero test changes beyond the script lists in `tests/_paths.cjs`**

## Performance

- **Duration:** 22 min
- **Started:** 2026-12-30T01:26:14Z
- **Completed:** 2026-12-30T01:47:44Z
- **Tasks:** 3
- **Files modified:** 12 (7 created, 5 modified; 12 files changed in total, +3,229/−2,764)

## Accomplishments

- **DEBT-05:** `core/db.js` split into `db/state.js` (522), `db/projects.js` (509), `db/clients.js` (492), `db/kv.js` (395) behind a 465-line facade that keeps `init`, `setupRealtime`, `refreshCloudStats`, the session listener, auto-init and the sole `window.StudioDB` assignment. `window.StudioDBInternal` carries the cross-file bindings; `initPromise`, `initInFlight` and `lastSyncedAccessToken` are namespace properties everywhere.
- **DEBT-07:** `push/client.js` split into `push/platform.js` (211), `push/server.js` (453), `push/subscription.js` (528) behind a 362-line facade that keeps logout cleanup, `sendTest`, preferences, timezone sync, `initOnBoot` and the unchanged 23-key `window.LuminosityPush`. Each module-local `let` moved beside its only user; no reassigned binding crosses files.
- **Wiring:** both pages load helpers before their entry file in dependency order (db: state → projects → clients → kv → db; push: platform → server → subscription → client), all before `requireSession()`; the push client script tag is byte-identical. `DB_SCRIPTS` / `PUSH_CLIENT_SCRIPTS` in `tests/_paths.cjs` extended to match — the only test-tree change in the whole plan.
- **Zero behavior change proven three ways:** `npm test` green before and after (277 tests across 7 suites, 0 fail — identical to baseline), the plan's node length/bare-binding verify exits 0 (all nine files ≤ 600 lines), and `git diff --quiet luminosity/sw.js` stays quiet.
- **Threat mitigations applied as registered:** T-11-15 (namespace properties + unchanged characterization tests + bare-name scan over all five db files including comments), T-11-16 (push regions moved verbatim, push tests untouched), T-11-17 accepted per plan, no package installs (T-11-SC).

## Task Commits

Each task was committed atomically:

1. **Task 1: End to end — extract core/db/state.js and load it on both pages** (tracer) — `d73774a` (feat)
2. **Task 2: Extract the projects, clients and KV repositories** — `7b15261` (feat, +1,434/−1,286)
3. **Task 3: Split the push client into platform, server and subscription files** — `3c0f332` (feat, +1,235/−1,062)

**Plan metadata:** committed separately as `docs(11-05): complete db & push module-split plan`

## Files Created/Modified

| File | Lines | Role |
|------|-------|------|
| `luminosity/scripts/core/db.js` | 465 (was 2,103) | facade: init/setupRealtime/refreshCloudStats, session listener, auto-init, `window.StudioDB` |
| `luminosity/scripts/core/db/state.js` | 522 | creates `window.StudioDBInternal`; constants, state, sync vars, storage helpers, migration, ledgers, `runTrackedSync`, `syncSession`, `ensureReady` |
| `luminosity/scripts/core/db/projects.js` | 509 | projects repository region |
| `luminosity/scripts/core/db/clients.js` | 492 | clients repository region |
| `luminosity/scripts/core/db/kv.js` | 395 | invoice rows + KV through `replaceInvoiceKV` |
| `luminosity/scripts/push/client.js` | 362 (was 1,390) | facade: logout cleanup, sendTest, preferences, timezone sync, `initOnBoot`, 23-key `window.LuminosityPush` |
| `luminosity/scripts/push/platform.js` | 211 | creates `window.LuminosityPushInternal`; constants, storage guards, platform detection, shared `state`, active session/user |
| `luminosity/scripts/push/server.js` | 453 | SW registration, legacy root cleanup, subscription reads, VAPID config, shared-device isolation, server register/delete/status |
| `luminosity/scripts/push/subscription.js` | 528 | `reconcile`, `isBraveBrowser`, `formatSubscribeError`, `subscribe`, `unsubscribe` |
| `luminosity/tracker.html`, `luminosity/invoices.html` | +3 tags each | helper tags before the entry-file tag, before `requireSession()` |
| `tests/_paths.cjs` | +7/−2 | `DB_STATE_JS`/`DB_PROJECTS_JS`/`DB_CLIENTS_JS`/`DB_KV_JS`/`PUSH_*_JS` paths, `DB_SCRIPTS` + `PUSH_CLIENT_SCRIPTS` order |

## Verbatim-move verification (throwaway checks, outside the repo)

Both splits were gated by two independent checks per task (builder slices exact line ranges with anchor assertions; nothing was retyped):

- **Reference check:** every top-level binding of the pre-split file referenced by a new file is declared there, destructured from the namespace, or accessed as `N.x` / `P.x`. Task 2: 99 original bindings, 0 violations. Task 3: 57 original bindings, 0 violations.
- **Line preservation:** trimmed non-blank lines of the pre-split file vs the union of the new files; only namespace-rewrite lines may differ. Task 2: 0 unresolved. Task 3: 0 unresolved, 0 rewrites (no reassigned binding crosses files in push).

### Task 2 rewrite inventory (the only rewritten lines in the plan — 26 call sites across 12 forms)

| Original | Rewritten | x |
|----------|-----------|---|
| `lastSyncedAccessToken = '';` | `N.lastSyncedAccessToken = '';` | 4 |
| `initPromise = null;` | `N.initPromise = null;` | 8 |
| `return await init();` | `return await N.init();` | 2 |
| `if (lastSyncedAccessToken === session.access_token) {` | `if (N.lastSyncedAccessToken === session.access_token) {` | 1 |
| `lastSyncedAccessToken = session.access_token;` | `N.lastSyncedAccessToken = session.access_token;` | 2 |
| `if (state.status === 'error' && !initInFlight) {` | `if (state.status === 'error' && !N.initInFlight) {` | 2 |
| `if (initPromise) return initPromise;` | `if (N.initPromise) return N.initPromise;` | 1 |
| `initInFlight = true;` | `N.initInFlight = true;` | 1 |
| `initPromise = (async () => {` | `N.initPromise = (async () => {` | 1 |
| `await refreshCloudStats();` | `await N.refreshCloudStats();` | 2 |
| `initInFlight = false;` | `N.initInFlight = false;` | 1 |
| `return initPromise;` | `return N.initPromise;` | 1 |

Plus 3 declaration lines converted to namespace properties: `let initPromise = null;`, `let initInFlight = false;`, `let lastSyncedAccessToken = '';`.

Task 3 moved the 9 `let`s as plain declarations beside their only user (`swRegisterPromise`, `cachedConfig`, `configInFlightPromise`, `legacyRootCleanupDone`, `legacyRootCleanupPromise` → server.js; `reconcileInFlightPromise` → subscription.js; `sendTestInFlightPromise`, `lastTestSentAt`, `swMessagesBound` → client.js; `timezoneSyncedFor` already lived inside client.js's retained region) — zero rewrites. The pattern map's "forward call to `unsubscribe`" was confirmed a false positive: `localSub.unsubscribe()` / `legacySub.unsubscribe()` are browser methods (one in a comment, one in a string).

## Decisions Made

- Helper IIFE chain mirrors `tracker/state.js` + `render.js`: the first helper creates the namespace, later helpers guard on it (`if (!N) return;`), destructure cross-file names, and publish back via `Object.assign` — entry files keep their paths and stay the public facade (D-06).
- Bindings reassigned across files (db: `initPromise`, `initInFlight`, `lastSyncedAccessToken`) become namespace properties read/written as `N.name`, never destructured copies; push has no cross-file reassigned bindings, so its `let`s stay plain `let`s moved beside their only user.
- Move-not-retype discipline: throwaway builder + anchors + two independent checks per split; the checker's rewrite-image multiset accounts for every differing line, so an unlisted rewrite would fail the gate.
- Tracer gate resolved via precedence (auto mode off, `human_verify_mode=end-of-phase`): re-ran the automated-only verify after Task 1, it passed, expanded without a checkpoint.
- Push `state` is computed once at `platform.js` load from `isSupported()`/`getPermission()`/`isIosNeedsInstall()` and shared by reference through the namespace — PATTERNS split-fact confirms this is safe; object identity is stable.

## Deviations from Plan

None — plan executed exactly as written. No Rule 1-3 auto-fixes were needed: every task's verification passed on the first run after the build.

## Issues Encountered

- PowerShell expands `$?` / `$(...)` inside double-quoted `bash -c` arguments, which silently produced a bogus verification pass once; re-measured through `.sh` script files (established mitigation, also noted in the 11-04 SUMMARY).
- Pre-commit hooks launch a background graphify rebuild on every commit — benign, observed on all three task commits.

## User Setup Required

None — no external service configuration, no package installs.

## Next Phase Readiness

- 11-06 (invoices/admin splits) can proceed; the db and push domains now have named helper files to extend instead of growing the monoliths.
- Future db/push work edits the helper files, not the facades; `window.StudioDBInternal` / `window.LuminosityPushInternal` are the extension points. Every file sits well under the 600-line ceiling (largest: subscription.js at 528).
- The 26-key / 23-key public-surface pins and the full 277-test floor caught nothing this plan — they are the standing regression gate for any follow-up touching these modules.

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*

## Self-Check: PASSED

- All seven helper files (`core/db/{state,projects,clients,kv}.js`, `push/{platform,server,subscription}.js`) and this SUMMARY exist on disk.
- Task commits `d73774a`, `7b15261`, `3c0f332` are ancestors of HEAD.
- `uat.classify-coverage`: 2/2 deliverables auto-passed, `all_auto_covered: true`, no errors.