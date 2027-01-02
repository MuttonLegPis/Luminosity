# Phase 15: Quick Wins & UX Polish - Research

**Researched:** 2027-01-02
**Domain:** Invoice handoff hydration (`tracker` -> `invoices`), admin password reset (`api/admin/users.js` + `/admin`), and CSS-only loading states across 4 static HTML screens (strict CSP `script-src 'self'`)
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01 (Line-item mapping):** Keep single line item format (`title — deliverables`, falling back to `title`, `deliverables`, or `'Studio & Production Services'`) with `qty: 1` and `price: Number(payment) || 0`.
- **D-02 (Sanitization):** Strictly sanitize all handoff fields so `null`, `undefined`, `"null"`, `"undefined"`, `"NaN"`, and whitespace-only strings never appear in Invoice Studio inputs or overwrite valid studio defaults.
- **D-03 (Invoice date precedence):** Choose `pendingDate` if valid non-empty date string, else shoot `start` date, else `todayISO()`. Never leave invoice date blank.
- **D-04 (Client fallback matching):** If `clientId` is missing on the staged project payload, attempt an exact case-insensitive name match against `savedClients` (using `clientName` or `title`). If matched, populate `clientId` and any missing `company`/`phone`/`email` fields. If no match, leave `company`/`phone`/`email` blank without touching studio defaults.
- **D-05 (Incomplete handoff feedback):** When a handoff payload is valid enough to import (`object` with non-empty `title`) but missing key fields (e.g., client name or fee <= 0), still populate all available fields and show a non-blocking warning notice via the existing `showInvoiceNotice(..., 'warning')` listing the missing fields. Corrupt/unreadable payloads continue to be cleared and reported via sticky error notice.
- **D-06 (Zero regression on staging semantics):** Preserve dual `localStorage` + `sessionStorage` staging, `stagedAt` freshness selection, and clearing only after `invoice:draft` persists.
- **D-07 (Build on existing implementation):** `api/admin/users.js` already supports `PATCH` with `password` (min 8 chars, Supabase Auth Admin API) and `admin.html` / `luminosity/scripts/admin/{users,app}.js` already have the Reset Password modal. Do not rebuild from scratch.
- **D-08 (Confirm-password & inline feedback):** Add a "Confirm New Password" field (with show/hide toggle matching the existing password field) to the Reset Password modal in `admin.html` and validate that both fields match before submitting. Surface clear inline validation and success/error feedback inside the modal and toast without clearing valid input unexpectedly on recoverable errors. Never display, log, or store plaintext passwords.
- **D-09 (Unit test coverage):** Add/expand unit tests in `tests/admin/` covering authorized password reset (200), unauthorized rejection (401), invalid input (<8 chars, non-string, malformed UUID, missing user 404), and client-side mismatch validation / modal behavior.
- **D-10 (Shared CSS-only loading system):** Create a lightweight, reusable CSS-only loading utility (e.g., `luminosity/styles/loading.css` linked on all 4 screens, or shared rules with zero JS frameworks) providing:
  1. **Shimmer skeleton rows/blocks** (`.skeleton`, `.skeleton-row`, `.skeleton-line`, `.skeleton-card`) for initial hydration & table/card fetches (Tracker projects/clients, Invoice Studio history/preview, Admin users table).
  2. **Slim top progress bar** (`.loading-progress-bar` / `[aria-busy="true"]`) for async sync/save/fetch/PDF export operations.
  3. **Button loading spinner** (`.btn.is-loading` using CSS `::after` / border spinner) preserving button width/accessibility on Login, Unlock, Create/Reset/Delete User, Save, and Export PDF buttons.
- **D-11 (Reduced motion):** Honor `@media (prefers-reduced-motion: reduce)` by replacing shimmer/spin/progress animations with static subtle opacity/border indicators.
- **D-12 (Deterministic clearing):** Every loading indicator MUST clear in `finally` / error / empty / offline fallback paths so no screen or button can remain stuck loading. Respect `admin.html` hygiene (zero inline `style="..."` attributes, zero `<style>` tags) and strict `script-src 'self'` CSP across all HTML pages.

### the agent's Discretion
- Exact CSS class names, shimmer gradient colors, animation durations, and token reuse matching each screen's existing palette.
- Exact wording of inline validation messages and non-blocking autofill warning notice (keep concise and user-friendly).
- Whether to split unit tests into existing `tests/admin/*.test.cjs`, `tests/tracker/*.test.cjs`, `tests/invoices/*.test.cjs` or add focused new test files following the `<subject>.test.cjs` convention.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed strictly within Phase 15 scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTO-01 | Project Log -> Invoice Studio autofill populates project, client, line-item, payment/advance, and pending-date fields accurately | `modals.js:61-106` & `invoices/app.js:211-319` already pass 13 keys; gaps identified in `pendingDate` validation, client name-match fallback, and `"undefined"`/`"null"`/`"NaN"` sanitization |
| AUTO-02 | Graceful handling of missing optional fields (no blank overwrites of studio defaults, no `"undefined"`/`"null"` strings) and incomplete handoff feedback | `showInvoiceNotice(..., 'warning')` exists at `invoices/form.js:409-435`; existing test conflict found at `tests/invoices/app.test.cjs:1243-1253` |
| ADMN-01 | Admin can reset any provisioned user's password from `/admin` via `api/admin/users.js` (Supabase Auth Admin API) | `api/admin/users.js:173-330` `handlePatch` already works end-to-end; `admin.html:180-211` modal exists and only lacks Confirm New Password field |
| ADMN-02 | Inline validation and success/error feedback backed by unit tests | `wirePasswordToggle`, `showAlert`, `clearAlert`, `showToast` exist in `admin/state.js`; gaps identified in `tests/admin/users-api.test.cjs` (non-string password, password-only 404) and `tests/admin/console.test.cjs` (mismatch validation) |
| UXPL-01 | CSS-only skeleton loaders, progress bars, and button spinners across Portal, Tracker, Invoice Studio, and Admin (`prefers-reduced-motion`) | New `luminosity/styles/loading.css` linked on all 4 HTML screens; exact async touchpoints mapped below |
| UXPL-02 | Deterministic clearing in `finally`/error/empty/offline paths, zero inline JS, strict CSP, `npm test` green | `tests/site/script-order.test.cjs` & `tests/site/hygiene.test.cjs` invariants documented below |
</phase_requirements>

## Summary

Phase 15 builds directly on existing Luminosity infrastructure with zero new dependencies and zero build tooling. All three work streams map cleanly to disjoint file groups so plans can execute cleanly without merge conflicts:

1. **Invoice Autofill (`AUTO-01`, `AUTO-02`)**: `window.openInInvoiceGenerator` (`luminosity/scripts/tracker/modals.js:61-106`) already stages the 13-key payload to both `localStorage` and `sessionStorage`, and `invoices/app.js:211-342` hydrates it with `stagedAt` selection and corrupt-payload handling. The real gaps are: (a) no sanitization helper stripping `"null"`, `"undefined"`, `"NaN"`, and whitespace-only strings, (b) `readStaged` accepts whitespace-only `title` (`typeof parsed.title === 'string'`), (c) no ISO date validation on `incomingProject.date`, (d) no case-insensitive client name-match fallback when `clientId` is absent, and (e) no non-blocking warning notice listing missing fields (e.g., client name or fee `<= 0`). **One existing test conflict** exists at `tests/invoices/app.test.cjs:1243-1253` and must be updated alongside D-05.
2. **Admin Password Reset (`ADMN-01`, `ADMN-02`)**: Server-side `handlePatch` in `api/admin/users.js:173-330` is already complete and tested for most paths, and `admin.html:180-211` already renders the Reset Password modal. Only a **Confirm New Password** input (plus toggle button, mismatch check, and clear-on-close reset) is missing on the client, plus a handful of test cases in `tests/admin/users-api.test.cjs` and `tests/admin/console.test.cjs`.
3. **CSS-Only Loading States (`UXPL-01`, `UXPL-02`)**: Adding `luminosity/styles/loading.css` and linking it on all 4 screens (`luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`, `admin.html`) satisfies zero-JS, zero-build, and strict CSP requirements. Every async touchpoint already has a `try/finally` or clear exit path — wiring `.is-loading`, `[aria-busy="true"]`, `.loading-progress-bar`, and `.skeleton*` requires small, targeted edits.

**Primary recommendation:** Split Phase 15 into three file-disjoint plans (1: Autofill hardening + tests, 2: Admin confirm-password + tests, 3: Shared `loading.css` + 4-screen wiring).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Handoff staging (`openInInvoiceGenerator`) | Browser / Client (`tracker/modals.js`) | — | Reads in-memory project/client state and writes dual browser storage |
| Handoff sanitization, client matching & warning notice | Browser / Client (`invoices/app.js`) | Database / Storage (`StudioDB.loadClients`) | Runs during Invoice Studio hydration before persisting `invoice:draft` |
| Admin password reset validation & Auth Admin API call | API / Backend (`api/admin/users.js`) | Database / Storage (Supabase GoTrue) | Cookie-authenticated server endpoint holding `SUPABASE_SERVICE_ROLE_KEY` |
| Confirm-password mismatch validation & modal feedback | Browser / Client (`admin.html`, `admin/*`) | — | Immediate UX feedback before sending `PATCH /api/admin/users` |
| Shared CSS-only loading indicators | CDN / Static (`luminosity/styles/loading.css`) | Browser / Client (class/attribute toggles) | Pure CSS animations with `prefers-reduced-motion`; JS only toggles classes/attrs in `try/finally` |

## Standard Stack

No external packages are installed in Phase 15. Uses existing repo stack:
- Vanilla ES6+ JavaScript IIFEs under `luminosity/scripts/` (`'use strict';`, zero build step) `[VERIFIED: package.json:1-21]`
- CommonJS Node.js `>=22` Vercel serverless function at `api/admin/users.js` `[VERIFIED: package.json:5-7]`
- Vanilla CSS stylesheets under `luminosity/styles/` (`admin.css`, `tracker.css`, `invoices.css`, `mobile.css`) plus new `loading.css` `[VERIFIED: tests/_paths.cjs:17]`
- Node native test runner (`node --test`) via `npm test` `[VERIFIED: package.json:8-16]`

## Current Code Audit & Exact Gaps

### 1. Invoice Autofill (`AUTO-01`, `AUTO-02`)

#### `luminosity/scripts/tracker/modals.js:61-106` (`window.openInInvoiceGenerator`)
- **Lines 70-85:** Stages exact 13-key payload:
  `projectId`, `clientId`, `title`, `clientName`, `company`, `phone`, `email`, `deliverables`, `projectScope`, `date`, `payment`, `paid`, `stagedAt`.
  - Line 75: `clientName: (linkedClient && linkedClient.name) ? linkedClient.name : p.title`
  - Line 81: `date: p.pendingDate || start || new Date().toISOString().slice(0, 10)`
  - Line 82: `payment: Number(p.payment) || 0`
  - Line 83: `paid: paid`
- **Gaps vs D-01..D-04:**
  - String fields (`title`, `clientName`, `company`, `phone`, `email`, `deliverables`, `pendingDate`, `start`) are not sanitized for `"undefined"`, `"null"`, `"NaN"`, or whitespace-only values.
  - `date` line 81 uses raw `p.pendingDate || start || new Date().toISOString().slice(0, 10)` without validating YYYY-MM-DD (or non-empty sanitized date string).
  - Keep the exact 13-key order — `tests/tracker/handoff.test.cjs:16-19,255,289` asserts `assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS)`.

#### `luminosity/scripts/invoices/app.js:211-342` (`init` hydration)
- **Lines 225-235 (`readStaged`):**
  ```js
  const ok = parsed !== null && typeof parsed === 'object' &&
    !Array.isArray(parsed) && typeof parsed.title === 'string';
  ```
  - Gap (D-05): `typeof parsed.title === 'string'` accepts `""` and `"   "` and `"undefined"`. Should check sanitized non-empty title while keeping truly corrupt payloads cleared and reported with sticky `'error'` notice (`lines 247-255`).
- **Lines 257-279 (apply `incomingProject`):**
  - Line 258: `N.invoice.date = incomingProject.date || N.todayISO();` — no date format validation.
  - Line 260-264: assigns `clientId`, `billName`, `billCompany`, `billPhone`, `billEmail` directly without stripping `"null"` / `"undefined"` / `"NaN"` / whitespace-only strings.
  - Line 265: `N.invoice.project = incomingProject.projectScope || incomingProject.deliverables || incomingProject.title || '';` — not sanitized.
  - Line 266-276: fee (`Number(incomingProject.payment) || 0`) and line-item description (`titlePart && deliverablesPart ? ... : ...`) already match D-01, except `titlePart`/`deliverablesPart` aren't sanitized against `"null"`/`"undefined"`/`"NaN"`.
  - Line 277: `N.invoice.advance = Number(incomingProject.paid) || 0;` — safe for `NaN`/`undefined`, should stay non-negative finite number (`Number.isFinite` check recommended).
  - **Studio defaults protection (D-02):** `N.settings` is loaded at lines 205-209 and never overwritten by `incomingProject` fields, which is good — keep `N.settings` untouched.
- **Lines 299-309 (client matching after `loadSavedClients`):**
  - Currently only matches when `incomingProject && N.invoice.clientId` (`N.savedClients.find(c => c && c.id === N.invoice.clientId)`).
  - **Gap (D-04):** When `N.invoice.clientId` is missing, there is **no** exact case-insensitive name match against `N.savedClients` using sanitized `clientName` or `title`.
  - **Gap (D-04):** When matched by `clientId` OR name fallback, set `N.invoice.clientId = matchedClient.id` and populate any missing `billName` / `billCompany` / `billPhone` / `billEmail` from `matchedClient` (sanitized).
- **Lines 311-325 (notices & draft persistence):**
  - Only shows a notice if `!stagedDraftCommitted`.
  - **Gap (D-05):** Never shows a non-blocking warning notice when key fields are missing (e.g., no client name or `fee <= 0`).
  - Note: If both offline warning AND incomplete-handoff warning occur, combine or avoid overwriting one with the other (`showInvoiceNotice` clears the previous text/timer at `invoices/form.js:410-414`).
- **Existing test conflict (`tests/invoices/app.test.cjs:1243-1253`):**
  - Test `'a corrupt copy never hides a valid one: the valid payload applies and no error notice shows'` seeds `{ title: 'Valid Copy', stagedAt: 10, payment: 50 }` (no `clientName`!) and asserts at line 1251:
    `assert.equal(h.el('invoiceStatusNotice').textContent, '', 'no error notice when a valid copy exists');`
  - **Risk:** If D-05 treats missing `clientName` as incomplete when `title` is present, this test will fail unless the seed includes `clientName` or the assertion checks `!notice.classList.contains('is-error')`. Note also `tests/invoices/app.test.cjs:1255-1290` expects corrupt handoffs to remain sticky `'error'` notices.
- **Note on `clientName` fallback rule (D-05 interaction):**
  - Because `modals.js:75` sets `clientName: linkedClient?.name || p.title`, a payload from Tracker always has `clientName` set to `p.title` if no linked client exists. When `invoices/app.js` evaluates missing fields for D-05, check both `billName` (sanitized) and `fee <= 0` (and optionally missing client contact/link or deliverables if desired — keep the check clear and non-noisy).

### 2. Admin Password Reset (`ADMN-01`, `ADMN-02`)

#### What ALREADY works:
- `api/admin/users.js:173-330` (`handlePatch`):
  - Cookie session gate runs first (`lines 393-399`) -> `401` before any upstream call.
  - Validates JSON body (`400`), `userId` presence & `UUID_RE` (`400`), non-empty update (`400`), `typeof body.password !== 'string' || body.password.length < 8` (`400`).
  - Looks up auth user + profile in parallel (`lines 201-215`); returns `404` if auth user not found.
  - Calls `PUT /auth/v1/admin/users/${encodeURIComponent(userId)}` with `{ password: body.password }` (`lines 240-272`); skips `studio_profiles` PATCH when only `password` is supplied (`lines 275-276`).
  - Returns `200` with mapped user row (`lines 325-327`); never logs or stores plaintext passwords.
- `admin.html:180-211`:
  - `#resetPasswordModalOverlay`, `#resetTargetStudioId`, `#resetPasswordForm`, `#resetNewPassword`, `#toggleResetPassBtn`, `#resetPasswordError`, `#cancelResetPasswordBtn`, `#confirmResetPasswordBtn` all exist.
- `luminosity/scripts/admin/state.js:100-130`:
  - `wirePasswordToggle`, `showAlert`, `clearAlert`, `showToast` are already defined and exported on `window.LuminosityAdmin`.
- `luminosity/scripts/admin/users.js:139-160`:
  - `closeAllModals()` clears `#resetNewPassword` and resets its toggle.
  - `openResetPasswordModal(userId, studioUserId)` opens modal and focuses `#resetNewPassword`.
- `luminosity/scripts/admin/app.js:167-214`:
  - Handles submit, min-length check, `401` auto-lock, error alert without closing modal (preserves input on recoverable error), success close + toast, `finally` button restore.

#### Exact Gaps for D-08:
1. **`admin.html` (`lines 192-203`):** Add a second `.input-wrapper` inside `#resetPasswordForm` for **Confirm New Password** (`#resetConfirmPassword`, `type="password"`, `autocomplete="new-password"`, `minlength="8"`) with its own show/hide toggle button (`#toggleResetConfirmPassBtn`, matching `.toggle-pass-btn` SVG).
   - Keep **zero** inline `style=` attributes, **zero** `<style>` tags, and **zero** `on*=` attributes (`tests/site/script-order.test.cjs:144-152`).
2. **`luminosity/scripts/admin/state.js` (`dom` map, lines 49-58):** Register `resetConfirmPassword` and `toggleResetConfirmPassBtn`.
3. **`luminosity/scripts/admin/users.js` (`closeAllModals`, lines 139-151):** Clear `N.dom.resetConfirmPassword.value`, reset `type = 'password'`, reset `toggleResetConfirmPassBtn` ARIA/title/SVG, and include `N.dom.resetConfirmPassword` in `N.clearAlert(...)`. Guard with `if (N.dom.resetConfirmPassword)` if needed for minimal diff safety.
4. **`luminosity/scripts/admin/app.js` (`lines 146, 167-214`):**
   - Call `N.wirePasswordToggle(N.dom.toggleResetConfirmPassBtn, N.dom.resetConfirmPassword, 'Show confirm password', 'Hide confirm password')`.
   - On `input` of either `#resetNewPassword` or `#resetConfirmPassword`, clear `resetPasswordError` on **both** inputs.
   - On `submit`: after `newPassword.length < 8`, validate `confirmPassword !== newPassword` -> `N.showAlert(N.dom.resetPasswordError, 'Passwords do not match. Re-enter both fields and try again.', N.dom.resetConfirmPassword)` and return without calling `PATCH` or clearing inputs.
   - Include `N.dom.resetConfirmPassword` in `N.clearAlert(...)` before submitting.

#### Existing Tests vs Missing Tests (D-09):
- **Already covered in `tests/admin/users-api.test.cjs`:**
  - `401` before upstream call for all methods including `PATCH` (`lines 169-203`)
  - `PATCH` rejects bad bodies, missing `userId`, malformed UUID, no fields, short password (`'short'`), non-boolean `isActive` (`lines 542-562`)
  - `PATCH` returns `404` when auth user missing (`lines 564-578`, though using `{ isActive: true }`)
  - `PATCH` updates only password and skips profile table (`lines 651-684`)
- **Missing in `tests/admin/users-api.test.cjs`:**
  - `PATCH` rejects non-string password (e.g., `password: 12345678`, `password: null`, `password: {}`) with `400` and zero upstream calls.
  - `PATCH` returns `404` for a password-only reset when the auth user is missing.
- **Already covered in `tests/admin/console.test.cjs`:**
  - Reset password modal opens, submits `PATCH`, closes on `200`, restores button (`lines 648-675`)
  - `401` from reset locks console (`lines 752-758`)
  - `Escape` closes modal (`lines 778-794`)
- **Missing in `tests/admin/console.test.cjs`:**
  - Client-side mismatch validation: different `resetNewPassword` vs `resetConfirmPassword` shows inline error, sets `aria-invalid`, sends **zero** `PATCH` requests, keeps modal open and inputs intact.
  - Short password (`< 8`) check on reset modal.
  - Recoverable API error (e.g., `502` or `404`) keeps modal open, displays inline error, preserves valid input values, and restores button state.
  - Modal close resets both password inputs and both toggle buttons back to `type="password"` / `aria-pressed="false"`.
  - **Existing test update required:** `tests/admin/console.test.cjs:648-675` and `lines 752-758` currently only set `resetNewPassword.value` and will need `resetConfirmPassword.value = 'newpassword1'`.

### 3. Shared CSS-Only Loading States (`UXPL-01`, `UXPL-02`)

Create `luminosity/styles/loading.css` and link `<link rel="stylesheet" href="/luminosity/styles/loading.css">` on all 4 screens:
- `luminosity/index.html` (Portal — before `mobile.css`, line ~512)
- `luminosity/tracker.html` (Tracker — after `tracker.css`, line ~24)
- `luminosity/invoices.html` (Invoice Studio — before `mobile.css`, line ~34)
- `admin.html` (Admin — before `mobile.css`, line ~12)

Core CSS primitives (zero JS dependencies, pure CSS animations + `@media (prefers-reduced-motion: reduce)`):
- **Shimmer skeletons:** `.skeleton`, `.skeleton-line`, `.skeleton-row`, `.skeleton-card` (using `--bg-surface-elevated` / subtle warm amber-tinted shimmer matching `#12100e` / `#1c1a17` / `#d9a463` theme, light fallback inside Invoice Studio's sheet preview if needed).
- **Slim top progress bar:** `.loading-progress-bar` (fixed top, `height: 2px`, `z-index` above headers, hidden unless `.is-active` or parent has `[aria-busy="true"]`).
- **Button loading spinner:** `.btn.is-loading` / `.portal-btn.is-loading` (`position: relative`, CSS `::after` border spinner, `pointer-events: none`, preserves width/label).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables keyframes on `.skeleton*`, `.loading-progress-bar`, and `::after` spinners, replacing with static subtle opacity/border indicators.

#### Async/Loading Touchpoints Across All 4 Screens:

| Screen | Operation | File & Lines | Loading Indicator | Deterministic Clear Path |
|--------|-----------|--------------|-------------------|--------------------------|
| **Portal** | Login submit | `luminosity/scripts/portal/app.js:84-97, 166-179` | `#loginBtn.is-loading` + `[aria-busy="true"]` (inside existing `setVerifyingState`) | `setVerifyingState(false)` on error, success transition, and `pageshow` |
| **Tracker** | Initial hydration (`bootTracker`) | `luminosity/scripts/tracker/app.js:933-1025` | Top `.loading-progress-bar` + skeleton rows in `#tableBody` / `#gridContainer` **only when `!hasOptimisticData`** | Cleared in `try/finally` after `Promise.all([loadProjects, loadClients, ...])` and before `renderAll()` |
| **Tracker** | Focus re-sync | `luminosity/scripts/tracker/app.js:1036-1050` | Top `.loading-progress-bar` (non-blocking) | `try/finally` around `Promise.all(...)` |
| **Tracker** | Project save (`submit`) | `luminosity/scripts/tracker/app.js:87-149` | Submit button `.is-loading` + top progress bar | `try/finally` before `closeDropletModal()` |
| **Invoice Studio** | Initial hydration (`init`) | `luminosity/scripts/invoices/app.js:138-342` | Top `.loading-progress-bar` + `[aria-busy="true"]` on `#stageInvoiceView` / `#panel-invoice` (reusing existing `setFormHydrating`) | Already inside `finally` (`lines 334-341`) |
| **Invoice Studio** | Save invoice (`#btnSaveInvoice`) | `luminosity/scripts/invoices/form.js:299-330` | `#btnSaveInvoice.is-loading` + top progress bar | Already inside `finally` (`lines 327-329`) |
| **Invoice Studio** | Database/History view (`renderDatabaseView`) | `luminosity/scripts/invoices/data.js:338-385` | Skeleton rows in `#dbTableBody` while awaiting `getHistoryIndex()` | Overwritten by rows or empty state inside `try/finally` |
| **Invoice Studio** | PDF export (`exportInvoiceAsPDF`) | `luminosity/scripts/invoices/export.js:15-134` | `btnEl.is-loading` + top progress bar (`aria-busy="true"`) | Already inside `finally` (`lines 107-133`); ensure `.is-loading` removed and progress bar cleared |
| **Admin** | Boot restore (`bootstrapAdminSession`) | `luminosity/scripts/admin/app.js:275-303` | `#unlockBtn.is-loading` | Already inside `finally` (`lines 299-302`) |
| **Admin** | Unlock submit (`adminGateForm`) | `luminosity/scripts/admin/app.js:11-60` | `#unlockBtn.is-loading` + top progress bar | Already inside `finally` (`lines 56-59`) |
| **Admin** | Fetch users (`fetchUsersList`) | `luminosity/scripts/admin/users.js:11-16, 65-89` | Skeleton rows in `renderLoadingRow()` + top progress bar | Already inside `finally` (`lines 86-88`) |
| **Admin** | Create user (`createUserForm`) | `luminosity/scripts/admin/app.js:62-121` | `#createUserBtn.is-loading` | Already inside `finally` (`lines 117-120`) |
| **Admin** | Reset password (`resetPasswordForm`) | `luminosity/scripts/admin/app.js:167-214` | `#confirmResetPasswordBtn.is-loading` | Already inside `finally` (`lines 210-213`) |
| **Admin** | Delete user (`confirmDeleteUserBtn`) | `luminosity/scripts/admin/app.js:216-243` | `#confirmDeleteUserBtn.is-loading` | Already inside `finally` (`lines 239-242`) |
| **Admin** | Toggle status (`handleStatusToggle`) | `luminosity/scripts/admin/users.js:173-206` | Clicked row `btn.is-loading` | Already inside `finally` (`lines 203-205`) |

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Password visibility toggle | Custom toggle handler for Confirm New Password | `N.wirePasswordToggle(...)` (`admin/state.js:100`) | Already handles `aria-label`, `aria-pressed`, `title`, and SVG swap |
| Admin modal error/toast feedback | New banner component | `N.showAlert` / `N.clearAlert` / `N.showToast` (`admin/state.js`) | Consistent styling, shake replay, `aria-invalid` management |
| Invoice Studio non-blocking warning | New toast element | `N.showInvoiceNotice(msg, 'warning')` (`invoices/form.js:409`) | Already wired to `#invoiceStatusNotice`, print-excluded, supports auto-hide vs sticky |
| Client-side PDF export progress | Third-party progress library | CSS-only `.loading-progress-bar` + `.btn.is-loading` | Zero-dependency, strict CSP compliant, deterministic `finally` cleanup |

## Common Pitfalls

### Pitfall 1: Breaking `tests/invoices/app.test.cjs:1243-1253`
**What goes wrong:** Adding a warning notice for missing `clientName` on valid handoffs causes line 1251 (`assert.equal(h.el('invoiceStatusNotice').textContent, '')`) to fail.
**How to avoid:** Either check what triggers the warning (`missing client name` vs `missing fee <= 0`) and update the test seed/assertion explicitly in the Autofill plan.

### Pitfall 2: Breaking `PAYLOAD_KEYS` in `tests/tracker/handoff.test.cjs`
**What goes wrong:** Adding or reordering keys in `openInInvoiceGenerator` fails `assert.deepEqual(Object.keys(ls), PAYLOAD_KEYS)`.
**How to avoid:** Keep the exact 13 keys in the exact existing order (`modals.js:70-85`).

### Pitfall 3: `admin.html` strict hygiene assertions
**What goes wrong:** Adding `style="display:none"` or a `<style>` block or inline `on*=` handler fails `tests/site/script-order.test.cjs:144-152`.
**How to avoid:** Use CSS classes (`.hidden`, `.is-loading`, `.is-active`) and `luminosity/styles/loading.css` exclusively.

### Pitfall 4: `invoices/export.js` PDF capture includes loading bar
**What goes wrong:** `html2canvas` captures `.loading-progress-bar` if it overlaps `#sheet` during export.
**How to avoid:** Add `element.classList?.contains('loading-progress-bar')` to `ignoreElements` in `luminosity/scripts/invoices/export.js:72-80`.

### Pitfall 5: `console.test.cjs` reset password tests missing `resetConfirmPassword`
**What goes wrong:** Existing tests at `tests/admin/console.test.cjs:648-675` and `752-758` only populate `resetNewPassword.value`.
**How to avoid:** Update those tests to populate both `resetNewPassword` and `resetConfirmPassword` when adding mismatch validation.

### Pitfall 6: `html` asset resolution check
**What goes wrong:** Referencing a missing stylesheet fails `tests/site/script-order.test.cjs:167-171`.
**How to avoid:** Ensure `luminosity/styles/loading.css` exists before linking it, and use root-absolute `/luminosity/styles/loading.css`.

## Environment Availability

Step 2.6: SKIPPED (no external dependencies identified — pure HTML/CSS/JS changes tested with existing Node.js `>=22` `node --test` runner).

## Security Domain

`security_enforcement` is enabled in `.planning/config.json`.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Existing Supabase Auth Admin API in `api/admin/users.js` (no plaintext password storage/viewing) |
| V3 Session Management | yes | Existing `HttpOnly; SameSite=Strict` signed admin cookie verified via `verifyAdminSessionCookie` |
| V4 Access Control | yes | Cookie gate runs before any upstream fetch in `api/admin/users.js:393-399` |
| V5 Input Validation | yes | Server-side `UUID_RE`, `typeof password === 'string' && password.length >= 8`; client-side sanitization of handoff strings and confirm-password match |
| V6 Cryptography | yes | Handled by Supabase Auth hashing and existing `api/_lib/admin-session.js` HKDF/HMAC |

### Known Threat Patterns for Luminosity Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via injected handoff/displayName strings | Tampering | Escape all rendered strings (`escapeHtml` / `escapeHTML` / `textContent`) |
| CSP bypass via inline `<script>` / `style=` / CDN | Tampering | Zero inline scripts, zero `on*=`, zero CDN scripts; `admin.html` zero inline `style=` and zero `<style>` tags; enforced by `tests/site/script-order.test.cjs` |
| Secret/plaintext password exposure | Information Disclosure | Never log or persist passwords; clear modal inputs in `closeAllModals()` and keep `sessionStorage` empty for admin auth |

## Sources

### Primary (HIGH confidence)
- [api/admin/users.js](file:///D:/Codespace/Luminosity/api/admin/users.js) — `handlePatch` lines 173-330, handler gate lines 379-423
- [admin.html](file:///D:/Codespace/Luminosity/admin.html) — Reset password modal lines 180-211
- [luminosity/scripts/admin/state.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/state.js) — `dom` map, `wirePasswordToggle`, `showAlert`, `clearAlert`
- [luminosity/scripts/admin/users.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/users.js) — `renderLoadingRow`, `fetchUsersList`, `closeAllModals`, `handleStatusToggle`
- [luminosity/scripts/admin/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/app.js) — gate/create/reset/delete/bootstrap handlers
- [luminosity/scripts/tracker/modals.js](file:///D:/Codespace/Luminosity/luminosity/scripts/tracker/modals.js) — `openInInvoiceGenerator` lines 61-106
- [luminosity/scripts/tracker/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/tracker/app.js) — form submit lines 87-149, `bootTracker` lines 933-1025, focus sync lines 1036-1050
- [luminosity/scripts/invoices/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/invoices/app.js) — `init` hydration lines 138-342
- [luminosity/scripts/invoices/form.js](file:///D:/Codespace/Luminosity/luminosity/scripts/invoices/form.js) — `btnSaveInvoice` lines 299-330, `showInvoiceNotice` lines 409-435
- [luminosity/scripts/invoices/data.js](file:///D:/Codespace/Luminosity/luminosity/scripts/invoices/data.js) — `renderDatabaseView` lines 338-385
- [luminosity/scripts/invoices/export.js](file:///D:/Codespace/Luminosity/luminosity/scripts/invoices/export.js) — `exportInvoiceAsPDF` lines 15-134
- [luminosity/scripts/portal/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/portal/app.js) — `setVerifyingState` lines 84-97, `triggerCinematicLogin` lines 166-179
- [tests/admin/users-api.test.cjs](file:///D:/Codespace/Luminosity/tests/admin/users-api.test.cjs), [tests/admin/console.test.cjs](file:///D:/Codespace/Luminosity/tests/admin/console.test.cjs), [tests/tracker/handoff.test.cjs](file:///D:/Codespace/Luminosity/tests/tracker/handoff.test.cjs), [tests/invoices/app.test.cjs](file:///D:/Codespace/Luminosity/tests/invoices/app.test.cjs)
- [tests/site/script-order.test.cjs](file:///D:/Codespace/Luminosity/tests/site/script-order.test.cjs), [tests/site/hygiene.test.cjs](file:///D:/Codespace/Luminosity/tests/site/hygiene.test.cjs), [tests/_paths.cjs](file:///D:/Codespace/Luminosity/tests/_paths.cjs)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — directly read from repo `package.json`, source files, and test suites
- Architecture: HIGH — exact file paths, line numbers, and test invariants verified this session
- Pitfalls: HIGH — concrete test conflicts (`tests/invoices/app.test.cjs:1243-1253`, `tests/admin/console.test.cjs:648-675`, `tests/tracker/handoff.test.cjs:16-19`) and PDF `ignoreElements` identified from source

**Research date:** 2027-01-02
**Valid until:** 2027-02-01 (stable internal codebase)
