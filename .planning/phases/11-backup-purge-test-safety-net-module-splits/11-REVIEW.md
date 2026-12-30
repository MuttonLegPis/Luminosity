---
phase: 11-backup-purge-test-safety-net-module-splits
reviewed: 2026-12-30T02:36:47Z
depth: standard
files_reviewed: 41
files_reviewed_list:
  - .gitignore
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
findings:
  critical: 0
  warning: 2
  info: 1
  total: 3
  necessity: 0
status: issues_found
---

# Phase 11: Code Review Report

**Reviewed:** 2026-12-30T02:36:47Z
**Depth:** standard
**Files Reviewed:** 41
**Status:** issues_found

## Summary

Adversarial review of all 41 non-`.planning` files changed in `bfe2508..HEAD`. Phase 11 is a behavior-preserving maintenance phase: monolith splits (admin inline script → `admin/*.js` + `admin.css`, `core/db.js` → `core/db/*.js`, `invoices/app.js` → `invoices/*.js`, `push/client.js` → `push/*.js`), ignore/deploy hygiene, and characterization-test safety nets.

The splits themselves hold up under machine verification, not just "tests pass":

- **Verbatim-ness proven per function**: declared-function sets match the old sources exactly (admin 21/21, core/db 88/88, invoices 88/88, push 44/44, zero added/removed), and every function body matches the old source after whitespace normalization — with exactly two intentional, documented deviations in admin (`apiRequest` reads the private `secret`, `lockConsole` calls `setSecret('')`), both part of the T-11-18 secret-encapsulation design. Every `secret` read/write site was checked for consistent conversion: no getter is exposed on `window.LuminosityAdmin`.
- **`admin.css` is identical** to the old inline `<style>` block (comment/whitespace-insensitive, 16,158 chars; 110/110 selectors, none missing or added).
- **Namespace wiring is closed** in all four domains: every destructured name is published by an earlier-loaded file per the HTML/`_paths.cjs` load orders, and every `N.x`/`P.x` reference is published somewhere. `bindToolbar`'s `window.slideTransitionToTracker` binding (export.js:252-254) runs from app.js:136 after app.js assigns it (app.js:89) — safe.
- **All 35 JS-referenced element ids exist in the post-extraction `admin.html`**; script placement (end of body, after all markup) matches the old inline position; the title em dash is a clean U+2014, not mojibake.
- **Test harnesses are genuine**: real scripts run in `vm` via the shared `runScripts` loader with mocked Supabase/DOM; `process.env` and `globalThis.fetch` stubs are snapshot/restored per test (`t.after`); PINNED markers were spot-checked against the actual code (invoice-id 5-retry give-up, logo fallback, tombstone-flush ordering) and match. `npm test` exits 0 across all seven suites.
- **Necessity assessed** (standard depth): 0 findings. The only over-defensive guards observed (`typeof window !== 'undefined'`, silent `catch (e) {}` in `invoices/data.js`) live in code moved verbatim from the old monolith — pre-existing patterns the behavior-preserving mandate requires keeping, not new phantom defenses.

Two warnings and one info item remain: a pre-existing-but-in-scope `.gitignore` rule that silently defeats its own negation (with a blind spot in the new hygiene tests), and a duplicated `'use strict';` extraction artifact in `push/platform.js` that falsifies that file's own "extracted verbatim" header. No security vulnerabilities, no data-loss paths, no blockers found.

## Warnings

### WR-01: `.gitignore` line 29 (`.env*`) re-ignores `.env.example`, defeating the `!.env.example` negation on line 26

**File:** `.gitignore:24-29`
**Issue:** Git applies the *last* matching pattern, so the order matters: line 25 (`.env.*`) matches `.env.example`, line 26 (`!.env.example`) un-ignores it — then line 29 (`.env*`) matches it again and re-ignores it. Proven with `git check-ignore -v .env.example` → `.gitignore:29:.env*`. Consequences: (1) the whitelist intent of line 26 is dead — the example template can never be committed, and a developer creating `.env.example` gets a silent `git add` refusal ("paths are ignored by one of your .gitignore files"); (2) the phase's new `tests/site/hygiene.test.cjs` (lines 22-27) probes tracked files against every env pattern *except* `.env.example`, so no test catches this. Provenance note: line 29 predates this phase (the phase diff only appended `backups/` + `Exported JSONs/` at lines 34-36), but the file is in the review scope and this block is exactly what the phase's SECR-06/T-11-08 hygiene work governs. Real secrets (`.env`, `.env.local`) remain correctly ignored — this is a robustness/maintainability defect, not a leak.
**Fix:** Move the negation below the broad pattern so it is the last match:

```gitignore
# Environment & local secrets
.env
.env.*
env variables.txt
.vercel
.env*
!.env.example
```

Then optionally extend `hygiene.test.cjs` with a positive probe asserting `.env.example` is *not* ignored (e.g. `git check-ignore -q .env.example` must exit non-zero) so the regression can't silently return.

### WR-02: Duplicated `'use strict';` directive in `push/platform.js` — extraction artifact that falsifies the file's "verbatim" header

**File:** `luminosity/scripts/push/platform.js:11-13`
**Issue:** The IIFE contains `'use strict';` twice (lines 11 and 13, separated by a blank line). The second occurrence is not a directive prologue — it is a dead string-expression statement with zero runtime effect — but it is a copy-paste artifact introduced by this phase: the old `push/client.js` at `bfe2508` had exactly one directive, and a repo-wide scan confirms `platform.js` is the only split file with two. The file's own header claims "Extracted verbatim from push/client.js (DEBT-07, plan 11-05)"; the phase's entire contract is verbatim, behavior-preserving extraction, so a proven deviation from that claim is a maintainability defect, not a style nit — future verbatim-diff tooling will keep flagging it, and readers cannot tell whether the duplicate is intentional.
**Fix:** Delete the second directive:

```js
(function (window) {
  'use strict';

  const PUSH_OWNER_USER_KEY = 'luminosity:push_owner_user_id';
```

## Info

### IN-01: Unused `readScripts` import left behind by the loader migration in `kv-restore.test.cjs`

**File:** `tests/push/kv-restore.test.cjs:7`
**Issue:** The phase diff replaced `fs.readFileSync(DB_JS, 'utf8')` with `runScripts(sandbox, DB_SCRIPTS)`, but the destructure still imports `readScripts`, which is never used in the file (verified: single occurrence at line 7). Cosmetic — no reliability impact — but it is dead code introduced by this phase's mechanical migration.
**Fix:** `const { SCHEMA_SQL, DB_SCRIPTS, runScripts } = require('../_paths.cjs');`

---

_Reviewed: 2026-12-30T02:36:47Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_