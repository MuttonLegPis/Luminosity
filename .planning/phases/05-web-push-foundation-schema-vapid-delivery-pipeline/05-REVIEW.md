---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
reviewed: 2026-12-23T17:29:35Z
depth: standard
files_reviewed: 7
files_reviewed_list:
  - sw.js
  - api/_lib/push.js
  - api/_lib/auth.js
  - api/push/subscriptions.js
  - supabase-schema.sql
  - tests/push-sw.test.cjs
  - tests/push-pipeline.test.cjs
findings:
  critical: 0
  warning: 0
  info: 0
  total: 0
  necessity: 0
status: clean
---

# Phase 05: Code Review Report

**Reviewed:** 2026-12-23T17:29:35Z
**Depth:** standard
**Files Reviewed:** 7
**Status:** clean

## Summary

Reviewed all 7 source and test files updated by gap-closure plan `05-06` (`sw.js`, `api/_lib/push.js`, `api/_lib/auth.js`, `api/push/subscriptions.js`, `supabase-schema.sql`, `tests/push-sw.test.cjs`, and `tests/push-pipeline.test.cjs`) at `standard` depth, ran adversarial fuzzing against `sanitizeRelativeUrl()`, `validateSubscriptionInput()`, and the PostgreSQL `chk_push_subscriptions_endpoint_https` constraint, and executed the full 54-test Phase 05 Node test suite (`tests/push-sw.test.cjs`, `tests/push-pipeline.test.cjs`, `tests/push-client.test.cjs` — 54/54 passing).

### Prior Finding Verification (05-06)

| Prior ID | Status | Verification Notes |
|---|---|---|
| `CR-01` | **Resolved** | Both `sw.js:44-50` and `api/_lib/push.js:126-133` now reject `parsed.pathname.startsWith('//')` after `new URL(trimmed, sentinel)` and verify `normalized.startsWith('//') \|\| new URL(normalized, sentinel).origin !== sentinel` on the final 512-char-bounded string. Adversarial fuzzing across dot-segments (`/.//evil.example`, `/..//evil.example`, `/a/..//evil.example`), percent-encoded dot-segments (`/%2e//evil.example`, `/%2e%2e//evil.example`), and triple slashes confirmed zero cross-origin bypasses. Regression tests added in `tests/push-sw.test.cjs:214-218,315-319` and `tests/push-pipeline.test.cjs:896-909`. |
| `WR-01` | **Resolved** | `supabase-schema.sql:124-132` anchors the negative hostname regex in `chk_push_subscriptions_endpoint_https` to `\.?(:443)?(/\|\?\|#\|$)` with `[^/?#:\s]*`, rejects `[[:cntrl:][:space:]]`, and requires non-empty DNS labels (`([^/\s@:?#.]+\.)+[^/\s@:?#.]+`). `tests/push-pipeline.test.cjs:1267-1363` extracts the live SQL regexes and verifies 100% JS/SQL parity across 10 valid public endpoints (including `.local.example.com`, `.localized.example.com`, `.internal-cdn.example.com`, `localhosted.example.com`, `?region=us.local`, and `#section.internal`) and 21 blocked endpoints. |
| `WR-02` | **Resolved** | `api/_lib/push.js:54-99` rejects control/whitespace characters (`/[\u0000-\u001f\u007f\s]/`), enforces lowercase `^https://`, blocks empty or `@`-containing `rawAuthority`, and rejects empty DNS labels via `hostLabels.some(label => !label)`. Verified in `tests/push-pipeline.test.cjs:1194-1265` at both unit level and `POST /api/push/subscriptions` (`400`). |
| `IN-01` | **Resolved** | `api/_lib/auth.js:182` validates `!supabaseConfig.serviceRoleKey` at the top of `authenticateRequest()` (returning `500` immediately with zero outbound fetches), and the unreachable `!auth.supabaseConfig.serviceRoleKey` branch has been removed from `api/push/subscriptions.js`. Verified via `grep` that `api/push/subscriptions.js` is the sole caller of `authenticateRequest()`, and covered by `tests/push-pipeline.test.cjs:1365-1388`. |

All reviewed files meet quality standards. No issues found.

_Note: Non-blocking informational observations from prior reviews in untouched `assets/js/push.js` (`subscribe()` VAPID key rotation comparison and unused `options.reason` in `reconcile()`) were outside `05-06` scope; `idx_push_subscriptions_user_id` (`supabase-schema.sql:121`) follows the repository-wide `idx_<table>_user_id` schema convention asserted by `tests/push-pipeline.test.cjs:668`._

## Narrative Findings (AI reviewer)

No defects, security vulnerabilities, or regressions were found in the reviewed files.

---

_Reviewed: 2026-12-23T17:29:35Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
