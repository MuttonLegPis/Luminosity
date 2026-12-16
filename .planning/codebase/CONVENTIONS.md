---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# Coding Conventions

**Analysis Date:** 2026-12-16

## Naming Patterns

**Files:**
- Use lowercase single-word or hyphenated names for HTML entry points and top-level assets: `index.html`, `tracker.html`, `invoices.html`, `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `assets/css/invoices.css`.
- Use kebab-case for configuration/schema files and backup snapshots: `supabase-schema.sql`, `vercel.json`, `backups/studio-backup-2026-12-01.json`.
- Place third-party minified bundles under `assets/js/vendor/` (`assets/js/vendor/html2pdf.bundle.min.js`).

**Functions:**
- Use `camelCase` for all functions and methods: `verifyPasscode`, `loadProjects`, `renderProjectTableRow`, `generateInvoiceId`, `formatDisplayDate`.
- Prefix boolean predicates with `is` or `has`: `isAuthenticated`, `isCloudDisabled`, `isCompletedAndPaid`, `lsAvailable`.
- Prefix DOM event/UI action helpers with `open`, `close`, `bind`, `render`, `sync`, `update`, or `toggle`: `openPaymentRecorder`, `closeDropletModal`, `bindInvoiceFields`, `renderPreview`, `syncActiveViewUI`, `updateDOMStatusIndicators`, `toggleCompletedProjects`.
- Prefix DB/storage mapping and safe wrappers with `map`, `safe`, `build`, or `ensure`: `mapDbToProject`, `mapProjectToDb`, `safeLSGet`, `buildInvoiceRow`, `ensureReady`, `ensureProjectId`.
- Attach functions called from inline HTML `onclick` attributes or shared across scripts to `window`: `window.LuminosityAuth`, `window.StudioDB`, `window.openEditProject`, `window.slideTransitionToTracker`, `window.triggerCinematicLogin`.

**Variables:**
- Use `camelCase` for mutable state and local variables: `currentView`, `editingId`, `initPromise`, `lastLocalProjectWriteAt`.
- Use `UPPER_SNAKE_CASE` for module-level constants, storage keys, lookup tables, and configuration limits: `STUDIO_PASSCODE`, `SESSION_AUTH_KEY`, `STORAGE_PROJECTS_KEY`, `SELF_ECHO_WINDOW_MS`, `DEFAULT_STUDIO_BACKUP`, `PAYMENT_METHODS`, `MONTHS`, `STATUS`, `ICONS`.
- Use `$` and `$$` as DOM query shortcuts inside `tracker.html`:
  ```javascript
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  ```

**Types & Data Shapes:**
- Use `camelCase` for JavaScript domain object properties (`startDate`, `endDate`, `paymentRecords`, `expenseItems`, `billName`, `billCompany`, `createdAt`, `updatedAt`).
- Use `snake_case` for PostgreSQL/Supabase table names (`projects`, `invoices`, `studio_kv`) and column names (`start_date`, `expense_items`, `payment_records`, `bill_name`, `saved_at`, `updated_at`), translated explicitly in `mapDbToProject`, `mapProjectToDb`, and `buildInvoiceRow` inside `assets/js/db.js`.
- Use `PascalCase` for ES6 classes when needed (`DustParticle` in `index.html`) and namespace globals (`LuminosityAuth` in `assets/js/auth.js`, `StudioDB` in `assets/js/db.js`).
- Use prefixed string IDs for generated records: `prj_` for projects (`uid()`), `py_` for payment installments (`payUid()`), and `MON + SEQ(2) + RAND(2)` for invoices (`generateInvoiceId()`).
- Use colon-delimited namespaces for `localStorage`/`studio_kv` keys (`invoiceApp:settings`, `invoiceApp:invoice-history`, `invoiceApp:seq:2026-08`, `luminosity:authenticated`).

**CSS & HTML:**
- Use `kebab-case` for CSS classes and CSS custom properties: `.cloud-status-dot`, `.pay-progress-mini`, `--bg-primary`, `--accent-glow`, `--ease-out`.
- Use `camelCase` for DOM element `id` attributes referenced by JavaScript: `passKey`, `projectsGrid`, `tableBody`, `itemsContainer`, `stageDatabaseView`, `btnExportPdf`.

## Code Style

**Formatting:**
- No automated formatter (`prettier`, `biome`, `.editorconfig`) is configured in the repository.
- Use 2-space indentation in JavaScript, CSS, and HTML (`assets/js/auth.js`, `assets/js/db.js`, `api/config.js`, `index.html`, `tracker.html`, `invoices.html`).
- Note: `assets/js/invoices.js` and `assets/css/invoices.css` retain deeper indentation on inner blocks from earlier extraction out of inline HTML; keep new code in those files aligned with surrounding blocks or at 2-space increments.
- Use single quotes (`'...'`) for plain JavaScript strings and template literals (`` `...` ``) for interpolation and HTML fragments.
- Always include semicolons at statement ends.

**Linting:**
- No linter (`eslint`, `biome`) is configured.
- Always begin script IIFEs with `'use strict';` (or `"use strict";`), as seen in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `index.html`, and `tracker.html`.
- Keep all client JavaScript compatible with direct browser execution (ES6+, no bundler, no `import`/`export` syntax in browser files). Use CommonJS (`module.exports = function handler(req, res)`) only in Vercel serverless functions (`api/config.js`).

## Import Organization

**Script Loading Order (HTML):**
1. Session guard first in `<head>`: `<script src="assets/js/auth.js"></script>` followed immediately by `window.LuminosityAuth.requireSession()` (on `tracker.html` and `invoices.html`) or `clearSession()` (on `index.html`).
2. Fonts and vendor CDN/local scripts (`html2pdf.bundle.min.js` with CDN fallback in `invoices.html`, `@supabase/supabase-js@2` CDN).
3. Persistence layer before page logic: `<script src="assets/js/db.js"></script>`.
4. Page stylesheet (`assets/css/invoices.css` or inline `<style>`).
5. Page controller script at the end of `<body>` (`assets/js/invoices.js` or inline `<script>`).

**Cross-Module Access:**
- Do not use ES module `import`/`export` in browser scripts. Guard all cross-script dependencies against missing globals:
  ```javascript
  if (window.StudioDB) {
    return await window.StudioDB.storeSet(key, valStr);
  }
  ```
- Communicate asynchronous state changes between modules via browser `CustomEvent`s on `window` (`studio:db-status`, `studio:remote-project-change`, `studio:remote-kv-change`) rather than direct callbacks.

## Error Handling

**Patterns:**
- Wrap all `localStorage` and `sessionStorage` access in `try/catch` helpers (`safeLSGet`, `safeLSSet`, `safeLSRemove` in `assets/js/db.js`; `grantSession`/`clearSession`/`isAuthenticated` in `assets/js/auth.js`) so strict browser privacy modes or `file://` sandboxes never crash the app.
- Wrap `JSON.parse` calls in `try/catch` and fall back to safe defaults (`[]`, `null`, or `{}`):
  ```javascript
  try { return JSON.parse(raw); } catch (e) { return []; }
  ```
- Implement optimistic local-first persistence in `assets/js/db.js`: write to `localStorage` first, mark dirty (`LS_PROJECTS_DIRTY_KEY`) if cloud sync fails or is offline, and return `boolean` (`true`/`false`) from `saveProjects`, `storeSet`, `deleteProject` rather than throwing.
- Support explicit `options.throwOnError` in `loadProjects(options)` when callers require strict failure propagation (`assets/js/db.js`), while defaulting to local cache fallback for seamless UX.
- Surface errors to users via UI primitives rather than unhandled exceptions:
  - Use `showToast(message, 'error')` in `tracker.html`.
  - Use `setStatus('error', message)` + `.cloud-status-dot`/`.cloud-status-text` DOM indicators in `assets/js/db.js`.
  - Use `setSettingsStatus(...)` in `assets/js/invoices.js` and inline `.input-error` validation in `index.html`.
- Fall back gracefully on export failure: `exportInvoiceAsPDF()` in `assets/js/invoices.js` catches `html2pdf` errors and invokes `printInvoiceCleanly()`.
- Always escape user-supplied strings before injecting into `innerHTML` using `escapeHTML()` (`tracker.html`) or `escapeHtml()` (`assets/js/invoices.js`):
  ```javascript
  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  ```

## Logging

**Framework:** Native `console` in `assets/js/db.js` and `assets/js/invoices.js`; UI toasts (`showToast`) in `tracker.html`.

**Patterns:**
- Use `console.warn(...)` for recoverable cloud sync, realtime subscription, `localStorage` write, or PDF export fallbacks (`assets/js/db.js`, `assets/js/invoices.js`).
- Use `console.error(...)` for unexpected Supabase initialization or write failures (`assets/js/db.js`).
- Prefix diagnostic messages with the operation/subsystem name (e.g., `'Supabase storeSet error:'`, `'Failed to initialize Supabase client:'`).
- Never use `console.log` for production debugging; no `console.log` calls exist in application code.

## Comments

**When to Comment:**
- Use uppercase banner dividers to separate logical sections in large files:
  - `// =========================================================================` in `assets/js/db.js`, `tracker.html`, and `supabase-schema.sql`.
  - `/* --------------------------------------------------------------- ... --------------------------------------------------------------- */` in `assets/js/invoices.js`.
  - `// ---- SECTION NAME ----` for subsection headers in `tracker.html`, `index.html`, and `assets/js/db.js`.
- Comment non-obvious browser/UI mechanics (e.g., `// Force reflow so repeated invalid submits replay shake` in `index.html`, `// If there are unsynced local mutations, push them before pulling cloud state` in `assets/js/db.js`).

**JSDoc/TSDoc:**
- Use JSDoc (`/** ... */`) with `@param` and `@returns` tags on shared library entry points (`assets/js/auth.js`) and file-level doc headers (`assets/js/auth.js`, `assets/js/db.js`).

## Function Design

**Size:** Keep utility helpers (`safeLSGet`, `uid`, `escapeHtml`, `fmtMoney`, `getProjectPaidTotal`) single-purpose and under ~20 lines. Isolate DOM rendering into dedicated `render*` functions (`renderTable`, `renderGrid`, `renderStats`, `renderPreview`, `renderDatabaseView`).

**Parameters:**
- Prefer short positional parameters for helpers and an optional `options` object for behavioral flags (e.g., `loadProjects(options)` checking `Boolean(options && options.throwOnError)` in `assets/js/db.js`).
- Guard against missing or null inputs early with defensive coercions (`Number(n) || 0`, `String(str || '')`, `Array.isArray(...)`).

**Return Values:**
- Return structured result objects (`{ success, message }`, `{ count, cloudSynced }`, `{ projectsCount, kvCount }`) for multi-step async workflows (`configureCredentials`, `replaceInvoiceKV`, `migrateLocalDataToCloud` in `assets/js/db.js`).
- Return booleans for simple persistence mutations (`storeSet`, `saveProjects`, `deleteProject`).

## Module Design

**Exports:**
- Wrap every browser script in an IIFE `(function (window) { 'use strict'; ... })(window);` (or `(function () { "use strict"; ... })();`) to avoid leaking private state into global scope.
- Expose a single cohesive namespace object per shared module (`window.LuminosityAuth` in `assets/js/auth.js`, `window.StudioDB` in `assets/js/db.js`).
- Export a single `module.exports = function handler(req, res)` function in `api/config.js`.

**Barrel Files:** Not applicable (no bundler or module graph; static `<script>` tags load files directly).

## SQL & Schema Conventions

- Write PostgreSQL DDL in lowercase (`create table if not exists`, `create index if not exists`, `alter table`) in `supabase-schema.sql`.
- Explicitly qualify objects with `public.` and name indexes `idx_<table>_<column>`.
- Keep migrations idempotent using `if not exists`, `drop policy if exists`, and `do $$ ... end $$;` guards.

---

*Convention analysis: 2026-12-16*
