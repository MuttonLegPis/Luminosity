# Phase 11: Backup Purge, Test Safety Net & Module Splits - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-30
**Phase:** 11-Backup Purge, Test Safety Net & Module Splits
**Areas discussed:** Backup purge & branch cleanup, Module split boundaries & structure, Test suite layout & characterization depth (Secret & deploy hygiene guard skipped by user to move to planning)

---

## Backup purge & branch cleanup

### Q1: Local backup file location after git history purge
| Option | Description | Selected |
|--------|-------------|----------|
| Keep in `backups/` (gitignored) + temporary safety copy outside repo | Matches SECR-01 "local files are kept" with pre-purge safety copy outside repo | ✓ |
| Move permanently outside the repo | Still gitignore `backups/` in case new ones land there | |
| Permanent copy in both locations | Keep both gitignored `backups/` and external copy permanently | |

**User's choice:** Keep `backups/` in the repo folder (gitignored) + temporary safety copy outside the repo during the rewrite

### Q2: Handling of older local and remote branches
| Option | Description | Selected |
|--------|-------------|----------|
| Rewrite ALL branches and tags | Scrub `backups/` from every local/remote branch and tag (`v0.1.2`) without deleting any | ✓ |
| Rewrite active refs and delete obsolete legacy branches | Rewrite `main`, `v0.1.3-alpha`, `v0.1.2` tag; delete older branches locally & on origin | |
| Rewrite active refs and delete obsolete remote branches only | Keep local legacy branches, delete remote legacy branches | |

**User's choice:** Rewrite ALL branches and tags so nothing is lost, only scrubbed of `backups/`

### Q3: Duplicate local backup file handling
| Option | Description | Selected |
|--------|-------------|----------|
| Keep all 5 local files untouched | Preserve byte-for-byte as-is | |
| Delete `studio-backup-2026-09-23 (1).json` only if byte-identical | Remove duplicate only if byte-identical to `studio-backup-2026-09-23.json` | ✓ |

**User's choice:** Delete `studio-backup-2026-09-23 (1).json` locally only if it is byte-identical to `studio-backup-2026-09-23.json`
**Notes:** Scout showed lengths of 93,514 vs 90,828 bytes, so executor will verify byte-equality and preserve both if distinct.

### Q4: Pre-force-push confirmation gate
| Option | Description | Selected |
|--------|-------------|----------|
| Full pre-push audit | Zero `backups/` hits across all rewritten refs + local file count/size check + exact force-push commands | ✓ |
| Minimal confirmation | Confirm zero `backups/` hits and ask go/no-go | |
| Local rewrite only | Print force-push commands for manual execution | |

**User's choice:** Full pre-push audit: zero `backups/` hits across all rewritten refs + file count/size check of local `backups/` + exact force-push commands to run

---

## Module split boundaries & structure

### Q1: Extracted `admin.html` stylesheet location
| Option | Description | Selected |
|--------|-------------|----------|
| `luminosity/styles/admin.css` | Matches `tracker.css` and `invoices.css` under `luminosity/styles/` | ✓ |
| `admin.css` at repo root | Co-located next to root `admin.html` | |

**User's choice:** `luminosity/styles/admin.css`

### Q2: Split file structure for `db.js`, `invoices/app.js`, and `push/client.js`
| Option | Description | Selected |
|--------|-------------|----------|
| Keep existing entry files as final assembler/facade | Helper modules alongside them (`core/db/*.js`, `invoices/*.js`, `push/*.js`) loaded in `<script>` order | ✓ |
| Replace entry files completely with flat peer modules | Update all HTML script tags and `tests/_paths.cjs` | |

**User's choice:** Keep existing entry files (`core/db.js`, `invoices/app.js`, `push/client.js`) as the final assembler/facade, with helper modules alongside them loaded via `<script>` tags in order

### Q3: Split granularity
| Option | Description | Selected |
|--------|-------------|----------|
| Coarse, cohesive splits (3–5 files per domain, ~300–500L each) | Keeps HTML `<script>` lists short and clear | ✓ |
| Fine-grained splits (6–8 files per domain, ~150–250L each) | Mirrors tracker's 7-file split | |

**User's choice:** Coarse, cohesive splits — 3 to 5 focused files per domain (~300–500 lines each)

### Q4: `admin.html` inline CSS/JS extraction completeness
| Option | Description | Selected |
|--------|-------------|----------|
| Extract 100% of inline `<style>` and `<script>` now | Zero inline JS/CSS left, ready for Phase 13 CSP | ✓ |
| Extract main blocks only | Leave small bootstrap inline scripts until Phase 13 | |

**User's choice:** Extract 100% of inline `<style>` and `<script>` from `admin.html` now

---

## Test suite layout & characterization depth

### Q1: Test directory layout and npm scripts
| Option | Description | Selected |
|--------|-------------|----------|
| Domain folders mirroring the app | `tests/core/`, `tests/invoices/`, `tests/tracker/`, `tests/admin/`, `tests/auth/`, `tests/push/`, `tests/site/` + per-domain npm scripts | ✓ |
| Compact layout | Keep `tests/push/` & `tests/site/`, add one `tests/app/` folder | |

**User's choice:** Domain folders mirroring the app with per-domain npm scripts and `npm test` running all of them

### Q2: `DEBT-09` service worker push-only contract location
| Option | Description | Selected |
|--------|-------------|----------|
| Verify and strengthen inside existing `tests/push/sw.test.cjs` | Already uses forbidden-API tripwires for `sw.js` | ✓ |
| Add a separate `tests/push/sw-contract.test.cjs` | Dedicated file specifically for `DEBT-09` | |

**User's choice:** Verify and strengthen inside existing `tests/push/sw.test.cjs`

### Q3: Characterization depth for browser UI modules
| Option | Description | Selected |
|--------|-------------|----------|
| Behavior-focused `node:vm` harnesses | Stubbed DOM/localStorage/fetch testing real state transitions, money math, rendered outputs, handoff payloads, API calls without brittle full-HTML snapshots | ✓ |
| Pure-logic + static HTML assertions only | Skip simulating DOM events/rendering in `node:vm` | |

**User's choice:** Behavior-focused `node:vm` harnesses (stubbed DOM/localStorage/fetch, matching `tests/push/tray.test.cjs`)

### Q4: Loading multi-file browser domains across pre-split and post-split steps
| Option | Description | Selected |
|--------|-------------|----------|
| Ordered script-list entries / shared loader helper in `tests/_paths.cjs` | Single central place to update so tests run identically before and after splits | ✓ |
| Update individual test files' `vm.runInContext` calls directly | Edit each test file when splits land | |

**User's choice:** Add ordered script-list entries / a small loader helper in `tests/_paths.cjs`

---

## the agent's Discretion

- **Secret & deploy hygiene guard (`SECR-06`):** User skipped Area 4 to move directly to planning; agent will enforce `.gitignore`, `.vercelignore`, and `git ls-files` checks for `.env`, `.env.*`, `env variables.txt`, and `backups/`.
- **History-rewrite tooling:** Agent/planner chooses between `git-filter-repo` and `git filter-branch` for clean Windows execution.
- **Exact helper filenames** inside `core/db/`, `invoices/`, `push/`, and `admin/` within the 3–5 file coarse split guideline.

## Deferred Ideas

None — discussion stayed within phase scope.
