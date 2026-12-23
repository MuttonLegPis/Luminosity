---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# Testing Patterns

**Analysis Date:** 2026-12-23

## Test Framework

**Runner:**
- Not detected — no test framework, no `package.json`, no lockfile, no `jest.config.*`/`vitest.config.*`, no CI workflow.
- This is a zero-build static site (`index.html`, `tracker.html`, `invoices.html`, `admin.html`, `assets/**`, `api/**`). Verification is performed with Node.js built-ins (`node --check`, `node -e`, `fs`, `vm`, `assert`) executed ad hoc from the repo root and recorded in `.planning/` artifacts.

**Assertion Library:**
- Not installed in the repository. Ad-hoc verification commands in `.planning/milestones/**/*PLAN.md` use Node's built-in `assert` module: `const assert = require('assert')`, `assert.strictEqual(...)`, `assert(...)`, with `fs`, `vm`, and `crypto` from Node core.

**Run Commands:**
No committed test suite or `npm test` script exists. The actual verification commands used for changes are:

```bash
# Syntax-check every classic JS file (one file per invocation)
node --check assets/js/auth.js
node --check assets/js/db.js
node --check assets/js/audio.js
node --check assets/js/invoices.js
node --check assets/js/tracker-state.js
node --check assets/js/tracker-render.js
node --check assets/js/tracker-modals.js
node --check assets/js/tracker-clients.js
node --check assets/js/tracker-reminders.js
node --check assets/js/tracker-io.js
node --check assets/js/tracker-app.js
node --check api/config.js
node --check api/auth/login.js
node --check api/auth/logout.js
node --check api/auth/session.js
node --check api/admin/users.js

# Inline <script> blocks in index.html / admin.html are not checked by node --check
# Parse them with Node's vm.Script (as recorded in 01-VERIFICATION.md:172-179)
node -e "const fs=require('fs'),vm=require('vm');for(const f of ['index.html','admin.html']){const h=fs.readFileSync(f,'utf8');for(const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);console.log(f+'_INLINE_OK')}"
```

- No watch mode and no coverage command exist.
- Behavioral verification runs via transient `node -e` scripts using `vm.runInNewContext` with browser/API mocks (examples below and in `.planning/milestones/v1.0-phases/*/*PLAN.md` `<automated>` blocks).
- Historical counts: `node --check` passed on all 16 JS files at milestone audit (`.planning/milestones/v1.0-MILESTONE-AUDIT.md:93`), and inline scripts were parsed with `new vm.Script(...)` (`01-VERIFICATION.md:172-179`).

## Test File Organization

**Location:**
- Not detected — there are zero `*.test.*`, `*.spec.*`, `__tests__/`, or `test/` files in the repository.
- Verification scripts live inside planning documents only: `.planning/milestones/v1.0-phases/*/*PLAN.md` `<automated>` blocks, `.planning/milestones/v1.0-quick/*/*PLAN.md`, and are cited in `*-SUMMARY.md` / `*-VERIFICATION.md` references.

**Naming:**
- Not applicable in source. Ad-hoc scripts print a success marker such as `NODE_CHECK_OK`, `TRACER_OK`, `PLAN01_TASK1_OK`, `PLAN02_TASK2_OK`, or `PLAN04_03_TASK3_OK` that the verification workflow greps; failures exit non-zero (`process.exit(1)`).

**Structure:**
- Not applicable — no test directory tree.

## Test Structure

**Suite Organization:**
No committed suites exist. The established harness shape (from `.planning/milestones/v1.0-phases/01-multi-user-auth-data-isolation-security-foundation/01-03-PLAN.md:195`, `02-02-PLAN.md:202`, `261216-lwt-PLAN.md:139`) is a single self-contained `node -e` command that:

1. Reads the real source from disk (`fs.readFileSync('assets/js/auth.js','utf8')` or `require('./api/...')`).
2. Runs static assertions on source/HTML/SQL/JSON.
3. Executes the source in a `vm.runInNewContext` sandbox with mocked browser globals (or invokes the API handler with mocked `req`/`res`/`fetch`).
4. Exercises multi-step flows with `assert` and prints a marker; any failure hits `.catch(e => { console.error(e); process.exit(1); })`.

Representative pattern (adapted from `01-03-PLAN.md:195`):

```javascript
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync('assets/js/auth.js', 'utf8');

// 1. Static contract checks
assert(!src.includes('onclick='));

// 2. Minimal browser sandbox
function makeStore(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    get length() { return m.size; },
    key(i) { return Array.from(m.keys())[i] || null; },
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); }
  };
}
const ls = makeStore({ 'luminosity:active_user_id': 'user-A', projects-data: '[{"id":"p1"}]' });
const ss = makeStore({ 'luminosity:auth_session': JSON.stringify({ access_token: 'tok-B', expires_at: 9999999999, user: { id: 'user-B', studioUserId: 'maya' } }) });
const ctx = { localStorage: ls, sessionStorage: ss, location: { replace() {} }, addEventListener() {} };
ctx.window = ctx;
vm.runInNewContext(src, ctx);

// 3. Behavioral assertions
ctx.LuminosityAuth.ensureUserCacheIsolation();
assert.strictEqual(ls.getItem('projects-data'), null); // stale user cache wiped
assert.strictEqual(ls.getItem('luminosity:active_user_id'), 'user-B');
console.log('AUTH_ISOLATION_OK');
```

**Patterns:**
- Combine static + behavioral checks: verify source invariants (`!includes('onclick=')`, required strings/tokens, zero banned legacy identifiers, script tag order, valid `vercel.json` via `JSON.parse`) and then run behavior in a sandbox (`01-VERIFICATION.md:175`, `01-03-PLAN.md:161`, `02-02-PLAN.md:159`).
- Some scripts use explicit `if (...) throw new Error(...)` guards instead of `assert` (`261216-lwt-PLAN.md:139`, `:157`), especially for multi-step integration checks; both patterns are accepted as long as failures exit non-zero.
- Static checks use careful regexes: the ES-module check is scoped to statement start `/^\s*(import|export)\b/m` rather than allowing prose words like "No data to export" to match, and handler checks target `onclick="..."` rather than all `window.*(` calls (`261216-lkf-SUMMARY.md:103`).

## Mocking

**Framework:** None — manual stubs supplied through `vm.runInNewContext` sandbox globals, `require()` handler injection, and `global.fetch` overrides.

**Patterns:**
- **Browser sandbox globals:** Build a context containing `window`, `document`, `localStorage`, `sessionStorage`, `Blob`, `URL`, `console`, `Date`, `Math`, `JSON`, collection constructors, `Promise`, `setTimeout`, `clearTimeout`, `CustomEvent`, `matchMedia`, `requestAnimationFrame`, and set `ctx.window = ctx` before `vm.runInNewContext(source, ctx)` (`01-03-PLAN.md:195`, `02-02-PLAN.md:159`, `261216-lwt-PLAN.md:139`).
- **DOM stubs:** Element factory objects keyed by selector/id in an `els` map, implementing `{ id, value, textContent, innerHTML, style, dataset, files, disabled, classList: { add, remove, toggle, contains }, addEventListener, listeners, click(), appendChild, querySelectorAll, setAttribute, remove }`; trigger handlers via `el.listeners.click()` / `el.click()` (`02-02-PLAN.md:159`, `261216-lwt-PLAN.md:187`).
- **Storage stubs:** `Map`/object-backed `localStorage`/`sessionStorage` with `getItem`, `setItem`, `removeItem`, `length`, `key(i)`. Assert exact namespaced keys and preservation of unrelated keys, e.g. `luminosity:u:u1:invoiceApp:invoice-history`, `luminosity:u:u1:projects-data` (`01-03-PLAN.md:195`, `02-02-PLAN.md:159`).
- **Sibling module stubs:** For isolated module tests, inject `ctx.TrackerApp = { dom:{}, state:{...}, STATUS:{...}, ICONS:{...}, $:()=>null, $$:()=>[], ... }` or `ctx.StudioDB = { state:{ status:'connected' }, loadProjects:async()=>[], storeGet:async()=>null, storeSet:async()=>true, ... }`, plus `LuminosityAuth` stubs (`getUserStorageKey: b => 'luminosity:u:u1:'+b`, `getUserStoragePrefix`, `isAuthenticated:()=>true`, `isSessionNearExpiry:()=>false`, `verifyServerSession:async()=>({valid:true})`, `ensureUserCacheIsolation(){}`) (`02-01-PLAN.md:188`, `261216-lwt-PLAN.md:157`, `04-03-PLAN.md:158`).
- **Supabase stubs:** `window.supabase.createClient` returns a mock with `auth.setSession`, `realtime.setAuth`, `channel().on().subscribe()`, `removeChannel()`, `rpc(name,args)` (records calls and can return `{ data: 7, error: null }` for `next_invoice_seq` or `{ data: null, error: { code: 'PGRST202' } }` for missing-RPC fallback), and chainable `from(table)` builders (`select`, `order`, `eq`, `in`, `upsert`, `delete`, `maybeSingle`) (`02-02-PLAN.md:202`, `261216-lwt-PLAN.md:139`).
- **API request/response mocks:** Handlers are loaded with `require('./api/auth/login.js')`; a helper `mkRes()` returns `{ statusCode, headers, body, setHeader(k,v), status(c), json(b) }`; `global.fetch = async (url, opts) => ({ ok, status, json: async () => payload })`; env vars are set/deleted on `process.env` inside the script (`01-01-PLAN.md:215`, `01-02-PLAN.md:138`, `:176`).
- **Browser API stubs:** Fake `AudioContext`/`webkitAudioContext` nodes to record cues; `Blob`/`URL.createObjectURL`/`revokeObjectURL` capture for CSV/JSON/PDF downloads; `html2pdf` returning `{ set: () => ({ from: () => ({ save: async () => {} }) }) }`; `requestAnimationFrame: fn => fn()`; `alert`/`confirm` stubs (`04-03-PLAN.md:251`, `261216-lwt-PLAN.md:157`).

**What to Mock:**
- Cross-module globals (`window.LuminosityAuth`, `window.StudioDB`, `window.LuminosityAudio`, `window.TrackerApp`), `window.supabase`, `fetch`, `html2pdf`, Web Audio constructors, `localStorage`/`sessionStorage`, `URL`/`Blob`, DOM elements, and browser-only APIs (`requestAnimationFrame`, `matchMedia`, `location`).
- Upstream HTTP responses (Supabase `/auth/v1/token`, `/auth/v1/user`, `/auth/v1/logout`, `/auth/v1/admin/users`, `/rest/v1/studio_profiles`, `/rest/v1/projects`, `/rest/v1/studio_kv`) and RPC results.

**What NOT to Mock:**
- The module under test: always evaluate the real source file from disk (`fs.readFileSync` + `vm.runInNewContext`) or `require()` the real `api/**/*.js` handler. Do not re-implement behavior in the test.
- Avoid circular expected-value generators: compute expected values as concrete literals or derive from test input, and assert multi-step state transitions (`01-VERIFICATION.md:179`).
- Do not let real network calls, real credentials, or real user data run in verification scripts; all existing harnesses use synthetic values (`'https://example.supabase.co'`, `'anon-test'`, `'top-secret'`, `'jwt-1'`).

## Fixtures and Factories

**Test Data:**
No fixture files exist. Ad-hoc harnesses embed literals, commonly:

```javascript
// Legacy cache migration fixture (02-01-PLAN.md:238)
const lsData = { 'luminosity:u:u1:shoots-data': JSON.stringify([{ id: 'p1', title: 'Legacy Shoot' }]) };

// Project row fixture (261216-lwt-PLAN.md:187)
const project = {
  id: 'p1', title: 'Alpha', status: 'ongoing', payment: 1000, expenses: 0,
  expenseItems: [], paymentRecords: [], createdAt: 1, updatedAt: 1
};

// Invoice history / draft fixtures (02-02-PLAN.md:159)
// keys: luminosity:u:u1:invoiceApp:invoice-history, ...:invoice:DEC0101, ...:invoice:draft
const history = [{ id: 'DEC0101', dateIso: '2026-12-01', billName: '=HYPERLINK("http://evil","Click")', total: -50 }];

// Staged tracker -> invoice handoff (04-03-PLAN.md:158)
const incoming = { projectId: 'p1', title: 'Film Shoot', payment: 15000, paid: 5000, stagedAt: 1700000000000 };

// Malicious input payloads for SEC-01/SEC-03 (02-01-PLAN.md:188)
// '=1+1', ' +2+2', '\t@SUM(A1)', '<img src=x onerror=1>', 'javascript:alert(1)'
```

**Location:**
- No fixture files. Fixtures are inline in `.planning/milestones/v1.0-phases/*/*PLAN.md` (and quick-task plans) or transient commands run from the repo root. User-scoped keys use the `luminosity:u:u1:` namespace in fixtures.

## Coverage

**Requirements:** None enforced — no coverage tooling, reports, or thresholds. Verification is tracked as manual must-have counts in phase reports:
- `01-VERIFICATION.md`: 24/27 must-haves verified; 3 layout backstops routed to human verification.
- `02-VERIFICATION.md`: 22/26 (4 backstops to UAT).
- `03-VERIFICATION.md`: 26/26.
- `04-VERIFICATION.md`: 26/26 must-haves verified.
- Milestone audit: `25/25` requirements satisfied, `38/38` cross-phase wiring links, `6/6` E2E flows (Node VM + static scans; live Supabase/browser UAT deferred) (`.planning/milestones/v1.0-MILESTONE-AUDIT.md:38-55`).

**View Coverage:**
- Not applicable — no coverage command.

## Test Types

**Unit Tests:**
- No committed unit tests. Pure helpers were designed DOM-free and verified in headless Node `vm`:
  - `assets/js/tracker-state.js`: `escapeHTML`, `fmtMoney`, `fmtDateSingle`, `parseISODateUTC`, `getProjectExpensesTotal`, `getProjectPaidTotal`, `getProjectRemaining`, `splitVisibleAndCompleted`, `compareProjectsByIdOrder`, `buildProjectSeqMap`, `classifyProjectReminders`, `normalizeReminderPrefs`.
  - `assets/js/tracker-io.js`: `csvSafeCell`, `exportProjectsCsv` (CSV formula neutralization, negative numbers, Blob URL revocation).
  - `assets/js/auth.js`: `ensureUserCacheIsolation`, `clearSession`/`clearUserCache` (0/1/many keys, cross-user isolation).
  - `assets/js/audio.js`: synthesis parameters, cooldowns, preference persistence, toggle binding (`04-01-SUMMARY.md:60`).
  - `assets/js/invoices.js` helpers: `isSafeLogoDataUrl`/`renderLogoImage`, `escapeHtml`, `csvSafeCell`, `flushPendingDraftSave`.
- Preserve DOM-free purity and `typeof ...` guards in new business logic so it can be verified in `vm` (`RETROSPECTIVE.md:18,32`).

**Integration Tests:**
- No committed integration tests. Documented verification patterns:
  - **API handlers** (`api/config.js`, `api/auth/{login,logout,session}.js`, `api/admin/users.js`): mock `req`/`res`/`fetch`/`process.env`; verify status codes and JSON payloads for valid login, bad credentials `401`, disabled account `403`, method `405`, duplicate user `409`, invalid UUID/short password `400`, missing env `500`, upstream failure `502`, rollback of `auth.users` on profile `PATCH`/insert failure (`01-01-PLAN.md:215`, `01-01-PLAN.md:258`, `01-02-PLAN.md:138`, `01-02-PLAN.md:176`).
  - **Sync/data layer** (`assets/js/db.js` + `supabase-schema.sql`): VM sandbox + fake Supabase client verifying single-flight `ensureReady()` recovery, `next_invoice_seq` usage, transactional RPC calls (`clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`), PGRST202 fallbacks, offline tombstone flush without resurrection, per-tab Realtime echo suppression, and user-scoped migration from `shoots-data` (`02-02-PLAN.md:159`, `02-02-PLAN.md:202`, `261216-lwt-PLAN.md:139`).
  - **Tracker UI modules**: load `tracker-state.js` -> `tracker-render.js` -> `tracker-modals.js` -> `tracker-io.js` -> `tracker-app.js` into one sandbox with DOM mocks; call `renderAll`, `updateProjectStatus`, dispatch `studio:remote-project-change`, fire delegated `data-action` buttons, assert single-row `saveProject` vs batch `saveProjects` and CSV/backup output (`02-01-PLAN.md:188`, `261216-lwt-PLAN.md:187`).
  - **Tracker → Invoice handoff / invoice studio**: test commit-gated draft staging with `storeSet` failure vs success, `flushPendingDraftSave()` before navigation, CSV/backup export with formula injection payloads, same-ID historical PDF draft isolation, and `LuminosityAudio` cue dispatch (`04-03-PLAN.md:158`, `04-03-PLAN.md:218`, `02-02-PLAN.md:159`, `04-03-PLAN.md:251`).
  - **Schema**: static `fs.readFileSync('supabase-schema.sql')` assertions for RPC definitions, `revoke all on function public.<fn> from anon, public`, `grant execute ... to authenticated, service_role`, `auth.uid() = user_id` suffix, and absence of permissive `for all to public using (true)` policies (`03-01-SUMMARY.md:61`, `01-01-PLAN.md:215`).

**E2E Tests:**
- No automated E2E suite. Manual browser verification is used per `README.md` (serve via `python3 -m http.server`, `npx serve`, PHP, or VS Code Live Server; direct module pages `index.html`, `tracker.html`, `invoices.html`, `admin.html`).
- Live E2E UAT was explicitly deferred until environment setup (`.planning/milestones/v1.0-MILESTONE-AUDIT.md:20,47,100`, `01-VERIFICATION.md:38-52`):
  1. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`; run `supabase-schema.sql` in Supabase SQL Editor.
  2. Verify two provisioned users (User A/User B) and anon queries against live RLS; confirm `anon` is blocked.
  3. Walk `/admin` unlock -> create/reset/disable/delete user -> `index.html` login -> `tracker.html` + `invoices.html` CRUD/sync -> logout cleanup.
  4. Inspect network headers/CSP/HSTS/SRI loading in browser and confirm zero console errors.
  5. Check mobile viewports (~375px) for layout/overflow/44px touch targets, Web Audio output, and live A4 PDF export/print.
  6. Verify human-layout backstops: long login/admin error messages wrap cleanly, long display names truncate, provisioned-users table scrolls horizontally inside `.table-wrapper` without page overflow.

## Common Patterns

**Async Testing:**
```javascript
// Await single-flight init/recovery with mocked fetch (from 02-02-PLAN.md:202)
ctx.window.StudioDB.state.client = null;
const ok1 = await ctx.window.StudioDB.ensureReady();
assert.strictEqual(ok1, false);
assert.strictEqual(ctx.window.StudioDB.state.status, 'error');

const [r1, r2] = await Promise.all([
  ctx.window.StudioDB.ensureReady(),
  ctx.window.StudioDB.ensureReady()
]);
assert(r1 && r2); // concurrent calls share the retry and do not refetch twice

// Wait for debounced/autosave UI timers in the sandbox
await new Promise(r => setTimeout(r, 30));
```
- Include timers in the VM context and allow brief delays for `debounce`/autosave/PDF fallback timeouts (30–50ms typical; ~1150–1400ms for PDF paths) before asserting (`02-02-PLAN.md:159`, `04-03-PLAN.md:158`, `261216-lwt-PLAN.md:157`).
- For API handlers, make the `node -e` script an async IIFE ending in `.catch(e => { console.error(e); process.exit(1); })` (`01-01-PLAN.md:215`).

**Error Testing:**
```javascript
// API error path with mock req/res/fetch (from 01-01-PLAN.md:215, 01-02-PLAN.md:138)
function mkRes() {
  return {
    statusCode: 0, headers: {}, body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; }
  };
}
process.env.ADMIN_SECRET_KEY = 'top-secret';
const users = require('./api/admin/users.js');
const r = mkRes();
await users({ method: 'GET', headers: { 'x-admin-secret': 'wrong' } }, r);
assert.strictEqual(r.statusCode, 401);

// Security regression assertions: failures exit non-zero
if (dbSrc.includes('DEFAULT_STUDIO_BACKUP')) throw new Error('FIX-01 regression');
if (html.includes('onclick=')) throw new Error('inline handler remaining');
```
- Assert both failure behavior and rollback/side effects: e.g., failed profile insert triggers `DELETE /auth/v1/admin/users/{id}`; failed `storeSet('invoice:draft')` keeps `incoming_project` staged; failed `html2pdf` prints/warns; blocked storage returns no-op.
- Assert secrets and sensitive values never appear in source: zero `STUDIO_PASSCODE`, `DEFAULT_STUDIO_BACKUP`, `HARDCODED_SUPABASE_`, `eyJhbGci` literals, and zero inline `on*=` handlers (`01-VERIFICATION.md:175`, `MILESTONE-AUDIT.md:93`).
- Static JSON/schema checks:
```bash
node -e "const vj=JSON.parse(require('fs').readFileSync('vercel.json','utf8'));if(!vj.rewrites.some(r=>r.source==='/admin'&&r.destination==='/admin.html'))throw new Error('missing /admin rewrite')"
node -e "const fs=require('fs');const sql=fs.readFileSync('supabase-schema.sql','utf8');for(const fn of ['next_invoice_seq','clear_all_clients','replace_all_clients','clear_all_projects','replace_all_projects','replace_invoice_kv','upsert_invoice_kv','delete_invoice_kv']){if(!sql.includes('function public.'+fn))throw new Error('missing RPC '+fn)}"
```
- Manual smoke order after any change: run `node --check` on touched JS files (and inline-script VM parse for `index.html`/`admin.html`), run the relevant static scans (`onclick=`, banned legacy symbols, `vercel.json` parse, SQL RPC/revoke), run a focused VM harness for touched modules, then perform the affected browser UAT flow; update planning verification artifacts when applicable.

---

*Testing analysis: 2026-12-23*
