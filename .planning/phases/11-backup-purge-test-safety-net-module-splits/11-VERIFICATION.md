---
phase: 11-backup-purge-test-safety-net-module-splits
verified: 2026-12-30T06:53:43Z
status: passed
score: 4/6 must-haves verified
covered_files:
  - .gitignore
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-01-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-01-SUMMARY.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-02-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-02-SUMMARY.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-03-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-03-SUMMARY.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-04-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-04-SUMMARY.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-05-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-05-SUMMARY.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-06-PLAN.md
  - .planning/phases/11-backup-purge-test-safety-net-module-splits/11-06-SUMMARY.md
  - .vercelignore
  - README.md
  - admin.html
  - luminosity/invoices.html
  - luminosity/scripts/admin/app.js
  - luminosity/scripts/admin/state.js
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/core/db.js
  - luminosity/scripts/core/db/clients.js
  - luminosity/scripts/core/db/kv.js
  - luminosity/scripts/core/db/projects.js
  - luminosity/scripts/core/db/state.js
  - luminosity/scripts/invoices/app.js
  - luminosity/scripts/invoices/data.js
  - luminosity/scripts/invoices/export.js
  - luminosity/scripts/invoices/form.js
  - luminosity/scripts/invoices/state.js
  - luminosity/scripts/push/client.js
  - luminosity/scripts/push/platform.js
  - luminosity/scripts/push/server.js
  - luminosity/scripts/push/subscription.js
  - luminosity/styles/admin.css
  - luminosity/tracker.html
  - package.json
  - tests/_paths.cjs
  - tests/admin/console.test.cjs
  - tests/admin/users-api.test.cjs
  - tests/auth/login.test.cjs
  - tests/auth/logout.test.cjs
  - tests/auth/session.test.cjs
  - tests/core/db.test.cjs
  - tests/invoices/app.test.cjs
  - tests/push/client.test.cjs
  - tests/push/kv-restore.test.cjs
  - tests/push/sw.test.cjs
  - tests/push/tray-prefs.test.cjs
  - tests/site/hygiene.test.cjs
  - tests/site/script-order.test.cjs
  - tests/tracker/handoff.test.cjs
  - tests/tracker/state.test.cjs
covered_digest: "v5:sha256:f6c73bd7571fef4960e5308be711e6d7ac9f97c652a4f935067049cc287dac56"
behavior_unverified: 1
overrides_applied: 0
behavior_unverified_items:
  - truth: "User can sign in, manage projects and clients, create and export an invoice, change push alerts and use /admin exactly as before, with no new console errors (ROADMAP SC3)"
    test: "Run `vercel dev` in the repo root, then walk the 5 UAT steps in 11-UAT.md with DevTools Console open"
    expected: "Every flow behaves exactly as on the current production site and no console error or 404 appears that production does not also show"
    why_human: "278 characterization tests pin module-level behavior in a VM sandbox, but the full signed-in user flow against real Supabase in a real browser (plus the no-new-console-errors claim) cannot be exercised by grep or node --test; 11-UAT.md records all 5 steps pending"
human_verification:
  - test: "SC3 user-flow walkthrough: run `vercel dev` in the repo root with DevTools Console open, then (1) sign in at /luminosity/login, (2) add/edit/delete a test project and client and reload, (3) open a project in Invoice Studio, save, reopen from history, export CSV and PDF, (4) enable push alerts in the Reminders tray, send a test, change both preferences, disable, (5) at /admin unlock, create/reset/disable/enable/delete a test user, reload, Lock Console"
    expected: "Each step matches the 11-UAT.md expected results; the page is styled as before; nothing odd compared with the current production site, which still runs the unsplit files"
    why_human: "Real-browser end-to-end behavior and visual parity are not programmatically verifiable; 11-06-PLAN.md deferred them via <human-check> and 11-UAT.md shows all 5 pending"
  - test: "Residual-exposure closure (11-01 backstop): submit D:/Codespace/Luminosity-purge-safety/github-support-request.txt at support.github.com; ask GitHub to delete or detach refs/pull/1..3/head, run GC and clear cached views; confirm before publishing v0.1.3-alpha"
    expected: "GitHub-side pull-request refs no longer serve the pre-purge commits; only then publish the rewritten v0.1.3-alpha branch"
    why_human: "refs/pull/1..3/head still point at pre-purge commits (verified via git ls-remote: 2d3552e, 6689307, d7e08ac) and automation cannot verify GitHub-side deletion; forks, other clones and old Vercel deployments may also hold the data"
  - test: "Safety-folder decision: after the data is no longer needed, delete D:/Codespace/Luminosity-purge-safety (bundle, backup copies, stash patch still contain client data)"
    expected: "User decides when and whether to remove the out-of-repo safety copy; until then it must not be committed or shared"
    why_human: "Data-retention decision belongs to the user, not the verifier"
  - test: "unverified-prohibition — human review recommended: 11-02 'MUST NOT use real client data or real secret values as test fixtures' and 'MUST NOT weaken, skip or delete an existing assertion to make a suite pass'"
    expected: "Human spot-check of tests/core, tests/invoices, tests/admin fixtures confirms no real client data and no weakened assertions"
    why_human: "Judgment-tier prohibitions in autonomous verify carry a non-authoritative LLM-judge verdict only. This verification found no skipped/todo tests (suite: 0 skipped) and hygiene probes use synthetic names (probe.json), but a human should confirm fixture contents"
---

# Phase 11: Backup Purge, Test Safety Net & Module Splits — Verification Report

**Phase Goal:** Client data is gone from the repository and its history, and the oversized files are split into smaller ones with the app behaving as before
**Verified:** 2026-12-30T06:53:43Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A fresh clone from GitHub has no backup JSON on any branch or tag, the local backup files are still there, and the force-push ran only after the user explicitly confirmed it (SC1) | ✓ VERIFIED | `git log --all --full-history -- backups 'Exported JSONs'` empty; `git ls-files` empty under both paths; `git rev-list --objects --all` has no object under either path; all 6 shas in `$S/purged-blobs.txt` fail `git cat-file -e` (gone from the object store); `git ls-remote origin` matches the contract exactly — heads V1.0, main, master, secure-login, v0.1.2-alpha + tag v0.1.2, and v0.1.3-alpha / UI-and-Bugfixes / backend-test are NOT published; every remote head equals a local ref that the history scan covered; local `backups/` holds 5 files whose sha256 matches `$S/backups.sha256` (both the local files and the safety copy verify OK); D-04 gate reply recorded verbatim in 11-01-SUMMARY ("push"); `.gitignore` lines 34-36 and `.vercelignore` lines 5/13 cover both folders. Residual GitHub-side exposure is truth #6 below, not a defect of this SC. |
| 2 | `npm test` passes with new tests for db.js sync/pending-deletes/migration/RPC-errors, invoice math/IDs/settings, tracker state/render/handoff, and admin console + api/admin/users.js + api/auth/* (SC2) | ✓ VERIFIED | Ran `npm test` once: exit 0, 278 tests, 0 fail, 0 skipped, 0 todo — push 119, site 24, core 26, invoices 21, tracker 23, admin 41 (19 console + 22 users-api), auth 24. All seven domain scripts exist and chain from `test`. No `test.skip`/`test.todo` anywhere in tests/. Counts meet/exceed the claimed 277-test floor and the per-plan claims (26 db, 19 console, 22 users-api, 24 auth). |
| 3 | User can sign in, manage projects and clients, create and export an invoice, change push alerts and use /admin exactly as before, with no new console errors (SC3) | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Split files exist, are wired into tracker.html/invoices.html/admin.html in the correct order, and 278 characterization tests pin module behavior — but the full signed-in user flow in a real browser (plus the no-new-console-errors claim) is exercised by no test. 11-06-PLAN.md deferred it via `<human-check>`; 11-UAT.md records all 5 steps pending. See Human Verification item 1. |
| 4 | db.js, invoices/app.js and push/client.js are each split by responsibility, admin.html loads its CSS and JS from external files, and public globals such as window.StudioDB are unchanged (SC4) | ✓ VERIFIED | core/db/{state,projects,clients,kv}.js (522/509/492/395) behind a 465-line db.js facade; push/{platform,server,subscription}.js (211/453/528) behind a 362-line client.js; invoices/{state,form,data,export}.js (288/544/501/317) behind a 340-line app.js; admin.css 450 lines + admin/{state,users,app}.js (191/184/303). Every file ≤600 lines. HTML load order verified: state→projects→clients→kv→db.js, platform→server→subscription→client.js, state→form→data→export→app.js, admin state→users→app. window.StudioDB has exactly 26 keys (db.js:420-447), window.LuminosityPush exactly 23 (client.js:337-361), the 13-key handoff payload is pinned by a passing test (handoff.test.cjs:224). admin.html: 0 inline scripts, 0 style blocks, 0 on* attributes, 0 style= attributes; admin secret is closure-private (`let secret` + `N.setSecret` only, no getter — state.js:24-25,168-170). |
| 5 | A test fails if a secret or backup file stops being git-ignored or excluded from deploys, or if sw.js gains a fetch handler or cache (SC5) | ✓ VERIFIED | tests/site/hygiene.test.cjs: 3 passing SECR-06 tests asserting (a) no tracked env/client-data file, (b) .gitignore is the ignore source for every probe with no negations, (c) .vercelignore entries present with no negations — these read the real files, so removing an entry fails them. tests/push/sw.test.cjs: "sw.js registers strictly push-focused listeners with zero fetch or Cache/IndexedDB usage" asserts `doesNotMatch(SW_SOURCE, /\bcaches\b/)` and `/\bonfetch\b/`; direct scan of luminosity/sw.js finds no fetch/caches references. All pass in the suite run. |
| 6 | Residual exposure: client data is gone from the repo and its published history — but refs/pull/1..3/head, forks, other clones, old Vercel deployments and the safety folder can still hold it (11-01 backstop truth) | ? ABSTAINED (insufficient_spec) → human | 11-01-PLAN.md tags this truth `backstop` and its prohibition forbids claiming the data is gone "from GitHub or from everywhere" while those channels persist. `git ls-remote` confirms refs/pull/1/head (2d3552e), refs/pull/2/head (6689307), refs/pull/3/head (d7e08ac) still exist on origin and were not fetched/purged locally. `$S` safety folder still contains the bundle, backup copies and stash patch. Cannot be verified programmatically; routes to human (items 2-3). Per the 11-01 prohibition, this report does NOT claim the data is gone from GitHub or everywhere. |

**Score:** 4/6 truths verified (1 present, behavior-unverified; 1 backstop abstained → human)

### Required Artifacts

Machine check: `gsd-tools verify artifacts` on all 6 plans — 16/16 passed (11-01: 2/2, 11-02: 3/3, 11-03: 3/3, 11-04: 3/3, 11-05: 2/2, 11-06: 3/3), exit 0 each.

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/_paths.cjs` | Shared loader (DB_SCRIPTS, INVOICES_SCRIPTS, PUSH_CLIENT_SCRIPTS, ADMIN_SCRIPTS, readScripts, runScripts + path constants) | ✓ VERIFIED | 93 lines; exports all named lists plus 40 path constants; required by every suite (manual grep of require sites) |
| `tests/core/db.test.cjs` | db.js characterization | ✓ VERIFIED | 929 lines, 26 passing tests; `runScripts(sandbox, DB_SCRIPTS)` at line 292 |
| `tests/site/hygiene.test.cjs` | SECR-06 guards | ✓ VERIFIED | 92 lines, 3 passing tests |
| `tests/site/script-order.test.cjs` | Load-order guards | ✓ VERIFIED | 165 lines, passing |
| `tests/invoices/app.test.cjs` | Invoice characterization | ✓ VERIFIED | 990 lines, 21 passing tests |
| `tests/tracker/state.test.cjs` + `handoff.test.cjs` | Tracker + 13-key handoff | ✓ VERIFIED | 466 + 329 lines, 23 passing tests combined |
| `tests/admin/console.test.cjs` + `users-api.test.cjs` | Admin characterization | ✓ VERIFIED | 705 + 825 lines, 41 passing tests |
| `tests/auth/{login,logout,session}.test.cjs` | Auth API contracts | ✓ VERIFIED | 463 + 239 + 489 lines, 24 passing tests |
| `luminosity/scripts/core/db/{state,projects,clients,kv}.js` + `db.js` | DEBT-05 split | ✓ VERIFIED | see truth #4; `window.StudioDBInternal` set at state.js:460, read at db.js:12 |
| `luminosity/scripts/push/{platform,server,subscription}.js` + `client.js` | DEBT-07 split | ✓ VERIFIED | see truth #4; `window.LuminosityPushInternal` consumed at client.js:13 |
| `luminosity/scripts/invoices/{state,form,data,export}.js` + `app.js` | DEBT-06 split | ✓ VERIFIED | see truth #4 |
| `luminosity/styles/admin.css` + `luminosity/scripts/admin/{state,users,app}.js` | DEBT-08 externalization | ✓ VERIFIED | see truth #4; zero inline content in admin.html |
| `.gitignore` / `.vercelignore` | SECR-01/SECR-06 ignore rules | ✓ VERIFIED | `.gitignore`:34-36, `.vercelignore`:5,13 |

### Key Link Verification

Machine check: `gsd-tools verify key-links` reported 7 failures, but the verb is literal-string matching and false-negatives on relative requires, glob patterns and window-namespace wiring. Each was verified manually against the code — all WIRED:

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| .gitignore | .vercelignore | both cover backups/ + Exported JSONs/ | ✓ WIRED | conceptual link (no file references the other); both files manually verified to list both folders |
| tests/core/db.test.cjs | tests/_paths.cjs | runScripts(context, DB_SCRIPTS) | ✓ WIRED | `require('../_paths.cjs')` line 6; `runScripts(sandbox, DB_SCRIPTS)` line 292 |
| package.json | tests/core/db.test.cjs | test:core chained from test | ✓ WIRED | glob `tests/core/*.test.cjs` in test:core; `test` chains all seven domain scripts |
| tests/tracker/handoff.test.cjs | tracker/modals.js | window.openInInvoiceGenerator | ✓ WIRED | `runScripts(ctx, [TRACKER_RENDER_JS, TRACKER_MODALS_JS])` line 118; 13-key pin test passes |
| tests/admin/console.test.cjs | tests/_paths.cjs | runScripts(context, ADMIN_SCRIPTS) | ✓ WIRED | `require('../_paths.cjs')` line 6 |
| core/db.js | core/db/state.js | window.StudioDBInternal | ✓ WIRED | state.js:460 assigns the namespace; db.js:12 reads it; HTML loads state.js before db.js |
| 11-06 links (3) | — | — | ✓ WIRED | machine-verified 3/3 |

### Data-Flow Trace (Level 4)

Not applicable as a standalone concern: this phase moved existing code verbatim (no new rendered values). The review's machine verification (function-set equality per domain, 0 added/removed, bodies match after whitespace normalization; admin.css identical to the old inline block) covers the "same data, new files" claim. Spot-checked: window.StudioDB/LuminosityPush objects are built from the moved functions (not static stubs); admin secret flows only through setSecret.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full suite passes (run ONCE) | `npm test` | exit 0; 278 tests, 0 fail, 0 skipped | ✓ PASS |
| Purged blobs gone from object store | `git cat-file -e <sha>` × 6 | all "gone" | ✓ PASS |
| History clean on every ref | `git log --all --full-history -- backups 'Exported JSONs'` | empty | ✓ PASS |
| Remote ref contract | `git ls-remote origin` | heads + tag match; no unpublished branches | ✓ PASS |
| Backup hashes | `sha256sum -c backups.sha256` in `$S/backups` and in `backups/` | 5/5 OK both locations | ✓ PASS |
| .env.example ignore behavior (WR-01) | `git check-ignore -v .env.example` | `.gitignore:29:.env*` matches (over-ignored; see Warnings) | ✓ evidence recorded |
| SC3 user flow | vercel dev walkthrough | not run by verifier | ? SKIP → human (11-UAT.md: 5 pending) |
| GitHub-side pull-ref purge | GitHub Support | not run by verifier | ? SKIP → human |

### Probe Execution

No `scripts/**/tests/probe-*.sh` probes exist; the phase declares none. The purge scripts in `$S` (01-safety.sh … 04-adopt.sh) are one-time migration tooling already executed during 11-01 (audit.txt, new-refs.txt, old-refs.txt record their runs); re-running them would mutate git state, so they are not re-executed here. SKIPPED with reason.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SECR-01 | 11-01 | backups/ untracked, ignored, purged from all branches and tags; local kept; force-push only after explicit confirmation | ✓ SATISFIED | truth #1; residual GitHub-side exposure tracked as human item 2 (not a plan failure) |
| SECR-06 | 11-02 | A test confirms secret files stay gitignored and excluded from deploys | ✓ SATISFIED | hygiene.test.cjs 3 tests passing |
| TEST-01 | 11-02 | db.js sync/pending-delete/migration/RPC-error coverage | ✓ SATISFIED | 26 passing db tests |
| TEST-02 | 11-03 | Invoice money math, IDs, settings persistence | ✓ SATISFIED | 21 passing invoice tests |
| TEST-03 | 11-03 | Tracker state, render, invoice handoff | ✓ SATISFIED | 23 passing tracker tests incl. 13-key handoff pin |
| TEST-04 | 11-04 | Admin console, api/admin/users.js, api/auth/* | ✓ SATISFIED | 41 + 24 passing tests |
| DEBT-05 | 11-05 | db.js split by responsibility | ✓ SATISFIED | truth #4 |
| DEBT-06 | 11-06 | invoices/app.js split by responsibility | ✓ SATISFIED | truth #4 |
| DEBT-07 | 11-05 | push/client.js split by responsibility | ✓ SATISFIED | truth #4 |
| DEBT-08 | 11-06 | admin.html CSS/JS in external files | ✓ SATISFIED | truth #4 |
| DEBT-09 | 11-02 | Push-only SW contract locked by a test | ✓ SATISFIED | sw.test.cjs guard passing; sw.js clean on direct scan |

No orphaned requirements: REQUIREMENTS.md maps exactly these 11 IDs to Phase 11 and every one is claimed by a plan.

### Anti-Patterns Found

Debt-marker scan (TBD/FIXME/XXX) across all 21 phase-modified source files: **none**.

Review findings (11-REVIEW.md, dispositions all `open`) re-verified against the code:

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| .gitignore | 29 | `.env*` re-ignores `.env.example`, defeating the `!.env.example` negation (line 26); proven with `git check-ignore -v` | ⚠️ Warning (WR-01) | Pre-existing (line 29 predates this phase). Over-ignores a template — NOT a secret leak; real secrets stay ignored. Hygiene tests probe tracked files and do not catch this direction. |
| luminosity/scripts/push/platform.js | 11, 13 | Duplicated `'use strict';` — second is a dead string expression | ⚠️ Warning (WR-02) | Zero runtime effect; contradicts the file's "extracted verbatim" header. Cosmetic. |
| tests/push/kv-restore.test.cjs | 7 | Unused `readScripts` import | ℹ️ Info (IN-01) | Cosmetic dead import. |

None of these fail a must-have truth; all three are recorded as open review dispositions for the orchestrator to triage.

### Human Verification Required

1. **SC3 user-flow walkthrough** (from 11-06 `<human-check>`, 11-UAT.md all pending)
   **Test:** `vercel dev` in repo root, DevTools Console open; (1) sign in at /luminosity/login; (2) add/edit/delete a test project and client, reload; (3) Invoice Studio: save, reopen from history, export CSV + PDF; (4) Reminders tray: enable push, send test, change both preferences, disable; (5) /admin: unlock, create/reset/disable/enable/delete a test user, reload, Lock Console.
   **Expected:** Each step matches 11-UAT.md; styling unchanged; nothing odd vs. the current production site (which still runs the unsplit files); no console error/404 beyond what production shows.
   **Why human:** real-browser end-to-end + visual parity; 278 VM tests pin module behavior but not the signed-in flow.

2. **Residual-exposure closure (11-01 backstop)**
   **Test:** Submit `$S/github-support-request.txt` at support.github.com; ask GitHub to delete/detach refs/pull/1..3/head, run GC, clear cached views. Confirm before publishing v0.1.3-alpha.
   **Expected:** Pull refs no longer serve pre-purge commits (ls-remote still shows 2d3552e / 6689307 / d7e08ac). Forks, other clones and old Vercel deployments may also hold the data — inventory them with the user.
   **Why human:** GitHub-side deletion is not verifiable by automation; 11-01's prohibition forbids claiming the data is gone from GitHub or everywhere until this closes.

3. **Safety-folder decision**
   **Test:** Decide when to delete `D:/Codespace/Luminosity-purge-safety` (bundle + backup copies + stash patch still contain client data).
   **Expected:** User removes it once the data is no longer needed; until then it stays out of the repo.
   **Why human:** data-retention decision.

4. **unverified-prohibition — human review recommended (judgment tier, non-authoritative LLM-judge verdict)**
   **Test:** Spot-check test fixtures in tests/core, tests/invoices, tests/admin, tests/auth for real client data or real secret values; confirm no assertion was weakened to make a suite pass.
   **Expected:** Fixtures use synthetic data; assertion count/quality unchanged.
   **Why human:** This verification found 0 skipped/todo tests and synthetic probe names, but fixture contents are a judgment-tier prohibition — flagged, never silently passed.

### Gaps Summary

No blocking gaps. All five roadmap success criteria that are programmatically verifiable (SC1, SC2, SC4, SC5) are verified against the codebase with direct evidence; the two that are not (SC3 user flow, residual GitHub-side exposure) are routed to human verification per the ordered decision tree. Status is **human_needed**, not `passed`, because the human verification section is non-empty.

Three non-blocking review findings (WR-01, WR-02, IN-01) remain open for triage; none fails a must-have.

---

_Verified: 2026-12-30T06:53:43Z_
_Verifier: the agent (gsd-verifier)_
