# Phase 11: Backup Purge, Test Safety Net & Module Splits - Context

**Gathered:** 2026-12-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Permanently purge client backup JSONs (`backups/`) from git history across all branches and tags while keeping local copies safe, add a zero-dependency characterization test safety net across the untested app surfaces (`db.js`, `invoices/app.js`, `tracker/*`, `admin.html`, `api/admin/users.js`, `api/auth/*`, plus `SECR-06` and `DEBT-09` contract guards), and split the four oversized files (`luminosity/scripts/core/db.js`, `luminosity/scripts/invoices/app.js`, `luminosity/scripts/push/client.js`, and `admin.html`) with zero behavior change.

Execution order is locked by `ROADMAP.md`: (1) standalone gated backup purge, (2) characterization tests passing against the unsplit code via `tests/_paths.cjs`, (3) admin extraction and module splits with zero behavior change. New features (invoicing fixes, CSP/cookie hardening, mobile redesign) belong in Phases 12–14.

</domain>

<decisions>
## Implementation Decisions

### Backup Purge & Branch Cleanup
- **D-01:** Keep the local backup JSON files in `backups/` inside the repository folder (gitignored and deploy-excluded), and copy them to a temporary safety directory outside the repo during the git history rewrite.
- **D-02:** Rewrite ALL local and remote branches (`main`, `v0.1.3-alpha`, `v0.1.2-alpha`, `secure-login`, `UI-and-Bugfixes`, `backend-test`, `origin/V1.0`, `origin/master`) and tags (`v0.1.2`) to scrub `backups/` from history without deleting any branches — **Reversibility:** one-way — force-pushing rewritten commit history across all branches and tags invalidates existing commit hashes and requires other clones to re-clone.
- **D-03:** Remove `backups/studio-backup-2026-09-23 (1).json` locally only if it is byte-identical to `backups/studio-backup-2026-09-23.json`; otherwise keep all 5 local files untouched.
- **D-04:** Before any force-push to `origin`, present a full pre-push audit confirmation gate showing: zero `backups/` hits across all rewritten refs, file count and byte sizes of the local `backups/` files, and the exact force-push commands to be run; execute the force-push only after explicit user confirmation.
- **D-13:** Purge `Exported JSONs/` from history as well as `backups/` (widens D-02; confirmed by the user during planning on 2026-12-30). The two client exports there are in the history of every branch and tag. The D-04 audit gate must show zero hits for both paths.
- **D-14:** Force-push only refs that already exist on `origin`: `main`, `V1.0`, `master`, `secure-login`, `v0.1.2-alpha` and tag `v0.1.2`. Rewrite the local-only branches (`v0.1.3-alpha`, `UI-and-Bugfixes`, `backend-test`) locally but do not publish them. The D-04 gate must state that pushing `v0.1.2-alpha` also publishes 7 unpushed local commits.
- **D-15:** `stash@{0}` contains the backup files. Save its changes outside `backups/` and `Exported JSONs/` as a patch file outside the repo, verify the patch is saved, then drop the stash.

### Module Split Boundaries & Structure
- **D-05:** Extract `admin.html` CSS into `luminosity/styles/admin.css`, matching `luminosity/styles/tracker.css` and `luminosity/styles/invoices.css`.
- **D-06:** Keep the existing entry files (`luminosity/scripts/core/db.js`, `luminosity/scripts/invoices/app.js`, `luminosity/scripts/push/client.js`) as the final assembler/public facade for each domain, with helper modules alongside them (e.g. `core/db/*.js`, `invoices/*.js`, `push/*.js`) loaded in `<script>` order.
- **D-07:** Use coarse, cohesive splits — roughly 3 to 5 focused files per domain (~300–500 lines each) — to keep HTML `<script>` lists short and maintainable while preserving all public globals (`window.StudioDB`, `window.LuminosityPush`, `window.TrackerApp`, etc.).
- **D-08:** Extract 100% of inline `<style>` and `<script>` blocks out of `admin.html` into `luminosity/styles/admin.css` and `luminosity/scripts/admin/` in Phase 11, leaving zero inline CSS or JS in `admin.html` (directly preparing for Phase 13 CSP hardening).

### Test Suite Layout & Characterization Depth
- **D-09:** Organize new tests into domain folders mirroring the app (`tests/core/`, `tests/invoices/`, `tests/tracker/`, `tests/admin/`, `tests/auth/`, alongside existing `tests/push/` and `tests/site/`), with per-domain npm scripts in `package.json` and `npm test` running every suite.
- **D-10:** Verify and strengthen the `DEBT-09` service worker push-only contract (no `fetch` handler, no Cache API usage) inside the existing `tests/push/sw.test.cjs` rather than creating a separate file.
- **D-11:** Write behavior-focused characterization tests for browser modules (`invoices`, `tracker`, `admin`) using `node:vm` harnesses with stubbed DOM/localStorage/fetch (matching `tests/push/tray.test.cjs`), asserting state transitions, money math, rendered outputs, handoff payloads, and API calls without brittle full-HTML snapshots.
- **D-12:** Add ordered script-list entries and a small shared loader helper in `tests/_paths.cjs` so multi-file browser domains (`db`, `invoices`, `push`, `admin`) run identically in `node:vm` before and after each module split with one central place to update.

### the agent's Discretion
- **Secret & deploy hygiene guard (`SECR-06`):** User skipped discussion of this area to move straight to planning. Choose appropriate test placement (e.g. `tests/site/` or `tests/security/`) and assert that `.gitignore` and `.vercelignore` cover `.env`, `.env.*`, `env variables.txt`, and `backups/`, and that `git ls-files` reports zero tracked files matching those secret/backup patterns.
- **History-rewrite tooling:** Choose between installing/running `git-filter-repo` or `git filter-branch` (whichever works cleanly on Windows PowerShell without leaving backup refs behind), ensuring all refs/tags are scrubbed cleanly.
- **Exact helper filenames & internal namespace hooks** inside `core/db/`, `invoices/`, `push/`, and `admin/` within the coarse 3–5 file guideline.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone & Phase Scope
- `.planning/PROJECT.md` — Core value, constraints, and architecture history
- `.planning/REQUIREMENTS.md` — Phase 11 requirements (`SECR-01`, `SECR-06`, `TEST-01`–`TEST-04`, `DEBT-05`–`DEBT-09`)
- `.planning/ROADMAP.md` — Phase 11 goal, success criteria, and locked 3-stage plan order

### Codebase Mapping & Concerns
- `.planning/codebase/CONCERNS.md` — Exact inventory of `backups/` files, monolithic files, fragile areas (`db.js` sync/pending-delete/migration, invoice IDs/handoff, `sw.js` push-only contract), and test coverage gaps
- `.planning/codebase/TESTING.md` — `node --test` + `.test.cjs` conventions, `node:vm` harness pattern, `req._env`/`req._fetchImpl` injection points, forbidden-API tripwires
- `.planning/codebase/STRUCTURE.md` — Directory layout, script load order, and `luminosity/` domain organization

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `tests/_paths.cjs` — Central path registry used by every test file; extend with ordered script-list arrays / helper for split domains.
- `tests/push/preferences.test.cjs` — Canonical `createMockRes()` and `createKvFetch()` factories plus `req._env` / `req._fetchImpl` injection pattern for `api/push/*` handler tests. Correction (planning, 2026-12-30): `api/admin/users.js` and `api/auth/*` do not support these injection points; their tests must stub `process.env` and `globalThis.fetch` and restore them.
- `tests/push/tray.test.cjs` — Canonical `node:vm` browser harness + `createElement()` DOM stub pattern for `invoices`, `tracker`, and `admin` tests.
- `tests/push/sw.test.cjs` — Existing service worker test suite with `Object.defineProperty` forbidden-API tripwires (`indexedDB`, `caches`) to extend/verify for `DEBT-09`.

### Established Patterns
- Zero-build static IIFE modules attaching to `window.*` globals (`window.StudioDB`, `window.LuminosityAuth`, `window.LuminosityPush`, `window.TrackerApp`), loaded via ordered `<script>` tags.
- `luminosity/scripts/tracker/` (`state.js` → `render.js` → `modals.js` → `clients.js` → `reminders.js` → `io.js` → `app.js`) paired with `luminosity/styles/tracker.css` is the reference split pattern.
- `package.json` uses zero test-framework dependencies (`node --test`, Node >= 22) and `node:assert/strict`.

### Integration Points
- `luminosity/tracker.html`, `luminosity/invoices.html`, `luminosity/index.html`, and `admin.html` `<script>` / `<link>` tags must load the split helper modules in dependency order before each domain's entry/assembler file.
- `.gitignore` (currently missing `backups/`) and `.vercelignore` (already includes `backups`, `.env`, `.env.*`, `env variables.txt`) are the enforcement targets for `SECR-01` and `SECR-06`.
- `package.json` `scripts.test` orchestrates all test suites.

</code_context>

<specifics>
## Specific Ideas

- Keep all 5 local files in `backups/` safe, only deleting `studio-backup-2026-09-23 (1).json` if byte-identical to `studio-backup-2026-09-23.json` (note: scouted sizes were 93,514 vs 90,828 bytes, so they are distinct and should both be preserved unless proven identical).
- Full pre-push audit gate before any force-push to `origin`.
- Extract 100% of inline CSS and JS from `admin.html` now so Phase 13 CSP hardening has zero leftover inline blocks on the admin page.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 11-backup-purge-test-safety-net-module-splits*
*Context gathered: 2026-12-30*
