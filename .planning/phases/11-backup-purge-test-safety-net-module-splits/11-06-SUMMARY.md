---
phase: 11-backup-purge-test-safety-net-module-splits
plan: 06
subsystem: infra
tags: [module-split, refactor, verbatim-move, invoices, admin, css-extraction, namespace, secrets]

# Dependency graph
requires:
  - phase: 11-backup-purge-test-safety-net-module-splits
    provides: "11-02: shared test loader tests/_paths.cjs (script lists, runScripts); 11-03/11-04: characterization suites completing the seven-suite 277-test floor; 11-05: db/push namespace-split pattern (first helper creates the namespace, later helpers extend it, entry file loaded last)"
provides:
  - "luminosity/scripts/invoices/{state,form,data,export}.js helpers behind the 340-line invoices/app.js entry; window.InvoiceStudio carries the reassigned values as properties (settings, invoice, savedClients, draftSaveTimer, suppressDraftAutosave, isHydrated); the four invoice window globals unchanged (DEBT-06)"
  - "luminosity/styles/admin.css (450 lines, verbatim) + luminosity/scripts/admin/{state,users,app}.js under window.LuminosityAdmin; admin.html keeps zero inline style/script content, style attributes or event handlers; the admin secret is closure-private in state.js with N.setSecret(value) write-only access (DEBT-08, T-11-18)"
  - "Both pages load plain root-absolute tags in dependency order (invoices: state, form, data, export, app; admin: state, users, app), no defer/async; INVOICES_SCRIPTS and ADMIN_SCRIPTS in tests/_paths.cjs pin the order"
affects: [future phases editing invoice or admin code, phase 12-14 defect follow-ups]

# Actuals (#2632) — estimateTokens scale (chars/4) over diff + files read + verification output.
actuals:
  tokens: 135000
  basis: touched
  tasks: 3
  commits: 3
  plan_head_before: aaf2caad4ce93ec6fb5384999af799b5a22d140c
  plan_head_after: 1d95b12b0f64221ce6ce7d76487fb3ab63812436

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Namespace chain: the first helper creates window.InvoiceStudio / window.LuminosityAdmin; later files take it as const N = window.X and publish cross-file names back via an end-of-file export block — mirrors tracker/state.js and the 11-05 db/push splits"
    - "Verbatim line-slice moves: throwaway builders outside the repo cut exact line ranges with boundary assertions; a string/comment/template/regex-aware scanner wires cross-file references, and a strip-and-compare self-check proves every non-inserted line equals the original"
    - "Bindings reassigned across files live as namespace properties (N.name) read at the moment of use, never destructured at file load"
    - "Write-only secret: closure-private let with a setter on the namespace and no getter (T-11-18)"

key-files:
  created:
    - luminosity/scripts/invoices/state.js
    - luminosity/scripts/invoices/form.js
    - luminosity/scripts/invoices/data.js
    - luminosity/scripts/invoices/export.js
    - luminosity/styles/admin.css
    - luminosity/scripts/admin/state.js
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/admin/app.js
  modified:
    - luminosity/scripts/invoices/app.js
    - luminosity/invoices.html
    - admin.html
    - tests/_paths.cjs
    - tests/site/script-order.test.cjs

key-decisions:
  - "Invoice split: state.js keeps the original IIFE shape; settings, invoice, savedClients, draftSaveTimer, suppressDraftAutosave and isHydrated become InvoiceStudio properties read/written as N.name everywhere; forward refs (persistInvoiceDraft, updateMobileSheetScale, saveCurrentInvoiceToHistory, startNewInvoice, export/importAllDataBackup, switchTab, exportInvoiceByIdAsPDF, clearIncomingProjectStaging) read as N.name at the moment of use"
  - "Admin split: admin.css is the verbatim 450-line style content (no banner header, matching sibling tracker.css/invoices.css); the inline IIFE becomes admin/{state,users,app}.js with lockConsole and fetchUsersList kept together in users.js and bootstrapAdminSession verbatim in app.js (loaded last)"
  - "Admin secret (T-11-18): closure-private let in admin/state.js, apiRequest is its only reader; the five write sites (lockConsole, unlock submit, gate clear x2, bootstrapAdminSession) call N.setSecret(value); no getter on the namespace"
  - "ADMIN_SCRIPTS pins the three admin files; script-order.test.cjs adminJsEntries auto-enforces their order, plus a new assertion that admin.html carries zero inline content; characterization tests under tests/admin/ and tests/invoices/ untouched"

requirements-completed: [DEBT-06, DEBT-08]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "invoices/app.js (1,871 lines) split verbatim into state/form/data/export helpers behind the 340-line app.js entry; the four invoice window globals and every characterization test unchanged and passing (DEBT-06)"
    requirement: DEBT-06
    verification:
      - kind: unit
        ref: "npm test — tests/invoices/app.test.cjs characterization unchanged; all seven suites, 278 tests, 0 fail"
        status: pass
    human_judgment: false
  - id: D2
    description: "admin.html externalized: 450-line admin.css + three window.LuminosityAdmin scripts in dependency order as plain tags; zero inline style/script content, style attributes or event handlers; admin secret closure-private with N.setSecret(value) write-only (DEBT-08, T-11-18)"
    requirement: DEBT-08
    verification:
      - kind: unit
        ref: "npm test — tests/admin/console.test.cjs unchanged and passing; tests/site/script-order.test.cjs pins order + new inline-content assertion (278 tests, 0 fail); inline count 0; git diff --quiet vercel.json luminosity/sw.js"
        status: pass
    human_judgment: false
  - id: D3
    description: "End-to-end backstop: the user can sign in, manage projects and clients, create and export an invoice, change push alerts and use /admin as before, with no new console errors"
    verification: []
    human_judgment: true
    rationale: "Needs a real signed-in browser, push permission, a file download and visual comparison with production — automation cannot establish it. Recorded as PENDING per workflow.verifier: false; steps and expected results below."

# Metrics
duration: 29min
completed: 2026-12-30
status: complete
---

# Phase 11 Plan 06: Invoice Split & Admin Externalization Summary

**invoices/app.js (1,871 lines) split verbatim into five window.InvoiceStudio helpers, and admin.html externalized into a 450-line admin.css plus three window.LuminosityAdmin scripts with the admin secret closure-private and write-only**

## Performance

- **Duration:** 29 min
- **Started:** 2026-12-30T01:55:00Z (estimated — earliest throwaway artifact 01:55:47Z)
- **Completed:** 2026-12-30T02:24:00Z
- **Tasks:** 3
- **Files modified:** 13 (8 created, 5 modified; +2,886/−2,675 across the three task commits)

## Accomplishments

- **DEBT-06 (invoices):** `invoices/app.js` (1,871 lines) split verbatim into `state.js` (288: storage, constants, settings/invoice/savedClients, date and item helpers, ID generation, formatting, escapeHtml, logo, settings merge), `form.js` (544: line items, preview, draft autosave, client select, field and settings binding, notices, flashButton), `data.js` (501: backup, history, CSV, db controls, printInvoiceCleanly, dbSort/dbSearch) and `export.js` (317: PDF, new invoice, mobile scale/mode, toolbar, tabs) behind the 340-line `app.js` entry (flushPendingDraftSave, slideTransitionToTracker, init). `window.InvoiceStudio` is created by state.js; reassigned values live as namespace properties; the four invoice window globals are unchanged.
- **DEBT-08 (admin):** admin.html's 450-line inline `<style>` moved verbatim to `luminosity/styles/admin.css`, linked root-absolute where the block stood; the 607-line inline IIFE split into `admin/state.js` (191), `admin/users.js` (184) and `admin/app.js` (303) under `window.LuminosityAdmin`, loaded as three plain root-absolute tags at the end of body. admin.html (1,268 → 211 lines) keeps zero inline style/script content, style attributes or event handlers; markup, logo path and portal link untouched.
- **Secret privacy (T-11-18):** the admin secret left the `state` object and became a `let` private to `admin/state.js`; `apiRequest` is its only reader; the five write sites (`lockConsole`, unlock submit, gate clear x2, `bootstrapAdminSession`) call `N.setSecret(value)`. No getter exists — `window.LuminosityAdmin` never returns the secret.
- **Order and pins:** invoices.html loads state → form → data → export → app; admin.html loads state → users → app — all plain tags, no defer/async. `INVOICES_SCRIPTS` and `ADMIN_SCRIPTS` in `tests/_paths.cjs` pin both lists; `script-order.test.cjs` auto-enforces page order and gained one new assertion: admin.html carries zero inline content.
- **Zero behavior change proven:** `npm test` green after every task (277 baseline after task 2; 278 after task 3's new assertion, 0 fail), `node --check` passes on all eight scripts, the plan's length/bare-binding verify exits 0 (five invoice files ≤ 600 lines, zero destructured reassigned bindings), the inline count is 0, and `git diff --quiet -- vercel.json luminosity/sw.js` stays quiet. Characterization tests under `tests/admin/` and `tests/invoices/` were not edited.
- **Threat mitigations applied as registered:** T-11-18 (setter-only secret, no getter), T-11-20 (escaping helpers moved verbatim; the 11-03/11-04 escaping tests unchanged), T-11-21 (script-order + file-existence tests pass), T-11-SC (no package installs).

## Task Commits

Each task was committed atomically:

1. **Task 1: End to end — extract invoices/state.js and load it on the invoice page** (tracer) — `55be343` (refactor, +517/−468, 4 files)
2. **Task 2: Extract the form, data and export files** — `d104dfe` (refactor, +1,404/−1,328, 6 files)
3. **Task 3: Move admin CSS and JS out of admin.html and hand over for checking** — `1d95b12` (refactor, +1,150/−1,064, 7 files)

**Plan metadata:** committed separately as `docs(11-06): complete invoice-split and admin-externalization plan`
## Files Created/Modified

| File | Lines | Role |
|------|-------|------|
| `luminosity/scripts/invoices/app.js` | 340 (was 1,871) | entry: flushPendingDraftSave, slideTransitionToTracker, final `init()`; loaded last |
| `luminosity/scripts/invoices/state.js` | 288 | creates `window.InvoiceStudio`; storage, constants, settings/invoice/savedClients, date/item helpers, ID generation, formatting, escapeHtml, logo, settings merge |
| `luminosity/scripts/invoices/form.js` | 544 | line items, preview, draft autosave, client select, field and settings binding, notices, flashButton |
| `luminosity/scripts/invoices/data.js` | 501 | backup, history, CSV, bindDatabaseControls, printInvoiceCleanly, dbSort/dbSearch; re-exports getHistoryIndex |
| `luminosity/scripts/invoices/export.js` | 317 | PDF, new invoice, mobile scale and mode, toolbar, tabs; keeps window.updateMobileSheetScale / window.setMobileMode |
| `luminosity/styles/admin.css` | 450 | the admin `<style>` content, verbatim |
| `luminosity/scripts/admin/state.js` | 191 | creates `window.LuminosityAdmin`; constants, icons, state, dom map, escape, session storage, toast, alerts, formatDateOnly, apiRequest; closure-private secret + `N.setSecret` |
| `luminosity/scripts/admin/users.js` | 184 | users table, fetch, lockConsole, modals, status toggle (lockConsole and fetchUsersList kept together) |
| `luminosity/scripts/admin/app.js` | 303 | event wiring + bootstrapAdminSession verbatim; loaded last |
| `admin.html` | 211 (was 1,268) | markup only: one root-absolute stylesheet link + three plain script tags at end of body |
| `luminosity/invoices.html` | +5 tags | five invoice scripts in dependency order before nothing else runs |
| `tests/_paths.cjs` | +9/−2 | invoice + admin path constants; INVOICES_SCRIPTS five entries; ADMIN_SCRIPTS = the three admin files |
| `tests/site/script-order.test.cjs` | +1 test | "(none yet)" title reworded; new assertion: admin.html has no style element, no src-less script, no `style=` / `on...=` attributes |

## Verbatim-move verification (throwaway checks, outside the repo)

Code was cut, never retyped: boundary lines asserted by banner/text before every cut, and the string/comment/template/regex-aware scanner from the 11-05 builders wired the references.

- **Invoices (tasks 1-2):** wireRegion scanner with `.`-guards wired all 32 cross-region names both directions; verify check confirmed five files ≤ 600 lines and zero destructured reassigned bindings; `getHistoryIndex` re-exported from data.js so state.js's `generateInvoiceId` reads `N.getHistoryIndex()` at call time.
- **Admin (task 3):** nine boundary assertions (style tags, script tags, IIFE open/close, body/html close); a report pass classified every hit of all 27 top-level names by slice; a shadow scan found no parameter or local shadowing a wired name; a strip-and-compare self-check proved every non-inserted line equals the original modulo `N.` wiring. Wiring counts reconcile exactly with the report — the users slice's `state` 12→11 and app's 10→6 are precisely the four `state.secret` write sites converted to `N.setSecret` before wiring.
- **The one anomaly investigated:** `EYE_OPEN_SVG` showed a users-slice hit — genuine: `closeAllModals` resets the eye icon (`dom.toggleResetPassBtn.innerHTML = EYE_OPEN_SVG`), so it is exported and wired; `EYE_OFF_SVG` stays file-local (only `wirePasswordToggle` uses it). The asymmetry is in the original code.
- **Secret sites verified byte-by-byte:** `let secret = '';` in state.js, `secret:` removed from the state object, `'x-admin-secret': secret` as the sole read, exactly five `N.setSecret(` writes, zero remaining `state.secret`.

## Decisions Made

- Invoice reassigned bindings (`settings`, `invoice`, `savedClients`, `draftSaveTimer`, `suppressDraftAutosave`, `isHydrated`) became namespace properties at declaration and everywhere; forward refs read as `N.name` at the moment of use, never destructured at load — a later file's function must not run before an earlier file loads.
- `isExportingPdf`, `invoiceNoticeTimer` and `settingsSaveTimer` stay local to their file (never cross); listeners bound during `init` may pass `N.name` directly since every file has loaded by then.
- admin.css carries no banner header — sibling tracker.css/invoices.css start directly with `:root {`, so the 450 lines moved verbatim.
- users.js/app.js take `const N = window.LuminosityAdmin;` (state.js creates it); app.js gets no export block (loaded last); users.js exports its cross-used subset.
- Tracer gate (task 1): auto mode off, `human_verify_mode=end-of-phase` — the automated-only verify was re-run before expanding to task 2; it passed, so execution continued without a checkpoint.

## Deviations from Plan

None — plan executed exactly as written. No Rule 1-3 auto-fixes were needed: every task's verification passed on the first run after its build.

## Issues Encountered

- The Write tool's output limit truncated the 12.9 KB split3.cjs payload on the first attempt; rebuilt via the incremental write contract (Write first section + sentinel, Edit per section). The script itself ran clean on its first execution.
- PowerShell mangled the unquoted `$base..HEAD` git argument (`rev-list --count` returned 0); re-measured with the literal hash — count 3, base confirmed an ancestor of HEAD.
- The console code page mangled em dashes in Select-String output; the actual bytes of state.js were verified with the read tool instead.
- `tests/admin/console.test.cjs` line 3 still describes "the admin console inline script in admin.html" — now slightly stale, but the plan forbids edits under `tests/admin/`, so it was left untouched.
- Pre-commit hooks launch a background graphify rebuild on every commit — benign, observed on all three task commits.

## Pending Human Check (PENDING — recorded, not yet reported)

Per the plan's `<human-check>` and `workflow.verifier: false`, this check may not be collected automatically. It is recorded here as **PENDING** until the user reports a result.

**Steps (plan 11-06, task 3):**

> Run `vercel dev` in the repo root (a plain static server has no /api). With DevTools Console open: 1. Sign in at /luminosity/login. 2. Add, edit and delete a test project and a test client; reload. 3. Open a project in Invoice Studio, save the invoice, open it from the history list, export CSV and PDF. 4. In the Reminders tray enable push alerts, send a test, change both preferences, disable. 5. At /admin unlock, create a test user, reset its password, disable and enable it, delete it, reload, then Lock Console. Compare anything odd with the current production site, which still runs the unsplit files.

**Expected results:**

> 1: tracker loads and the cloud indicator shows connected. 2: changes persist after reload. 3: the invoice is prefilled from the project, saved, listed, and both files download. 4: a notification arrives and the preferences survive a reload. 5: each action shows its toast, the reload keeps the console unlocked, locking returns to the gate and the page is styled as before. Throughout: no console error or 404 that production does not also show.

**Status: PENDING** — awaiting the user's result.

## User Setup Required

None — no external service configuration, no package installs (T-11-SC: none needed).

## Next Phase Readiness

- Phase 11's module splits are complete (db and push in 11-05, invoices and admin in 11-06). Every split file sits well under the 600-line ceiling (largest: form.js at 544).
- Future invoice/admin work edits the helper files, not the monoliths; `window.InvoiceStudio` / `window.LuminosityAdmin` are the extension points, and the admin secret stays behind `N.setSecret`.
- The 278-test floor, the script-order pins and the new inline-content assertion are the standing regression gate for any follow-up touching these modules.
- The only outstanding item for this plan is the pending human check above (ROADMAP success criteria 3 and 4).

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*

## Self-Check: PASSED

- All eight split files (`invoices/{state,form,data,export}.js`, `styles/admin.css`, `admin/{state,users,app}.js`) and this SUMMARY exist on disk.
- Task commits `55be343`, `d104dfe`, `1d95b12` are ancestors of HEAD.
- Stub scan: the only hit is a legitimate `placeholder=` form-hint attribute in form.js (moved verbatim); no stubs.
- Threat-surface scan: no security-relevant surface beyond the plan's threat register; the admin-secret surface is T-11-18, mitigated (setter only, no getter — verified byte-by-byte).
- `uat.classify-coverage`: 3 deliverables — D1/D2 auto-passed (every verification `pass`), D3 routed to a human (`human_judgment`), no errors.
- Broken-windows ledger: `.planning/WINDOWS.md` does not exist — append skipped (ledger is optional/best-effort). No stubs, skipped tests or unrun verifies; the pending human check is the designed handoff, recorded above.