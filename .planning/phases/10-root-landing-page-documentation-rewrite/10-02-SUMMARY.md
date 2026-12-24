---
phase: 10-root-landing-page-documentation-rewrite
plan: 02
status: complete
one_liner: "README rewritten for v0.1.2 (routes, tree, auth/RLS, push/cron, env vars, schema, deploy, tests) with a node:test drift guard that cross-checks env vars, paths, secrets and cron against the live repo"
requirements_completed: [DOCS-02]
files_modified:
  - README.md
  - tests/site/readme.test.cjs
commits: 3
plan_head_before: b70d114833b9e95b89f989939f202c63845b162e
plan_head_after: dbb770f3165bf9e6875c2ac2fd4dffa9c4527a6e
commit_list:
  - 97dcab9 test(10-02) add README accuracy tests
  - 5830b5b docs(10-02) rewrite README for v0.1.2
  - dbb770f test(10-02) audit README for stale passcode/builds and admin linkage
deviations: none
verification:
  npm_test: "pass — push 118/118, site 15/15, 0 failures"
---

# Phase 10 Plan 02: README Rewrite Summary

README.md was replaced with content verified against the repo: `api/`, `vercel.json` and `package.json`. The env var table lists only names read in `api/` (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_SECRET_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET), with no values.

`tests/site/readme.test.cjs` (8 tests) checks:
- required terms
- every env var read in `api/` is documented
- no invented env vars
- every backticked path exists
- no secrets
- the cron schedule matches `vercel.json`
- no `passcode` or `builds/` mentions
- the landing page does not reference admin

## Deviations from Plan
None. The plan was executed as written.

## Known Stubs
None.

## Self-Check: PASSED
