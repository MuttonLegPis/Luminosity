---
phase: 16
slug: live-browser-e2e-safety-net
status: verified
auditor: gsd-security-auditor
threats_open: 0
asvs_level: 1
---

# Phase 16: Live Browser E2E Safety Net — Security Audit

**Verdict:** `SECURED`
**Threats Closed:** 7/7
**Open Threats:** 0

## Threat Verification

| Threat ID | Category | Severity | Disposition | Evidence |
|-----------|----------|----------|-------------|----------|
| T-16-01 | Information Disclosure | medium | mitigate | `tests/e2e/server.cjs` — `isInsideRoot()` enforces `resolvedPath === ROOT \|\| resolvedPath.startsWith(ROOT + path.sep)` and returns `403`. Live probe: `/%2e%2e%5cpackage.json` → `403`. |
| T-16-02 | Tampering | high | mitigate | `tests/e2e/server.cjs` reads `vercel.json` directly as single source of truth; live probe confirmed byte-for-byte CSP match (`script-src 'self'`) and `Service-Worker-Allowed: /luminosity/`. |
| T-16-03 | Information Disclosure | low | mitigate | `tests/e2e/mocks.cjs` uses strictly synthetic identifiers (`e2e-mock.supabase.co`, `e2e-mock-anon-key`, `e2e-admin-secret`, dynamic `header.payload.e2e-mock-signature`). Zero real secrets, JWT literals, or real Supabase URLs. Google Fonts stubbed offline. |
| T-16-04 | Tampering | low | mitigate | `tests/e2e/smoke.spec.cjs` asserts downloaded filename matches `/\.pdf$/i`, `bytes.length > 1000`, and magic bytes equal `%PDF-`. |
| T-16-05 | Repudiation | medium | mitigate | Both `tests/e2e/smoke.spec.cjs` and `tests/e2e/mobile.spec.cjs` import exclusively from `./fixtures.cjs`; teardown fails on any `securitypolicyviolation`, `pageerror`, or unexpected `console.error`. |
| T-16-06 | Information Disclosure | low | mitigate | `npm run test:site` passed **38/38** (`README.md` secret scan, env var table accuracy, and path existence checks). |
| T-16-SC | Tampering | high | accept | `package.json` exact-pins `"@playwright/test": "1.66.1"` in `devDependencies`; runtime `dependencies` unchanged (`"web-push": "^3.6.7"`). |

## Additional Invariants Checked

- Zero hardcoded `eyJ...` JWT literals, `sb_secret_` tokens, or real Supabase URLs in Phase 16 files.
- `.gitignore` preserves all existing secret rules and only appends Playwright output directories.
- `.vercelignore` preserves all exclusions with zero `!` negations and excludes `playwright.config.cjs`.
- `package.json` keeps `npm test` and runtime `dependencies` completely untouched.
- `buildMockJwt()` in `tests/e2e/mocks.cjs` and `allowExpected401()` in `tests/e2e/fixtures.cjs` reviewed as non-blocking, safe test helpers.
