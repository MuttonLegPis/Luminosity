---
phase: 13-security-hardening
plan: 03
subsystem: admin-auth
tags: [security, admin, cookie, hmac-sha256, hkdf, httponly, samesite-strict, lockout]
status: complete
requirements: [SECR-02, SECR-03]
dependency_graph:
  requires:
    - 13-01 (api/_lib/lockout.js and public.auth_lockouts / public.record_auth_failure)
  provides:
    - Shared api/_lib/admin-session.js helper (HKDF + HMAC-SHA256 signed HttpOnly cookie mint/verify/clear)
    - Unified api/admin/session.js Vercel Serverless Function (POST login + lockout, GET verify, DELETE logout)
    - Cookie-only admin user provisioning API (api/admin/users.js) with legacy x-admin-secret removed
    - Cookie-authenticated admin console scripts (luminosity/scripts/admin/{state,users,app}.js) with zero browser-stored secrets
  affects:
    - api/admin/users.js
    - luminosity/scripts/admin/state.js
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/admin/app.js
tech-stack:
  added: []
  patterns:
    - HKDF-SHA256 domain-separated signing key derivation from ADMIN_SECRET_KEY + HMAC-SHA256 token signing
    - Constant-time signature and secret comparison via crypto.timingSafeEqual
    - HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=1800 session cookie
    - Single unified /api/admin/session endpoint (POST/GET/DELETE) keeping Vercel function count at 10/12
    - Explicit credentials: 'same-origin' on all admin browser fetch calls with zero sessionStorage persistence
key-files:
  created:
    - api/_lib/admin-session.js
    - api/admin/session.js
    - tests/admin/session-api.test.cjs
  modified:
    - api/admin/users.js
    - luminosity/scripts/admin/state.js
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/admin/app.js
    - tests/admin/users-api.test.cjs
    - tests/admin/console.test.cjs
decisions:
  - "Use fixed DEFAULT_TTL_SECONDS = 1800 (with optional options.ttlSec parameter for tests) and zero process.env reads inside api/_lib/admin-session.js so no undocumented env vars are added and tests/site/readme.test.cjs stays green."
  - "Emit Secure attribute by default on admin cookies and omit it only when x-forwarded-proto is http on localhost or 127.0.0.1."
  - "Remove x-admin-secret header acceptance completely from api/admin/users.js so no unthrottled brute-force bypass exists around POST /api/admin/session."
  - "Keep fresh unauthenticated /admin visits (boot GET -> 401) quietly on the unlock gate with no red error banner, while 401 on authenticated actions locks the console with the server error message."
metrics:
  tasks_completed: 3
  tasks_total: 3
  completed: "2026-12-30"
commits: 3
plan_head_before: 1b6657cc80c0212a57dd29a68bf7948dd6de714f
plan_head_after: 9592ab573838a458c7203ab1e990498965ad5f04
actuals:
  tasks: 3
  commits: 3
coverage:
  - deliverable: "HKDF + HMAC-SHA256 signed HttpOnly admin session cookie helper (api/_lib/admin-session.js)"
    human_judgment: false
    verification:
      - command: "node --test tests/admin/session-api.test.cjs"
        result: pass
  - deliverable: "Unified /api/admin/session endpoint (POST login + 5-failure lockout, GET verify, DELETE logout)"
    human_judgment: false
    verification:
      - command: "node --test tests/admin/session-api.test.cjs"
        result: pass
  - deliverable: "Cookie-only authentication gate on api/admin/users.js rejecting legacy x-admin-secret"
    human_judgment: false
    verification:
      - command: "node --test tests/admin/users-api.test.cjs"
        result: pass
  - deliverable: "Admin console browser scripts migrated off sessionStorage and x-admin-secret to HttpOnly cookie auth"
    human_judgment: false
    verification:
      - command: "node --test tests/admin/console.test.cjs && npm test"
        result: pass
---

# Phase 13 Plan 03: Signed HttpOnly Admin Session Cookie & Admin Lockout Summary

**Replaced browser-stored `ADMIN_SECRET_KEY` (`sessionStorage` + `x-admin-secret`) with a 30-minute HMAC-SHA256-signed `HttpOnly; Secure; SameSite=Strict; Path=/api/admin` cookie minted by a unified `/api/admin/session` endpoint protected by 5-failure / 15-minute lockout throttling.**

## Accomplishments

- **Admin Session Crypto & Cookie Helper (`api/_lib/admin-session.js`):** Built a zero-dependency `node:crypto` module deriving a 32-byte signing key via `hkdfSync('sha256', ...)` with domain info `luminosity:admin-session:v1`, minting base64url-encoded `{ v, iat, exp, jti }` tokens signed with HMAC-SHA256, verifying with `timingSafeEqual` (enforcing expiry, 60s clock skew, and key rotation invalidation), parsing `Cookie` headers, and serializing `HttpOnly; Secure; SameSite=Strict; Path=/api/admin` Set-Cookie and clearing headers. Reads zero `process.env` variables.
- **Unified Admin Session Endpoint (`api/admin/session.js`):** Implemented `POST` (validates secret, enforces 5-failure / 15-minute lockout via `api/_lib/lockout.js` under `admin:admin:<ip>`, clears lockout on success, mints cookie), `GET` (verifies cookie), and `DELETE` (clears cookie immediately with `Max-Age=0` and epoch `Expires`), keeping total Vercel serverless functions at 10 (under the Hobby 12-function ceiling).
- **Cookie-Only User Provisioning Gate (`api/admin/users.js`):** Replaced `x-admin-secret` header verification with `verifyAdminSessionCookie(req, adminSecretKey)` and removed the unused local `crypto`/`getHeader`/`isValidAdminSecret` helpers so no unthrottled header bypass remains.
- **Admin Console Browser Migration (`luminosity/scripts/admin/{state,users,app}.js`):** Removed `SESSION_ADMIN_SECRET_KEY`, private `secret`, `N.setSecret`, and all `sessionStorage` helpers; updated `apiRequest` to send `credentials: 'same-origin'` with no `x-admin-secret`; updated gate submit to `POST /api/admin/session` then `GET /api/admin/users` and clear the input; updated `Lock Console` to call `DELETE /api/admin/session`; updated boot restore to call `GET /api/admin/users` and stay quietly on the gate with no red alert on `401`.
- **Comprehensive Test Coverage (`tests/admin/session-api.test.cjs`, `users-api.test.cjs`, `console.test.cjs`):** Added 11 new unit/handler tests for cookie crypto, Set-Cookie attributes, session endpoints, and 5-failure admin lockout; updated `users-api.test.cjs` (22 tests) to authenticate with signed cookies and explicitly reject raw `x-admin-secret` headers with `401` and zero upstream calls; updated `console.test.cjs` (20 tests) to assert `credentials: 'same-origin'`, zero `x-admin-secret` headers, and `sessionStore.size === 0` across all admin flows including `429` lockout, silent fresh-visit `401`, reload restore, and `DELETE /api/admin/session` on Lock Console.

## Task Commits

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | Add signed admin session cookie helper and `/api/admin/session` endpoint with lockout | `795debf` | `api/_lib/admin-session.js`, `api/admin/session.js`, `tests/admin/session-api.test.cjs` |
| 2 | Enforce cookie-only authentication on `/api/admin/users` | `04530b5` | `api/admin/users.js`, `tests/admin/users-api.test.cjs` |
| 3 | Migrate admin console scripts to HttpOnly cookie session auth | `9592ab5` | `luminosity/scripts/admin/state.js`, `luminosity/scripts/admin/users.js`, `luminosity/scripts/admin/app.js`, `tests/admin/console.test.cjs` |

## Verification

- `node --test tests/admin/session-api.test.cjs tests/admin/users-api.test.cjs tests/admin/console.test.cjs` — **53/53 passed** (0 failed).
- `npm test` (all 7 suites: `test:push`, `test:site` including `readme.test.cjs` and `script-order.test.cjs`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`) — **all suites passed** (0 failed).
- Verified Vercel serverless function count under `api/` (excluding `api/_lib/`): **10** (under Hobby 12-function limit).
- Verified zero references to `x-admin-secret`, `sessionStorage`, or `SESSION_ADMIN_SECRET_KEY` in `api/admin/users.js` and `luminosity/scripts/admin/{state,users,app}.js`.

## Deviations from Plan

None — plan executed exactly as written.

## Self-Check: PASSED

- Created/modified files verified on disk: `api/_lib/admin-session.js`, `api/admin/session.js`, `api/admin/users.js`, `luminosity/scripts/admin/state.js`, `luminosity/scripts/admin/users.js`, `luminosity/scripts/admin/app.js`, `tests/admin/session-api.test.cjs`, `tests/admin/users-api.test.cjs`, `tests/admin/console.test.cjs`.
- Commits verified in git history: `795debf`, `04530b5`, `9592ab5`.
- Working tree contains only pre-existing unrelated user modifications (never staged).
