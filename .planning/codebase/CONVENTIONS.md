---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# Coding Conventions

**Analysis Date:** 2026-12-30

## Naming Patterns

**Files:**
- Lowercase with hyphens for multi-word names: `tray-state.js`, `push-dispatch.js`, `test-endpoint.test.cjs`. Single words stay plain: `auth.js`, `client.js`, `state.js`, `db.js`.
- Tests use `<subject>.test.cjs` — the `.cjs` extension is mandatory for test files (`tests/push/preferences.test.cjs`). All `.js` files are CommonJS: `package.json` has no `"type"` field.
- HTML pages are single lowercase words at the app root or under `luminosity/`: `index.html`, `admin.html`, `tracker.html`, `invoices.html`.

**Functions:**
- camelCase verb phrases: `readJsonBody`, `validatePrefsPatch`, `parseStoredPrefsObject`, `deriveTrayState`, `isValidTimeZone` (`api/push/preferences.js`, `api/_lib/auth.js`, `luminosity/scripts/push/tray-state.js`).
- API handlers decompose into `handleGet` / `handlePut` style per-method functions called from one `handler` (`api/push/preferences.js:121-212`).

**Variables:**
- camelCase for locals and parameters.
- UPPER_SNAKE_CASE for module-level constants: `PREFS_KV_KEY`, `MAX_PREFS_VALUE_BYTES`, `DEFAULT_PUSH_TTL_SECONDS`, `STORAGE_KEY`, `STATE_COPY` (`api/push/preferences.js:19-21`, `api/_lib/push.js:12-21`, `luminosity/scripts/tracker/state.js:12-18`).
- localStorage keys use a namespaced colon format declared as constants: `'luminosity:push_owner_user_id'`, `'reminders:prefs'`, `'invoiceApp:reminders:prefs'` (`luminosity/scripts/push/client.js:13-14`, `luminosity/scripts/tracker/state.js:15-16`).

**Types:**
- No TypeScript, no type annotations. Structure is enforced by result-shape object literals:
  - Validators return `{ valid: true, patch: {...} }` / `{ valid: false, error: '...' }` (`validatePrefsPatch` in `api/push/preferences.js:60-99`, `validateSubscriptionInput` in `api/_lib/push.js:73-155`).
  - Auth returns `{ ok, status, error, user, supabaseConfig }` from `authenticateRequest` (`api/_lib/auth.js`).
- JSDoc is used only for file header blocks, never on individual functions.

## Code Style

**Formatting:**
- No formatter or linter is configured anywhere — no `.eslintrc*`, `.prettierrc*`, `eslint.config.*`, `biome.json`, or `.editorconfig` exists. Consistency is hand-maintained; match it exactly:
  - 2-space indentation, semicolons on every statement, single quotes for strings.
  - Template literals for interpolation: Supabase REST URLs in `api/push/preferences.js:106`, SVG icon markup in `luminosity/scripts/tracker/state.js:44-66`.
  - Named `function` expressions inside callbacks in server code (`function (entry, idx) { ... }` in `api/_lib/push.js:472`); arrow functions appear only in tests.
  - Longhand property injection when passing options: `{ fetchImpl: fetchImpl }`, `{ env: env }` (`api/push/preferences.js:195-196`).
- `'use strict';` is present in every JS file: first statement after the header comment in `api/**/*.js` (`api/push/preferences.js:10`), first line inside the IIFE in browser scripts (`luminosity/scripts/**`), first line in every test file.

**Linting:**
- Not detected. Do not introduce a linter/formatter config as a side effect of a feature phase without an explicit decision.

## Import Organization

**Order (API/server files, CommonJS):**
1. Header comment block explaining purpose, storage keys, and cross-module interactions (`api/push/preferences.js:1-9`).
2. `'use strict';`
3. `require` of `node:` builtins (`require('node:net')` in `api/_lib/push.js:4`).
4. Destructured `require` of relative shared libs: `require('../_lib/auth')`, `require('./auth')` (`api/push/preferences.js:12-17`).
5. Module constants, then functions, then `module.exports`.

**Order (browser scripts):**
- No module system. Dependencies are ordered by `<script src>` tag sequence in the HTML page — `luminosity/tracker.html` loads core (`auth.js`, `audio.js`) → push client → Supabase UMD from jsdelivr with SRI → `db.js` → `tracker/state.js` → `render.js` → `modals.js` → `clients.js` → `push/tray-state.js` → `reminders.js` → `io.js` → `app.js`. A new script must be inserted in dependency order, not alphabetically.

**Path Aliases:**
- None. Serverless functions reference each other by relative path (`../_lib/...`); the site references assets by absolute-from-root path (`/luminosity/scripts/...`, `/api/config`).
- Third-party code is vendored or CDN-loaded, never bundled: `luminosity/scripts/vendor/html2pdf.bundle.min.js` is a checked-in vendor file; Supabase comes from `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/...` with `integrity` + `crossorigin` (`luminosity/tracker.html`).

## Error Handling

**Patterns:**
- Validation never throws at trust boundaries: validators return `{ valid: false, error: '<user-safe message>' }` and the handler converts to `res.status(400).json({ error })` (`api/push/preferences.js:128-131`).
- Every API handler wraps its body in `try { ... } catch (_) { return res.status(502).json({ error: '<generic user-safe message>' }); }` — internals are never leaked (`api/push/preferences.js:202-211`).
- Upstream Supabase failures are normalized by `createSupabaseError(operation, res, parsedBody)` in `api/_lib/push.js:32-50` into an `Error` carrying `.statusCode`, `.code`, and `.isSchemaMissing`; missing-schema is detected by PostgREST codes `PGRST205`/`42P01` or a message regex (`api/_lib/push.js:21-30`).
- Fan-out delivery uses `Promise.allSettled` so one failing subscription cannot sink the batch; per-endpoint outcomes are `{ endpoint, status: 'sent'|'pruned'|'failed', statusCode, pruned }` (`sendPushToUser` in `api/_lib/push.js:386-497`).
- Client-side async work is timeout-guarded with named constants, e.g. `LOGOUT_PUSH_DELETE_TIMEOUT_MS = 3000` (`luminosity/scripts/push/client.js:15`).
- Input hardening is explicit and repeated: HTTPS-only + public-host checks on push endpoints (`api/_lib/push.js:87-137`), relative-URL sanitization with a sentinel origin (`sanitizeRelativeUrl` in `api/_lib/push.js:157-180`), body-size caps (`MAX_JSON_BODY_BYTES` in `api/_lib/auth.js:4`, `MAX_PREFS_VALUE_BYTES` in `api/push/preferences.js:21`).

## Logging

**Framework:** none — plain `console.*` only (server-side; browser code stays silent).

**Patterns:**
- `console.error('Supabase ' + operation + ' error:', status, code, message)` for upstream failures (`api/_lib/push.js:39`).
- `console.warn` for skipped/stale endpoints without secrets: `'Web Push skipped invalid subscription endpoint from database.'`, `'Web Push stale endpoint prune failed:'` (`api/_lib/push.js:394,444`).
- Never log env values, VAPID keys, tokens, endpoint URLs with keys, or user data.

## Comments

**When to Comment:**
- Every file opens with a header: API files use `//` line comments covering purpose, storage key, and interactions with other modules (`api/push/preferences.js:1-9` — explains why `push:prefs` is deliberately isolated from tracker's `reminders:prefs`); browser scripts use a `/** ... */` block with an ALL-CAPS title, e.g. `LUMINOSITY STUDIO SUITE — PUSH TRAY STATE MAPPER` (`luminosity/scripts/push/tray-state.js:1-6`, `luminosity/scripts/push/client.js:1-8`).
- Inline comments only for non-obvious "why" decisions: corrupted-JSON recovery (`api/push/preferences.js:46`), forward-compat field preservation (`api/push/preferences.js:137`).

**JSDoc/TSDoc:**
- Not used on functions or parameters. File-header blocks only.

## Function Design

**Size:** small, single-purpose functions; a route handler delegates per-method work to `handleGet`/`handlePut` and keeps auth + error envelope in `handler` (`api/push/preferences.js:121-212`).

**Parameters:** options-object pattern with defaults normalization — `const opts = options || {};` then read named fields (`api/_lib/push.js:277,306,326-328`). Dependency-injectable params (`fetchImpl`, `env`, `supabaseConfig`, `webPushClient`) are threaded explicitly rather than reached from globals.

**Return Values:**
- Validation/auth: result-shape objects (`{ valid, ... }`, `{ ok, ... }`) — callers branch on the flag, not on exceptions.
- Pure helpers: plain values (`deriveTrayState` returns `{ toggleOn, toggleDisabled, message, actionHint }`, `luminosity/scripts/push/tray-state.js`).
- Handlers: always `res.status(n).json(...)`; the async handler itself resolves to that response.

## Module Design

**Exports:**
- API route files (`api/**/*.js`, excluding `_lib/`): export exactly one handler — `module.exports = async function handler(req, res)` — and attach test-facing constants as properties on it: `handler.PREFS_KV_KEY = PREFS_KV_KEY` (`api/push/preferences.js:214`). Tests read these instead of hardcoding keys.
- Shared libs (`api/_lib/*.js`): explicit named-object export listing every constant and function (`module.exports = { ... }` at `api/_lib/push.js:500-516`). The `_` prefix marks a directory as non-routable by Vercel.
- Browser scripts: one IIFE attaching one window singleton per namespace — `window.TrackerApp` (`luminosity/scripts/tracker/state.js`), `window.LuminosityPush` (`luminosity/scripts/push/client.js`), `window.LuminosityPushTrayState` (`luminosity/scripts/push/tray-state.js`).
- Dual-environment modules (browser + Node test) guard both ends: `root.LuminosityPushTrayState = api;` plus `if (typeof module !== 'undefined' && module.exports) { module.exports = api; }`, invoked as `})(typeof window !== 'undefined' ? window : null);` (`luminosity/scripts/push/tray-state.js`, end of file). Follow this exact shape when a browser script needs unit testing.
- Cross-script events use the `studio:` / `luminosity:` custom-event namespace: `studio:push-state-change`, `luminosity:push-subscription-changed` (`luminosity/scripts/push/client.js:18-19`).

**Barrel Files:** none. There is no index/re-export layer; HTML `<script>` order and direct `require` paths are the dependency graph.

---

*Convention analysis: 2026-12-30*
