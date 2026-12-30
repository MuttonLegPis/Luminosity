---
phase: 13-security-hardening
reviewed: 2026-12-30T13:45:00Z
depth: deep
files_reviewed: 25
files_reviewed_list:
  - database/schema.sql
  - api/_lib/lockout.js
  - api/auth/login.js
  - api/_lib/admin-session.js
  - api/admin/session.js
  - api/admin/users.js
  - luminosity/scripts/vendor/supabase.min.js
  - luminosity/scripts/core/clear-session.js
  - luminosity/scripts/core/require-session.js
  - luminosity/scripts/portal/app.js
  - luminosity/scripts/admin/state.js
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/admin/app.js
  - luminosity/index.html
  - luminosity/tracker.html
  - luminosity/invoices.html
  - vercel.json
  - tests/_paths.cjs
  - tests/auth/login.test.cjs
  - tests/admin/session-api.test.cjs
  - tests/admin/users-api.test.cjs
  - tests/admin/console.test.cjs
  - tests/push/client.test.cjs
  - tests/push/deeplink.test.cjs
  - tests/site/script-order.test.cjs
findings:
  critical: 0
  warning: 5
  info: 4
  total: 9
  necessity: 0
status: issues_found
---

# Phase 13: Code Review Report

**Reviewed:** 2026-12-30T13:45:00Z
**Depth:** deep
**Files Reviewed:** 25
**Status:** issues_found

## Summary

Reviewed all Phase 13 (Security Hardening) deliverables across Plans 13-01 (Supabase-backed login brute-force lockout), 13-02 (self-hosted `@supabase/supabase-js@2.120.1`, inline script externalization, and strict `script-src 'self'` CSP), and 13-03 (HKDF + HMAC-SHA256 signed `HttpOnly` admin session cookie, unified `/api/admin/session`, and removal of `x-admin-secret` / `sessionStorage`).

**What is solid:**
- Cryptographic primitives in `api/_lib/admin-session.js` are sound: HKDF-SHA256 key derivation with domain separation, HMAC-SHA256 signing, `crypto.timingSafeEqual` for both secret comparison (via SHA-256 digests) and signature verification, expiry/clock-skew checks, and `HttpOnly; Secure; SameSite=Strict; Path=/api/admin` cookie attributes.
- `api/admin/users.js` completely removes `x-admin-secret` header authentication, eliminating any unthrottled bypass around `/api/admin/session`, and `luminosity/scripts/admin/*` eliminates all `sessionStorage` secret persistence.
- `database/schema.sql` Section 11 properly locks `public.auth_lockouts` and `public.record_auth_failure` to `service_role` with RLS enabled, zero `anon`/`authenticated` policies, `set search_path = public`, and race-free `INSERT ... ON CONFLICT DO UPDATE` column qualification.
- `luminosity/scripts/vendor/supabase.min.js` (223,654 bytes) matches the pinned SHA-384 digest (`V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ`), exports `window.supabase.createClient`, contains zero `eval`/`new Function` calls, and all five HTML entry points have zero inline `<script>` blocks, zero inline `on*=` handlers, and zero external script CDN URLs.
- All 7 test suites pass (`npm test` green).

**Key concerns found (0 Critical, 1 High, 4 Medium, 4 Low/Info):**
1. **High (`WR-01`):** `lockConsole()` fires `DELETE /api/admin/session` without `await`, without `keepalive: true`, and swallows errors — navigating away immediately after clicking "Lock Console" (e.g., clicking "Back to Studio Portal") or hitting a transient failure can leave the `HttpOnly` admin cookie intact so the next user visiting `/admin` auto-unlocks.
2. **Medium (`WR-02`):** `POST /api/admin/session` does not require `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, silently disabling admin lockout with no log output when either env var is absent.
3. **Medium (`WR-03`):** Check-then-record lockout flow allows concurrent request bursts to bypass the 5-attempt limit before the first failure is recorded.
4. **Medium (`WR-04`):** `public.auth_lockouts` has no TTL cleanup/pruning, allowing unbounded table growth under username-spray attacks while `idx_auth_lockouts_locked_until` remains unused.
5. **Medium (`WR-05`):** `parseCookies()` overwrites earlier cookies with later duplicates (reversing RFC 6265 path precedence) and `getHeader()` truncates array-valued `Cookie` headers.

## Narrative Findings (AI reviewer)

## Warnings

### WR-01: [High / WARNING] Fire-and-forget `DELETE /api/admin/session` in `lockConsole` can leave an active admin session cookie on shared devices

**File:** `luminosity/scripts/admin/users.js:95-113` (and caller `luminosity/scripts/admin/app.js:129-131`)
**Severity:** High (WARNING)
**Issue:** When an admin clicks **Lock Console**, `lockConsole('', { revokeServer: true })` immediately hides `adminConsoleView`, reveals `adminGateView` (which displays the `<a href="/luminosity">Back to Studio Portal</a>` link at `admin.html:46`), and fires:
```js
if (options && options.revokeServer) {
  fetch('/api/admin/session', {
    method: 'DELETE',
    credentials: 'same-origin'
  }).catch(function () {});
}
```
Because this request is neither awaited nor given `keepalive: true`, and both network errors and non-2xx responses are silently ignored:
1. If the admin clicks **Lock Console** and immediately clicks **Back to Studio Portal**, refreshes, or closes the tab before the `DELETE` response returns, the browser can abort the request and never process the `Set-Cookie: luminosity_admin_session=; Max-Age=0` header.
2. If the browser is momentarily offline or `/api/admin/session` returns 5xx, the UI still switches cleanly to the locked gate with no warning while the valid `HttpOnly` cookie stays active for up to 30 minutes.
3. The next person who opens `/admin` on that shared studio workstation triggers `bootstrapAdminSession()` (`luminosity/scripts/admin/app.js:276`), which sends the surviving cookie to `GET /api/admin/users` and automatically unlocks the Admin Console without prompting for `ADMIN_SECRET_KEY`.

Compare `luminosity/scripts/core/auth.js:402-415`, which explicitly `await`s `/api/auth/logout` with `keepalive: true`.

**Fix:** Await cookie revocation with `keepalive: true`, disable `lockConsoleBtn` while in flight, and surface a warning on `adminGateError` if the server could not confirm clearing the session cookie:
```js
async function lockConsole(errorMsg, options) {
  closeAllModals();
  N.state.users = [];
  N.dom.adminSecretInput.value = '';
  N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);

  let revokeFailed = false;
  if (options && options.revokeServer) {
    if (N.dom.lockConsoleBtn) N.dom.lockConsoleBtn.disabled = true;
    try {
      const res = await fetch('/api/admin/session', {
        method: 'DELETE',
        credentials: 'same-origin',
        keepalive: true,
        cache: 'no-store'
      });
      if (!res || !res.ok) revokeFailed = true;
    } catch (_) {
      revokeFailed = true;
    } finally {
      if (N.dom.lockConsoleBtn) N.dom.lockConsoleBtn.disabled = false;
    }
  }

  N.dom.adminConsoleView.classList.add('hidden');
  N.dom.adminGateView.classList.remove('hidden');

  if (errorMsg) {
    N.showAlert(N.dom.adminGateError, errorMsg, N.dom.adminSecretInput);
  } else if (revokeFailed) {
    N.showAlert(
      N.dom.adminGateError,
      'Could not confirm server session lock. Close this browser window or try locking again.',
      N.dom.adminSecretInput
    );
  } else {
    N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
    N.dom.adminSecretInput.focus();
  }
}
```

---

### WR-02: [Medium / WARNING] `POST /api/admin/session` silently disables brute-force lockout when Supabase env vars are missing

**File:** `api/admin/session.js:41-59` (interacting with `api/_lib/lockout.js:45-47,86-88`)
**Severity:** Medium (WARNING)
**Issue:** `api/admin/users.js:433` requires all three environment variables (`ADMIN_SECRET_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`) and fails closed with HTTP `500` if any is absent. By contrast, `api/admin/session.js:42` only checks `if (!adminSecretKey)`. If `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing or misconfigured, `lockout.checkLockout` and `lockout.recordFailure` silently return `{ locked: false }` without even logging a warning. Because `api/admin/users.js` cannot serve requests without those variables anyway, allowing `POST /api/admin/session` to proceed serves no operational purpose while silently exposing `ADMIN_SECRET_KEY` to unthrottled brute-force guessing with zero telemetry.

**Fix:** Enforce all three required environment variables in `POST /api/admin/session` (matching `api/admin/users.js:433`), and log a warning if `lockout.js` is called without credentials:
```js
// api/admin/session.js (inside method === 'POST')
if (!adminSecretKey || !supabaseUrl || !serviceRoleKey) {
  return res.status(500).json({
    error: 'Admin server environment variables are not configured.'
  });
}
```

---

### WR-03: [Medium / WARNING] Check-then-record TOCTOU race allows parallel request bursts to bypass the 5-attempt lockout cap

**File:** `api/admin/session.js:55-70`, `api/auth/login.js:77-112`
**Severity:** Medium (WARNING)
**Issue:** Both handlers perform a `GET /rest/v1/auth_lockouts` (`checkLockout`), verify the credential, and only then invoke `POST /rest/v1/rpc/record_auth_failure` (`recordFailure`). This is particularly acute on `POST /api/admin/session`, where `isValidAdminSecret()` runs locally in <1 ms while the Supabase HTTP calls take ~30–100 ms: an attacker sending `N` concurrent requests in a single burst from one IP will have all `N` requests read `locked: false` before any `recordFailure` commits `locked_until`, allowing far more than 5 secret guesses per 15-minute lockout window.

**Fix:** Perform an atomic check-and-increment RPC *before* verifying the secret/password (and call `clearLockout` on success), or add a dedicated `reserve_auth_attempt` RPC that increments `failed_attempts` and returns `locked` in a single atomic statement. For `POST /api/admin/session`, this closes the concurrent burst window completely and reduces failed-attempt Supabase round-trips from two (`GET` + `POST`) to one (`POST`).

---

### WR-04: [Medium / WARNING] `public.auth_lockouts` grows without bound and `idx_auth_lockouts_locked_until` is never queried

**File:** `database/schema.sql:880-890`, `api/_lib/lockout.js:137-158`
**Severity:** Medium (WARNING)
**Issue:** Every failed login for any syntactically valid `studioUserId` (`/^[a-z0-9][a-z0-9_-]{1,31}$/`) from any IP inserts a permanent row into `public.auth_lockouts`. Rows are only removed when `clearLockout()` runs after a *successful* authentication for that exact `(scope, id, ip)` tuple. Failed attempts against non-existent handles or rotating IPs are never expired or pruned, so a sustained credential-stuffing or username-spray scan causes unbounded table and index growth. Additionally, `idx_auth_lockouts_locked_until` (`database/schema.sql:888-889`) is never used by any query (all reads/writes filter solely by PK `lock_key`).

**Fix:** Prune stale lockout rows periodically—for example, run a `DELETE` for expired/stale rows (e.g., `updated_at < now() - interval '24 hours'` and `(locked_until is null or locked_until <= now())`) during the existing daily Vercel Cron job (`/api/push/dispatch`), or inside a service-role cleanup RPC, and ensure the secondary index matches the pruning predicate (e.g., `idx_auth_lockouts_updated_at`).

---

### WR-05: [Medium / WARNING] `parseCookies` reverses RFC 6265 duplicate-cookie precedence and `getHeader` truncates array-valued `Cookie` headers

**File:** `api/_lib/admin-session.js:9-19,131-148`
**Severity:** Medium (WARNING)
**Issue:**
1. Per RFC 6265 §5.4, when a client holds multiple cookies with the same name (for example, a legitimate `Path=/api/admin` cookie and a stale or subdomain-tossed `Path=/` cookie), browsers serialize the **more-specific `Path` first**. `parseCookies` executes `map[name] = value` unconditionally (`api/_lib/admin-session.js:145`), so the **last** (least-specific) duplicate overwrites the first and causes `verifyAdminSessionCookie` to reject valid admin sessions.
2. `getHeader` (`api/_lib/admin-session.js:16`) returns `Array.isArray(val) ? String(val[0] || '') : String(val || '')`. If an HTTP/2 proxy or runtime passes multiple `Cookie` header values as an array, all entries after `val[0]` are silently dropped.

**Fix:** Use a null-prototype map, keep first-match precedence, and join array-valued `cookie` headers with `'; '`:
```js
function parseCookies(req) {
  const headers = (req && req.headers) || {};
  let raw = '';
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === 'cookie') {
      const val = headers[key];
      raw = Array.isArray(val) ? val.join('; ') : String(val || '');
      break;
    }
  }
  const map = Object.create(null);
  if (!raw) return map;

  const pairs = raw.split(';');
  for (let i = 0; i < pairs.length; i += 1) {
    const part = pairs[i];
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    if (!name || name in map) continue;
    map[name] = part.slice(eqIdx + 1).trim();
  }
  return map;
}
```

---

## Info

### IN-01: [Low / INFO] Exact IPv6 keying allows `/64` prefix rotation to bypass IP-based lockout

**File:** `api/_lib/lockout.js:20-31`
**Severity:** Low (INFO)
**Issue:** `getClientIp()` strips `::ffff:` for IPv4-mapped addresses but keeps full IPv6 addresses verbatim. An attacker with a standard IPv6 `/64` allocation can rotate host suffixes (`::1`, `::2`, ...) to receive 5 fresh attempts per address against `admin:admin:<ip>` and `login:<id>:<ip>`.
**Fix:** For non-IPv4-mapped IPv6 addresses, expand and bucket to the `/64` prefix (first 4 hextets) when building lock keys.

---

### IN-02: [Low / INFO] Stateless admin cookie logout does not revoke `jti` server-side despite `jti` claim and `revokeServer` option name

**File:** `api/_lib/admin-session.js:53-58`, `api/admin/session.js:14-17`, `luminosity/scripts/admin/users.js:101-106`
**Severity:** Low (INFO)
**Issue:** `createAdminToken()` embeds a 16-byte random `jti`, and `lockConsole()` uses `{ revokeServer: true }`, yet `DELETE /api/admin/session` only clears the browser cookie via `Set-Cookie: Max-Age=0`. Any exfiltrated copy of the cookie remains valid for the remainder of its 30-minute TTL unless `ADMIN_SECRET_KEY` is rotated.
**Fix:** Either document this stateless 30-minute TTL trade-off explicitly (and rename `revokeServer` to `clearCookie` so callers do not assume server-side revocation) or persist revoked `jti` values in Supabase if immediate server-side invalidation is required.

---

### IN-03: [Low / INFO] Duplicated request/JSON helpers remain in `api/auth/login.js` and `api/admin/users.js`

**File:** `api/auth/login.js:9-40`, `api/admin/users.js:11-51,78-86`
**Severity:** Low (INFO)
**Issue:** `api/admin/session.js` and `api/_lib/lockout.js` reuse the hardened `readJsonBody`, `parseJsonSafe`, and `serviceHeaders` helpers from `api/_lib/auth.js`, while `api/auth/login.js` and `api/admin/users.js` still maintain older local duplicates (whose stream readers lack a `settled` guard and whose string-body branch omits the 64 KB UTF-8 byte cap).
**Fix:** Remove the local duplicates in `api/auth/login.js` and `api/admin/users.js` and import `{ readJsonBody, parseJsonSafe, serviceHeaders }` from `../_lib/auth`.

---

### IN-04: [Low / INFO] Global `/(.*)` `script-src 'self'` CSP also applies to proxied `/special/` route; `portal/app.js` lacks null-guard on canvas 2D context

**File:** `vercel.json:66-99`, `luminosity/scripts/portal/app.js:5-6`
**Severity:** Low (INFO)
**Issue:**
1. The `/(.*)` header rule in `vercel.json` merges onto `/special/(.*)` (which reverse-proxies `https://MuttonLegPis.github.io/Birthday-assignment/`). Tightening `script-src` to `'self'` globally will block any inline or CDN scripts on `/special/` if that external page uses them.
2. In `luminosity/scripts/portal/app.js:5-6`, `bgCanvas.getContext('2d')` is called unconditionally before the `loginForm` submit handler is registered (line 70). If canvas 2D context creation ever fails or returns `null`, the script throws and leaves the login form unbound.
**Fix:** Spot-check `/special/` after deploy if it is still actively used, and wrap the ambient canvas particle block in `luminosity/scripts/portal/app.js` with `if (bgCanvas) { const ctx = bgCanvas.getContext('2d'); if (ctx) { ... } }`.

---

_Reviewed: 2026-12-30T13:45:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: deep_
