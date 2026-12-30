# Phase 13: Security Hardening - Research

**Researched:** 2026-12-30
**Domain:** Web application security hardening (HMAC-signed HttpOnly cookies, Supabase-backed brute-force lockout, strict CSP without `'unsafe-inline'`, self-hosted vendor scripts)
**Confidence:** HIGH

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SECR-02 | Admin signs in once and gets a short-lived, signed, httpOnly, SameSite=Strict cookie; the secret is no longer kept in browser storage | `api/_lib/admin-session.js` (HMAC-SHA256 via Node `node:crypto` with HKDF domain-separated key), unified `api/admin/session.js` (`POST`/`GET`/`DELETE`), cookie verification in `api/admin/users.js`, and removal of `sessionStorage` + `x-admin-secret` from `luminosity/scripts/admin/*`. |
| SECR-03 | Login and admin secret checks lock an ID + IP for 15 minutes after 5 failures, backed by a Supabase table | Service-role-only `public.auth_lockouts` table + atomic `public.record_auth_failure` / `public.clear_auth_lockout` RPCs in `database/schema.sql`, shared `api/_lib/lockout.js` with Vercel IP extraction (`x-vercel-forwarded-for` → `x-forwarded-for` → `x-real-ip`), wired into `api/auth/login.js` and `api/admin/session.js`. |
| SECR-04 | All pages run with no inline scripts and `script-src` without `'unsafe-inline'` | Complete audit of all 5 HTML pages and all JS files: 5 inline `<script>` blocks found across `luminosity/index.html` (2), `luminosity/tracker.html` (1), and `luminosity/invoices.html` (2); 0 inline event handlers (`on*=`) anywhere. Externalize to `core/clear-session.js`, `core/require-session.js`, `portal/app.js`, delete `html2pdf` CDN fallback, and update `vercel.json` CSP. |
| SECR-05 | `supabase-js` is served from the app's own domain, and CDN script hosts (including the html2pdf fallback) are removed from the pages and CSP | Vendor `@supabase/supabase-js@2.120.1` UMD bundle into `luminosity/scripts/vendor/supabase.min.js` (verified against pinned SRI `sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ`), remove `cdnjs.cloudflare.com` fallback in `invoices.html`, set `script-src 'self'` in `vercel.json`. |
</phase_requirements>

## Project Constraints (from GEMINI.md)

- **Deployment Platform:** Must continue running cleanly on Vercel static hosting + Vercel Serverless Functions (`api/*.js`) with Supabase PostgreSQL (`"framework": null`, `"buildCommand": null`, `"outputDirectory": "."`) `[VERIFIED: vercel.json:4-6]`.
- **Zero-Build Static Frontend:** No bundler, no transpiler, no browser ES `import`/`export`; all client scripts are IIFEs with `'use strict';` attaching to `window` namespaces `[VERIFIED: luminosity/scripts/core/auth.js:8-10]`.
- **Data Integrity & Multi-Tenant Isolation:** Existing schema migrations and `user_id` + RLS policies must stay idempotent and protect existing data `[VERIFIED: database/schema.sql:308-396]`.
- **No Unapproved Open Access:** Accounts remain admin-provisioned only; anon/authenticated roles have zero access to internal/service-role tables (`public.push_dispatch_log` pattern in `database/schema.sql:845-869`).
- **Out of Scope (from REQUIREMENTS.md):** Removing `style-src 'unsafe-inline'` is explicitly out of scope (`"Removing style-src 'unsafe-inline' | Pages rely heavily on inline styles"`) `[VERIFIED: .planning/REQUIREMENTS.md:57]`. No new npm dependencies for tests (`node --test`, `.test.cjs`, stubbed Supabase/DOM) `[VERIFIED: .planning/REQUIREMENTS.md:11]`.

## Summary

Phase 13 hardens four distinct attack surfaces in Luminosity without introducing any new npm runtime dependencies or build steps: (1) replacing the browser-stored `ADMIN_SECRET_KEY` (`sessionStorage` + `x-admin-secret` header) with a short-lived HMAC-SHA256-signed `HttpOnly; Secure; SameSite=Strict` cookie; (2) adding Supabase-backed brute-force lockout throttling (5 failures → 15-minute lockout per normalized `ID + IP`) to both user login (`api/auth/login.js`) and admin sign-in (`api/admin/session.js`); (3) externalizing the 5 remaining inline `<script>` blocks across `luminosity/index.html`, `luminosity/tracker.html`, and `luminosity/invoices.html` and removing `'unsafe-inline'` from `script-src`; and (4) self-hosting `@supabase/supabase-js@2.120.1` alongside the already-vendored `html2pdf.bundle.min.js` so `script-src` tightens to `'self'` with zero CDN script hosts.

A full audit of all 5 HTML pages (`index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`) and all non-vendor JS modules under `luminosity/scripts/` confirmed **zero** inline HTML event handler attributes (`onclick="..."`, `onchange="..."`, etc.), **zero** `javascript:` URLs, and **zero** `eval()` / `new Function()` calls. The only remaining CSP `script-src 'self'` blockers are the 5 inline `<script>` tags and the 3 CDN `<script>` references (`cdn.jsdelivr.net` in `tracker.html` and `invoices.html`, plus the `cdnjs.cloudflare.com` fallback in `invoices.html`).

A critical deployment constraint uncovered during research: the repository currently deploys **9 Vercel Serverless Functions** under `api/` (`api/_lib/*` is ignored by Vercel). Combining admin login (`POST`), session status (`GET`), and logout (`DELETE`) into a single `api/admin/session.js` function keeps total deployments at **10** — safely under the Vercel Hobby 12-function ceiling — while eliminating any unthrottled `x-admin-secret` backdoor on `api/admin/users.js`.

**Primary recommendation:** Implement in three clean tracks: (1) `api/_lib/lockout.js` + `database/schema.sql` Section 11 + `api/auth/login.js` lockout; (2) `api/_lib/admin-session.js` + `api/admin/session.js` + cookie-only `api/admin/users.js` + `luminosity/scripts/admin/*` migration; (3) vendor `supabase.min.js`, externalize the 5 inline `<script>` blocks, tighten `vercel.json` `script-src 'self'`, and add permanent static CSP/CDN regression tests.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Admin secret verification & cookie minting/clearing | API / Backend (`api/admin/session.js`, `api/_lib/admin-session.js`) | Browser / Client (`luminosity/scripts/admin/*`) | Secret must never persist in browser storage; `HttpOnly` cookie can only be set/cleared by server `Set-Cookie` headers. |
| Admin CRUD authorization | API / Backend (`api/admin/users.js`) | — | Server verifies signed `HttpOnly` cookie before touching Supabase Auth or `studio_profiles`. |
| Brute-force lockout state & atomic counter | Database / Storage (`public.auth_lockouts` + RPCs in `database/schema.sql`) | API / Backend (`api/_lib/lockout.js`, `api/auth/login.js`, `api/admin/session.js`) | Serverless functions are stateless across invocations; PostgreSQL `ON CONFLICT DO UPDATE` provides atomic cross-instance throttling. |
| Client script execution & CSP enforcement | CDN / Static (`vercel.json` headers + `luminosity/scripts/*`) | Browser / Client (HTML entry points) | Vercel edge serves `Content-Security-Policy: ... script-src 'self'`; browser enforces zero inline/CDN scripts. |
| Third-party browser libraries (`supabase-js`, `html2pdf`) | CDN / Static (`luminosity/scripts/vendor/*`) | — | Self-hosted static assets eliminate third-party CDN trust and allow `script-src 'self'`. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Node.js `node:crypto` | Built-in (Node `>=22`, verified `v24.15.0`) `[VERIFIED: package.json:5-7]` | HMAC-SHA256 cookie signing, `hkdfSync` key derivation, `timingSafeEqual`, `randomBytes` | Zero dependencies, constant-time primitives, already used in `api/admin/users.js:2`. |
| `@supabase/supabase-js` (UMD bundle) | `2.120.1` `[VERIFIED: npm registry]` | Browser Supabase client (`window.supabase.createClient`) | Exact version currently pinned via SRI in `luminosity/tracker.html:211` and `luminosity/invoices.html:38`. |
| `html2pdf.bundle.min.js` | `0.10.1` (already vendored, 905,958 bytes) `[VERIFIED: luminosity/scripts/vendor/html2pdf.bundle.min.js]` | Client-side A4 PDF export | Already self-hosted under `luminosity/scripts/vendor/`; only the dead `cdnjs.cloudflare.com` fallback needs removal. |
| Supabase PostgreSQL + PostgREST RPCs | Project database (`database/schema.sql`) | Atomic `auth_lockouts` table and PL/pgSQL functions | Matches existing `service_role`-only table pattern (`public.push_dispatch_log` in `database/schema.sql:845-869`). |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node:test` + `node:assert/strict` + `node:vm` | Built-in (Node `v24.15.0`) | Unit & characterization tests (`tests/**/*.test.cjs`) | All server handler, admin console, and static CSP/script-order tests. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Built-in `node:crypto` HMAC-SHA256 cookie | `jsonwebtoken` or `cookie` npm package | Adds external dependencies to a zero-build repo where a 60-line `api/_lib/admin-session.js` is simpler, auditable, and needs zero `package.json` changes. |
| Supabase `auth_lockouts` table + atomic RPC | Upstash Redis / Vercel KV | Requirement SECR-03 explicitly mandates `"backed by a Supabase table"` `[VERIFIED: .planning/REQUIREMENTS.md:36]`. |
| Single `api/admin/session.js` (`POST`/`GET`/`DELETE`) | Separate `api/admin/login.js`, `logout.js`, `session.js` | Separate files would push Vercel serverless function count from 9 to 12 (hitting the Vercel Hobby 12-function limit). |

**Installation:**
No `npm install` required. Vendor `@supabase/supabase-js@2.120.1` UMD bundle directly to `luminosity/scripts/vendor/supabase.min.js` and verify its SHA-384 digest matches the existing SRI hash `sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ`.

## Architecture Patterns

### System Architecture Diagram

```text
[Browser: /admin]
  |-- POST /api/admin/session { secret } (credentials: same-origin)
  |     v
  |   [api/admin/session.js]
  |     |-- 1. Extract IP (x-vercel-forwarded-for -> x-forwarded-for -> x-real-ip)
  |     |-- 2. Check lockout (api/_lib/lockout.js -> GET public.auth_lockouts)
  |     |       `-- locked? --> 429 { error, retryAfter } + Retry-After header
  |     |-- 3. timingSafeEqual(sha256(secret), sha256(ADMIN_SECRET_KEY))
  |     |       |-- fail --> POST /rpc/record_auth_failure (5 fails -> 15m lock) --> 401
  |     |       `-- pass --> DELETE public.auth_lockouts + mint HMAC cookie
  |     |                    Set-Cookie: luminosity_admin_session=...; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=1800
  |     `-- 200 { authenticated: true, expiresAt }
  |
  |-- GET/POST/PATCH/DELETE /api/admin/users (cookie auto-sent, NO x-admin-secret)
  |     v
  |   [api/admin/users.js] --> verifyAdminCookie(req, ADMIN_SECRET_KEY)
  |     |-- invalid/expired --> 401
  |     `-- valid --> Supabase Auth / studio_profiles CRUD
  |
  `-- DELETE /api/admin/session (Lock Console)
        `-- Set-Cookie: luminosity_admin_session=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT

[Browser: /luminosity/login]
  `-- POST /api/auth/login { userId, password }
        v
      [api/auth/login.js]
        |-- 1. Validate handle & password format (400 on malformed)
        |-- 2. Check lockout for key `login:<studioUserId>:<ip>`
        |       `-- locked? --> 429 { error, retryAfter } + Retry-After header
        |-- 3. POST Supabase /auth/v1/token?grant_type=password
        |       |-- 400/401 --> POST /rpc/record_auth_failure --> 401
        |       `-- 200 --> DELETE public.auth_lockouts --> profile check --> 200/403
```

### Pattern 1: Signed Admin Session Cookie (`api/_lib/admin-session.js`) — SECR-02

**Current state (verified in codebase):**
- `luminosity/scripts/admin/state.js:15`: `const SESSION_ADMIN_SECRET_KEY = 'luminosity:admin_secret';` `[VERIFIED: luminosity/scripts/admin/state.js:15]`
- `luminosity/scripts/admin/state.js:25`: `let secret = '';` and `state.js:150`: `'x-admin-secret': secret` `[VERIFIED: luminosity/scripts/admin/state.js:25,146-152]`
- `luminosity/scripts/admin/app.js:38`: `N.safeSessionSet(N.SESSION_ADMIN_SECRET_KEY, entered);` `[VERIFIED: luminosity/scripts/admin/app.js:38]`
- `luminosity/scripts/admin/app.js:268`: `const savedSecret = N.safeSessionGet(N.SESSION_ADMIN_SECRET_KEY);` `[VERIFIED: luminosity/scripts/admin/app.js:268]`
- `api/admin/users.js:471-474`: reads `getHeader(req, 'x-admin-secret')` and checks `isValidAdminSecret(providedSecret, adminSecretKey)` `[VERIFIED: api/admin/users.js:471-476]`.

**Target design:**
- **Cookie Name:** `luminosity_admin_session`
- **TTL:** `1800` seconds (30 minutes) default; overridable via `process.env.ADMIN_SESSION_TTL_SECONDS` clamped to `[300, 3600]` so it stays short-lived.
- **Attributes:** `HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=1800` + `Secure` (always emitted except when explicitly running plain HTTP on `localhost`/`127.0.0.1` with `x-forwarded-proto: http`).
  - Why `Path=/api/admin`? The cookie is ONLY transmitted to `/api/admin/session` and `/api/admin/users`, never leaked to `/api/auth/*`, `/api/push/*`, or static asset requests.
  - Why default `Secure`? Production Vercel always runs HTTPS (`Strict-Transport-Security` is already enabled in `vercel.json:71-73`), and unit tests with minimal mock `req` objects automatically assert the `Secure` attribute.
- **Token Format & Cryptography:**
  - Payload: `{ v: 1, iat: nowSec, exp: nowSec + ttlSec, jti: crypto.randomBytes(16).toString('hex') }`
  - `payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')`
  - Signing key (domain-separated via HKDF): `crypto.hkdfSync('sha256', Buffer.from(adminSecretKey, 'utf8'), Buffer.alloc(0), Buffer.from('luminosity:admin-session:v1', 'utf8'), 32)`
  - `sigB64 = crypto.createHmac('sha256', signingKey).update(payloadB64).digest('base64url')`
  - Token: `${payloadB64}.${sigB64}`
  - Verification: check exact two dot-separated segments, recompute HMAC-SHA256, compare buffers with `crypto.timingSafeEqual`, parse JSON, verify `v === 1`, `Number.isFinite(exp)`, `Number.isFinite(iat)`, `nowSec < exp`, and `iat <= nowSec + 60`.
  - Rotating `ADMIN_SECRET_KEY` immediately invalidates every active admin cookie.
- **Endpoints (`api/admin/session.js`):**
  - `POST /api/admin/session`: validates `{ secret }` body, enforces lockout (`scope = 'admin'`, `identifier = 'admin'`, `ip`), sets `Set-Cookie` on valid secret, returns `200 { authenticated: true, expiresAt }`. Returns `401` on wrong secret, `429` + `Retry-After` when locked, `400` on invalid JSON.
  - `GET /api/admin/session`: validates cookie, returns `200 { authenticated: true, expiresAt }` or `401 { authenticated: false, error: 'Admin session expired or invalid.' }`.
  - `DELETE /api/admin/session`: clears cookie (`Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`), returns `200 { authenticated: false }`.
- **Auth gate in `api/admin/users.js`:**
  - Replace `x-admin-secret` header check with `verifyAdminSessionCookie(req, adminSecretKey)`.
  - Reject `x-admin-secret` without a valid cookie (`401`) so there is no unthrottled secret-guessing bypass on `/api/admin/users`.
- **Admin frontend (`luminosity/scripts/admin/state.js`, `users.js`, `app.js`):**
  - Remove `SESSION_ADMIN_SECRET_KEY`, private `secret`, `N.setSecret`, `safeSessionGet`, `safeSessionSet`, `safeSessionRemove`.
  - `apiRequest(method, body)` sends `credentials: 'same-origin'` and NO `x-admin-secret` header.
  - Gate submit sends `POST /api/admin/session` with `{ secret: entered }` and `credentials: 'same-origin'`, clears `N.dom.adminSecretInput.value = ''`, then calls `N.fetchUsersList()` and shows the console.
  - `bootstrapAdminSession()` calls `GET /api/admin/users` (single round-trip with `credentials: 'same-origin'`): on `200` it shows the console and renders users; on `401` it stays silently on the gate view with NO error alert.
  - `lockConsole(errorMsg)` calls `DELETE /api/admin/session` (`credentials: 'same-origin'`, best-effort) and resets UI state.
  - Check `tests/admin/console.test.cjs` and `tests/admin/users-api.test.cjs` — both must be updated to assert cookie-based auth and zero `sessionStorage` writes.

### Pattern 2: Supabase-Backed Lockout Throttling (`api/_lib/lockout.js`) — SECR-03

**IP Resolution on Vercel:**
```js
function getClientIp(req) {
  const headers = (req && req.headers) || {};
  // Prefer Vercel's edge-injected header (not spoofable behind Vercel edge)
  const raw =
    headers['x-vercel-forwarded-for'] ||
    headers['x-forwarded-for'] ||
    headers['x-real-ip'] ||
    (req && req.socket && req.socket.remoteAddress) ||
    '';
  const first = String(Array.isArray(raw) ? raw[0] : raw).split(',')[0].trim().toLowerCase();
  const normalized = first.startsWith('::ffff:') ? first.slice(7) : first;
  return (normalized || 'unknown').slice(0, 64);
}
```
- **Normalized Lock Key:** `${scope}:${normalizedId}:${ip}`
  - Login: `login:${studioUserId}:${ip}` (where `studioUserId` is already trimmed & lowercased).
  - Admin: `admin:admin:${ip}` (single admin credential, keyed per IP).
- **Schema (`database/schema.sql` — Section 11):**
  - Follows the exact `service_role`-only pattern of Section 10 (`public.push_dispatch_log` in `database/schema.sql:845-869`):
    - Table `public.auth_lockouts(lock_key text primary key, failed_attempts integer not null default 0, first_failed_at timestamptz not null default now(), locked_until timestamptz, updated_at timestamptz not null default now())`.
    - `revoke all on table public.auth_lockouts from anon, public, authenticated;`
    - `grant all privileges on table public.auth_lockouts to service_role;`
    - `alter table public.auth_lockouts enable row level security;` (zero policies for `anon`/`authenticated` → default deny).
  - Atomic PL/pgSQL RPC `public.record_auth_failure(p_lock_key text, p_max_attempts integer default 5, p_window_seconds integer default 900, p_lockout_seconds integer default 900)` returning `table(failed_attempts integer, locked_until timestamptz, retry_after_seconds integer)`:
    - Single atomic `INSERT ... ON CONFLICT (lock_key) DO UPDATE` so concurrent requests cannot race past 5 attempts.
    - If `locked_until > now()`, keeps existing `locked_until`.
    - Else if `first_failed_at < now() - make_interval(secs => p_window_seconds)` or previous `locked_until <= now()`, resets `failed_attempts = 1`, `first_failed_at = now()`, `locked_until = null`.
    - Else increments `failed_attempts = failed_attempts + 1`, and if `>= p_max_attempts` sets `locked_until = now() + make_interval(secs => p_lockout_seconds)`.
    - `revoke all on function public.record_auth_failure(...) from anon, public, authenticated;`
    - `grant execute on function public.record_auth_failure(...) to service_role;`
- **Check / Record / Clear lifecycle:**
  1. `checkLockout(config, lockKey, fetchImpl)`: `GET ${supabaseUrl}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent(lockKey)}&select=failed_attempts,locked_until&limit=1` with `serviceHeaders(serviceRoleKey)`. If row has `locked_until` in the future, returns `{ locked: true, retryAfter: Math.max(1, Math.ceil((Date.parse(locked_until) - Date.now()) / 1000)) }`.
  2. If `locked === true`: immediately return HTTP `429` with `res.setHeader('Retry-After', String(retryAfter))` and JSON `{ error: 'Too many failed attempts. Try again in ' + mins + (mins === 1 ? ' minute.' : ' minutes.'), retryAfter }` BEFORE calling Supabase Auth or comparing the admin secret.
  3. On auth failure (`400`/`401` from Supabase token grant in `api/auth/login.js`, or wrong secret in `api/admin/session.js`): call `recordFailure(config, lockKey, fetchImpl)` via `POST ${supabaseUrl}/rest/v1/rpc/record_auth_failure`. Attempts 1–5 return `401` (attempt 5 sets `locked_until = now() + 15 min`), and attempt 6+ is refused at step 2 with `429` for 15 minutes.
  4. On auth success (`200` from Supabase token grant in `api/auth/login.js`, or valid secret in `api/admin/session.js`): call `clearLockout(config, lockKey, fetchImpl)` via `DELETE ${supabaseUrl}/rest/v1/auth_lockouts?lock_key=eq.${encodeURIComponent(lockKey)}` (best-effort; does not fail login if cleanup throws).
  5. Note on `api/auth/login.js` when `SUPABASE_SERVICE_ROLE_KEY` is omitted: existing tests in `tests/auth/login.test.cjs` use `loginEnv()` without `SUPABASE_SERVICE_ROLE_KEY` `[VERIFIED: tests/auth/login.test.cjs:108-113]`. When `serviceRoleKey` is empty, `api/_lib/lockout.js` no-ops cleanly so existing non-service-role tests remain unbroken, while new lockout tests set `SUPABASE_SERVICE_ROLE_KEY` and test full 5-failure → 429 → 15m expiry → reset-on-success flows.
  6. Note on missing table / transient DB failure: if `auth_lockouts` returns `PGRST205`/`42P01` or network error, log via `console.error` and fail open so deploying code minutes before re-running `database/schema.sql` does not lock out all studio users.

### Pattern 3: Complete Inline Script & Event Handler Audit — SECR-04

Every HTML page and non-vendor JS file was audited `[VERIFIED: codebase audit]`:

| File | Inline `<script>` Tags | Inline Event Handlers (`on*=`) | Action Required |
|------|------------------------|--------------------------------|-----------------|
| `index.html` | 0 `[VERIFIED: index.html:1-219]` | 0 | None (already clean). |
| `admin.html` | 0 `[VERIFIED: admin.html:1-211]` | 0 | None (already clean; locked by `tests/site/script-order.test.cjs:136-146`). |
| `luminosity/index.html` | **2**: lines 16–18 (`LuminosityAuth.clearSession()`) and lines 588–832 (canvas + login form + shutter animation) `[VERIFIED: luminosity/index.html:16-18,588-832]` | 0 | Move lines 16–18 to `/luminosity/scripts/core/clear-session.js`; move lines 588–832 to `/luminosity/scripts/portal/app.js`. |
| `luminosity/tracker.html` | **1**: lines 20–22 (`LuminosityAuth.requireSession()`) `[VERIFIED: luminosity/tracker.html:20-22]` | 0 | Move to `/luminosity/scripts/core/require-session.js`. |
| `luminosity/invoices.html` | **2**: lines 21–23 (`LuminosityAuth.requireSession()`) and lines 29–37 (`cdnjs.cloudflare.com` `html2pdf` fallback) `[VERIFIED: luminosity/invoices.html:21-23,29-37]` | 0 | Replace lines 21–23 with `/luminosity/scripts/core/require-session.js`; **delete** lines 29–37 completely (SECR-05). |
| `luminosity/scripts/**/*.js` (non-vendor) | N/A | 0 HTML `on*=` attributes (only JS property assignments like `el.onclick = ...` and `reader.onload = ...`, which CSP allows) | None. |

**Existing tests that inspect inline scripts and MUST be updated:**
1. `tests/push/client.test.cjs:784-791` `[VERIFIED: tests/push/client.test.cjs:784-791]`:
   ```js
   const pushIdx = html.indexOf('<script src="/luminosity/scripts/push/client.js"></script>');
   const reqIdx = html.indexOf('LuminosityAuth.requireSession()');
   assert.ok(pushIdx !== -1, `${name} missing /luminosity/scripts/push/client.js script tag`);
   assert.ok(reqIdx !== -1, `${name} missing requireSession() call`);
   assert.ok(pushIdx < reqIdx, `${name} must load /luminosity/scripts/push/client.js before requireSession()`);
   ```
   -> Update to search for `<script src="/luminosity/scripts/core/require-session.js"></script>` in `tracker.html` and `invoices.html`, assert `pushIdx < reqIdx`, and assert `require-session.js` invokes `LuminosityAuth.requireSession()`.
2. `tests/push/deeplink.test.cjs:85-90` `[VERIFIED: tests/push/deeplink.test.cjs:85-90]`:
   ```js
   test('luminosity/index.html captures pending project on pageshow and forwards on login redirect', () => {
     const html = fs.readFileSync(PATHS.PORTAL_HTML, 'utf8');
     assert.match(html, /capturePendingProjectFromUrl\s*\(\s*\)/);
     assert.match(html, /getPendingProjectId\s*\(\s*\)/);
     assert.match(html, /\/luminosity\/tracker\?project=/);
   });
   ```
   -> Add `PORTAL_APP_JS`, `CLEAR_SESSION_JS`, `REQUIRE_SESSION_JS`, and `SUPABASE_VENDOR_JS` to `tests/_paths.cjs`, and update this test to verify `PORTAL_HTML` loads `/luminosity/scripts/portal/app.js` and `PORTAL_APP_JS` contains the three deep-link patterns.

### Pattern 4: Self-Hosted Scripts & Strict CSP (`vercel.json`) — SECR-05

**Current external script tags (verified):**
1. `luminosity/tracker.html:211`:
   `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.min.js" integrity="sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ" crossorigin="anonymous"></script>` `[VERIFIED: luminosity/tracker.html:211]`
2. `luminosity/invoices.html:38`:
   `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.min.js" integrity="sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ" crossorigin="anonymous"></script>` `[VERIFIED: luminosity/invoices.html:38]`
3. `luminosity/invoices.html:29-37`:
   `s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";` `[VERIFIED: luminosity/invoices.html:32]`

**Target state:**
- Download `@supabase/supabase-js@2.120.1` `dist/umd/supabase.min.js` (from npm tarball `https://registry.npmjs.org/@supabase/supabase-js/-/supabase-js-2.120.1.tgz` or jsDelivr) to `luminosity/scripts/vendor/supabase.min.js`.
- Verify SHA-384 matches `V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ` before committing.
- Replace both CDN `<script>` tags with `<script src="/luminosity/scripts/vendor/supabase.min.js"></script>`.
- Delete the `html2pdf` CDN fallback block in `luminosity/invoices.html:29-37` (keep `<script src="/luminosity/scripts/vendor/html2pdf.bundle.min.js"></script>` at line 28).
- Update `vercel.json:77` `Content-Security-Policy` header:
  - **Before** `[VERIFIED: vercel.json:76-78]`:
    `"value": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:"`
  - **After**:
    `"value": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:"`
- Keep `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:` intact so Google Fonts, inline styles (explicitly out of scope), `html2pdf` canvas/blob export, and Supabase REST/Realtime continue working cleanly.

### Recommended File Layout Changes
```text
api/
├── _lib/
│   ├── admin-session.js      # NEW: HMAC-SHA256 cookie mint/verify/clear + cookie parser
│   └── lockout.js            # NEW: Vercel IP extraction + Supabase auth_lockouts check/record/clear
├── admin/
│   ├── session.js            # NEW: POST (login + lockout), GET (verify), DELETE (logout)
│   └── users.js              # UPDATED: cookie-only auth via admin-session.js
└── auth/
    └── login.js              # UPDATED: lockout check/record/clear via lockout.js

database/
└── schema.sql                # UPDATED: Section 11 auth_lockouts table + record_auth_failure RPC

luminosity/scripts/
├── core/
│   ├── clear-session.js      # NEW: replaces inline clearSession() in luminosity/index.html
│   └── require-session.js    # NEW: replaces inline requireSession() in tracker.html & invoices.html
├── portal/
│   └── app.js                # NEW: replaces inline script in luminosity/index.html
├── admin/
│   ├── state.js              # UPDATED: remove secret & sessionStorage helpers, add credentials:'same-origin'
│   ├── users.js              # UPDATED: lockConsole calls DELETE /api/admin/session
│   └── app.js                # UPDATED: gate submits to POST /api/admin/session; boot checks GET /api/admin/users
└── vendor/
    ├── html2pdf.bundle.min.js # EXISTING (905 KB)
    └── supabase.min.js       # NEW: vendored @supabase/supabase-js@2.120.1 UMD bundle
```

### Anti-Patterns to Avoid
- **Keeping `x-admin-secret` as a fallback on `api/admin/users.js`:** Creates an unthrottled brute-force bypass around `api/admin/session.js`. Reject `x-admin-secret` on `/api/admin/users` once cookie auth is live.
- **Read-modify-write lockout counter in Node.js:** Two simultaneous `POST /api/auth/login` requests reading `failed_attempts = 4` would both write `5` or race past the threshold. Always increment inside PostgreSQL via an atomic `INSERT ... ON CONFLICT DO UPDATE` RPC.
- **Using `__Host-` cookie prefix with `Path=/api/admin`:** Browsers reject `__Host-` cookies unless `Path=/`. Use `luminosity_admin_session` with `Path=/api/admin; HttpOnly; Secure; SameSite=Strict`.
- **Splitting admin session into 3 Vercel function files:** Would consume 3 of the remaining 3 Hobby-plan serverless function slots (currently 9/12). Use a single `api/admin/session.js` dispatching on `POST` / `GET` / `DELETE`.
- **Forgetting `credentials: 'same-origin'` on `fetch()` in admin scripts:** While modern browsers default to `same-origin`, passing `credentials: 'same-origin'` explicitly makes test assertions and older WebViews deterministic.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Constant-time signature / secret comparison | `===` string comparison | `crypto.timingSafeEqual` on equal-length Buffers | Prevents timing side-channel leaks. |
| Concurrent failure counting | JS `GET` → `failed_attempts + 1` → `PATCH` | PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` RPC (`record_auth_failure`) | Eliminates race conditions across parallel serverless instances. |
| Key derivation from `ADMIN_SECRET_KEY` | Raw `ADMIN_SECRET_KEY` directly in HMAC | `crypto.hkdfSync('sha256', ...)` with domain info string | Cryptographic domain separation between raw secret and session signing key. |

## Common Pitfalls

### Pitfall 1: Breaking Existing Tests When Externalizing Inline Scripts
**What goes wrong:** `tests/push/client.test.cjs:787` searches `tracker.html` and `invoices.html` for `'LuminosityAuth.requireSession()'`, and `tests/push/deeplink.test.cjs:86-89` searches `luminosity/index.html` for `capturePendingProjectFromUrl()`. Moving those scripts out of the HTML files causes both tests to fail immediately.
**How to avoid:** Update `tests/_paths.cjs` with `PORTAL_APP_JS`, `CLEAR_SESSION_JS`, `REQUIRE_SESSION_JS`, and `SUPABASE_VENDOR_JS`, and update both test assertions in the same plan that externalizes the scripts.

### Pitfall 2: Breaking `tests/auth/login.test.cjs` When Adding Lockout
**What goes wrong:** Existing tests in `tests/auth/login.test.cjs` call `loginEnv()` without `SUPABASE_SERVICE_ROLE_KEY` and assert exact `spy.calls.length` (e.g., `assert.equal(spy.calls.length, 2)` for two 401s). If `login.js` tries to call Supabase `auth_lockouts` without `serviceRoleKey` (or fails with 500 when `serviceRoleKey` is absent), existing tests break.
**How to avoid:** Only invoke `auth_lockouts` queries when `serviceRoleKey` is present (matching the existing `studio_profiles` pattern in `api/auth/login.js:116`), and update the tests that *do* set `SUPABASE_SERVICE_ROLE_KEY` to handle the lockout `GET`/`POST`/`DELETE` URLs in their fetch stubs.

### Pitfall 3: Admin Boot Showing Error Banner on Fresh Visit
**What goes wrong:** Previously `bootstrapAdminSession()` returned early if `sessionStorage` had no secret. With cookie auth, JS cannot read an `HttpOnly` cookie, so boot MUST call `GET /api/admin/users` (or `GET /api/admin/session`). If a `401` on boot calls `N.lockConsole('Admin session expired')`, every fresh visit to `/admin` immediately shows a red error alert before the admin has typed anything!
**How to avoid:** On initial `bootstrapAdminSession()`, a `401` simply leaves the gate view visible with NO error banner (clear alert, do not show red error). Only show an error banner on `401` during an explicit action (create/reset/toggle/delete/refresh) or gate form submit.

### Pitfall 4: Lockout Not Triggered on 5th Failure vs. 6th Attempt
**What goes wrong:** Off-by-one confusion between "5 failures allowed, 6th refused" vs "5th failure returns 429".
**How to avoid:** Pin the exact contract in unit tests: attempts 1–5 with wrong credentials return `401` (attempt 5 sets `locked_until = now() + 15 minutes`), and attempt 6 (and all further attempts within 15 minutes) returns `429` with `Retry-After` header WITHOUT calling Supabase Auth or verifying the secret.

### Pitfall 5: Live Supabase Schema Migration Required for SECR-03
**What goes wrong:** `public.auth_lockouts` and `public.record_auth_failure` are new database objects in `database/schema.sql`. Until the user re-runs `database/schema.sql` in the live Supabase SQL Editor, production PostgREST will return `PGRST205` / `404`.
**How to avoid:** Include a `user_setup` / human verification checkpoint reminding the user to re-run `database/schema.sql` on Supabase, and make `api/_lib/lockout.js` log a clear `console.error` and fail open on `PGRST205`/`42P01` so the site stays usable during the migration window.

### Pitfall 6: `html2pdf` PDF Export Verification After CSP Tightening
**What goes wrong:** Removing `'unsafe-inline'` and `cdnjs.cloudflare.com` from `script-src` could theoretically break a vendored library if it injected inline scripts or workers from unexpected origins.
**How to avoid:** Keep `img-src 'self' data: blob:` and `worker-src 'self' blob:` in `vercel.json`, verify `html2pdf.bundle.min.js` loads from `/luminosity/scripts/vendor/html2pdf.bundle.min.js`, and include a manual verification step exporting a PDF on `/luminosity/invoices` with DevTools Console open to confirm zero CSP violations.

## Code Examples

### Admin Session Cookie Helper (`api/_lib/admin-session.js`)
```js
'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = 'luminosity_admin_session';
const DEFAULT_TTL_SECONDS = 1800; // 30 minutes
const MIN_TTL_SECONDS = 300;
const MAX_TTL_SECONDS = 3600;
const CLOCK_SKEW_SECONDS = 60;

function getSessionTtlSeconds(env) {
  const source = env || process.env;
  const parsed = Number(source.ADMIN_SESSION_TTL_SECONDS);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TTL_SECONDS;
  return Math.min(MAX_TTL_SECONDS, Math.max(MIN_TTL_SECONDS, Math.floor(parsed)));
}

function deriveSigningKey(adminSecretKey) {
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(String(adminSecretKey), 'utf8'),
      Buffer.alloc(0),
      Buffer.from('luminosity:admin-session:v1', 'utf8'),
      32
    )
  );
}

function createAdminToken(adminSecretKey, options) {
  const opts = options || {};
  const nowSec = typeof opts.nowSec === 'number' ? Math.floor(opts.nowSec) : Math.floor(Date.now() / 1000);
  const ttlSec = typeof opts.ttlSec === 'number' ? opts.ttlSec : getSessionTtlSeconds(opts.env);
  const exp = nowSec + ttlSec;
  const payload = {
    v: 1,
    iat: nowSec,
    exp: exp,
    jti: crypto.randomBytes(16).toString('hex')
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const key = deriveSigningKey(adminSecretKey);
  const sigB64 = crypto.createHmac('sha256', key).update(payloadB64).digest('base64url');
  return { token: payloadB64 + '.' + sigB64, expiresAt: exp, ttlSec: ttlSec };
}

function verifyAdminToken(token, adminSecretKey, options) {
  if (typeof token !== 'string' || !token || typeof adminSecretKey !== 'string' || !adminSecretKey) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { valid: false };

  const key = deriveSigningKey(adminSecretKey);
  const expectedSig = crypto.createHmac('sha256', key).update(parts[0]).digest();
  let providedSig;
  try {
    providedSig = Buffer.from(parts[1], 'base64url');
  } catch (_) {
    return { valid: false };
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return { valid: false };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch (_) {
    return { valid: false };
  }
  const opts = options || {};
  const nowSec = typeof opts.nowSec === 'number' ? Math.floor(opts.nowSec) : Math.floor(Date.now() / 1000);
  if (!payload || payload.v !== 1 || typeof payload.exp !== 'number' || typeof payload.iat !== 'number') {
    return { valid: false };
  }
  if (nowSec >= payload.exp || payload.iat > nowSec + CLOCK_SKEW_SECONDS) {
    return { valid: false };
  }
  return { valid: true, expiresAt: payload.exp, iat: payload.iat };
}
```

### Lockout Table & Atomic RPC (`database/schema.sql` — Section 11)
```sql
-- =========================================================================
-- 11. AUTHENTICATION LOCKOUT THROTTLING (Service-role only)
-- =========================================================================
create table if not exists public.auth_lockouts (
    lock_key text primary key,
    failed_attempts integer not null default 0,
    first_failed_at timestamptz not null default now(),
    locked_until timestamptz,
    updated_at timestamptz not null default now()
);

create index if not exists idx_auth_lockouts_locked_until
    on public.auth_lockouts(locked_until);

revoke all on table public.auth_lockouts from anon, public, authenticated;
grant all privileges on table public.auth_lockouts to service_role;

alter table public.auth_lockouts enable row level security;

create or replace function public.record_auth_failure(
    p_lock_key text,
    p_max_attempts integer default 5,
    p_window_seconds integer default 900,
    p_lockout_seconds integer default 900
)
returns table (
    failed_attempts integer,
    locked_until timestamptz,
    retry_after_seconds integer
)
language plpgsql
set search_path = public
as $$
declare
    v_now timestamptz := now();
    v_row public.auth_lockouts%rowtype;
begin
    insert into public.auth_lockouts (lock_key, failed_attempts, first_failed_at, locked_until, updated_at)
    values (
        p_lock_key,
        1,
        v_now,
        case when p_max_attempts <= 1 then v_now + make_interval(secs => p_lockout_seconds) else null end,
        v_now
    )
    on conflict (lock_key) do update set
        failed_attempts = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.failed_attempts
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then 1
            else public.auth_lockouts.failed_attempts + 1
        end,
        first_failed_at = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.first_failed_at
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then v_now
            else public.auth_lockouts.first_failed_at
        end,
        locked_until = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.locked_until
            when (
                case
                    when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                         or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                        then 1
                    else public.auth_lockouts.failed_attempts + 1
                end
            ) >= p_max_attempts
                then v_now + make_interval(secs => p_lockout_seconds)
            else null
        end,
        updated_at = v_now
    returning * into v_row;

    return query select
        v_row.failed_attempts,
        v_row.locked_until,
        case
            when v_row.locked_until is not null and v_row.locked_until > v_now
                then ceil(extract(epoch from (v_row.locked_until - v_now)))::integer
            else 0
        end;
end;
$$;

revoke all on function public.record_auth_failure(text, integer, integer, integer) from anon, public, authenticated;
grant execute on function public.record_auth_failure(text, integer, integer, integer) to service_role;
```

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | `npm test` (`node --test`), serverless runtime | ✓ | `v24.15.0` `[VERIFIED: node --version]` | — |
| npm | Test runner scripts & registry lookup | ✓ | Installed `[VERIFIED: npm test]` | — |
| Live Supabase SQL Editor | Running `database/schema.sql` Section 11 (`auth_lockouts`) | External (user action) | — | Code fails open with `console.error` until user runs SQL |

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | yes | Brute-force lockout (5 failures → 15 min per `ID + IP`, SECR-03); `timingSafeEqual` over SHA-256 digests for `ADMIN_SECRET_KEY`. |
| V3 Session Management | yes | HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Strict; Path=/api/admin` cookie with 30-minute TTL and server-side logout (`Max-Age=0`), SECR-02. |
| V4 Access Control | yes | Cookie-only auth on `api/admin/users.js`; `public.auth_lockouts` locked to `service_role` with RLS enabled and `anon`/`authenticated` revoked. |
| V5 Input Validation | yes | Strict `STUDIO_ID_RE`, `UUID_RE`, `MAX_JSON_BODY_BYTES` (64 KB), IP normalization/truncation (64 chars), and strict `script-src 'self'` CSP (SECR-04/05). |
| V6 Cryptography | yes | Built-in `node:crypto` `hkdfSync` + `createHmac('sha256')` + `timingSafeEqual` + `randomBytes(16)` — zero hand-rolled crypto. |

### Known Threat Patterns for Static HTML + Vercel Serverless + Supabase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS exfiltrating `ADMIN_SECRET_KEY` from `sessionStorage` | Information Disclosure / Elevation of Privilege | Store session only in `HttpOnly; Secure; SameSite=Strict` cookie; never persist raw secret in browser storage (SECR-02). |
| Online password / admin secret brute-force | Spoofing | Atomic PostgreSQL `record_auth_failure` lockout: 5 failures → 15-minute `429` with `Retry-After` per `ID + IP` (SECR-03). |
| Cross-site request forgery against `/api/admin/*` | Tampering / Elevation of Privilege | `SameSite=Strict` cookie attribute + JSON `Content-Type` on mutating endpoints + `Cache-Control: no-store`. |
| Inline script injection / supply-chain CDN compromise | Tampering / Elevation of Privilege | Remove all inline `<script>` tags, vendor `supabase.min.js` with SRI verification, remove CDN hosts, enforce `script-src 'self'` (SECR-04, SECR-05). |
| `X-Forwarded-For` IP spoofing to bypass lockout | Repudiation / Spoofing | Prefer Vercel's platform-injected `x-vercel-forwarded-for` header before `x-forwarded-for`. |
| `x-admin-secret` header bypass on `/api/admin/users` | Elevation of Privilege | Remove `x-admin-secret` acceptance from `api/admin/users.js`; require signed session cookie exclusively. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Vercel Hobby plan 12-function limit applies to this deployment. | Standard Stack / Architecture | Low — consolidating `api/admin/session.js` into 1 file (10 total functions) is cleaner regardless of plan tier. |
| A2 | 30 minutes (`1800`s) is an appropriate default short-lived TTL for the admin cookie (configurable via `ADMIN_SESSION_TTL_SECONDS`, clamped 5–60 min). | Architecture Patterns (SECR-02) | Low — easily adjusted via env var or constant if user prefers a different duration (e.g., 15 min or 60 min). |

## Open Questions

None that block planning. All technical details are resolved from the codebase, `REQUIREMENTS.md`, and `ROADMAP.md`. Note that `database/schema.sql` Section 11 (`public.auth_lockouts` + `public.record_auth_failure`) will require the operator to re-run `database/schema.sql` on the live Supabase project after execution (already flagged in `ROADMAP.md` Phase 13 Notes).

## Sources

### Primary (HIGH confidence)
- In-repo files read verbatim this session:
  - `vercel.json` (lines 1–149)
  - `database/schema.sql` (lines 1–869)
  - `api/_lib/auth.js`, `api/_lib/push.js`, `api/admin/users.js`, `api/auth/login.js`, `api/auth/logout.js`, `api/auth/session.js`
  - `index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`
  - `luminosity/scripts/admin/state.js`, `users.js`, `app.js`; `luminosity/scripts/core/auth.js`; `luminosity/scripts/invoices/export.js`
  - `tests/_paths.cjs`, `tests/admin/console.test.cjs`, `tests/admin/users-api.test.cjs`, `tests/auth/login.test.cjs`, `tests/push/client.test.cjs`, `tests/push/deeplink.test.cjs`, `tests/push/tray-prefs.test.cjs`, `tests/site/script-order.test.cjs`, `tests/site/hygiene.test.cjs`
- npm registry verification: `npm view @supabase/supabase-js@2.120.1` (`version: 2.120.1`, `repository: github.com/supabase/supabase-js.git`).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — zero new runtime dependencies; all primitives verified in Node `v24.15.0` and npm registry.
- Architecture: HIGH — every affected HTML, JS, API, SQL, and test file was read and verified line-by-line.
- Pitfalls: HIGH — existing test contracts (`client.test.cjs`, `deeplink.test.cjs`, `login.test.cjs`, `console.test.cjs`, `users-api.test.cjs`) inspected directly.

**Research date:** 2026-12-30
**Valid until:** 2027-01-29 (30 days — stable vanilla web + Node crypto + Supabase PostgREST stack)
