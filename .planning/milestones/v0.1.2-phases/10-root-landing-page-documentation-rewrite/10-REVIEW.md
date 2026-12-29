---
phase: 10-root-landing-page-documentation-rewrite
reviewed: 2026-12-25T15:11:27Z
depth: standard
files_reviewed: 2
files_reviewed_list:
  - package.json
  - tests/site/readme.test.cjs
findings:
  critical: 0
  warning: 2
  info: 2
  total: 4
  necessity: 0
status: issues_found
---

# Phase 10: Code Review Report

**Reviewed:** 2026-12-25T15:11:27Z
**Depth:** standard
**Files Reviewed:** 2
**Status:** issues_found

## Summary

Reviewed `package.json` and `tests/site/readme.test.cjs` at standard depth, cross-referencing `README.md`, `vercel.json`, `package-lock.json`, `tests/_paths.cjs`, and all 11 serverless modules under `api/`. Both fixes applied since `c1c2725f` are sound: `package.json` aligns `engines.node` (`>=22`) with quoted cross-shell `node --test` globs (verified via `npm test`: 118/118 push tests and 15/15 site tests pass on Node v24.15.0/win32), and the `/admin` link-claim guard in `tests/site/readme.test.cjs:90-98` now evaluates each `/admin` line individually.

No critical issues were found. Two test-reliability warnings remain in `tests/site/readme.test.cjs` where substring matching (`API_SOURCE.includes(tok)` and `README.includes(n)`) allows false-negative passes on truncated/invented or omitted environment variable names, along with two informational maintainability items. Necessity was evaluated per `necessity-review.md`: no provably impossible guards or phantom requirements were found (`necessity: 0`).

## Narrative Findings (AI reviewer)

## Warnings

### WR-01: Substring check against full `API_SOURCE` lets invented or truncated env vars pass silently

**File:** `tests/site/readme.test.cjs:46-56`
**Severity:** WARNING
**Issue:** Line 54 verifies tokens extracted from the `## Environment Variables` table with `API_SOURCE.includes(tok)` rather than checking membership in `apiEnvNames()`. Because `API_SOURCE` is the concatenated text of every file under `api/` (including comments, error messages, and internal constants), any invented or truncated env var name that happens to be a substring of a real env var or any uppercase identifier in `api/` passes undetected. Concretely, adding or substituting `ADMIN_SECRET` (substring of `ADMIN_SECRET_KEY`), `SUPABASE_SERVICE_ROLE` (substring of `SUPABASE_SERVICE_ROLE_KEY`), `VAPID_PUBLIC` (substring of `VAPID_PUBLIC_KEY`), or an internal error code like `PUSH_SCHEMA_MISSING` in the README table passes both env-var tests without error. Additionally, the `{5,}` quantifier on line 52 requires 6+ characters, so shorter invented env vars (e.g., `PORT`, `DEBUG`, `TOKEN`) are skipped completely.
**Fix:** Validate against the `apiEnvNames()` set and match backticked uppercase env tokens in the table so short names are checked without flagging English words in descriptions:
```js
test('README env var table contains no invented variables', () => {
  const m = README.match(/## Environment Variables([\s\S]*?)(?=\n## |$)/);
  assert.ok(m, 'README missing "## Environment Variables" section');
  const rows = m[1].split('\n').filter((l) => l.trim().startsWith('|'));
  assert.ok(rows.length > 2, 'env table has no rows');
  const valid = apiEnvNames();
  for (const row of rows) {
    const tokens = row.match(/`([A-Z][A-Z0-9_]+)`/g) || [];
    for (const raw of tokens) {
      const tok = raw.slice(1, -1);
      assert.ok(valid.has(tok), `README env var not read in api/: ${tok}`);
    }
  }
});
```

### WR-02: `README.includes(n)` masks omission of `SUPABASE_URL` and `SUPABASE_ANON_KEY` via their `NEXT_PUBLIC_*` aliases

**File:** `tests/site/readme.test.cjs:40-44`
**Severity:** WARNING
**Issue:** Line 43 checks `README.includes(n)` for each env var discovered by `apiEnvNames()`. Because `SUPABASE_URL` is a substring of `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_ANON_KEY` is a substring of `NEXT_PUBLIC_SUPABASE_ANON_KEY`, deleting `SUPABASE_URL` and `SUPABASE_ANON_KEY` from `README.md` while leaving their `NEXT_PUBLIC_*` aliases still passes `README.includes('SUPABASE_URL')` and `README.includes('SUPABASE_ANON_KEY')`.
**Fix:** Use word-boundary matching (where `_` is a word character, so `\bSUPABASE_URL\b` does not match inside `NEXT_PUBLIC_SUPABASE_URL`):
```js
test('every env var read in api/ is documented in README', () => {
  const names = apiEnvNames();
  assert.ok(names.size >= 8, 'expected to discover env vars in api/');
  for (const n of names) {
    assert.ok(new RegExp(`\\b${n}\\b`).test(README), `README missing env var: ${n}`);
  }
});
```

## Info

### IN-01: Secondary bare-token regex `re2` in `apiEnvNames()` duplicates `re` and risks false positives on constants/comments

**File:** `tests/site/readme.test.cjs:23-31`
**Severity:** INFO
**Issue:** Lines 28-29 run a second regex (`re2`) matching bare `VAPID_*`, `SUPABASE_*`, `NEXT_PUBLIC_*`, `CRON_SECRET`, and `ADMIN_SECRET_KEY` tokens anywhere in `api/**/*.js` (including comments, error strings, and constants). All 10 env vars currently read in `api/` are already matched by `re` on line 25 (`re2` contributes 0 additional names today). If any future module under `api/` introduces an error code or constant matching those prefixes (e.g., `SUPABASE_CONFIG_ERROR` or `VAPID_NOT_CONFIGURED`), `re2` will misclassify it as an undocumented env var and cause spurious test failures.
**Fix:** Remove `re2` and, if bracket/destructured env reads need coverage, extend `re` to match `(?:process\.env|env|source)\[['"]([A-Z][A-Z0-9_]+)['"]\]` instead of scanning bare tokens across raw source.

### IN-02: `package-lock.json` root `version` and `engines.node` are out of sync with `package.json`

**File:** `package.json:3,5-7`
**Severity:** INFO
**Issue:** `package.json` declares `"version": "0.1.2"` and `"engines": { "node": ">=22" }`, while `package-lock.json` (lines 3, 9, and 14) still records `"version": "0.1.1"` and `"engines": { "node": ">=18" }`. This does not break `npm ci` today because dependency resolutions are unchanged, but leaves lockfile metadata stale relative to `package.json`.
**Fix:** Refresh the lockfile metadata with `npm install --package-lock-only` when updating `package.json`.

---

_Reviewed: 2026-12-25T15:11:27Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
