---
phase: 10-root-landing-page-documentation-rewrite
fixed_at: 2026-12-25T15:05:48Z
review_path: D:/Codespace/Luminosity/.planning/phases/10-root-landing-page-documentation-rewrite/10-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 10: Code Review Fix Report

**Fixed at:** 2026-12-25T15:05:48Z
**Source review:** D:/Codespace/Luminosity/.planning/phases/10-root-landing-page-documentation-rewrite/10-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 2 (`fix_scope: critical_warning`; `IN-01` is out of scope and remains in `10-REVIEW.md`)
- Fixed: 2
- Skipped: 0

## Verification Environment

- **Location:** Isolated worktree (`D:/Codespace/Luminosity/.agents/worktrees/rf-10-26672-1798211058` on temporary branch `gsd-reviewfix/10-26672`, fast-forwarded into `v0.1.1-alpha` upon completion).
- **Checks run:** Tier 1 file re-reads, Tier 2 syntax/JSON parse checks (`node -c tests/site/readme.test.cjs`, `JSON.parse` on `package.json`), and targeted `node --test tests/site/readme.test.cjs` (8/8 passed) / `npm run test:site` (15/15 passed).

## Fixed Issues

### WR-01: README `/admin`-claim guard test is bypassable — passes even if the README makes a false claim

**Files modified:** `tests/site/readme.test.cjs`
**Commit:** `77e10ae`
**Status:** fixed
**Applied fix:** Replaced the whole-document `/not linked/i` escape-hatch assertion with a per-line loop over `/admin` lines in `README.md`, requiring any line matching `/linked from/i` to also match `/not linked|never linked/i` on that same line (while preserving the existing `index.html` no-admin check). Verified via re-read, `node -c tests/site/readme.test.cjs`, and `node --test tests/site/readme.test.cjs` (8/8 passed).

### WR-02: Test scripts' unquoted globs require the runner's internal globbing (Node ≥ 21), contradicting the declared `engines.node: ">=18"` floor

**Files modified:** `package.json`
**Commit:** `7aa12dc`
**Status:** fixed
**Applied fix:** Raised `engines.node` from `>=18` to `>=22` to match `node --test` internal glob support and maintained LTS support, and quoted the glob patterns in `test:push` (`"node --test \"tests/push/*.test.cjs\""`) and `test:site` (`"node --test \"tests/site/*.test.cjs\""`) for cross-shell portability. Verified via re-read, `JSON.parse` syntax check, and `npm run test:site` (15/15 passed).

---

_Fixed: 2026-12-25T15:05:48Z_
_Fixer: the agent (gsd-code-fixer)_
_Iteration: 1_
