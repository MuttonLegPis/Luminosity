---
phase: 11-backup-purge-test-safety-net-module-splits
plan: "01"
subsystem: infra
tags: [git-history-rewrite, force-push, backups, secrets, sha256, vercelignore]

requires: []
provides:
  - "backups/ and Exported JSONs/ purged from the history of every published branch and tag; local files kept and hash-verified"
  - ".gitignore and .vercelignore rules excluding the client export folders from version control and deploys"
affects: [git-history, deploys, client-data-handling, phase-11-test-plans]

actuals:
  tokens: 44000
  basis: touched
  tasks: 4
  commits: 2

tech-stack:
  added: []
  patterns:
    - "hash-verified safety copy plus recovery bundle stored outside the repo before any rewrite"
    - "rewrite only inside a scratch bare repo; main-repo refs moved by CAS update-ref after a tree-gate equality check"
    - "fresh-clone remote verification asserting the exact published branch and tag set"

key-files:
  created: []
  modified: [.gitignore, .vercelignore]

key-decisions:
  - "Force-push authorized only by the user's own gate reply (verbatim: push); the blocking-human gate was never auto-approved"
  - "Built-in git filter-branch confined to the scratch repo; git-filter-repo not installed, per plan"
  - "GitHub Support request written outside the repo because old commit shas can still fetch the data"

requirements-completed: [SECR-01]

coverage:
  - id: D1
    description: "No commit reachable from any published branch or tag contains backups/ or Exported JSONs/, proven on a fresh GitHub clone"
    requirement: SECR-01
    verification:
      - kind: other
        ref: "bash D:/Codespace/Luminosity-purge-safety/verify-remote.sh (fresh clone: exact ref set, zero commits or objects under the purged paths)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The 5 local backup files are kept with their original SHA-256 values, git-ignored, deploy-excluded, with a hash-verified copy outside the repo"
    requirement: SECR-01
    verification:
      - kind: other
        ref: "sha256sum -c backups.sha256 (5x OK, re-run after gc) plus .gitignore and .vercelignore entries verified by grep"
        status: pass
    human_judgment: false
  - id: D3
    description: "GitHub-side residual cleanup: pull request refs, cached views, forks, other clones and earlier Vercel deployments"
    verification: []
    human_judgment: true
    rationale: "GitHub Support must delete or detach refs/pull/*/head, run GC and clear cached views (T-11-06 disposition: transfer). The user submits github-support-request.txt at support.github.com and confirms before v0.1.3-alpha is published. Automation cannot verify GitHub-side deletion."

duration: 46min
completed: 2026-12-30
status: complete

commits: 2
plan_head_before: b2b508cd847d00958acf24b3313d0714e533d5ec
plan_head_after: bc30c6fefd5ba31134e04879a9efd1fb9129dfb7
---

# Phase 11 Plan 01: Gated Backup Purge Summary

**History of every published branch and tag rewritten to exclude `backups/` and `Exported JSONs/` (client business data), force-pushed only after the user's explicit gate reply, verified clean on a fresh GitHub clone, with the GitHub-side residual transferred to GitHub Support via a drafted request**

## Performance

- **Duration:** ~46 min (multi-session; includes the Task 3 human-gate wait)
- **Started:** 2026-12-29T23:05:54Z
- **Completed:** 2026-12-29T23:52:00Z (approximate)
- **Tasks:** 4
- **Files modified:** 2 (`.gitignore`, `.vercelignore`)

## Task 3 gate record (blocking-human, never auto-approved)

- The audit (`$S/audit.txt`) showed the user the exact force-push commands and the full pre-push remote image, including the three live pull-request refs.
- The user's own reply, verbatim: **"push"**
- No automatic approval was used. The push proceeded only after this reply.

## Accomplishments

- **Task 1 (D-01, D-03, D-15):** hash-verified safety copy of the 5 backup files, a recovery bundle of all refs, and the stash patch saved outside the repo before any rewrite; working tree and status proven unchanged. No commit by design.
- **Task 2 (D-02, D-13, D-14):** untracked `backups/`, added `.gitignore` and `.vercelignore` rules, rewrote all 9 refs inside a scratch bare repo with `git filter-branch`, proved equivalence (empty tree diffs, equal commit counts, zero purged-path or purged-blob hits, tag object preserved), and dry-ran the push.
- **Task 3 (D-04):** blocking-human pre-push audit gate; the user replied "push" (recorded above).
- **Task 4 (D-02, D-04, D-14):** force-pushed all six published refs with `--force-with-lease` and `--atomic`; verified on a fresh clone (exact branch and tag set, zero purged content); adopted the rewritten refs locally via CAS `update-ref` after a tree-gate equality check; cleaned up (reflog expiry plus `gc --prune=now`, all 6 purged blob shas gone from the object store); drafted the GitHub Support request.

## Task Commits

1. **Task 1: Verified safety copy, recovery bundle and stash patch (D-01, D-03, D-15)** — no commit by design (artifacts live outside the repo)
2. **Task 2: Untrack and ignore, rewrite in a scratch repository, prove it, prepare the push (D-02, D-13, D-14)** — `bc30c6f` (chore)
3. **Task 3: D-04 pre-push audit gate (never auto-approved)** — no commit (gate only; audit kept in `$S`)
4. **Task 4: Push, verify on a fresh clone, adopt locally, clean up and report what remains (D-02, D-04, D-14)** — no code commit (ref and remote operations; working tree unchanged, status byte-identical to the pre-plan baseline)

**Plan metadata:** the final `docs(11-01)` commit (this SUMMARY plus STATE/ROADMAP/REQUIREMENTS updates), made after this file.

## Files Created/Modified

- `.gitignore` — added `backups/` and `Exported JSONs/` (lines 35-36)
- `.vercelignore` — added `backups` and `Exported JSONs` (lines 5, 13)
- Outside the repo (safety folder `D:/Codespace/Luminosity-purge-safety`, never committed): safety copy of the 5 backup files, recovery bundle, stash patch, old/new ref tables, pre-push remote baseline, purged-blob list, audit, push/verify/adopt scripts, and `github-support-request.txt`

## Decisions Made

- The user's gate reply "push" is the sole authorization for the force-push (recorded verbatim above).
- Built-in `git filter-branch` ran only inside the scratch bare repo; `git-filter-repo` was not installed (the plan forbids adding it, line 85).
- The Task 4 re-sync rewrite was deterministic (no commits had landed since Task 2), so the adopted sha equals the one recorded in `new-refs.txt`; the adopt script read the actual sha from the scratch repo instead of hardcoding it.
- The Support request lives outside the repo: old commit shas can still fetch the data, so writing it inside the repo would re-expose it.

## Deviations from Plan

None — the plan executed exactly as written. One bug in my own verification script is documented under Issues Encountered; it was never committed.

## Issues Encountered

- `verify-remote.sh`'s tag check used `%(refname:strip=3)`, which empties `refs/tags/v0.1.2` (tags need `strip=2`). The remote had always advertised the tag correctly; the script was wrong. Fixed and re-verified; the full verification then passed. The script lives outside the repo.
- The plan's own `gc --prune=now` (step 6, by design) pruned the pre-plan base commit, so the plan ledger's original base object no longer exists. Commit counts were therefore measured from the rewritten successor of that base (`b2b508c`), and the ledger file was re-based to it so the verify-work instrument keeps working. The ledger file is a `.git` housekeeping file and is never committed.
- PowerShell reported a non-zero exit around `push.sh`'s stderr output; the script's own exit 0 is official (the push succeeded with zero rejections).

## Residual Exposure (recorded without any old commit sha — T-11-07)

- **GitHub branches and tags are clean.** A fresh clone shows exactly V1.0, main, master, secure-login and v0.1.2-alpha plus tag v0.1.2; zero commits or objects under `backups/` or `Exported JSONs/`; all 6 purged blob shas are gone from the local object store.
- **The data is NOT yet gone from GitHub.** Three open pull-request refs (`refs/pull/1/head`, `refs/pull/2/head`, `refs/pull/3/head`) still point at pre-rewrite commits that contain the sensitive folders (5 pull-ref commits touch the purged paths), and direct access by old commit sha still works until GitHub Support acts. Request drafted at `D:/Codespace/Luminosity-purge-safety/github-support-request.txt` — submit it at https://support.github.com/contact.
- **Forks, other clones and earlier Vercel deployments may still hold copies.** The purge cannot reach them (T-11-06 disposition: transfer; no claim of full removal). `.vercelignore` now excludes the folders from future deploys only.
- **Old short commit hashes are quoted by some committed `.planning` docs.** On the local-only v0.1.3-alpha history: the phase-11 patterns doc and the newer HANDOFF.json entries. Additionally, two already-published refs carried hash-quoting docs from before this plan (the V1.0 codebase-mapping docs and the v0.1.2-alpha HANDOFF.json); the rewrite preserved them because they are not the purged folders. These are identifiers only, not data — but they help locate the pull-ref commits, so publish v0.1.3-alpha only after Support confirms. Scrubbing the published docs is a possible follow-up, outside this plan's scope.
- **The safety folder `$S` still contains client data** (bundle, file copies, patch). Deleting it is the user's decision: `rm -rf D:/Codespace/Luminosity-purge-safety` — only once the data is no longer needed.

## User Setup Required

None — no external service configuration required. One human action is pending: submit the GitHub Support request above.

## Next Phase Readiness

- Wave 2 (11-02) is unblocked: the repository is purge-clean and the test safety net can be built against the unsplit code.
- Open items owned by the user: (1) submit the GitHub Support request; (2) do not publish v0.1.3-alpha until Support confirms the pull refs and caches are purged; (3) decide when to delete the safety folder.

## Self-Check: PASSED

- All created files exist (SUMMARY, `.gitignore`, `.vercelignore`)
- Task commit `bc30c6f` is an ancestor of HEAD
- Coverage classifier: exit 0, `errors` empty, D1+D2 auto-pass, D3 routed to a human
- SUMMARY contains no old commit sha (scanned all 11 pre-rewrite shas)
- Commit count measured from the rewritten base `b2b508c`: 1 at summary time, 2 including the metadata commit

---
*Phase: 11-backup-purge-test-safety-net-module-splits*
*Completed: 2026-12-30*
