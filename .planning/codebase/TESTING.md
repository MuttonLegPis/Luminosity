---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# Testing Patterns

**Analysis Date:** 2026-12-30

## Test Framework

**Runner:**
- Node.js built-in test runner (`node:test`) — zero test-framework dependencies. `package.json` has exactly one dependency (`web-push`); there is no jest, vitest, mocha, or tap.
- Node >=22 required (`package.json` → `engines.node`).
- Config: none. Tests are discovered by glob passed to `node --test` via npm scripts.

**Assertion Library:**
- `node:assert/strict` in every test file except `tests/site/landing.test.cjs`, which uses plain `node:assert`. Default to `require('node:assert/strict')`.

**Run Commands:**
```bash
npm test                  # runs both suites sequentially (test:push && test:site)
npm run test:push         # node --test "tests/push/*.test.cjs"
npm run test:site         # node --test "tests/site/*.test.cjs"
node --test tests/push/preferences.test.cjs   # single file
```

## Test File Organization

**Location:**
- Separate top-level `tests/` tree, split by surface:
  - `tests/push/` — everything web-push related (API handlers, browser push scripts, service worker, KV restore, dispatch, deep links, tray UI).
  - `tests/site/` — static-site assertions (landing page, README accuracy).

**Naming:**
- `<subject>.test.cjs` — lowercase, hyphenated subject matching the source under test: `preferences.test.cjs` ↔ `api/push/preferences.js`, `sw.test.cjs` ↔ `luminosity/sw.js`, `tray-prefs.test.cjs` ↔ push tray preferences UI. The `.cjs` extension is required because `package.json` has no `"type": "module"`.
- One test file per source module or feature slice; tests are NOT co-located with source.

**Shared helper:**
- `tests/_paths.cjs` — exports absolute `path.join(__dirname, '..')`-based constants for every file under test (`ROOT_INDEX_HTML`, `TRACKER_HTML`, `SW_PATH`, `MANIFEST_PATH`, `SCHEMA_SQL`, `VERCEL_JSON`, `AUTH_JS`, `PUSH_TRAY_STATE_JS`, …). Every test requires it: `const PATHS = require('../_paths.cjs');`. Never hardcode source paths inside a test — add a new constant to `_paths.cjs` instead.

**Structure:**
```
tests/
├── _paths.cjs          # shared path constants (NOT a test file — no .test. suffix)
├── push/               # 10 test files: client, deeplink, dispatch, kv-restore,
│                       # pipeline, preferences, sw, test-endpoint, tray-prefs, tray
└── site/               # landing.test.cjs, readme.test.cjs
```

## Test Structure

**Suite Organization:**
- No `describe()` blocks anywhere — flat top-level `test()` calls grouped by file. Test names are full sentences describing endpoint + behavior:
```javascript
test('GET/PUT /api/push/preferences returns 405 for unsupported methods', async function () { ... });
test('GET /api/push/preferences defaults both alerts ON and timezone null when no row exists', async function () { ... });
```
- Callbacks are `async function ()` (function expression, not arrow) in `tests/push/`; site tests use arrow functions.

**File skeleton (copy exactly):**
```javascript
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const PATHS = require('../_paths.cjs');
const prefsHandler = require('../../api/push/preferences');

const TEST_USER_A = '11111111-2222-4333-8444-555555555555';
const BASE_ENV = {
  SUPABASE_URL: 'https://demo-project.supabase.co',
  SUPABASE_ANON_KEY: 'anon-test-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-test-key'
};

function createMockRes() { /* ... */ }

test('...', async function () { ... });
```

**Patterns:**
- `'use strict';` is always line 1.
- File-level fixtures are `const` literals at module top; no setup/teardown hooks (`before`/`after`/`beforeEach`) are used — each test builds its own mocks, so tests are order-independent.
- Source files under test are read once at module top (`const TRACKER_HTML = fs.readFileSync(PATHS.TRACKER_HTML, 'utf8');`).

## Mocking

**Framework:** none — no `t.mock`, no spy library. All mocks are hand-rolled factory functions defined at the top of the test file. This is deliberate and must stay.

**Core mock factories (canonical examples in `tests/push/preferences.test.cjs`):**

1. **`createMockRes()`** — fake Vercel `res` capturing status/headers/body, with `_status`, `_headers`, `_body` getters for assertions:
```javascript
function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let body = null;
  const res = {
    setHeader(name, value) { headers[String(name).toLowerCase()] = value; },
    status(code) { statusCode = code; return res; },
    json(payload) { body = payload; return res; },
    get _status() { return statusCode; },
    get _headers() { return headers; },
    get _body() { return body; }
  };
  return res;
}
```

2. **`createKvFetch(userId, initialRows, options)`** — fake Supabase `fetch` backed by a `Map` store plus a `calls` log. Branches on `url.includes('/auth/v1/user')`, `/rest/v1/studio_profiles`, `/rest/v1/studio_kv`; throws `Unexpected fetch: <method> <url>` for anything unstubbed. Pair with `makeJsonResponse(status, data)` (returns `{ ok, status, async json() }`).

3. **Injection points — use these, never `process.env`:** API handlers receive env and network through `req._env` and `req._fetchImpl`:
```javascript
await prefsHandler({
  method: 'PUT',
  headers: { authorization: 'Bearer valid-jwt' },
  body: { shoot: false },
  _env: BASE_ENV,
  _fetchImpl: stub.fetchImpl
}, res);
```
Source modules are built for this: `api/push/preferences.js` reads `req._env || process.env` and `req._fetchImpl || fetch`. Exported constants on the handler (`prefsHandler.PREFS_KV_KEY`) are asserted in tests instead of hardcoding storage keys.

4. **Harness factories for browser code** (`tests/push/tray.test.cjs`, `tests/push/sw.test.cjs`): `createRemindersHarness(options)` builds a fake DOM + fake `window.LuminosityPush` with call-counters (`calls.subscribe`, `calls.reconcile`) and an `emitPushState()` that dispatches real `studio:push-state-change` CustomEvent-like objects; `createSwHarness(options)` builds a fake `self` with `registration.showNotification` / `pushManager.subscribe` / `clients.*` call logs. Harnesses accept an `options` bag (`opts.initialPushState`, `opts.onSubscribe`, `opts.windowClients`) so one harness covers many scenarios.

5. **DOM element stub** — `createElement(id, tagName)` in `tests/push/tray.test.cjs`: plain object with `hidden`, `disabled`, `textContent`, `classList` (add/remove/toggle/contains over a `Set`), `setAttribute`/`getAttribute` over a `Map`, `addEventListener`/`dispatch`. No jsdom exists in this repo — do not add one.

**Forbidden-API tripwires:** use `Object.defineProperty` getters that throw when production code touches an API it must not use. From `tests/push/sw.test.cjs`:
```javascript
Object.defineProperty(mockSelf, 'indexedDB', {
  get() { throw new Error('sw.js must never access indexedDB'); }
});
```

**What to Mock:**
- Everything an API handler touches: Supabase via `req._fetchImpl`, config via `req._env`.
- Browser globals (`window`, `self`, `document`, `localStorage`) via vm sandbox objects (see below).
- Timing-sensitive helpers via injected fakes, not real sleeps.

**What NOT to Mock:**
- The module under test — always `require()` the real handler/script.
- Pure helpers (`deriveTrayState`, validators) — call them directly; several browser scripts support this via their dual CJS/browser export guard (`module.exports` when `typeof module !== 'undefined'`).

## Browser Scripts Under Test (vm pattern)

Browser IIFEs are executed in a `node:vm` sandbox — this is the standard way to unit-test `luminosity/scripts/**`:

```javascript
const ctx = vm.createContext({ /* fake window/document/self */ });
vm.runInContext(TRAY_STATE_JS, ctx, { filename: 'luminosity/scripts/push/tray-state.js' });
vm.runInContext(REMINDERS_JS, ctx, { filename: 'luminosity/scripts/tracker/reminders.js' });
```

Rules observed in all 6 files using vm (`client`, `kv-restore`, `preferences`, `sw`, `tray-prefs`, `tray`):
- Always pass `{ filename: <repo-relative path> }` so stack traces name the real file.
- Run scripts in dependency order matching the HTML `<script>` tag order (e.g. `auth.js` before `push/client.js`).
- The sandbox's `window` doubles as both global and `window` object (`vm.createContext(Object.assign({}, windowObj, { ... }))`).
- Modules that must run both in-browser and in tests use the dual-export guard: `root.X = api; if (typeof module !== 'undefined' && module.exports) { module.exports = api; }` invoked as `})(typeof window !== 'undefined' ? window : null);` (`luminosity/scripts/push/tray-state.js`). Copy this shape when making a new browser script testable.

## Fixtures and Factories

**Test Data:**
- Inline `const` fixtures at module top — no JSON fixture files, no factories package:
```javascript
const TEST_USER_A = '11111111-2222-4333-8444-555555555555';
const TEST_USER_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const BASE_ENV = { SUPABASE_URL: 'https://demo-project.supabase.co', ... };
```
- KV rows for `createKvFetch` are inline object literals: `{ user_id: TEST_USER_A, key: 'push:prefs', value: {...} }`.
- All fixture env values are obviously fake (`anon-test-key`, `demo-project.supabase.co`) — never put real Supabase/VAPID values in tests.

**Location:**
- Fixtures live at the top of the consuming test file. Cross-cutting paths live only in `tests/_paths.cjs`.

## Coverage

**Requirements:** None enforced. No coverage tooling exists (`node --test --experimental-test-coverage` is not wired into any npm script).

**View Coverage:**
- Not configured. If coverage is ever requested, run `node --test --experimental-test-coverage "tests/push/*.test.cjs"` manually rather than adding a dependency.

## Test Types

**Unit Tests (`tests/push/`):**
- API handlers: call the exported handler directly with mock `req`/`res`; assert status codes, `cache-control: no-store`, JSON body shape, and KV row writes via the fake store.
- Pure browser modules: `require()` the dual-export module (e.g. `const { deriveTrayState } = require(TRAY_STATE_PATH);`) and assert pure return values, plus HTML/source-level assertions (e.g. tray markup exists in `TRACKER_HTML`).
- Full browser scripts: vm sandbox + harness (see above).

**Static/Consistency Tests (`tests/site/`):**
- `landing.test.cjs`: asserts the landing HTML contains required brand/copy strings, forbids `<script>` tags and app includes, checks CSP-clean origins, 44px touch targets, `noopener` on `target="_blank"`, and that `vercel.json` has the expected rewrite.
- `readme.test.cjs`: cross-checks `README.md` against the codebase — scans all `api/**/*.js` for `process.env`/`env.X` reads and asserts every discovered env var is documented, and that the README env table contains no invented variables. If you add a new env var read in `api/`, document it in the README or this test fails.

**E2E Tests:**
- Not used. No Playwright, Cypress, or Puppeteer anywhere in the repo.

## Common Patterns

**Async Testing:**
```javascript
test('PUT /api/push/preferences persists a valid patch', async function () {
  const stub = createKvFetch(TEST_USER_A, []);
  const res = createMockRes();
  await prefsHandler({
    method: 'PUT',
    headers: { authorization: 'Bearer valid-jwt' },
    body: { shoot: true },
    _env: BASE_ENV,
    _fetchImpl: stub.fetchImpl
  }, res);
  assert.equal(res._status, 200);
  assert.equal(stub.store.get(`${TEST_USER_A}::push:prefs`).value.shoot, true);
});
```
- No `setTimeout`-based polling, no fake timers, no `assert.rejects`/`assert.throws` — failures are surfaced as wrong status codes or missing side effects.

**Error Testing:**
- Assert the user-safe error envelope, never exception types: `assert.equal(res._status, 400); assert.ok(res._body.error);`.
- Loop over invalid inputs and assert the same 400 shape (the `405` test iterates `['POST', 'DELETE', 'PATCH']`).
- Cross-user isolation is tested explicitly: `TEST_USER_A` writes must not appear in `TEST_USER_B`'s store.
- Negative/forbidden assertions use `assert.ok(!html.includes(s), 'message')` and regex guards like `assert.ok(!/\son[a-z]+\s*=/i.test(html))`.

**Adding a new test file:**
1. Pick the directory by surface (`push/` for app/push features, `site/` for static-site/doc checks).
2. Name it `<subject>.test.cjs` after the source module.
3. Copy the file skeleton above; add any new source paths to `tests/_paths.cjs` first.
4. Reuse `createMockRes` + `createKvFetch` patterns for handlers; vm-sandbox + harness for browser code.
5. Verify with `npm run test:push` (or `test:site`), then `npm test` before finishing.

---

*Testing analysis: 2026-12-30*
