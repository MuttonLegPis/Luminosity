---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
<!-- refreshed: 2027-01-02 -->
# Coding Conventions

**Analysis Date:** 2027-01-02

## Naming Patterns

**Files:**
- Use lowercase hyphenated names for multi-word JS/CSS/test files: `admin-session.js`, `tray-state.js`, `push-dispatch.js`, `clear-session.js`, `require-session.js`, `mobile-sheet.js`, `session-api.test.cjs`, `script-order.test.cjs`. Single words stay plain: `auth.js`, `client.js`, `state.js`, `db.js`, `lockout.js`, `users.js`.
- Use `<subject>.test.cjs` for all test files — the `.cjs` extension is mandatory because `package.json` has no `"type"` field and all source files are CommonJS.
- Use single lowercase words for HTML entry points at root or under `luminosity/`: `index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`.
- Place third-party minified browser libraries under `luminosity/scripts/vendor/` (`supabase.min.js`, `html2pdf.bundle.min.js`) — never load runtime scripts from external CDNs.

**Functions:**
- Use `camelCase` verb phrases: `readJsonBody`, `validatePrefsPatch`, `deriveTrayState`, `createAdminToken`, `verifyAdminSessionCookie`, `buildSessionCookieHeader`, `reserveAttempt`, `pruneStaleLockouts`, `formatLockoutError` (`api/_lib/admin-session.js`, `api/_lib/lockout.js`, `api/push/preferences.js`, `luminosity/scripts/push/tray-state.js`).
- Decompose API handlers by HTTP method (`handleGet`, `handlePut`) or explicit uppercase method branches (`if (method === 'DELETE') ...`, `if (method === 'GET') ...`, `if (method === 'POST') ...`) inside a single exported `handler(req, res)` (`api/admin/session.js:8-82`, `api/push/preferences.js:121-212`).
- Prefix boolean predicates with `is`: `isValidAdminSecret`, `isLocalPlainHttp`, `isSupported`, `isCloudDisabled`.
- Prefix safe storage wrappers with `safe`: `safeLSGet`, `safeLSSet`, `safeLSRemove`, `safeSessionGet`, `safeSessionSet` (`luminosity/scripts/core/auth.js`, `luminosity/scripts/core/db/state.js`, `luminosity/scripts/push/platform.js`).

**Variables:**
- Use `camelCase` for locals, parameters, and mutable state objects (`state`, `dom`, `localProjectWrites`).
- Use `UPPER_SNAKE_CASE` for module-level constants, storage keys, limits, and regex patterns: `COOKIE_NAME`, `DEFAULT_TTL_SECONDS`, `HKDF_INFO`, `MAX_FAILED_ATTEMPTS`, `LOCKOUT_SECONDS`, `STALE_LOCKOUT_SECONDS`, `LOGOUT_PUSH_DELETE_TIMEOUT_MS`, `SAFE_PROJECT_ID_RE`, `STUDIO_ID_RE`, `PROTECTED_KV_KEYS`, `TRANSIENT_KV_KEYS` (`api/_lib/admin-session.js:6-9`, `api/_lib/lockout.js:6-9`, `luminosity/scripts/core/db/state.js:27-28`, `luminosity/scripts/admin/state.js:12-13`).
- Use colon-delimited namespaces for `localStorage` and `sessionStorage` keys declared as constants: `'luminosity:auth_session'`, `'luminosity:active_user_id'`, `'luminosity:pending_project_id'`, `'luminosity:tracker:view'`, `'luminosity:push_owner_user_id'`, `'luminosity:push_registered_endpoint'`, `'invoiceApp:reminders:prefs'`, `'reminders:prefs'`.
- Note: Legacy sync-flag keys in `luminosity/scripts/core/db/state.js:20-26` use underscore prefixes (`'luminosity_cloud_disabled'`, `'luminosity_projects_dirty'`, `'luminosity_deleted_projects'`). Keep existing keys unchanged for backward compatibility.

**Types:**
- No TypeScript or type annotations. Enforce structure with consistent result-shape object literals:
  - Validators return `{ valid: true, patch: {...} }` or `{ valid: false, error: '<user-safe message>' }`.
  - Auth/session verifiers return `{ valid: true, expiresAt, iat }` / `{ valid: false }` (`verifyAdminToken` in `api/_lib/admin-session.js:73-128`) or `{ ok, status, error, user, supabaseConfig }` (`authenticateRequest` in `api/_lib/auth.js`).
  - Lockout helpers return `{ reserved, allowed, failedAttempts, locked, retryAfter }` (`reserveAttempt` in `api/_lib/lockout.js:134-184`) and `{ locked, retryAfter }` (`checkLockout` in `api/_lib/lockout.js:46-83`).
- JSDoc is used only for file-header blocks, not on individual functions.

## Code Style

**Formatting:**
- No formatter or linter is configured anywhere (no `.eslintrc*`, `.prettierrc*`, `eslint.config.*`, `biome.json`, or `.editorconfig`). Match existing style by hand:
  - 2-space indentation in `api/**/*.js`, `luminosity/scripts/core/**`, `luminosity/scripts/push/**`, `luminosity/scripts/tracker/**`, and `luminosity/scripts/admin/**`. (Files extracted from older inline invoice markup under `luminosity/scripts/invoices/` retain deeper base indentation — match surrounding lines when editing them.)
  - Semicolons on every statement.
  - Single quotes for plain strings; template literals for URL/cookie/HTML interpolation (e.g., `` `${COOKIE_NAME}=${token}; Path=/api/admin; ...` `` in `api/_lib/admin-session.js:173`).
  - Always include `'use strict';` as the first executable statement: immediately after the header comment in `api/**/*.js`, inside the IIFE in browser scripts (`luminosity/scripts/**`), and on line 1 of every test file.
  - In `api/` files, prefer named/anonymous `function` expressions and longhand object properties (`COOKIE_NAME: COOKIE_NAME`, `buildLockKey: buildLockKey`) when exporting (`api/_lib/admin-session.js:189-201`, `api/_lib/lockout.js:247-260`). Arrow functions are used primarily in tests.

**Linting:**
- Not detected. Static hygiene and CSP invariants are enforced by `tests/site/hygiene.test.cjs` and `tests/site/script-order.test.cjs` instead of an external linter. Do not add a linter/formatter config as a side effect of an unrelated feature phase.

## Import Organization

**Order (API/server files, CommonJS):**
1. Single-line `//` header comment describing module responsibility.
2. `'use strict';`
3. `node:` built-in imports (`require('node:crypto')` in `api/_lib/admin-session.js:4`, `require('node:net')` in `api/_lib/push.js:4`).
4. Destructured relative imports from `api/_lib/` (`const { readJsonBody } = require('../_lib/auth');`, `const lockout = require('../_lib/lockout');`, `const adminSession = require('../_lib/admin-session');` in `api/admin/session.js:4-6`).
5. Module constants, helper functions, then `module.exports`.

**Order (browser scripts & HTML pages):**
- Zero bundler and zero ES module `import`/`export`. All HTML pages (`index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`) enforce strict CSP (`script-src 'self'` in `vercel.json`):
  - **Zero inline `<script>` blocks** — every script loads via root-absolute `<script src="/luminosity/scripts/...">`.
  - **Zero inline event handlers** (`on*=`) — bind all events in JS via `addEventListener`.
  - **Zero external CDN `<script>` tags** — `@supabase/supabase-js@2.120.1` is self-hosted at `luminosity/scripts/vendor/supabase.min.js` (SHA-384 pinned in `tests/site/script-order.test.cjs`).
  - **Plain tags only** — no `defer`, `async`, or `type="module"` on pinned scripts.
- Load order is pinned in `tests/_paths.cjs` (`DB_SCRIPTS`, `INVOICES_SCRIPTS`, `PUSH_CLIENT_SCRIPTS`, `ADMIN_SCRIPTS`) and verified by `tests/site/script-order.test.cjs`:
  - `DB_SCRIPTS`: `core/db/state.js` → `projects.js` → `clients.js` → `kv.js` → `core/db.js`.
  - `PUSH_CLIENT_SCRIPTS`: `push/platform.js` → `server.js` → `subscription.js` → `push/client.js`.
  - `INVOICES_SCRIPTS`: `invoices/state.js` → `form.js` → `data.js` → `export.js` → `mobile.js` → `invoices/app.js`.
  - `ADMIN_SCRIPTS`: `admin/state.js` → `users.js` → `mobile.js` → `admin/app.js`.
- Page-boot inline guards were externalized to `luminosity/scripts/core/clear-session.js`, `luminosity/scripts/core/require-session.js`, and `luminosity/scripts/portal/app.js`.

**Path Aliases:**
- None. Serverless functions use relative paths (`../_lib/...`, `./auth`); HTML pages use root-absolute URLs (`/luminosity/scripts/...`, `/api/...`).

## Error Handling

**Patterns:**
- **Never throw across trust boundaries:** Validators return `{ valid: false, error: '<user-safe message>' }` and handlers translate to `res.status(400).json({ error })`.
- **Uniform `try/catch` envelope:** API handlers return generic `502` JSON messages on unexpected upstream exceptions and never leak stack traces or internal errors.
- **Fail-open lockout degradation vs. atomic reservation:** `reserveAttempt()` calls the service-role-only `public.reserve_auth_attempt` RPC (`database/schema.sql:965-1059`) to atomically increment and check brute-force counters; missing tables or network errors log via `console.error` and return `{ reserved: false, allowed: true, ... }` so an outage does not permanently lock out all users (`api/_lib/lockout.js:158-167`). Stale rows are cleaned via `pruneStaleLockouts()` calling `public.prune_stale_auth_lockouts` (`database/schema.sql:1061-1080`).
- **Constant-time secret and token checks:** Always compare secrets and HMAC signatures with `crypto.timingSafeEqual` (hashing variable-length inputs with SHA-256 first, as in `isValidAdminSecret` at `api/_lib/admin-session.js:27-33`, and verifying HKDF-SHA256-signed tokens at `api/_lib/admin-session.js:35-100`).
- **Security header discipline on auth/admin routes:** Set `Cache-Control: no-store` and `Content-Type: application/json` at the top of every auth/admin handler (`api/admin/session.js:9-10`). Admin cookies always set `Path=/api/admin; HttpOnly; SameSite=Strict` and add `; Secure` unless `isLocalPlainHttp(req)` detects `localhost`/`127.0.0.1` over HTTP (`api/_lib/admin-session.js:163-187`).
- **Storage error containment:** Wrap every `localStorage`/`sessionStorage` call in `try/catch` (`safeLSGet`/`safeLSSet`/`safeLSRemove`).
- **Timeout-guarded client calls:** Guard logout/cleanup requests with named timeout constants (e.g., `LOGOUT_PUSH_DELETE_TIMEOUT_MS = 3000` in `luminosity/scripts/push/platform.js:17`).
- **Fan-out isolation:** Use `Promise.allSettled` for multi-subscription Web Push delivery so one failing endpoint cannot abort the batch (`api/_lib/push.js`).
- **XSS prevention:** Escape all user-supplied strings before injecting into DOM HTML templates. `admin.html` additionally forbids `style="..."` attributes and `<style>` tags entirely (`tests/site/script-order.test.cjs`).

## Logging

**Framework:** Plain `console.*` only (server-side).

**Patterns:**
- Use `console.error('<Subsystem> <op> error:', ...)` for upstream Supabase/RPC/network failures (`'Lockout reserve error:'`, `'Lockout prune error:'`, `'Lockout clear error:'` in `api/_lib/lockout.js`).
- Use `console.warn('<Subsystem> <op> skipped:', ...)` for non-fatal missing optional config or pruned stale push endpoints (`'Lockout check skipped: missing Supabase credentials or lock key.'`).
- Never log `process.env` values, `ADMIN_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, VAPID keys, session cookies, JWTs, or client data.

## Comments

**When to Comment:**
- Open `api/**/*.js` files with concise `//` header comment(s) stating route/module responsibility.
- Open browser scripts under `luminosity/scripts/**` with a `/** ... */` banner or `/* --- ... --- */` block using an uppercase title explaining the shared namespace (e.g., `LUMINOSITY STUDIO SUITE — DB STATE, SESSION & SYNC PRIMITIVES`, `ADMIN STATE`, `INVOICE STATE`).
- Use inline comments to explain *why* (e.g., shared-device safety, self-echo suppression, forward-compat fields, Phase/requirement trace tags like `SECR-02`, `SECR-03`, `DEBT-05`).

**JSDoc/TSDoc:**
- Not used on individual functions or parameters.

## Function Design

**Size:** Keep functions small and single-purpose. Split multi-domain browser scripts across sibling files under a shared internal namespace instead of growing monoliths.

**Parameters:**
- Accept an optional `options` object normalized with `const opts = options || {};` (`api/_lib/admin-session.js:48,108`, `api/_lib/lockout.js:94,141,193`).
- In `api/push/*`, thread dependency-injectable params (`fetchImpl`, `env`, `supabaseConfig`, `webPushClient`) explicitly.
- In `api/_lib/lockout.js`, accept `fetchImpl` as either a function argument or `options.fetchImpl` defaulting to global `fetch`.

**Return Values:**
- API route handlers always finish with `return res.status(code).json(payload);`.
- Auth/validation/lockout helpers return flat status objects so callers branch on booleans (`valid`, `allowed`, `locked`, `ok`) instead of catching exceptions.
- `pruneStaleLockouts` returns an integer count (`0` on error/skip).

## Module Design

**Exports:**
- **API routes (`api/**/*.js`, excluding `_lib/`):** Export exactly one `module.exports = async function handler(req, res)`. The `_lib/` directory prefix keeps shared helpers non-routable on Vercel.
- **Shared server libs (`api/_lib/*.js`):** Export a named plain object listing constants and functions (`module.exports = { ... }`).
- **Split browser modules (post-Phase 11–14 pattern):** Each domain uses a single `window` namespace created by its `state.js` / `platform.js` entry file so later-loaded files share mutable bindings through that namespace:
  - `window.StudioDBInternal` (`luminosity/scripts/core/db/state.js`) → public facade `window.StudioDB` (`luminosity/scripts/core/db.js`).
  - `window.LuminosityPushInternal` (`luminosity/scripts/push/platform.js`) → public facade `window.LuminosityPush` (`luminosity/scripts/push/client.js`).
  - `window.InvoiceStudio` (`luminosity/scripts/invoices/state.js` shared across `form.js`, `data.js`, `export.js`, `mobile.js`, `app.js`).
  - `window.LuminosityAdmin` (`luminosity/scripts/admin/state.js` shared across `users.js`, `mobile.js`, `app.js`).
  - `window.TrackerApp` (`luminosity/scripts/tracker/state.js` shared across tracker modules).
- **Dual-environment modules** (run in browser and `require()`d directly in Node tests):
  ```javascript
  root.LuminosityPushTrayState = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  })(typeof window !== 'undefined' ? window : null);
  ```
- **Cross-module events:** Communicate state transitions with `CustomEvent`s on `window` using `studio:` / `luminosity:` prefixes (e.g., `studio:db-status`, `studio:push-state-change`, `luminosity:push-subscription-changed`).

**Barrel Files:**
- None. HTML `<script>` load order (mirrored in `tests/_paths.cjs`) and direct CommonJS `require()` paths form the entire dependency graph.

## Security & Hygiene Conventions

- Never commit `.env`, `.env.*`, `env variables.txt`, `backups/`, or `Exported JSONs/`. Both `.gitignore` and `.vercelignore` must ignore them without `!` negation rules (`tests/site/hygiene.test.cjs`).
- Keep database DDL in `database/schema.sql` using lowercase PostgreSQL syntax, explicit `public.` qualification, `if not exists`, and `revoke all ... from anon, public, authenticated; grant execute ... to service_role;` on every security-definer auth/lockout RPC (`record_auth_failure`, `reserve_auth_attempt`, `prune_stale_auth_lockouts`).

---

*Convention analysis: 2027-01-02*
