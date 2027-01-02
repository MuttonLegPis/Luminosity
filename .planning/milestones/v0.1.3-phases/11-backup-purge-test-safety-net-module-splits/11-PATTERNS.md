# Phase 11: Backup Purge, Test Safety Net & Module Splits - Pattern Map

**Mapped:** 2026-12-30
**Files analyzed:** 36 new/modified (helper filenames are proposals; CONTEXT leaves them to discretion)
**Analogs found:** 35 / 36 (history rewrite has none)
**Baseline:** `npm test` passes on the unsplit code: 118 push + 15 site tests, 0 failures.

## Findings That Contradict or Extend CONTEXT.md (read first)

1. **The same kind of data is also in history under another path.** `Exported JSONs/projects-backup-2026-08-29.json` and `Exported JSONs/studio-backup-2026-08-29.json` were committed, then removed. No tip contains them, but every ref's history does. History also holds `backups/projects-backup-2026-08-29.json`, which is no longer on disk. Scrubbing only `backups/` (literal D-02) leaves client exports in history. Purge both paths, and make the D-04 audit check both. This widens D-02, so show it at the user gate.
2. **GitHub keeps `refs/pull/1/head`, `refs/pull/2/head`, `refs/pull/3/head`** (seen in `git ls-remote origin`). A client cannot force-push these, and they pin old commits. "Permanently purged" on the remote therefore also needs a GitHub Support request to drop PR refs and cached views. `refs/pull/3/head` equals local `backend-test` (`d7e08ac`), which contains the backups. The other two PR heads were not inspected.
3. **`api/admin/users.js` and `api/auth/*.js` do NOT support `req._env` / `req._fetchImpl`.** They read `process.env` and global `fetch` directly (`api/admin/users.js:461-463`, `api/auth/login.js:65-67,78,121`, `api/auth/logout.js:18-19,24`, `api/auth/session.js:100-102`). Only `api/push/*` has the injection seam. Tests must stub `process.env` and `globalThis.fetch` and restore them; do not add a seam in the characterization step.
4. **D-03 is settled:** SHA-256 of the two `2026-09-23` files differ (93,514 vs 90,828 bytes). Keep all 5.
5. **`backups/` is tracked now.** A history rewrite in this working tree removes the 5 files from disk at checkout. The D-01 outside copy must exist and be hash-verified before the rewrite, then restored after.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `.gitignore` (add `backups/`, `Exported JSONs/`) | config | - | `.vercelignore` | exact |
| git history rewrite | ops | batch | none | none |
| `tests/_paths.cjs` (script lists + loader) | utility | file-I/O | itself | exact |
| `tests/core/db.test.cjs` | test | CRUD | `tests/push/kv-restore.test.cjs` | exact |
| `tests/invoices/*.test.cjs` | test | CRUD, transform | `tests/push/tray.test.cjs` + `kv-restore.test.cjs` | role-match |
| `tests/tracker/*.test.cjs` | test | transform, event-driven | `tests/push/tray.test.cjs`, `deeplink.test.cjs`, `preferences.test.cjs:285-325` | exact |
| `tests/admin/console.test.cjs` | test | request-response | `tests/push/tray.test.cjs` | role-match |
| `tests/admin/users-api.test.cjs` | test | request-response | `tests/push/preferences.test.cjs` | role-match (finding 3) |
| `tests/auth/{login,logout,session}.test.cjs` | test | request-response | `tests/push/preferences.test.cjs` | role-match (finding 3) |
| `tests/site/hygiene.test.cjs` (SECR-06) | test | file-I/O | `tests/push/pipeline.test.cjs:755-769` | exact |
| `tests/push/sw.test.cjs` (DEBT-09) | test | event-driven | itself | exact |
| `tests/push/{client,tray-prefs,kv-restore}.test.cjs` | test | - | themselves; switch to shared loader | exact |
| `package.json` | config | - | itself | exact |
| `luminosity/scripts/core/db/{state,projects,clients,kv}.js` | service | CRUD, pub-sub | `luminosity/scripts/tracker/state.js` | role-match |
| `luminosity/scripts/core/db.js` | service facade | event-driven | `luminosity/scripts/tracker/app.js` | role-match |
| `luminosity/scripts/invoices/{state,form,data,export}.js` | component | CRUD, transform, file-I/O | `luminosity/scripts/tracker/{state,render,io}.js` | exact |
| `luminosity/scripts/invoices/app.js` | component boot | event-driven | `luminosity/scripts/tracker/app.js` | exact |
| `luminosity/scripts/push/{platform,server,subscription}.js` | service | request-response | `luminosity/scripts/tracker/state.js` | role-match |
| `luminosity/scripts/push/client.js` | service facade | event-driven | `luminosity/scripts/tracker/app.js` | role-match |
| `luminosity/scripts/admin/{state,users,app}.js` | component | request-response | `luminosity/scripts/tracker/{state,render,app}.js` | exact |
| `luminosity/styles/admin.css` | config (style) | - | `luminosity/styles/tracker.css` | exact |
| `admin.html`, `luminosity/tracker.html`, `luminosity/invoices.html` | view | - | `luminosity/tracker.html:986-993` | exact |
| `README.md` (tests/ line 37) | docs | - | itself | exact |

## Split Facts: `luminosity/scripts/core/db.js` (2,103 lines)

IIFE `(function (window) {` at 9, closes 2103.

| Lines | Region | Proposed file |
|---|---|---|
| 11-55 | constants, `state`, sync `let`s, echo Maps/Sets | `core/db/state.js` (about 460 lines) |
| 57-134 | localStorage helpers, `userKey`, echo recording | same |
| 136-282 | legacy migration, pending-delete tombstones | same |
| 284-459 | status, schema check, `runTrackedSync`, `syncSession`, `ensureReady` | same |
| 461-609 | `init` | stays in `db.js` (about 400 lines) |
| 611-813 | `setupRealtime`, `refreshCloudStats` | stays in `db.js` |
| 815-1266 | projects mapping, cache, CRUD | `core/db/projects.js` |
| 1268-1703 | clients mapping, cache, CRUD | `core/db/clients.js` |
| 1705-2055 | invoice rows, KV store, `nextInvoiceSeq`, `replaceInvoiceKV` | `core/db/kv.js` |
| 2057-2101 | `window.StudioDB`, session listener, auto-init | stays in `db.js` |

**Reassigned `let`s crossing files.** Destructuring copies these and breaks them, so they must be properties on the shared object:

| Binding | Declared | Written at |
|---|---|---|
| `initPromise` | 45 | 386, 422, 428 (session); 466, 487, 516, 553, 560, 600 (init) |
| `initInFlight` | 46 | 465, 604 (init); read by `ensureReady` |
| `lastSyncedAccessToken` | 48 | 384, 412, 439 (session); 474, 513, 583 (init) |
| `activeSyncPromise` | 47 | 358, 368; session region only, may stay a local `let` in `state.js` |

**Mutated in place, safe to share by reference:** `state` (31), `localProjectWrites`, `localProjectDeletes`, `localClientWrites`, `localClientDeletes`, `localKvWrites`, `localKvDeletes` (50-55). `state` must remain the same object: tests and `invoices/app.js`, `audio.js`, `tracker/app.js` read `StudioDB.state`.

**Forward references; call through the namespace at call time:**
- `syncSession` / `ensureReady` -> `init`
- projects, kv -> `refreshCloudStats`

Clients also uses `toDbTimestamp` from the projects region (818), so load projects first or move it to `state.js`.

**Public API (2058-2085), keep exact:** `state init ensureReady syncSession refreshCloudStats loadProjects saveProject saveProjects replaceAllProjects clearAllProjects deleteProject loadClients saveClient saveClients replaceAllClients clearAllClients deleteClient storeGet storeSet storeDelete listAllKeys replaceInvoiceKV nextInvoiceSeq mapDbToProject mapDbToClient updateDOMStatusIndicators`

**Consumers of `window.StudioDB`:** `core/audio.js`, `core/auth.js` (`syncSession`), `invoices/app.js`, `tracker/{app,clients,io,modals,state}.js`.
**Events emitted:** `studio:db-status` (303), `studio:remote-project-change` (635, 664, 670), `studio:remote-client-change` (690, 719, 725), `studio:remote-kv-change` (743, 764, 770).
**Load side effect:** 2097-2101 runs `init` on DOMContentLoaded or immediately. It must stay last, in `db.js`.

## Split Facts: `luminosity/scripts/invoices/app.js` (1,872 lines)

IIFE `(function () {` at 1 (no `window` parameter), body indented 6 spaces.

| Lines | Region (existing banner comments) | Proposed file |
|---|---|---|
| 4-107 | storage layer | `invoices/state.js` (about 250) |
| 109-152 | state | same |
| 154-253 | invoice ID, formatting, `escapeHtml`, logo, settings merge | same |
| 255-308 | line items form | `invoices/form.js` (about 520) |
| 310-488 | preview render, draft autosave, client select | same |
| 490-573 | bind invoice fields | same |
| 575-771 | settings form, notices, `flashButton` | same |
| 773-946 | backup export/import | `invoices/data.js` (about 475) |
| 948-1245 | history index, load/duplicate/delete, CSV, print | same |
| 1247-1383 | PDF export | `invoices/export.js` (about 295) |
| 1385-1512 | new invoice, mobile scale/mode, toolbar | same |
| 1514-1541 | tabs | same |
| 1543-1871 | diagnostics, hydration, draft persistence, handoff, `init()` | stays in `app.js` (about 330) |

**Reassigned `let`s crossing files (must be shared-object properties):**

| Binding | Declared | Written at |
|---|---|---|
| `settings` | 114 | 239 (`mergeSettingsFromJson`) |
| `invoice` | 124 | 1082, 1094 (history); 1278, 1350 (PDF temporary swap and restore); 1390 (new); 1813 (init) |
| `savedClients` | 138 | 486 |
| `draftSaveTimer` | 313 | 415, 420, 421 (preview); 1609 (flush) |
| `suppressDraftAutosave` | 314 | 1276, 1352 (PDF) |
| `isHydrated` | 1565 | 1865; read by form bindings, settings, toolbar |

File-local under this split: `dbSort`, `dbSearch` (140-141, used only by history), `invoiceNoticeTimer`, `settingsSaveTimer`, `isExportingPdf`.

**Forward references (namespace call at call time):**
- preview, history -> `persistInvoiceDraft`; preview -> `updateMobileSheetScale`
- ID generation -> `getHistoryIndex`
- settings -> `exportAllDataBackup`, `importAllDataBackup`
- form -> `saveCurrentInvoiceToHistory`, `startNewInvoice`
- history -> `switchTab`, `exportInvoiceByIdAsPDF`
- toolbar -> `clearIncomingProjectStaging`

**Public globals, keep all:** `window.updateMobileSheetScale` (1446), `window.setMobileMode` (1484), `window.flushPendingDraftSave` (1624), `window.slideTransitionToTracker` (1626; used by listeners at 1487-1489). No other tracked app file references them; `luminosity/invoices.html` has no inline handlers calling them.

**Characterization targets:** `generateInvoiceId` (157: `MON` + 2-digit sequence + 2-digit random, up to 5 collision retries), `saveCurrentInvoiceToHistory` (957: total = subtotal - discount - advance, 500-entry cap), `csvSafeCell` (1136), `persistInvoiceDraft` (1590), `flushPendingDraftSave` (1605), incoming-project handoff in `init` (1645-1869). Internals are closure-private, so before the split they are reachable only through the four globals and DOM events. Tests must go that way to pass both before and after.

## Split Facts: `luminosity/scripts/push/client.js` (1,390 lines)

| Lines | Region | Proposed file |
|---|---|---|
| 13-131 | constants, promise `let`s, localStorage, platform detection | `push/platform.js` (about 190) |
| 133-192 | `state`, `updateState`, active session/user | same |
| 194-354 | SW registration, legacy root cleanup, subscription read | `push/server.js` (about 405) |
| 356-405 | `loadPushConfig` | same |
| 407-599 | shared-device isolation, server register/delete/status | same |
| 601-802 | `reconcile` | `push/subscription.js` (about 475) |
| 804-1077 | `subscribe`, `unsubscribe` | same |
| 1079-1204 | logout cleanup, rotation message, SW message binding | stays in `client.js` (about 310) |
| 1206-1354 | `sendTest`, preferences, timezone | stays in `client.js` |
| 1356-1389 | `initOnBoot`, `window.LuminosityPush` | stays in `client.js` |

**Shared mutable state:** no reassigned `let` crosses these files. Move each `let` next to its only user:

| Destination | Bindings |
|---|---|
| `server.js` | `swRegisterPromise`, `cachedConfig`, `configInFlightPromise`, `legacyRootCleanupDone`, `legacyRootCleanupPromise` |
| `subscription.js` | `reconcileInFlightPromise` |
| `client.js` | `sendTestInFlightPromise`, `lastTestSentAt`, `swMessagesBound`, `timezoneSyncedFor` |

`state` (133) is mutated with `Object.assign` (164), so sharing by reference is safe. It is computed at load time from `isSupported()`, `getPermission()`, `isIosNeedsInstall()`.

**Forward reference:** `enforceSharedDeviceIsolation` (407) -> `unsubscribe` (1036).

**Public API (1365-1389), keep all 23 keys:** `initOnBoot cleanupLegacyRootServiceWorker registerServiceWorker loadPushConfig reconcile subscribe unsubscribe sendTest getPreferences savePreferences syncTimezone cleanupOnLogout getState isSupported isIosDevice isStandaloneDisplayMode isIosNeedsInstall getPermission urlBase64ToUint8Array PUSH_OWNER_USER_KEY PUSH_REGISTERED_ENDPOINT_KEY LOGOUT_PUSH_DELETE_TIMEOUT_MS TEST_COOLDOWN_MS`

**Consumers:** `core/auth.js` (`cleanupOnLogout`), `invoices/app.js` and `tracker/app.js` (`initOnBoot`), `push/tray-state.js` (mentions `getState`), `tracker/reminders.js` (`getState reconcile subscribe unsubscribe sendTest getPreferences savePreferences syncTimezone`). Event: `studio:push-state-change`.

## Split Facts: `admin.html` (1,268 lines)

| Lines | Region | Destination |
|---|---|---|
| 10-461 | `<style>` block | `luminosity/styles/admin.css` |
| 463-657 | markup | stays |
| 658-1266 | one inline `<script>` IIFE (659-1265) | `luminosity/scripts/admin/*.js` |
| 662-713 | constants, icons, `state`, `dom` | `admin/state.js` (about 150) |
| 715-809 | escape, sessionStorage, toast, alerts, `apiRequest` | same |
| 811-886 | table render, `fetchUsersList` | `admin/users.js` (about 165) |
| 888-972 | lock/unlock, modals, `handleStatusToggle` | same |
| 974-1226 | form and button wiring | `admin/app.js` (about 290) |
| 1228-1264 | `bootstrapAdminSession` | same, last |

- No `style=` attributes, no `on*=` handlers and no `url(` in the CSS, so moving these two blocks meets D-08 fully.
- No reassigned `let`s; `state` (669) and `dom` (677) are shared by reference. `fetchUsersList` and `lockConsole` call each other, and both fit in `users.js`.
- **It exposes no public globals today.** The split needs one internal namespace. Do not put `state.secret` anywhere it was not: a `window` namespace makes the admin secret readable by any script on the page, although `sessionStorage['luminosity:admin_secret']` already does.
- `dom` is built by `getElementById` at load, so scripts must stay at the end of `<body>`.
- Use root-absolute URLs: the page is served at `/admin` by rewrite.

## Every Place That Loads or Reads the Four Files

| Location | Current reference | Change needed |
|---|---|---|
| `luminosity/tracker.html:16` | `push/client.js` (head, before `requireSession` at 18) | add push helpers before it |
| `luminosity/tracker.html:209` | `core/db.js` (after Supabase CDN at 208) | add db helpers before it |
| `luminosity/invoices.html:17` | `push/client.js` (before `requireSession` at 19) | add push helpers before it |
| `luminosity/invoices.html:36` | `core/db.js` (after CDN at 35) | add db helpers before it |
| `luminosity/invoices.html:382` | `invoices/app.js` | add invoice helpers before it |
| `luminosity/index.html` | loads none of them | none; `client.test.cjs:781` asserts no `push/client.js` |
| `tests/_paths.cjs:12,23,24,29` | `ADMIN_HTML`, `DB_JS`, `PUSH_CLIENT_JS`, `INVOICES_APP_JS` | add ordered lists |
| `tests/push/client.test.cjs:11,268` | reads and runs `PUSH_CLIENT_JS` | use loader |
| `tests/push/client.test.cjs:760` | asserts source has no `indexedDB` | check all push files, or the assertion silently weakens |
| `tests/push/client.test.cjs:786-790` | exact `<script src="/luminosity/scripts/push/client.js"></script>` before `requireSession()` | keep the tag byte-identical |
| `tests/push/tray-prefs.test.cjs:11,74` | reads and runs `PUSH_CLIENT_JS` | use loader |
| `tests/push/kv-restore.test.cjs:7,10,230` | reads and runs `DB_JS` | use loader |
| `tests/push/pipeline.test.cjs:738,766-768` | `/admin` rewrite; logo path and `href="/luminosity"` in `admin.html` | none, markup stays |
| `tests/site/landing.test.cjs:22`, `client.test.cjs:795-797` | root `index.html` must not contain `db.js` etc. | none |
| `tests/site/readme.test.cjs` | backticked README paths must exist | keep README valid |
| `luminosity/sw.js` | no reference to any of the four | none |
| `vercel.json:43-44` | `/admin` -> `/admin.html` | none; no per-script headers; CSP already allows `'self'` scripts and styles |

## Pattern Assignments

### Split helper modules

**Analog:** `luminosity/scripts/tracker/state.js` (creates namespace) and `render.js` (extends it)

**Creating the namespace** (`tracker/state.js:893`): `window.TrackerApp = { ... };` at the end of the first file.

**Extending it** (`tracker/render.js:8-34`):
```javascript
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $,
    dom,
    state,
    escapeHTML,
    saveProject,
    showToast
  } = T;
```

**Exporting** (`tracker/render.js:536-554`): `T.render = { ... }; T.renderAll = renderAll; })(window);`

**Forward reference to a later file** (`tracker/io.js:31-39`), use for every forward reference listed above:
```javascript
  function renderAll() {
    if (T.renderAll) T.renderAll();
  }
```

Limits of the analog:
- Destructuring is safe only for functions and never-reassigned objects. Read and write the reassigned bindings as `N.invoice`, `N.initPromise`, and so on.
- `if (!T) return;` hides a missing script tag. Tests that execute scripts in the HTML's own order cover that.
- Keep all helper namespaces off the public API objects, so `Object.keys(window.StudioDB)` and `Object.keys(window.LuminosityPush)` do not change.

### `<script>` lists

**Analog:** `luminosity/tracker.html:986-993` - one root-absolute tag per file, entry last, no `defer`/`async`:
```html
  <script src="/luminosity/scripts/tracker/state.js"></script>
  <script src="/luminosity/scripts/tracker/render.js"></script>
  ...
  <script src="/luminosity/scripts/tracker/app.js"></script>
```
Stylesheet analog: `luminosity/tracker.html:23`, `<link rel="stylesheet" href="/luminosity/styles/tracker.css">`.

### `tests/_paths.cjs`

Plain CommonJS `path.join` constants (lines 1-30). D-12 adds arrays plus one loader. Shape (new code, not an excerpt):
```javascript
const scripts = (...names) => names.map((n) => path.join(LUMINOSITY_DIR, 'scripts', n));
// Before the split each list holds only the entry file.
const DB_SCRIPTS = scripts('core/db.js');

function runScripts(context, files) {
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), context, { filename: f });
}
```
- `admin` has no `.js` file before extraction, so its first loader must pull the inline `<script>` text from `admin.html`, then switch to the list after.
- Add one test that each HTML file's `<script src>` order matches the list, so the lists and pages cannot drift.

### `tests/core/db.test.cjs`

**Analog:** `tests/push/kv-restore.test.cjs`
- `createStorage(seed)` (12-37) and `loadStudioDb({ userId, localSeed, rpcImpl, dbTables })` (39-249): in-memory Supabase query builder with call recording.
- `document.readyState: 'loading'` with a no-op `addEventListener` prevents auto-init.
- State is wired after load (232-235):
```javascript
  sandbox.window.StudioDB.state.client = mockClient;
  sandbox.window.StudioDB.state.userId = userId;
  sandbox.window.StudioDB.state.status = 'connected';
```
- In this sandbox `window` is a separate object from the vm global. Helpers must read `window.X`, never a bare global `X`.
- The mock `channel().on()` discards callbacks, so realtime tests must capture them. Pending-delete tests need a failing `rpcImpl` or table.

### `tests/tracker`, `tests/invoices`, `tests/admin/console`

**Analog:** `tests/push/tray.test.cjs`
- `createElement(id, tagName)` (19-56): classList, attributes, `dispatch(type, evt)`.
- `createRemindersHarness` (58-213): `els` map behind `getElementById`, window listeners in a Map, `vm.createContext`, then `runInContext` in load order.
- Extra stubs the new domains need: `value`, `style`, `focus`, `appendChild`, `remove`, `querySelector(All)`, `closest`; for admin, `document.createElement` and `document.body.classList`.
- Real tracker `state.js` load: `tests/push/preferences.test.cjs:296-327` (document/localStorage/sessionStorage stubs), then use `windowObj.TrackerApp`.
- Tracker boot with a stubbed `TrackerApp`: `tests/push/deeplink.test.cjs:92-201`, including the 20 ms wait for microtasks.
- Values created inside the vm have a different prototype; strict `deepEqual` fails on them. Normalize as in `tests/push/sw.test.cjs:16-18`:
```javascript
function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}
```

**Tracker targets** (all on `window.TrackerApp`): money and date helpers (`state.js:286-384`), `getFilteredProjects` (386), `classifyProjectReminders` (767), render (`render.js:52-477`), `T.io` CSV/import/export (`io.js:138-458`), `T.clients` (`clients.js:374`), invoice handoff (`modals.js:46-103`), payment globals (`modals.js:329-707`).

### `tests/admin/users-api.test.cjs`, `tests/auth/*.test.cjs`

**Analog:** `tests/push/preferences.test.cjs` for `createMockRes()` (20-47), `makeJsonResponse(status, data)` (49-57), and a recording fetch that throws on unexpected calls (59-103). Test shape (106-117):
```javascript
    const res = createMockRes();
    await handler({ method: method, headers: {...}, body: {...} }, res);
    assert.equal(res._status, 405);
    assert.equal(res._headers['cache-control'], 'no-store');
```
**Difference:** set `process.env` values and replace `globalThis.fetch` per test, restoring both in `t.after`. Handlers read env at call time, so no module reload is needed. Tests in one file run serially by default; keep it so.

**Contracts to pin:**

| Handler | Behavior (source) |
|---|---|
| admin/users | 500 without env (466), 401 bad `x-admin-secret` (473), 405 (493), 502 on upstream throw (495). Env and secret are checked before method |
| admin/users | POST validation 400 (137-151), duplicate 409 (169, 190), GET `{ users }` (131) |
| login | 405 (48), 400 (53, 60), 500 (70), 401 (99), 502 (103, 109, 162), 403 disabled (136), 200 payload (149) |
| login | profile lookup failure still signs in (`catch` before 149) |
| logout | 405 (15); always 200 `{ success: true }`, even if upstream throws (32-36) |
| session | 405 (97), 500 (105), 401 (134, 160, 179), 403 (144, 189), 200 (147, 192), 502 (197) |

### `tests/push/sw.test.cjs` (DEBT-09)

Already covered: tripwire getters for `indexedDB` and `caches` (83-93), zero `fetch` listeners (145), source check `/\bcaches\s*\./` (148).
Gaps:
- `caches['open']`, `self.caches` aliasing and `onfetch =` are not matched. Use `/\bcaches\b/` and `/\bonfetch\b/`; `luminosity/sw.js` contains no `caches` today.
- Assert the registered event names equal exactly: `install`, `activate`, `push`, `notificationclick`, `pushsubscriptionchange` (`sw.js:145,154,160,189,262`).

### `tests/site/hygiene.test.cjs` (SECR-06)

**Analog:** `tests/push/pipeline.test.cjs:755-763`:
```javascript
  const ignoreLines = fs.readFileSync(PATHS.VERCELIGNORE, 'utf8')
    .split(/\r?\n/)
    .map(function (l) { return l.trim(); })
    .filter(Boolean);
  assert.ok(ignoreLines.includes('database'), '.vercelignore must exclude database');
```
- `.vercelignore` spells it `backups`, without a slash; accept both.
- `.gitignore` has `.env`, `.env.*`, `env variables.txt` and a final `.env*`, but no `backups/`. That last `.env*` also overrides the earlier `!.env.example`.
- For the tracked-file check use `execFileSync('git', ['ls-files', '-z'], { cwd: ROOT })`. The only current hits are the 5 `backups/` files, so this test passes only after the purge.

### `package.json`

Current (lines 8-12): `"test"` chains `npm run test:push && npm run test:site`; each domain runs `node --test "tests/<domain>/*.test.cjs"`. Add `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth` in the same form and chain them. Keep `test:push`: `readme.test.cjs` requires `npm run test:push` in the README.

## Shared Patterns

- **Safe storage:** `try/catch` wrappers per domain (`db.js:57-68`, `client.js:32-58`, `admin.html:721-731`). Move them with their domain; do not merge them, since zero behavior change is the rule.
- **HTML escaping:** separate `escapeHTML` / `escapeHtml` per domain (`tracker/state.js:275`, `invoices/app.js:208`, `admin.html:715`). Same rule.
- **File header:** `/** LUMINOSITY ... — PURPOSE */` block, then the IIFE with `'use strict'`, 2-space indent (`tracker/render.js:1-9`).
- **Tests:** `'use strict'`, `node:test`, `node:assert/strict`, paths only from `tests/_paths.cjs`, `.test.cjs` suffix.

## No Analog Found: History Rewrite

| Fact | Value |
|---|---|
| Local branches | `main` 6741d9e, `v0.1.3-alpha` e24f146, `v0.1.2-alpha` 4a5e83e, `secure-login` 50ed27e, `UI-and-Bugfixes` 6ef4134, `backend-test` d7e08ac |
| On `origin` | `main`, `V1.0`, `master`, `secure-login`, `v0.1.2-alpha`, tag `v0.1.2` |
| Not on `origin` | `v0.1.3-alpha`, `UI-and-Bugfixes`, `backend-test`: rewrite locally; pushing them would publish new branches |
| Local/remote mismatch | `v0.1.2-alpha`: local 4a5e83e is strictly ahead of origin 67f912a, so nothing on origin is lost, but a force-push also publishes those unpushed local commits |
| Remote-only | `V1.0`, `master`: need local refs to be rewritten and pushed |
| Tag | `v0.1.2` is annotated, so rewrite the tag object too |
| Other refs holding backups | `refs/stash` (`stash@{0}`, planning edits). Rewrite it, or ask the user before dropping it |
| Commits touching `backups/` | fb66145, 44a67ab, dbd9f46 |
| Tooling | Python 3.14.4 present, `git-filter-repo` not installed, `gh` not installed; one worktree |

- `git filter-branch` refuses to run with unstaged changes, and `.planning/config.json` and `.planning/state.json` are modified now. It also leaves `refs/original/*`.
- `git-filter-repo` expects a fresh clone and removes the `origin` remote. A fresh clone of GitHub lacks the three local-only branches and the stash.
- Afterwards, remote-tracking refs, reflogs and unreachable objects still hold the files until expired and garbage collected.
- Audit with `git log --all --oneline -- backups "Exported JSONs"` (expect empty), and check a fresh clone after the push.
- Commit hashes quoted in `.planning/` docs will go stale.
- Local backup sizes for the D-04 gate:

| File in `backups/` | Bytes |
|---|---|
| `studio-backup-2026-08-29.json` | 6,084 |
| `studio-backup-2026-09-23 (1).json` | 93,514 |
| `studio-backup-2026-09-23.json` | 90,828 |
| `studio-backup-2026-09-28.json` | 11,042 |
| `studio-backup-2026-12-01.json` | 18,440 |

## Metadata

**Analog search scope:** `luminosity/`, `api/`, `tests/`, `admin.html`, `vercel.json`, root config
**Method:** region boundaries come from top-level declarations and banner comments. Cross-region state comes from a name-matching script, not a parser, so re-check each binding with grep while splitting.
**Pattern extraction date:** 2026-12-30
