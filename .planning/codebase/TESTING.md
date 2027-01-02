---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
<!-- refreshed: 2027-01-02 -->
# Testing Patterns

**Analysis Date:** 2027-01-02

## Test Framework

**Runner:**
- Node.js built-in test runner (`node:test`) — zero test-framework dev dependencies. `package.json` declares only one runtime dependency (`web-push`).
- Node `>=22` required (`package.json` → `engines.node`).
- Config: none. Tests are discovered via quoted glob patterns in `package.json` scripts.

**Assertion Library:**
- `node:assert/strict` in test files across `tests/` (except legacy `tests/site/landing.test.cjs`, which uses plain `node:assert`). Default to `require('node:assert/strict')` for all new tests.

**Run Commands:**
```bash
npm test                                    # Runs all 7 suites sequentially (368 tests)
npm run test:push                           # node --test "tests/push/*.test.cjs" (119 tests)
npm run test:site                           # node --test "tests/site/*.test.cjs" (34 tests)
npm run test:core                           # node --test "tests/core/*.test.cjs" (34 tests)
npm run test:invoices                       # node --test "tests/invoices/*.test.cjs" (48 tests)
npm run test:tracker                        # node --test "tests/tracker/*.test.cjs" (45 tests)
npm run test:admin                          # node --test "tests/admin/*.test.cjs" (58 tests)
npm run test:auth                           # node --test "tests/auth/*.test.cjs" (30 tests)
node --test tests/admin/session-api.test.cjs # Run a single test file
```

## Test File Organization

**Location:**
- Separate top-level `tests/` tree organized by product surface (7 directories, 26 `.test.cjs` files, plus `tests/_paths.cjs`):
  - `tests/admin/` — 3 files: `console.test.cjs`, `session-api.test.cjs`, `users-api.test.cjs`
  - `tests/auth/` — 3 files: `login.test.cjs`, `logout.test.cjs`, `session.test.cjs`
  - `tests/core/` — 1 file: `db.test.cjs`
  - `tests/invoices/` — 1 file: `app.test.cjs`
  - `tests/push/` — 10 files: `client.test.cjs`, `deeplink.test.cjs`, `dispatch.test.cjs`, `kv-restore.test.cjs`, `pipeline.test.cjs`, `preferences.test.cjs`, `sw.test.cjs`, `test-endpoint.test.cjs`, `tray-prefs.test.cjs`, `tray.test.cjs`
  - `tests/site/` — 5 files: `hygiene.test.cjs`, `landing.test.cjs`, `mobile.test.cjs`, `readme.test.cjs`, `script-order.test.cjs`
  - `tests/tracker/` — 3 files: `handoff.test.cjs`, `mobile.test.cjs`, `state.test.cjs`

**Naming:**
- `<subject>.test.cjs` — lowercase, hyphenated subject matching the module or feature slice. The `.cjs` extension is required because `package.json` has no `"type": "module"`.
- Shared helper `tests/_paths.cjs` has no `.test.` suffix so `node --test` globs ignore it.

**Shared path & script-order registry (`tests/_paths.cjs`):**
- Exports absolute paths rooted at `ROOT` and `LUMINOSITY_DIR` (`ROOT_INDEX_HTML`, `ADMIN_HTML`, `PORTAL_HTML`, `TRACKER_HTML`, `INVOICES_HTML`, `MOBILE_CSS`, `MANIFEST_PATH`, `SW_PATH`, `SCHEMA_SQL`, `VERCEL_JSON`, `VERCELIGNORE`, `SUPABASE_VENDOR_JS`, and every split script under `luminosity/scripts/`).
- Exports canonical per-domain load-order arrays used by both VM tests and `tests/site/script-order.test.cjs`:
  - `DB_SCRIPTS` (`state.js`, `projects.js`, `clients.js`, `kv.js`, `db.js`)
  - `INVOICES_SCRIPTS` (`state.js`, `form.js`, `data.js`, `export.js`, `mobile.js`, `app.js`)
  - `PUSH_CLIENT_SCRIPTS` (`platform.js`, `server.js`, `subscription.js`, `client.js`)
  - `ADMIN_SCRIPTS` (`state.js`, `users.js`, `mobile.js`, `app.js`)
- Exports `readScripts(files)` and `runScripts(context, files)` helpers to execute split scripts in exact dependency order inside a `node:vm` context with `{ filename: file }` stack traces.
- Never hardcode repo paths in test files — add new entries to `tests/_paths.cjs`.

## Test Structure

**Suite Organization:**
- Flat top-level `test()` calls — no `describe()` blocks (`suites 0` across all 7 npm scripts).
- Sentence-style test names often prefixed by requirement IDs (`SECR-03:`, `SECR-04/SECR-05:`, `SECR-06:`, `DEBT-02:`, `DEBT-04:`) or HTTP method + route (`GET /api/admin/session: ...`).
- Use `'use strict';` on line 1 of every test file.

**File skeleton:**
```javascript
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const adminSession = require('../../api/_lib/admin-session');
const sessionHandler = require('../../api/admin/session');

const FAKE_ADMIN_SECRET = 'fake-admin-secret-for-session-tests';
const FAKE_SUPABASE_URL = 'https://fake-project.supabase.co';
const FAKE_SERVICE_ROLE_KEY = 'fake-service-role-key';

function createMockRes() { /* captures status/headers/body */ }
function makeJsonResponse(status, data) { /* { ok, status, async json() } */ }

test('...', async function (t) { ... });
```

## Mocking

**Framework:** None — no `t.mock`, no Jest/Sinon, no `jsdom`. Every mock is a small hand-rolled factory defined at the top of the test file.

**Two handler-mocking conventions (match the target surface):**

1. **Injection seams (`api/push/*`):** Push handlers accept `req._env` and `req._fetchImpl`:
   ```javascript
   await prefsHandler({
     method: 'PUT',
     headers: { authorization: 'Bearer valid-jwt' },
     body: { shoot: false },
     _env: BASE_ENV,
     _fetchImpl: stub.fetchImpl
   }, res);
   ```
   Assert exported handler constants (e.g., `prefsHandler.PREFS_KV_KEY`) instead of hardcoding storage keys.

2. **`process.env` & `globalThis.fetch` managers (`api/auth/*`, `api/admin/*`):** Auth and admin handlers read `process.env` and global `fetch` directly without `_env`/`_fetchImpl` seams. Use a `makeEnvManager(t)` helper paired with `t.after(...)` so every test cleanly restores environment variables and `globalThis.fetch` (`tests/admin/session-api.test.cjs:64-80`, `tests/auth/login.test.cjs`).

**Core mock factories:**
- `createMockRes()` — fake Vercel response capturing `setHeader` (lowercased keys), `status`, `json`, exposed via `_status`, `_headers`, `_body` getters (`tests/admin/session-api.test.cjs:24-52`, `tests/auth/login.test.cjs:28-56`).
- `makeJsonResponse(status, data)` — lightweight `{ ok, status, async json() }` stub matching Fetch responses.
- `createKvFetch(userId, initialRows, options)` — fake Supabase `fetch` backed by an in-memory `Map` plus call log (`tests/push/preferences.test.cjs`).
- `createStorage(seed)` — in-memory `localStorage`/`sessionStorage` mock with `_dump()` (`tests/core/db.test.cjs:17-42`).
- `makeQuery(tableName, dbTables, errors, deferred, log)` — fluent Supabase query-builder mock supporting `select`/`delete`/`upsert`, filters (`eq`/`neq`/`in`/`order`/`limit`/`maybeSingle`), head counts, per-table error injection, and deferred promise gates (`tests/core/db.test.cjs:47`).
- DOM element stubs (`createElement(id, tagName)`) and SW/tray harnesses (`createRemindersHarness`, `createSwHarness`) in `tests/push/tray.test.cjs` and `tests/push/sw.test.cjs`.

**Forbidden-API tripwires:**
- Use `Object.defineProperty` throwing getters to guard invariants (e.g., verifying `sw.js` never touches `indexedDB` in `tests/push/sw.test.cjs`).

**What to Mock / What NOT to Mock:**
- Mock network (`fetchImpl` / `globalThis.fetch`), env (`req._env` / `makeEnvManager`), Supabase client query builder, and browser globals inside `node:vm`.
- Never mock the module under test or pure helpers (`deriveTrayState`, `adminSession.*`, `lockout.*`).

## Browser Scripts Under Test (`node:vm` pattern)

Execute split browser scripts directly in a `node:vm` sandbox using `runScripts(context, FILES)` from `tests/_paths.cjs`:
```javascript
const { DB_SCRIPTS, runScripts } = require('../_paths.cjs');
const ctx = vm.createContext({ /* window, localStorage, supabase, CustomEvent */ });
runScripts(ctx, DB_SCRIPTS);
```
- Always run script groups in the exact pinned order (`DB_SCRIPTS`, `INVOICES_SCRIPTS`, `PUSH_CLIENT_SCRIPTS`, `ADMIN_SCRIPTS`) so shared internal namespaces (`StudioDBInternal`, `LuminosityPushInternal`, `InvoiceStudio`, `LuminosityAdmin`) wire up identically to the browser.
- Dual-environment scripts (like `luminosity/scripts/push/tray-state.js`) are `require()`d directly in Node.

## Fixtures and Factories

**Test Data:**
- Inline `const` literals at module top — no external JSON fixture files.
- Always use obviously fake identifiers, URLs, and keys (`11111111-2222-4333-8444-555555555555`, `https://fake-project.supabase.co`, `fake-anon-key`, `fake-service-role-key`, `fake-admin-secret-for-session-tests`). Never embed real secrets or client data in tests.

**Location:**
- File-local fixtures stay at the top of each `.test.cjs` file. Shared paths and script load orders live exclusively in `tests/_paths.cjs`.

## Coverage

**Requirements:** None enforced. Current baseline verified via `npm test`: **368 passing tests, 0 failures, 0 skipped**.

| Suite | Files | Tests | Status |
|-------|------:|------:|--------|
| `test:push` | 10 | 119 | Pass |
| `test:site` | 5 | 34 | Pass |
| `test:core` | 1 | 34 | Pass |
| `test:invoices` | 1 | 48 | Pass |
| `test:tracker` | 3 | 45 | Pass |
| `test:admin` | 3 | 58 | Pass |
| `test:auth` | 3 | 30 | Pass |
| **Total** | **26** | **368** | **Pass** |

**View Coverage (optional, manual):**
```bash
node --test --experimental-test-coverage "tests/admin/*.test.cjs"
```

## Test Types

**Unit & API Handler Tests (`tests/admin/`, `tests/auth/`, `tests/push/`):**
- Verify HTTP status codes (`200`/`201`/`400`/`401`/`403`/`404`/`405`/`409`/`429`/`500`/`502`), `Cache-Control: no-store`, `HttpOnly; SameSite=Strict` cookies, `Retry-After` headers on 5-failure lockouts, rollback paths on partial upstream failures, and fail-open behavior on `PGRST205`/network lockout errors.

**VM Domain Tests (`tests/core/`, `tests/invoices/`, `tests/tracker/`, `tests/push/`):**
- Execute real split scripts inside `node:vm` to verify `window.StudioDB` pinned public keys, offline sync/tombstone logic, invoice state/export/handoff, tracker state/mobile UX, push client lifecycle, and service worker behavior.

**Static Security & Consistency Tests (`tests/site/`):**
- `hygiene.test.cjs`: Verifies via `git ls-files` and `git check-ignore` that `.env`, `.env.*`, `env variables.txt`, `backups/`, and `Exported JSONs/` are never tracked and remain ignored without negations in `.gitignore` and `.vercelignore`.
- `script-order.test.cjs`: Verifies all 5 HTML pages load pinned scripts in exact order as plain root-absolute tags, contain zero inline `<script>` blocks, zero inline `on*=` handlers, zero CDN script references, pinned SHA-384 integrity on vendored `luminosity/scripts/vendor/supabase.min.js`, and strict `script-src 'self'` in `vercel.json`.
- `landing.test.cjs`, `mobile.test.cjs`, `readme.test.cjs`: Verify landing isolation, mobile CSS/sheet invariants, and README env-var parity against `api/**/*.js`.

**Schema Contract Assertions:**
- Both `tests/auth/login.test.cjs` and `tests/core/db.test.cjs` read `SCHEMA_SQL` (`database/schema.sql`) to confirm critical tables, RLS, and service-role-only RPC grants stay locked down.

**E2E Tests:**
- Not used. No Playwright, Cypress, or Puppeteer in the repository.

## Common Patterns

**Async & Error Testing:**
- Assert HTTP status codes and user-safe `{ error }` envelopes rather than thrown exception types.
- Test cross-user and cross-IP isolation explicitly (e.g., `TEST_USER_A` vs `TEST_USER_B` in push KV tests; separate lockout buckets per Studio ID and IP in `tests/auth/login.test.cjs` and `tests/admin/session-api.test.cjs`).
- Check env-missing (`500`), auth-missing (`401`), and method-not-allowed (`405`) guard ordering explicitly on API routes.

**Adding a new test file:**
1. Place it under the matching surface directory (`admin/`, `auth/`, `core/`, `invoices/`, `push/`, `site/`, or `tracker/`).
2. Name it `<subject>.test.cjs`.
3. Add any new source file paths (or split script entries) to `tests/_paths.cjs`.
4. Use `createMockRes()` + the surface's mocking convention (`_env`/`_fetchImpl` for `push`, `makeEnvManager(t)` for `auth`/`admin`, `runScripts(ctx, LIST)` for split browser modules).
5. Run the targeted npm script and then `npm test` (confirm 0 failures across all 7 suites).

---

*Testing analysis: 2027-01-02*
