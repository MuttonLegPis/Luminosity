---
phase: 10-root-landing-page-documentation-rewrite
reviewed: 2026-12-25T14:06:07Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - README.md
  - index.html
  - package.json
  - tests/site/landing.test.cjs
  - tests/site/readme.test.cjs
findings:
  critical: 0
  warning: 2
  info: 1
  total: 3
  necessity: 0
status: issues_found
---

# Phase 10: Code Review Report

**Reviewed:** 2026-12-25T14:06:07Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues_found

## Summary

Reviewed the committed Phase 10 changes (`3ccc4e7~1..451d029`): the rewritten `README.md` (v0.1.2), the modified root `index.html` landing page, the `package.json` test-script change, and the two new site test suites. Two planning `*-SUMMARY.md` artifacts were excluded per scope rules.

Assessment: the phase is fundamentally sound. No security issues were found — the landing page is fully static (no scripts, no user input, no inline handlers), its only external origins (`fonts.googleapis.com`, `fonts.gstatic.com`) match the `vercel.json` CSP, no secrets appear in any changed file, and `/admin` disclosure on the landing page is correctly avoided and enforced by tests. Every factual claim in the rewritten README was independently verified against the repo: the route table matches `vercel.json` rewrites/redirects (including `/luminosity/login` → `luminosity/index.html`), the `api/` file tree matches exactly, all 10 env vars in the table are actually read in `api/` (`SUPABASE_*`/`NEXT_PUBLIC_*` in `config.js`/`session.js`/`admin/users.js`, `VAPID_*` in `api/_lib/push.js:60-62`, `CRON_SECRET` bearer auth in `api/push/dispatch.js:142-148`), the cron `0 8 * * *`, `Service-Worker-Allowed` header, `.vercelignore` exclusions, `replace_invoice_kv`, and RLS claims all check out. The `index.html` diff was traced end-to-end: the new `prefers-reduced-motion` block (`*`, `*::before`, `*::after` with `!important`) fully covers both new animations including the `body::before` glow, and the fixed glow overlay correctly paints behind `.card` (positioned elements in tree order). `npm test` was run read-only: test:push passes, test:site 15/15 passes on Node v24.15.0 (win32).

No blockers. The findings below are two warnings (one test-reliability gap in the README guard test, one test-script portability gap against the declared `engines` floor) and one info item. Necessity was assessed at standard depth: no unreachable guards or phantom requirements found (all new test guards protect realistically reachable regressions), so `necessity: 0`.

## Warnings

### WR-01: README `/admin`-claim guard test is bypassable — passes even if the README makes a false claim

**File:** `tests/site/readme.test.cjs:90-93`
**Issue:** The test titled "README does not claim /admin is linked from the landing page" asserts:

```js
assert.ok(!/linked from/i.test(README.split('\n').filter((l) => l.includes('/admin')).join('\n')) || /not linked/i.test(README));
```

The guard's substring check cannot distinguish negation from affirmation, and its two clauses scan inconsistent scopes. `/linked from/i` matches inside "not linked from", so the *correct* negated claim on README line 13 ("It is not linked from the landing page") already trips the first clause today — the assertion passes only via the second clause's whole-document `/not linked/i` escape hatch, while the first clause scans `/admin`-only lines and the second scans the whole document. Consequence: if the README were later edited to an affirmative false claim on an `/admin` line (e.g. "The `/admin` console is linked from the landing page for convenience"), the test would still pass as long as "not linked" appears anywhere else in the document (e.g. about the tracker or invoices) — the guard does not enforce its stated property. This weakens the one test protecting the phase's security-adjacent documentation rule (no admin disclosure claims).
**Fix:** Require the negation to live on the same `/admin` line as the claim:

```js
test('README does not claim /admin is linked from the landing page', () => {
  const landing = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/admin/i.test(landing), 'index.html must not reference admin');
  for (const line of README.split('\n').filter((l) => l.includes('/admin'))) {
    if (/linked from/i.test(line)) {
      assert.ok(/not linked|never linked/i.test(line), `affirmative /admin link claim: ${line}`);
    }
  }
});
```

### WR-02: Test scripts' unquoted globs require the runner's internal globbing (Node ≥ 21), contradicting the declared `engines.node: ">=18"` floor

**File:** `package.json:5-11`
**Issue:** This phase wired `test` to chain `test:push` and the new `test:site` (line 9) and added `"test:site": "node --test tests/site/*.test.cjs"` (line 11); `test:push` (line 10) uses the same unquoted-glob pattern inherited from commit c861f65. On Windows, npm executes scripts through cmd.exe, which performs no glob expansion, so the pattern reaches `node --test` literally and resolves only if the test runner globs internally. Verified against the official `doc/api/test.md` on each release branch (nodejs/node): the v18.x and v20.x documents contain no glob support for the test runner; glob-pattern arguments were introduced in v21.x and are documented from v22.x on (v22.x/v24.x also advise quoting them). Meanwhile `engines.node` declares `>=18`. Consequence: on a supported engine (Node 18/20) on Windows, `npm test` / `npm run test:site` cannot resolve the intended test files — a runner with no globbing treats the literal pattern as a path. (The exact failure mode — hard error vs. silently running zero tests — could not be tested locally: only Node v24.15.0 is installed, with no version manager. On this win32 box the suite passes — test:site 15/15; a full `tests/**/*.test.cjs` run discovers 133 tests — solely because Node v24.15.0 globs internally; cmd.exe never expanded the pattern.) The glob-in-script pattern predates this phase (`test:push`, c861f65), but this phase extends it to `test:site` and wires both into the default `test` script, so the mismatch now also covers the phase's new suite.
**Fix:** Align the declared floor with what the scripts actually require — raise `engines.node` to `>=22` (internal globbing exists from v21; `>=22` is the maintained LTS line, and both Node 18 and 20 are EOL as of this review, April 2025 and April 2026 respectively). The existing scripts then hold on every supported engine; verified on Node v24.15.0/win32:

```json
"engines": {
  "node": ">=22"
}
```

Optionally also quote the patterns, per the Node docs' portability guidance — verified to survive the cmd.exe path on Node 24 (15/15) — but quoting alone does not fix the floor mismatch:

```json
"test:push": "node --test \"tests/push/*.test.cjs\"",
"test:site": "node --test \"tests/site/*.test.cjs\""
```

Two tempting alternatives are ruled out by evidence: (a) passing directories (`node --test tests/site/`) is empirically broken on modern Node — on v24.15.0/win32 every variant tried (`tests/site`, `tests/site/`, `./tests/site`, `tests`) fails with `MODULE_NOT_FOUND` ("Cannot find module '…\\tests\\site'"), despite v18.x docs describing recursive directory searching; (b) plain no-argument `node --test` works on all versions (v18's default patterns match `*.test.cjs`) but scans the entire CWD and currently also loads `api/push/test.js` — a production serverless handler (the `/api/push/test` endpoint) matching the runner's default `test.js` pattern — as a test file (134 vs. 133 tests). It passes only because that module has no import-time side effects; the coupling is fragile and outside the scripts' intended scope.

## Info

### IN-01: Magic count thresholds couple test validity to the current repo shape

**File:** `tests/site/readme.test.cjs:42,50,70`
**Issue:** Three bare numeric thresholds — `names.size >= 8` (line 42), `rows.length > 2` (line 50), `checked > 10` (line 70) — hard-code expectations about how many env vars / table rows / backticked paths the repo currently contains. They serve a real purpose (an empty discovery set would make the surrounding `for` loops pass vacuously), but they will fail for the wrong reason on legitimate refactors (e.g. consolidating env vars below 8, or reformatting the README), and the magic numbers are unexplained.
**Fix:** Keep a vacuous-pass guard but derive it from known-stable facts instead of counts — e.g. assert specific anchor vars are discovered (`assert.ok(names.has('SUPABASE_URL') && names.has('CRON_SECRET'))`) and assert `checked` exceeds a named constant with a comment explaining the floor, or assert on the presence of specific required paths rather than a total.

---

_Reviewed: 2026-12-25T14:06:07Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_