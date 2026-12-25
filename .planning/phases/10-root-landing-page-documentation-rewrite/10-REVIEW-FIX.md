---
phase: 10-root-landing-page-documentation-rewrite
fixed_at: 2026-12-25T15:14:56Z
review_path: D:/Codespace/Luminosity/.planning/phases/10-root-landing-page-documentation-rewrite/10-REVIEW.md
iteration: 1
findings_in_scope: 4
fixed: 4
skipped: 0
status: all_fixed
---

# Phase 10: Code Review Fix Report

**Fixed at:** 2026-12-25T15:14:56Z
**Source review:** D:/Codespace/Luminosity/.planning/phases/10-root-landing-page-documentation-rewrite/10-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 4
- Fixed: 4
- Skipped: 0

## Verification Environment

- **Execution context:** Isolated git worktree (`D:/Codespace/Luminosity/.agents/worktrees/rf-10-30896-1798211565`, branch `gsd-reviewfix/10-30896`), fast-forwarded into `v0.1.1-alpha` on cleanup.
- **Per-fix checks:** Tier 1 file re-reads on every modified file; Tier 2 `node -c tests/site/readme.test.cjs` + `node --test tests/site/readme.test.cjs` (8/8 passing) after WR-01, WR-02, and IN-01; Tier 2 `JSON.parse` validation on `package-lock.json` after IN-02.

## Fixed Issues

### WR-01: Substring check against full `API_SOURCE` lets invented or truncated env vars pass silently

**Files modified:** `tests/site/readme.test.cjs`
**Commit:** `84c93df`
**Status:** fixed
**Applied fix:** Extracted backticked uppercase environment variable tokens (`` /`([A-Z][A-Z0-9_]+)`/g ``) from each row in the `## Environment Variables` table and asserted membership in `apiEnvNames()` via `valid.has(tok)` instead of substring-matching against `API_SOURCE`.

### WR-02: `README.includes(n)` masks omission of `SUPABASE_URL` and `SUPABASE_ANON_KEY` via their `NEXT_PUBLIC_*` aliases

**Files modified:** `tests/site/readme.test.cjs`
**Commit:** `40f0d53`
**Status:** fixed
**Applied fix:** Replaced `README.includes(n)` with word-boundary regex matching (`new RegExp(\`\\b${n}\\b\`).test(README)`) so `SUPABASE_URL` and `SUPABASE_ANON_KEY` cannot be satisfied by `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### IN-01: Secondary bare-token regex `re2` in `apiEnvNames()` duplicates `re` and risks false positives on constants/comments

**Files modified:** `tests/site/readme.test.cjs`
**Commit:** `9e236fb`
**Status:** fixed
**Applied fix:** Removed the bare-token `re2` scan in `apiEnvNames()` and extended `re` to match both dot (`process.env.FOO`) and bracket (`process.env['FOO']` / `process.env["FOO"]`) property reads on `process.env`, `env`, and `source`.

### IN-02: `package-lock.json` root `version` and `engines.node` are out of sync with `package.json`

**Files modified:** `package-lock.json`
**Commit:** `98c658b`
**Status:** fixed
**Applied fix:** Refreshed `package-lock.json` metadata via `npm install --package-lock-only`, synchronizing root `version` (`0.1.2`) and `packages[""].engines.node` (`>=22`) with `package.json`.

---

_Fixed: 2026-12-25T15:14:56Z_
_Fixer: the agent (gsd-code-fixer)_
_Iteration: 1_
