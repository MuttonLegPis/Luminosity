---
quick_id: 270102-iey
type: quick-batch
depends_on: []
files_modified:
  - api/_lib/lockout.js
  - api/auth/login.js
  - api/admin/users.js
  - api/_lib/admin-session.js
  - api/admin/session.js
  - luminosity/scripts/portal/app.js
  - tests/auth/login.test.cjs
  - tests/admin/users-api.test.cjs
autonomous: true
---

<objective>
Close deferred Phase 13 low-severity security review follow-ups IN-01 through IN-04:
1. IN-01: Bucket non-IPv4-mapped IPv6 addresses to their `/64` prefix in `api/_lib/lockout.js`.
2. IN-02: Document the stateless 30-minute admin session cookie TTL trade-off in `api/_lib/admin-session.js` and `api/admin/session.js` (no DB `jti` revocation; do not rename `revokeServer`).
3. IN-03: Remove duplicated `readJsonBody`, `parseJsonSafe`, and `serviceHeaders` helpers in `api/auth/login.js` and `api/admin/users.js` by importing them from `../_lib/auth`.
4. IN-04: Null-guard `bgCanvas` and `bgCanvas.getContext('2d')` in `luminosity/scripts/portal/app.js` so canvas failure cannot block `loginForm` submit handler registration.

Ref: `.planning/phases/13-security-hardening/13-REVIEW.md`
</objective>

<tasks>

<task type="auto">
  <name>Task 1: Bucket IPv6 addresses to /64 in lockout.js and deduplicate auth helpers (IN-01, IN-03)</name>
  <files>api/_lib/lockout.js, api/auth/login.js, api/admin/users.js</files>
  <action>
1. In `api/_lib/lockout.js`:
   - Add a small helper `bucketIpv6To64(ip)` called by `getClientIp(req)` (lines 23-34) whenever `normalized` (after stripping any leading `::ffff:`) contains `:`.
   - Strip any trailing `%zone` suffix if present.
   - Expand `::` compression into exactly 8 hextets (if more than one `::`, invalid hextet characters outside `[0-9a-f]`, or length mismatch after expansion, fall back safely to `normalized.slice(0, 64)`).
   - Canonicalize each of the first 4 hextets via `parseInt(h, 16).toString(16)` so equivalent representations (e.g., `2001:0db8:0000:0001::1` and `2001:db8:0:1::99`) collapse to the exact same key `2001:db8:0:1::/64`.
   - Keep `::ffff:<ipv4>` stripped to bare IPv4 (no `/64` suffix) and preserve `'unknown'` fallback and `.slice(0, 64)`.
   - Because `buildLockKey(scope, identifier, req)` calls `getClientIp(req)`, both `login:<id>:<ip>` and `admin:admin:<ip>` automatically inherit `/64` bucketing.
2. In `api/auth/login.js`:
   - Import `{ readJsonBody, parseJsonSafe, serviceHeaders }` from `'../_lib/auth'` alongside the existing `lockout` require (line 4).
   - Delete the local `readJsonBody` function (lines 9-45) so `login.js` uses the hardened 64 KB byte-capped stream reader with `settled` guard from `api/_lib/auth.js`.
   - Replace the inline `try { authData = await authRes.json(); } catch (_) { authData = null; }` block (lines 104-109) with `const authData = await parseJsonSafe(authRes);`.
   - Replace the inline `{ apikey: serviceRoleKey, Authorization: ... }` headers object in the `studio_profiles` fetch (lines 142-145) with `serviceHeaders(serviceRoleKey)`, and use `await parseJsonSafe(profileRes)` (line 150) when reading rows.
3. In `api/admin/users.js`:
   - Import `{ readJsonBody, parseJsonSafe, serviceHeaders }` from `'../_lib/auth'` alongside `verifyAdminSessionCookie` (line 4).
   - Delete the three local duplicate helper functions: `readJsonBody` (lines 11-47), `parseJsonSafe` (lines 49-55), and `serviceHeaders` (lines 85-93).
  </action>
  <verify>
    <automated>node -e "const l=require('./api/_lib/lockout'); const a=l.getClientIp({headers:{'x-vercel-forwarded-for':'2001:0db8:0000:0001::1'}}); const b=l.getClientIp({headers:{'x-vercel-forwarded-for':'2001:db8:0:1:ffff::99'}}); const c=l.getClientIp({headers:{'x-vercel-forwarded-for':'::ffff:203.0.113.5'}}); if(a!=='2001:db8:0:1::/64'||a!==b||c!=='203.0.113.5') process.exit(1); console.log('ok',a,c);"</automated>
  </verify>
  <done>
- Non-IPv4-mapped IPv6 addresses collapse to their canonical `/64` prefix in `getClientIp` / `buildLockKey`.
- `api/auth/login.js` and `api/admin/users.js` have zero local definitions of `readJsonBody`, `parseJsonSafe`, or `serviceHeaders` and import all three from `../_lib/auth`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Document stateless admin cookie TTL (IN-02) and null-guard portal canvas (IN-04)</name>
  <files>api/_lib/admin-session.js, api/admin/session.js, luminosity/scripts/portal/app.js</files>
  <action>
1. In `api/_lib/admin-session.js`:
   - Add a concise comment near `createAdminToken` (lines 46-61) explaining that admin sessions are intentionally stateless: the `jti` claim is a unique token identifier reserved for future logging/revocation, logout clears the browser cookie client-side only (`Max-Age=0`), and any copied token remains valid until its 30-minute `exp` TTL or until `ADMIN_SECRET_KEY` is rotated.
   - Do NOT add database `jti` revocation and do NOT rename `revokeServer` anywhere in `luminosity/scripts/admin/`.
2. In `api/admin/session.js`:
   - Add a concise comment inside the `method === 'DELETE'` branch (lines 14-17) noting that clearing the `HttpOnly` cookie is stateless and does not revoke the signed token server-side before its 30-minute TTL expires (unless `ADMIN_SECRET_KEY` is rotated).
3. In `luminosity/scripts/portal/app.js`:
   - Keep `let particleSpeedMultiplier = 1;` at the top of the IIFE so line 200 (`particleSpeedMultiplier = 4;`) remains valid.
   - Replace the unconditional `const ctx = bgCanvas.getContext('2d');` (line 6) with a safe lookup checking `bgCanvas && typeof bgCanvas.getContext === 'function'`, and wrap lines 7-56 (`resizeCanvas`, `window.addEventListener('resize', resizeCanvas)`, `DustParticle`, particle array init, and `animateAmbient()`) inside `if (bgCanvas && ctx) { ... }`.
   - Ensure `loginForm.addEventListener('submit', ...)` and all subsequent auth/UI bindings run even when `#bgCanvas` is missing or `getContext('2d')` returns `null`.
  </action>
  <verify>
    <automated>node -e "['api/_lib/admin-session.js','api/admin/session.js','luminosity/scripts/portal/app.js'].forEach(f=>require('node:child_process').execFileSync(process.execPath,['-c',f]))"</automated>
  </verify>
  <done>
- Stateless 30-minute TTL trade-off is documented concisely in `api/_lib/admin-session.js` and `api/admin/session.js`, with no DB `jti` revocation added and `revokeServer` untouched.
- `luminosity/scripts/portal/app.js` safely skips ambient particle setup if `bgCanvas` or its 2D context is unavailable, leaving `loginForm` bound.
  </done>
</task>

<task type="auto">
  <name>Task 3: Add tests for IPv6 /64 bucketing and shared 64 KB body cap, then run npm test</name>
  <files>tests/auth/login.test.cjs, tests/admin/users-api.test.cjs</files>
  <action>
1. In `tests/auth/login.test.cjs`:
   - Extend the `SECR-03: lockout IP extraction, lock key normalization, and error formatting` test (around line 696) to verify:
     - Equivalent IPv6 addresses within the same `/64` (`2001:0db8:0000:0001::1` and `2001:db8:0:1:ffff::99`) both return `2001:db8:0:1::/64` and yield identical `buildLockKey` output `login:maya:2001:db8:0:1::/64`.
     - Compressed loopback `::1` buckets to `0:0:0:0::/64`.
     - A different `/64` (`2001:db8:0:2::1`) produces a distinct prefix `2001:db8:0:2::/64`.
     - IPv4-mapped IPv6 `::ffff:203.0.113.5` continues to strip to `203.0.113.5`.
   - Add a test confirming `api/auth/login.js` rejects an oversized (>64 KB) string JSON body with HTTP `400` and `'Invalid JSON request body.'` without any upstream fetch (proving the shared `readJsonBody` from `api/_lib/auth.js` is active).
2. In `tests/admin/users-api.test.cjs`:
   - Add a test confirming `POST /api/admin/users` rejects an oversized (>64 KB) string JSON body with HTTP `400` and `'Invalid JSON request body.'` without any upstream fetch (proving the shared `readJsonBody` from `api/_lib/auth.js` is active).
3. Run `npm test` and confirm all test suites pass.
  </action>
  <verify>
    <automated>npm test</automated>
  </verify>
  <done>
- New assertions for IPv6 `/64` prefix bucketing and >64 KB JSON body rejection pass.
- Full `npm test` suite exits 0 with zero failures.
  </done>
</task>

</tasks>

<verification>
- `node -c` passes for all modified JS files.
- `npm test` passes (all suites green, including `test:auth` and `test:admin`).
- No unrelated files modified; `revokeServer` untouched; no DB migrations or `jti` revocation table added.
</verification>

<success_criteria>
- IN-01: Non-IPv4-mapped IPv6 addresses are bucketed to their canonical `/64` prefix in `api/_lib/lockout.js` with test coverage in `tests/auth/login.test.cjs`.
- IN-02: Stateless 30-min cookie TTL trade-off is documented concisely in `api/_lib/admin-session.js` and `api/admin/session.js`.
- IN-03: `api/auth/login.js` and `api/admin/users.js` import `readJsonBody`, `parseJsonSafe`, and `serviceHeaders` from `../_lib/auth` with zero local duplicates, verified by >64 KB body rejection tests.
- IN-04: `luminosity/scripts/portal/app.js` null-guards `bgCanvas` and `bgCanvas.getContext('2d')` before registering the `loginForm` submit handler.
</success_criteria>
