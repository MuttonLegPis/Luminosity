---
quick_id: 270102-iey
type: quick-batch
status: complete
commit: pending-coordinator-commit
completed: 2027-01-02
files_modified:
  - api/_lib/lockout.js
  - api/auth/login.js
  - api/admin/users.js
  - api/_lib/admin-session.js
  - api/admin/session.js
  - luminosity/scripts/portal/app.js
  - tests/auth/login.test.cjs
  - tests/admin/users-api.test.cjs
---

# Quick-Batch 270102-iey: Deferred Phase 13 Low-Severity Security Follow-Ups (IN-01..IN-04)

## Summary

Closed all four deferred Phase 13 low-severity security follow-ups from `.planning/phases/13-security-hardening/13-REVIEW.md`:

- **IN-01 (`api/_lib/lockout.js`):** Added `bucketIpv6To64(ip)` called by `getClientIp(req)` when a normalized IP contains `:`. Strips any `%zone` suffix, expands `::` compression to 8 hextets with strict hex/length fallback, and canonicalizes the first 4 hextets to `<prefix>::/64` (so `2001:0db8:0000:0001::1` and `2001:db8:0:1:ffff::99` both bucket to `2001:db8:0:1::/64`, and `::1` buckets to `0:0:0:0::/64`). IPv4-mapped IPv6 (`::ffff:<ipv4>`) continues to strip to bare IPv4.
- **IN-02 (`api/_lib/admin-session.js`, `api/admin/session.js`):** Documented the intentionally stateless 30-minute admin session cookie TTL trade-off near `createAdminToken` and inside the `DELETE` handler (logout clears the cookie client-side only; no server-side DB `jti` revocation added, `revokeServer` untouched).
- **IN-03 (`api/auth/login.js`, `api/admin/users.js`):** Removed local duplicate definitions of `readJsonBody`, `parseJsonSafe`, and `serviceHeaders` and imported all three from `../_lib/auth`. `login.js` now uses `parseJsonSafe` for `authRes` and `profileRes` and `serviceHeaders(serviceRoleKey)` for the `studio_profiles` fetch. Both routes now inherit the hardened 64 KB byte-capped stream reader with `settled` guard.
- **IN-04 (`luminosity/scripts/portal/app.js`):** Null-guarded `bgCanvas` and `bgCanvas.getContext('2d')`, wrapping particle canvas setup and animation inside `if (bgCanvas && ctx)` while keeping `particleSpeedMultiplier` in outer IIFE scope so `loginForm` submit handler registration always executes.

## Verification

- `node -c` passed on all 6 modified JS files:
  - `api/_lib/lockout.js`
  - `api/auth/login.js`
  - `api/admin/users.js`
  - `api/_lib/admin-session.js`
  - `api/admin/session.js`
  - `luminosity/scripts/portal/app.js`
- `npm run test:auth`: 31 passed, 0 failed (includes new IPv6 `/64` bucketing assertions and `IN-03` >64 KB body rejection test).
- `npm run test:admin`: 59 passed, 0 failed (includes new `IN-03` >64 KB body rejection test).
- No `git add` or `git commit` performed (deferred to coordinator).

## Deviations

None. Ran `npm run test:auth` and `npm run test:admin` per coordinator instructions instead of full `npm test`.
