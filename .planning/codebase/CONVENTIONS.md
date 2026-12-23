---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# Coding Conventions

**Analysis Date:** 2026-12-23

## Scope & Tooling Snapshot

- Zero-build static repository: no `package.json`, bundler, formatter config (`.prettierrc*`), linter config (`.eslintrc*`, `eslint.config.*`, `biome.json`), or TypeScript config.
- Browser code is classic ES2017+ script (IIFEs + globals), never ES modules.
- Server code in `api/` is CommonJS (`module.exports`).
- Style is maintained manually; match the file being edited and use the rules below for new code.

## Naming Patterns

**Files:**
- All web filenames are lowercase/kebab-case: `index.html`, `tracker.html`, `invoices.html`, `admin.html`, `assets/css/tracker.css`, `assets/css/invoices.css`, `assets/js/auth.js`, `assets/js/db.js`, `assets/js/audio.js`, `assets/js/invoices.js`, `assets/js/vendor/html2pdf.bundle.min.js`, `supabase-schema.sql`, `vercel.json`.
- Project tracker modules use the `tracker-<domain>.js` prefix: `tracker-state.js`, `tracker-render.js`, `tracker-modals.js`, `tracker-clients.js`, `tracker-reminders.js`, `tracker-io.js`, `tracker-app.js`.
- API routes mirror their URL path: `api/config.js`, `api/auth/login.js`, `api/auth/logout.js`, `api/auth/session.js`, `api/admin/users.js`.
- Never use camelCase or PascalCase filenames.

**Functions:**
- camelCase verb phrases for functions and public methods: `loadProjects`, `saveClient`, `renderClients`, `hydrateActiveUserChip`, `recordLocalProjectWrite`, `getScopedStorageKey`, `normalizeExpiresAtSeconds`, `classifyProjectReminders`, `persistActiveView`, `exportStudioBackup`.
- Event handlers use the `handle*` prefix: `handleProjectListClick` (`assets/js/tracker-app.js`), `handleClientFormSubmit` (`assets/js/tracker-clients.js`), `handleOrientationChange` (`assets/js/tracker-app.js`).
- Boolean predicates use `is*`/`has*`: `isAuthenticated`, `isSessionNearExpiry`, `isMissingRpcError`, `isCloudDisabled`, `hasStoredPreference`.
- Storage wrappers are named `safeLSGet` / `safeLSSet` / `safeLSRemove` (`assets/js/db.js`, `assets/js/audio.js`) and `safeSessionGet` / `safeSessionSet` / `safeSessionRemove` / `safeLocalGet` / `safeLocalSet` / `safeLocalRemove` (`assets/js/auth.js`; `admin.html` uses `safeSessionGet/Set/Remove`).
- XSS helper casing differs by file: `escapeHTML` in `assets/js/tracker-state.js`, tracker submodules, and `admin.html`; `escapeHtml` in legacy `assets/js/invoices.js`. Use `escapeHTML` for new code, and do not rename the existing legacy symbol without updating its call sites.
- CSV output sanitizer is always `csvSafeCell` (`assets/js/tracker-io.js:207`, `assets/js/invoices.js:1136`).

**Variables:**
- camelCase for locals, object properties, and state fields: `studioUserId`, `supabaseUrl`, `throwOnError`, `activeResetUser`, `paymentRecords`, `handleNextSort`.
- UPPER_SNAKE_CASE for module constants, storage keys, regexes, limits, and error strings: `STORAGE_PROJECTS_KEY`, `SESSION_STORAGE_KEY`, `MAX_TRACKED_ECHOES`, `STUDIO_ID_RE`, `CSV_FORMULA_RE`, `PASSWORD_MIN_ERROR`, `SOUND_STORAGE_KEY`.
- UPPER_SNAKE_CASE object lookup tables: `DOM_SELECTORS`, `ICONS`, `STATUS`, `FILTER_META`, `VIEW_TOGGLE_ICONS`, `PAYMENT_METHODS`.
- Mutable module singletons are named `state` (`assets/js/db.js`, `assets/js/tracker-state.js`, `admin.html`); DOM caches are `dom` (public, lazily resolved) with private `domCache` (`assets/js/tracker-state.js:136-171`).
- Entity IDs use typed prefixes: `uid()` -> `prj_<base36time><random>`, `payUid()` -> `py_...`, `clientUid()` -> `cli_...` (`assets/js/tracker-state.js:263-273`); DB fallback generators use the same `prj_`/`cli_` prefixes (`assets/js/db.js:824`, `:1272`). Preserve these prefixes when adding records.
- Local storage keys are kebab-case or colon-namespaced (`projects-data`, `clients-data`, `invoiceApp:invoice-history`, `luminosity:auth_session`, `luminosity:sound_enabled`, `audio:prefs`, `reminders:prefs`). User-scoped access always goes through `window.LuminosityAuth.getUserStorageKey()` / `getUserStoragePrefix()` or `StudioDB`'s `userKey()` producing `luminosity:u:<uid>:<baseKey>`; do not construct `luminosity:u:...` strings inline in new code.
- Database identifiers are snake_case (`studio_profiles`, `studio_user_id`, `payment_records`, `user_id`, `created_at`); convert at the repository boundary with `mapDbToProject` / `mapDbToClient` (`assets/js/db.js`). Keep camelCase in all UI/state objects.
- HTML `id` values are camelCase (`#projectForm`, `#remindersBadge`, `#adminGateView`, `#invoiceStatusNotice`, `#btnSaveInvoice`); CSS classes use kebab-case (`.status-picker-wrapper`, `.toast-container`, `.input-error`) with state classes `open`, `active`, `hidden`, `visible`, `show`, `closing`, `modal-open`, `reminders-open`, and `has-error`/`is-error`/`is-overdue`/`is-warning`; CSS custom properties use kebab-case (`--bg-primary`, `--accent-dim`, `--status-upcoming`, `--radius-md`, `--ease-liquid`); `data-*` attributes use kebab-case (`data-action`, `data-project-id`, `data-client-id`, `data-lead-days`, `data-pfilter`).

**Types:**
- Vanilla JavaScript only — no TypeScript, no JSDoc type-checking pipeline.
- Document non-obvious public APIs with JSDoc `@param`/`@returns` on the function block, as in `assets/js/auth.js:195-227`, `:387-389`, `:443`, `:474`. Use object-shape notation for async contracts, e.g. `@returns {Promise<{ok: boolean, user: object|null, error: string|null}>}`.
- Established return shapes: `LuminosityAuth.login()` -> `{ ok, user, error }`; `verifyServerSession()` -> `{ valid, user, offline? }`; tracker `saveProject`/`saveClient` -> `boolean`; `loadProjects()`/`loadClients()` -> arrays (throw only when `{ throwOnError: true }`).
- No ES classes in application code; use plain objects plus functions. The only class in the repo is `DustParticle` in the decorative inline background script in `index.html`.

## Code Style

**Formatting:**
- No formatter configuration; follow these observed conventions:
  - 2-space indentation in `assets/js/*.js`, `api/**/*.js`, `admin.html` inline script, `assets/css/tracker.css`, and all HTML.
  - Legacy exceptions to match locally: `assets/js/invoices.js` body is indented 6 spaces inside its IIFE, and `assets/css/invoices.css` blocks are indented 4–6 spaces inside `:root`/selectors. Use 2 spaces for new files.
  - Single quotes for JS strings; template literals for HTML fragments and interpolation (`${safeId}`, `style="--sq-color:${st.color};"`); double quotes only for HTML attributes inside JS strings and in legacy `"use strict";` in `assets/js/invoices.js` and inline `index.html` scripts. Use `'use strict';` in new code.
  - Semicolons are always present. Never use `var`; use `const`/`let`.
  - Every browser IIFE starts with `'use strict';` (`(function (window) { 'use strict'; ... })(window);`). `assets/js/invoices.js` uses `(function () { "use strict"; ... })();`.
  - Named helpers use hoisted `function name()` declarations; callbacks, delegated handlers, and array methods use arrow functions; async operations use `async function` (or `async () => {}` for inline handlers).
  - Optional chaining `?.` and nullish coalescing `??` are in active use (55 occurrences) and are acceptable.
  - Guard cross-file globals with `if (window.X && typeof window.X.fn === 'function')` rather than assuming they exist; this keeps modules evaluable in headless VM harnesses.
  - No trailing commas requirement; match surrounding file style.

**Linting:**
- Not detected — no lint command, config, or CI workflow.
- Static verification is manual: `node --check <file>` for syntax, regex/static scans for forbidden patterns, and `node -e` VM harnesses (see `TESTING.md`). Do not introduce ES module syntax (`import`/`export`) or files that fail `node --check` classic-script parsing.

**HTML conventions:**
- Standard shell: `<!DOCTYPE html>`, `<html lang="en">`, `<meta charset="UTF-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, descriptive `<title>`.
- Head script order on protected pages: `assets/js/auth.js` -> `assets/js/audio.js` -> inline `LuminosityAuth.requireSession()` guard -> font stylesheets -> page CSS -> pinned Supabase CDN script with SHA-384 SRI `integrity` + `crossorigin="anonymous"` -> `assets/js/db.js`. `index.html` calls `LuminosityAuth.clearSession()` in head and has no app module scripts; `admin.html` is a self-contained inline script with no auth/audio/db includes.
- No inline `onclick=`/`on*=` attributes anywhere. Use `data-action` delegation (`closest('[data-action]')`) or `addEventListener` from JS modules.
- Icon/label controls carry `aria-label`, `title`, `aria-expanded` where applicable; error containers use `.input-error` with `role="alert" aria-live="polite"`; toast regions use `#toastContainer` with `aria-live="polite"`; invoice notices use `#invoiceStatusNotice` with `role="status"`.
- All dynamically interpolated user data must pass through `escapeHTML()`/`escapeHtml()` before insertion into template-literal HTML; prefer `textContent` / `createElement` for plain text and images (`showToast`, `renderLogoImage`).

**CSS conventions:**
- `:root { ... }` custom properties at the top of each stylesheet; shared palette tokens (`--accent`, `--bg-surface`, `--status-*`, `--danger`, `--radius-*`) drive styles.
- Organize with section comments: `/* ---- HEADER ---- */` for small sections and banner comments `/* ========================================================================== ... ========================================================================== */` for major features (e.g., `assets/css/tracker.css:871`, `:1009`, `:1303`).
- Use var() tokens for colors/spacing; inline `style="..."` is reserved for one-off dynamic values (e.g., `--sq-color:${st.color};`) or legacy page-specific fragments.

**SQL conventions (`supabase-schema.sql`):**
- Lowercase SQL keywords and identifiers; always schema-qualify as `public.<name>`.
- Idempotent DDL: `create table if not exists`, `alter table ... add column if not exists`, `create index if not exists`, `drop policy if exists` before `create policy`.
- Every table enables RLS and uses per-user policies named `"Users manage own <table>"` (`for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)`); `studio_profiles` has read-only own-row policy `"Users read own profile"`; `anon, public` privileges are explicitly revoked and `authenticated` granted only required DML.
- RPCs: `create or replace function public.<snake_name>(...) returns ... language plpgsql set search_path = public as $$ ... $$;`, start by reading `v_uid := auth.uid()` and `if v_uid is null then raise exception 'Authentication required'; end if;`, scope every statement to `user_id = v_uid`, coalesce empty JSONB (`coalesce(..., '[]'::jsonb)`), revoke from `anon, public`, and grant execute to `authenticated, service_role`.

**API conventions (`api/**/*.js`):**
- CommonJS single export: `module.exports = async function handler(req, res)` (sync `module.exports = function handler(req, res)` in `api/config.js`).
- Set `res.setHeader('Cache-Control', 'no-store')` and `res.setHeader('Content-Type', 'application/json')` on auth/admin/config endpoints; respond via `return res.status(code).json({...})`.
- Method guards first: non-matching method returns `405 { error: 'Method not allowed.' }`.
- Read env vars per request with fallback: `String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()`; never hardcode credentials or fall back to literals; missing required env returns `500` config error (or `502` upstream unavailable).
- Error JSON shape is `{ error: 'Actionable sentence.' }`; logout uses `{ success: false, error: '...' }` on error and `{ success: true }` on success. Use status codes `400` bad input, `401` invalid/missing auth, `403` disabled account, `405` wrong method, `409` duplicate user, `500` server config, `502` upstream unreachable.
- Admin requests authenticate with `x-admin-secret` and compare via `sha256Digest` + `crypto.timingSafeEqual` (`api/admin/users.js:20-31`); Bearer requests parse `Authorization: Bearer ...` via `getBearerToken`.
- Existing helper functions (`readJsonBody`, `getBearerToken`) are duplicated per API file, not shared in a lib module; follow the same self-contained handler shape when adding endpoints.

## Import Organization

**Order:**
- No module imports or bundler; browser dependencies are global script tags loaded in strict dependency order:
  1. `assets/js/auth.js` -> `assets/js/audio.js` -> inline auth guard (`requireSession()`/`clearSession()`)
  2. Supabase UMD CDN script (pinned version + SHA-384 SRI) -> `assets/js/db.js`
  3. Page scripts:
     - `tracker.html:756-762`: `tracker-state.js` -> `tracker-render.js` -> `tracker-modals.js` -> `tracker-clients.js` -> `tracker-reminders.js` -> `tracker-io.js` -> `tracker-app.js`
     - `invoices.html:374`: `assets/js/invoices.js` (after local `html2pdf.bundle.min.js` with CDN fallback and `db.js`)
- Server code only imports Node built-ins: `const crypto = require('crypto');` (`api/admin/users.js:2`).
- Tracker submodules import from the shared namespace at the top, with an early return if the namespace is absent:

```javascript
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const { $, $$, dom, state, showToast } = T;
  const { closeAllModalsInternal } = T.modals;
  // module body
  T.render = { /* ... */ };
})(window);
```

**Path Aliases:**
- None. Use root-relative `assets/...` paths in HTML/CSS, relative page links (`index.html`, `tracker.html`, `invoices.html`), and absolute `/api/...` routes. Vercel clean URLs are `/`, `/tracker`, `/invoices`, `/admin` (`vercel.json`).
- Do not add ES `import`/`export` statements; adding a script means adding a `<script src="assets/js/...">` tag in the right order in the HTML entry point.

## Error Handling

**Patterns:**
- Fail-soft storage: wrap `localStorage`/`sessionStorage` access in `safeLS*`/`safeSession*`/`safeLocal*` helpers that return `null`, `false`, or no-op instead of throwing. When a catch is intentionally empty, comment why (e.g., `assets/js/auth.js:57-59`: `// Ignore storage failures in restricted contexts`).
- Guard parsing and shape: `try { JSON.parse(raw) } catch (_) { /* fallback */ }`, then validate with `Array.isArray(...)`, own-property checks, or typed normalization (`String(...).trim()`, `Number(...) || 0`).
- Local-first optimistic persistence: `StudioDB` operations return booleans or result objects (`{ count, cloudSynced, error? }`); `loadProjects(options)`/`loadClients(options)` swallow cloud errors and fall back to cache unless `options.throwOnError === true` (`assets/js/db.js:982-983`, `:1420-1423`).
- Auth failures are explicit result objects, not exceptions: `verifyServerSession()` returns `{ valid: false, user: null }` on `401`/`403` (disabled users) and `{ valid: true, user, offline: true }` when the network is unreachable (`assets/js/auth.js:474-609`); `requireSession()` redirects to `index.html`.
- UI error surfacing: `showToast(message, 'error')` (`assets/js/tracker-state.js:539`) in tracker; `showInvoiceNotice(message, 'error'|'warning')` (`assets/js/invoices.js:627`) in invoice studio; `showAlert(el, message, inputEl)` in `admin.html`; `#loginError` in `index.html`. Messages are user-facing, actionable sentences with no stack traces or secrets; invalid inputs get `aria-invalid="true"` / `.is-error` + focus.
- API handlers wrap upstream `fetch` in `try/catch` and map failures to `401`/`403`/`500`/`502` JSON errors (`api/auth/login.js:76-165`, `api/auth/session.js`, `api/admin/users.js`). Fire-and-forget operations (logout, profile enrichment, tombstone flush) swallow upstream errors and log warnings only where a console exists.
- Browser fallbacks: `assets/js/invoices.js` uses `memoryStore` when `localStorage` is unavailable (`:12-26`); PDF export catches `html2pdf` failure and falls back to print with `console.warn` (`:1335`); `StudioDB` checks `isMissingRpcError` and falls back to direct table delete/upsert when an RPC is absent (`assets/js/db.js:287-300`).
- `audio.js` never throws: unsupported `AudioContext`, suspended contexts, and storage failures are silent no-ops with `try/catch`.

## Logging

**Framework:** None — native `console` in browser code only.

**Patterns:**
- `console.warn` for recoverable fallbacks/degraded paths (offline load fallback, migration warnings, pdf fallback, missing RPC fallback): `assets/js/db.js:1049`, `:1070`, `:1486`, `:1507`; `assets/js/invoices.js:1335`.
- `console.error` for unexpected Supabase failures where an operation could not complete: `assets/js/db.js:592`, `:933`, `:975`, `:1136`, `:1573`, `:2041`. Messages prefix the operation, e.g. `'Supabase saveProject error:'`.
- Never use `console.log` in application code, and never log tokens, passwords, admin secrets, or full session objects.
- `api/**` handlers currently contain zero `console.*` calls; return a safe JSON error instead, and keep explanatory comments on intentionally swallowed catches (`api/auth/session.js:73-76`, `api/auth/logout.js:29-31`).
- User-visible status is separate from console output: `StudioDB.setStatus(status, message)` + `updateDOMStatusIndicators()` drive the cloud pill (`#headerCloudStatus`); toasts and notices carry operation feedback.

## Comments

**When to Comment:**
- Every browser JS module opens with a JSDoc block header naming the subsystem and stating responsibilities in 2–4 lines:

```javascript
/**
 * LUMINOSITY PROJECT TRACKER — CLIENT DIRECTORY CONTROLLER
 *
 * Manages Client Directory rendering, search filtering, Add/Edit Client modal
 * validation & persistence, Delete Client confirmation, and #projectClientSelect.
 */
```

- Major sections use banner dividers in JS:
  ```javascript
  // =========================================================================
  // REALTIME & SYNC HELPERS
  // =========================================================================
  ```
  and minor sections use `// ---- SECTION NAME ----` (e.g., `assets/js/tracker-app.js:63`, `:84`, `:150`; `assets/js/db.js:460`).
- CSS uses `/* ---- HEADER ---- */` and `/* ==== ... ==== */` banners (`assets/css/tracker.css`); SQL uses `-- =====` banners with numbered headings (`supabase-schema.sql:1-5`, `:268-271`).
- API files start with a single-line purpose comment, not JSDoc: `// Vercel Serverless Function: <purpose>` (`api/auth/logout.js:1`, `api/auth/session.js:1`, `api/admin/users.js:1`, `api/config.js:1`).
- Comments explain constraints/why (e.g., `// Ignore storage failures in restricted contexts`, `// Logout remains idempotent even if upstream session already expired`), not obvious code. Legacy `assets/js/invoices.js` uses ASCII banner comments (`/* ----- STORAGE LAYER ----- */`); follow local style in that file.

**JSDoc/TSDoc:**
- JSDoc `@param`/`@returns` is used for nontrivial public functions, concentrated in `assets/js/auth.js` (`:195-227`, `:329`, `:350`, `:370`, `:387-389`, `:443`, `:474`, `:554`, `:623`).
- Keep JSDoc accurate to the current object-shape return contracts; do not add `@type` annotations broadly across legacy files.

## Function Design

**Size:**
- Keep pure computation helpers small and DOM-free so they run in headless Node `vm` harnesses; examples in `assets/js/tracker-state.js` include `escapeHTML`, `fmtMoney`, `fmtDateSingle`, `parseISODateUTC`, `getProjectRemaining`, `splitVisibleAndCompleted`, `classifyProjectReminders`, `normalizeReminderPrefs`.
- Access the DOM lazily through `dom.*` getters or `if (typeof document === 'undefined')` guards (`assets/js/tracker-state.js:136-171`, `:540`) so modules can initialize in Node.
- Split tracker UI into module-sized responsibilities (render/modals/clients/reminders/io/app), each owning its DOM listeners and public methods on `T.<module>`.

**Parameters:**
- 1–3 required values are positional (`openClientModal(clientId)`, `saveProject(project, allProjectsList)`); optional flags go in an options object (`loadProjects({ throwOnError: true })`).
- Use default parameters for fallback behavior: `showToast(msg, type = 'normal')`, `svgIcon(body, size = 12)`, `restoreInvoiceDatabase(invMap, replaceExisting = false)`.
- Normalize inputs at the boundary: `String(value || '').trim()`, `.toLowerCase()` for handles, `Number(n) || 0`, and explicit array/object guards.

**Return Values:**
- Prefer explicit booleans or result objects over implicit `undefined`; async repository methods return success flags/result objects by default and only throw when `throwOnError` is requested.
- Session/auth functions return `{ valid, user }`, `{ ok, user, error }`, or booleans (`isAuthenticated`, `isSessionNearExpiry`).
- DOM event handlers return early when target/state is missing (`if (!btn) return;`).
- Use `window.requestAnimationFrame` only when `typeof window.requestAnimationFrame === 'function'`; guard optional APIs (`matchMedia`, `LuminosityAudio`, `requestAnimationFrame`) before calling for headless/older-browser safety.

## Module Design

**Exports:**
- One IIFE per browser file exporting a single namespace on `window`:
  - `window.LuminosityAuth` (`assets/js/auth.js`) — login/logout/session/refresh/cache isolation.
  - `window.StudioDB` (`assets/js/db.js`) — Supabase/cloud sync repository, realtime, storage KV.
  - `window.LuminosityAudio` (`assets/js/audio.js`) — synthesized cues and sound preference sync.
  - `window.TrackerApp` (`assets/js/tracker-state.js`) — shared state, helpers, DOM map, constants; extended by sibling modules as `T.render`, `T.modals`, `T.clients`, `T.reminders`, `T.io`.
- Export an object literal of named references at the end of the IIFE (`window.TrackerApp = { ... }`, `window.StudioDB = { ... }`, `window.LuminosityAuth = { ... }`). Keep implementation helpers private unless tested/used cross-module.
- Tracker submodules follow the early-return destructuring pattern shown above and attach only their public surface (`T.render = { ... }`, `T.clients = { ... }`, `T.reminders = { ... }`, `T.io = { ... }`, `T.modals = { ... }`).
- Cross-module UI actions needed by delegated handlers are assigned on `window` inside the owning tracker module: `window.openNewProjectModal`, `window.openEditProject`, `window.openPaymentsModal`, `window.executeDelete`, `window.executeReset`, `window.closeAllModals`, `window.slideTransitionToInvoice` (`assets/js/tracker-modals.js`), and `window.toggleCompletedProjects`, `window.toggleExpenseAccordion`, `window.toggleStatusNavbar`, `window.updateProjectStatus` (`assets/js/tracker-render.js`). `assets/js/invoices.js` similarly exposes `window.setMobileMode`, `window.updateMobileSheetScale`, `window.flushPendingDraftSave`, `window.slideTransitionToTracker` (`:1435-1605`). Always invoke these through `typeof window.fn === 'function'` guards.
- Delegated actions use kebab-case verbs in `data-action` and dataset IDs (`data-project-id`, `data-client-id`, `data-payment-id`); containers bind one listener via `e.target.closest('[data-action]')` then `switch (btn.dataset.action)` (`assets/js/tracker-app.js:499-570`, `:600-650`, `:732-800`). Add new buttons by adding the `data-action` value to the relevant switch, never inline `onclick`.
- `admin.html` is a single inline IIFE with its own `state`, `dom`, `apiRequest(method, body)` wrapper (`admin.html:790-809`), `escapeHTML`, `showToast`, `showAlert`, and `apiRequest` calls `/api/admin/users` with `x-admin-secret`; keep new admin behavior inside that file unless a shared module is deliberately introduced.
- API modules export one handler per file, with private helpers defined above the handler; there is no shared API library module (helpers are duplicated where needed).
- Barrel files: not applicable — no module bundler; script tag order in HTML is the dependency graph.

---

*Convention analysis: 2026-12-23*
