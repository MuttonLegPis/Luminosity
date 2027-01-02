# Phase 13: Security Hardening - Pattern Map

**Mapped:** 2026-12-30
**Files analyzed:** 23 (10 new, 13 modified)
**Analogs found:** 22 / 23

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `api/_lib/admin-session.js` | utility / middleware | request-response (crypto cookie) | `api/_lib/auth.js` + `api/admin/users.js` | role-match |
| `api/_lib/lockout.js` | service / utility | CRUD (Supabase REST & RPC) | `api/_lib/auth.js` | exact |
| `api/admin/session.js` | controller / route | request-response (POST/GET/DELETE) | `api/auth/session.js` + `api/admin/users.js` | exact |
| `api/admin/users.js` (modify) | controller / route | CRUD / request-response | `api/admin/users.js` (in-place) + `api/_lib/auth.js` | exact |
| `api/auth/login.js` (modify) | controller / route | request-response | `api/auth/login.js` (in-place) + `api/_lib/auth.js` | exact |
| `database/schema.sql` (modify) | migration / schema | SQL DDL + PL/pgSQL RPC | `database/schema.sql` Section 10 (`push_dispatch_log`) | exact |
| `luminosity/scripts/admin/state.js` (modify) | store / utility | request-response / state | `luminosity/scripts/admin/state.js` (in-place) | exact |
| `luminosity/scripts/admin/users.js` (modify) | service / component | CRUD / DOM | `luminosity/scripts/admin/users.js` (in-place) | exact |
| `luminosity/scripts/admin/app.js` (modify) | controller / component | event-driven / DOM | `luminosity/scripts/admin/app.js` (in-place) | exact |
| `luminosity/scripts/core/clear-session.js` | utility / guard | page-boot side-effect | `luminosity/scripts/core/auth.js` | role-match |
| `luminosity/scripts/core/require-session.js` | utility / guard | page-boot side-effect | `luminosity/scripts/core/auth.js` | role-match |
| `luminosity/scripts/portal/app.js` | controller / component | event-driven / DOM + Canvas | `luminosity/scripts/admin/app.js` + `luminosity/index.html` | exact |
| `luminosity/scripts/vendor/supabase.min.js` | vendor asset | static distribution | `luminosity/scripts/vendor/html2pdf.bundle.min.js` | none (vendored binary/UMD) |
| `luminosity/index.html` (modify) | view / entry | static HTML | `admin.html` | exact |
| `luminosity/tracker.html` (modify) | view / entry | static HTML | `admin.html` | exact |
| `luminosity/invoices.html` (modify) | view / entry | static HTML | `admin.html` | exact |
| `vercel.json` (modify) | config | edge headers | `vercel.json` (in-place) | exact |
| `tests/_paths.cjs` (modify) | test helper | file-I/O / VM loader | `tests/_paths.cjs` (in-place) | exact |
| `tests/admin/session-api.test.cjs` | test | request-response (mock req/res/fetch) | `tests/admin/users-api.test.cjs` | exact |
| `tests/admin/users-api.test.cjs` (modify) | test | request-response (mock req/res/fetch) | `tests/admin/users-api.test.cjs` (in-place) | exact |
| `tests/admin/console.test.cjs` (modify) | test | event-driven (VM DOM harness) | `tests/admin/console.test.cjs` (in-place) | exact |
| `tests/auth/login.test.cjs` (modify) | test | request-response (mock req/res/fetch) | `tests/auth/login.test.cjs` (in-place) | exact |
| `tests/site/script-order.test.cjs` (modify) | test | file-I/O (static HTML/CSP audit) | `tests/site/script-order.test.cjs` (in-place) | exact |

---

## Pattern Assignments

### `api/_lib/admin-session.js` (utility / middleware, request-response)

**Analogs:** `api/_lib/auth.js`, `api/admin/users.js`

**Module header & CommonJS export style** (`api/_lib/auth.js` lines 1-3, 258-267):
```js
// Shared Vercel Serverless Authentication & Supabase PostgREST Helpers
'use strict';
...
module.exports = {
  readJsonBody: readJsonBody,
  getBearerToken: getBearerToken,
  parseJsonSafe: parseJsonSafe,
  serviceHeaders: serviceHeaders,
  getSupabaseConfig: getSupabaseConfig,
  checkProfileActive: checkProfileActive,
  authenticateRequest: authenticateRequest
};
```

**Header lookup & constant-time secret comparison** (`api/admin/users.js` lines 9-30):
```js
function getHeader(req, targetName) {
  const headers = (req && req.headers) || {};
  const lowerTarget = String(targetName || '').toLowerCase();
  for (const key of Object.keys(headers)) {
    if (String(key).toLowerCase() === lowerTarget) {
      const val = headers[key];
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}

function sha256Digest(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function isValidAdminSecret(provided, expected) {
  if (typeof provided !== 'string' || !provided || typeof expected !== 'string' || !expected) {
    return false;
  }
  return crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
}
```
Copy `getHeader` and `isValidAdminSecret` into `api/_lib/admin-session.js` (or export from it) so both `api/admin/session.js` and `api/admin/users.js` share one constant-time implementation and cookie parser without duplicating header helpers.

---

### `api/_lib/lockout.js` (service / utility, CRUD — Supabase REST & RPC)

**Analog:** `api/_lib/auth.js`

**Service-role PostgREST query with `fetchImpl` injection seam & defensive error handling** (`api/_lib/auth.js` lines 78-145):
```js
async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
}

function serviceHeaders(serviceRoleKey, extra) {
  return Object.assign(
    {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    },
    extra || {}
  );
}
...
async function checkProfileActive(supabaseUrl, serviceRoleKey, userId, fallbackMeta, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  ...
  if (!serviceRoleKey || !userId) {
    return { ok: false, isActive: false, user: null };
  }
  let profileRes = null;
  try {
    profileRes = await doFetch(
      `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=studio_user_id,display_name,is_active&limit=1`,
      {
        method: 'GET',
        headers: serviceHeaders(serviceRoleKey)
      }
    );
  } catch (_) {
    return { ok: false, isActive: false, user: null };
  }
```
Reuse `serviceHeaders` and `parseJsonSafe` from `api/_lib/auth.js` directly instead of re-implementing them. Accept an optional `fetchImpl` parameter defaulting to `fetch` for clean testability. When `serviceRoleKey` is absent, no-op cleanly so existing non-service-role tests in `tests/auth/login.test.cjs` remain unbroken.

---

### `api/admin/session.js` (controller / route, request-response: POST/GET/DELETE)

**Analogs:** `api/auth/session.js`, `api/admin/users.js`

**Handler boilerplate, headers, env config, and method dispatch** (`api/admin/users.js` lines 458-499):
```js
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  const adminSecretKey = String(process.env.ADMIN_SECRET_KEY || '');
  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!adminSecretKey || !supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      error: 'Admin server environment variables are not configured.'
    });
  }
  ...
  const method = String(req && req.method || '').toUpperCase();

  try {
    if (method === 'GET') { ... }
    if (method === 'POST') { ... }
    if (method === 'DELETE') { ... }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (_) {
    return res.status(502).json({
      error: 'Unable to reach studio authentication service. Refresh the page or check server configuration.'
    });
  }
};
```
Reuse `readJsonBody` from `api/_lib/auth.js` (lines 6-67) so `POST /api/admin/session` enforces the 64 KB body cap and returns `400 { error: 'Invalid JSON request body.' }` on malformed JSON.

---

### `api/admin/users.js` (modify — controller / route, CRUD)

**Analog:** `api/admin/users.js` (in-place)

**Auth gate to replace** (`api/admin/users.js` lines 471-476):
```js
  const providedSecret = getHeader(req, 'x-admin-secret');
  if (!isValidAdminSecret(providedSecret, adminSecretKey)) {
    return res.status(401).json({
      error: 'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.'
    });
  }
```
Replace lines 471-476 with `verifyAdminSessionCookie(req, adminSecretKey)` from `../_lib/admin-session`. Reject `x-admin-secret` without a valid signed cookie (`401`). Remove the now-unused `crypto`, `getHeader`, `sha256Digest`, and `isValidAdminSecret` definitions from lines 2, 9-30.

---

### `api/auth/login.js` (modify — controller / route, request-response)

**Analog:** `api/auth/login.js` (in-place)

**Integration seams** (`api/auth/login.js` lines 42-145):
- Lines 54-62: `studioUserId` is already trimmed, lowercased, and validated against `STUDIO_ID_RE` before calling Supabase.
- Lines 64-66: `supabaseUrl`, `supabaseAnonKey`, and `serviceRoleKey` are already resolved.
- Line 74 (before `fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, ...)`): check `lockout.checkLockout(...)` for key `login:${studioUserId}:${ip}` and return `429` + `Retry-After` header if locked.
- Lines 95-100 (`if (authRes.status === 400 || authRes.status === 401)`): call `lockout.recordFailure(...)` before returning `401`.
- Line 111 (after valid `authData.access_token` & `authData.user.id`): call `lockout.clearLockout(...)` (best-effort) before profile check and `200` response.

---

### `database/schema.sql` (modify — migration / schema, SQL DDL)

**Analog:** `database/schema.sql` Section 10 (lines 845-869)

**Service-role-only table + RLS + privilege revocation pattern** (`database/schema.sql` lines 845-869):
```sql
-- =========================================================================
-- 10. WEB PUSH DAILY DISPATCH IDEMPOTENCY LOG (Service-role only)
-- =========================================================================
create table if not exists public.push_dispatch_log (
    ...
);

create index if not exists idx_push_dispatch_log_user_date
    on public.push_dispatch_log(user_id, local_date);

revoke all on table public.push_dispatch_log from anon, public, authenticated;
grant all privileges on table public.push_dispatch_log to service_role;

alter table public.push_dispatch_log enable row level security;
```
**RPC revoke/grant pattern** (`database/schema.sql` lines 830-842):
```sql
revoke all on function public.delete_invoice_kv(text, text) from anon, public;
grant execute on function public.delete_invoice_kv(text, text) to authenticated, service_role;
```
Append Section 11 (`-- 11. AUTHENTICATION LOCKOUT THROTTLING (Service-role only)`) using lowercase DDL, `public.` qualification, `if not exists` / `create or replace function`, `set search_path = public`, `revoke all ... from anon, public, authenticated`, and `grant ... to service_role`.

---

### `luminosity/scripts/admin/state.js` (modify — store / utility)

**Analog:** `luminosity/scripts/admin/state.js` (in-place)

**Current `apiRequest` & exports to update** (`luminosity/scripts/admin/state.js` lines 15, 25, 76-86, 146-190):
```js
  async function apiRequest(method, body) {
    const opts = {
      method: method,
      headers: {
        'x-admin-secret': secret
      }
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch('/api/admin/users', opts);
    ...
```
Remove `SESSION_ADMIN_SECRET_KEY`, `let secret = ''`, `safeSessionGet`, `safeSessionSet`, `safeSessionRemove`, and `N.setSecret`. Update `apiRequest(method, body, endpoint)` (defaulting to `'/api/admin/users'`) to send `credentials: 'same-origin'` with no `x-admin-secret` header.

---

### `luminosity/scripts/admin/users.js` (modify — service / component, CRUD)

**Analog:** `luminosity/scripts/admin/users.js` (in-place)

**`lockConsole` pattern to update** (`luminosity/scripts/admin/users.js` lines 90-106):
```js
  function lockConsole(errorMsg) {
    closeAllModals();
    N.setSecret('');
    N.state.users = [];
    N.safeSessionRemove(N.SESSION_ADMIN_SECRET_KEY);
    N.dom.adminSecretInput.value = '';
    N.dom.adminConsoleView.classList.add('hidden');
    N.dom.adminGateView.classList.remove('hidden');
    N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);
    if (errorMsg) {
      N.showAlert(N.dom.adminGateError, errorMsg, N.dom.adminSecretInput);
    } else {
      N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
      N.dom.adminSecretInput.focus();
    }
  }
```
Remove `N.setSecret('')` and `N.safeSessionRemove(...)`. Add best-effort `fetch('/api/admin/session', { method: 'DELETE', credentials: 'same-origin' }).catch(function () {})` when locking explicitly (or via an option flag so 401-triggered locks don't need redundant DELETE calls if undesired).

---

### `luminosity/scripts/admin/app.js` (modify — controller / component, event-driven)

**Analog:** `luminosity/scripts/admin/app.js` (in-place)

**Gate submit & bootstrap patterns to update** (`luminosity/scripts/admin/app.js` lines 12-52, 267-302):
- Gate submit: call `POST /api/admin/session` with `{ secret: entered }` and `credentials: 'same-origin'`, clear `N.dom.adminSecretInput.value = ''`, then fetch users (`GET /api/admin/users`) and call `N.showConsoleView()`, `N.renderUsersTable()`, `N.showToast('Admin console unlocked.', 'success')`. Surface `resp.data.error` on `401` and `429` (lockout).
- `bootstrapAdminSession()`: remove `savedSecret` / `sessionStorage` check; call `GET /api/admin/users` with `credentials: 'same-origin'`. On `401`, silently remain on gate view with NO red error alert (clear alert instead of calling `N.lockConsole(errorMsg)`). On `200`, populate `N.state.users`, call `N.showConsoleView()` and `N.renderUsersTable()`.

---

### `luminosity/scripts/core/clear-session.js` & `luminosity/scripts/core/require-session.js` (utility / guard, page-boot)

**Analog:** `luminosity/scripts/core/auth.js` (lines 1-10)

**IIFE & global guard pattern** (`luminosity/scripts/core/auth.js` lines 8-9, `luminosity/index.html` lines 16-18, `luminosity/tracker.html` lines 20-22):
```js
(function (window) {
  'use strict';

  if (window.LuminosityAuth) {
    window.LuminosityAuth.clearSession();
  }
})(window);
```
And for `require-session.js`:
```js
(function (window) {
  'use strict';

  if (window.LuminosityAuth) {
    window.LuminosityAuth.requireSession();
  }
})(window);
```
Loaded synchronously as plain `<script src="/luminosity/scripts/core/clear-session.js"></script>` (in `luminosity/index.html`) and `<script src="/luminosity/scripts/core/require-session.js"></script>` (in `luminosity/tracker.html` and `luminosity/invoices.html` immediately after `/luminosity/scripts/push/client.js`, preserving the `pushIdx < reqIdx` invariant).

---

### `luminosity/scripts/portal/app.js` (controller / component, event-driven)

**Analogs:** `luminosity/index.html` lines 588-832 (exact code being extracted), `luminosity/scripts/admin/app.js` (lines 1-10)

**Extraction wrapper** (`luminosity/index.html` lines 589-592):
```js
(function() {
  "use strict";

  // ---- 1. AMBIENT BACKGROUND PARTICLES CANVAS ----
```
Move lines 589-831 verbatim into `luminosity/scripts/portal/app.js` (preserving `capturePendingProjectFromUrl()`, `getPendingProjectId()`, and `/luminosity/tracker?project=` deep-link forwarding) and replace lines 588-832 in `luminosity/index.html` with `<script src="/luminosity/scripts/portal/app.js"></script>` at the end of `<body>`.

---

### `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html` (modify — static HTML views)

**Analog:** `admin.html` (already zero inline scripts, verified by `tests/site/script-order.test.cjs` lines 136-146)

**Script tag convention** (`luminosity/tracker.html` lines 14-19, 211-216):
- Plain root-absolute `<script src="/luminosity/scripts/..."></script>` tags (no `defer`, no `async`, no `type="module"`).
- Replace CDN `supabase.min.js` (`tracker.html:211`, `invoices.html:38`) with `<script src="/luminosity/scripts/vendor/supabase.min.js"></script>`.
- Delete the inline `html2pdf` CDN fallback block in `luminosity/invoices.html:29-37`.

---

### `vercel.json` (modify — edge config)

**Analog:** `vercel.json` (in-place, lines 95-98)

**CSP header to tighten** (`vercel.json` lines 95-98):
```json
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:"
        }
```

---

### Test Files (`tests/_paths.cjs`, `tests/admin/session-api.test.cjs`, `tests/admin/users-api.test.cjs`, `tests/admin/console.test.cjs`, `tests/auth/login.test.cjs`, `tests/site/script-order.test.cjs`)

**Analogs:**
- Serverless API tests (`tests/admin/session-api.test.cjs`, `tests/admin/users-api.test.cjs`, `tests/auth/login.test.cjs`) -> copy `createMockRes()`, `makeJsonResponse()`, `makeEnvManager(t)`, `createFetchSpy()`, and `stubFetch(t, spy)` from `tests/auth/login.test.cjs` lines 25-120 and `tests/admin/users-api.test.cjs` lines 25-88.
- Browser VM DOM tests (`tests/admin/console.test.cjs`) -> follow `createHarness()` + `runScripts(context, ADMIN_SCRIPTS)` + `flushMicrotasks()` from `tests/admin/console.test.cjs` lines 1-80; update assertions to verify `credentials: 'same-origin'`, `POST /api/admin/session`, `DELETE /api/admin/session`, and zero `sessionStorage` writes.
- Static HTML/CSP/script-order tests (`tests/site/script-order.test.cjs`) -> extend the `admin.html` inline-script check (lines 136-146) to assert across ALL 5 HTML pages: zero inline `<script>` blocks, zero inline `on*=` attributes, zero CDN script hosts (`cdn.jsdelivr.net`, `cdnjs.cloudflare.com`), `vercel.json` `script-src 'self'` without `'unsafe-inline'`, and `luminosity/scripts/vendor/supabase.min.js` exists on disk.
- Update `tests/_paths.cjs` to export `CLEAR_SESSION_JS`, `REQUIRE_SESSION_JS`, `PORTAL_APP_JS`, and `SUPABASE_VENDOR_JS`, and update `tests/push/client.test.cjs:784-791` and `tests/push/deeplink.test.cjs:85-90` to reference the externalized files.

---

## Shared Patterns

### Serverless Response Headers & JSON Body Parsing
**Source:** `api/_lib/auth.js` (lines 6-67) and `api/admin/users.js` (lines 458-460)
**Apply to:** `api/admin/session.js`, `api/admin/users.js`, `api/auth/login.js`
```js
res.setHeader('Cache-Control', 'no-store');
res.setHeader('Content-Type', 'application/json');
```
Always parse request bodies via `readJsonBody(req)` (64 KB limit) and return `400 { error: 'Invalid JSON request body.' }` on `null`.

### Supabase Service-Role REST & RPC Calls
**Source:** `api/_lib/auth.js` (lines 78-95)
**Apply to:** `api/_lib/lockout.js`, `api/admin/session.js`, `api/admin/users.js`, `api/auth/login.js`
```js
function serviceHeaders(serviceRoleKey, extra) {
  return Object.assign(
    {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    },
    extra || {}
  );
}
```
Always guard with `if (!serviceRoleKey)` when optional in `login.js`, encode query params with `encodeURIComponent`, and wrap `response.json()` with `parseJsonSafe`.

### Browser Script IIFE & Strict Mode
**Source:** `luminosity/scripts/core/auth.js` (lines 8-10), `luminosity/scripts/admin/state.js` (lines 1-2)
**Apply to:** `luminosity/scripts/core/clear-session.js`, `luminosity/scripts/core/require-session.js`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/admin/*.js`
```js
(function () {
  'use strict';
  ...
})();
```
Zero ES `import`/`export`, zero `defer`/`async`, plain root-absolute `<script src="/luminosity/scripts/...">` tags.

### Node Built-In Test Harness (`node:test` + `node:assert/strict`)
**Source:** `tests/auth/login.test.cjs` (lines 8-9, 25-120), `tests/site/script-order.test.cjs` (lines 1-26)
**Apply to:** All new and updated `.test.cjs` files
- Zero external test dependencies; always restore `process.env` and `globalThis.fetch` via `t.after(...)`.
- Fake secrets/URLs/UUIDs only.

---

## No Analog Found

Files with no close code analog (planner should use `13-RESEARCH.md` instructions instead):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `luminosity/scripts/vendor/supabase.min.js` | vendor asset | static distribution | Pre-built third-party UMD bundle (`@supabase/supabase-js@2.120.1`); download from npm/jsDelivr and verify SHA-384 matches `sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ` rather than authoring source code. |

---

## Metadata

**Analog search scope:** `api/`, `database/`, `luminosity/scripts/`, `luminosity/*.html`, `vercel.json`, `tests/` (all verified git-tracked via `git ls-files`)
**Files scanned:** 14
**Pattern extraction date:** 2026-12-30
