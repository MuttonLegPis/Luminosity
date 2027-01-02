# Phase 15: Quick Wins & UX Polish - Pattern Map

**Mapped:** 2027-01-02
**Requirements:** `AUTO-01`, `AUTO-02`, `ADMN-01`, `ADMN-02`, `UXPL-01`, `UXPL-02`
**Files analyzed:** 17 new/modified files (1 new CSS file, 16 existing source/HTML/test files)
**Analogs found:** 16 / 17 (all existing files map to themselves or direct sibling modules; `loading.css` maps to existing `admin.css`/`tracker.css`/`mobile.css` conventions)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `luminosity/scripts/tracker/modals.js` | controller/UI handler | transform + storage write | `luminosity/scripts/tracker/modals.js` (`openInInvoiceGenerator`) | exact |
| `luminosity/scripts/invoices/app.js` | controller/bootstrap | storage read + transform + async persist | `luminosity/scripts/invoices/app.js` (`init`, `readStaged`) | exact |
| `tests/tracker/handoff.test.cjs` | test | vm harness | `tests/tracker/handoff.test.cjs` | exact |
| `tests/invoices/app.test.cjs` | test | vm harness | `tests/invoices/app.test.cjs` | exact |
| `api/admin/users.js` | API handler | request-response (CRUD) | `api/admin/users.js` (`handlePatch`) | exact |
| `admin.html` | HTML page | static markup + modal | `admin.html` (`#resetPasswordModalOverlay`) | exact |
| `luminosity/scripts/admin/state.js` | state/helpers | DOM map + utility | `luminosity/scripts/admin/state.js` | exact |
| `luminosity/scripts/admin/users.js` | UI controller | request-response + DOM render | `luminosity/scripts/admin/users.js` | exact |
| `luminosity/scripts/admin/app.js` | event wiring/bootstrap | request-response + form submit | `luminosity/scripts/admin/app.js` | exact |
| `tests/admin/users-api.test.cjs` | test | direct handler mock fetch | `tests/admin/users-api.test.cjs` | exact |
| `tests/admin/console.test.cjs` | test | vm harness | `tests/admin/console.test.cjs` | exact |
| `luminosity/styles/loading.css` (new) | shared stylesheet | CSS-only presentation | `luminosity/styles/tracker.css` & `luminosity/styles/mobile.css` | role-match |
| `luminosity/index.html` | HTML page | static markup | `luminosity/index.html` | exact |
| `luminosity/tracker.html` | HTML page | static markup | `luminosity/tracker.html` | exact |
| `luminosity/invoices.html` | HTML page | static markup | `luminosity/invoices.html` | exact |
| `luminosity/scripts/portal/app.js` | UI controller | request-response (login) | `luminosity/scripts/portal/app.js` (`setVerifyingState`) | exact |
| `luminosity/scripts/invoices/export.js` | UI controller | async export | `luminosity/scripts/invoices/export.js` (not read in full; add `.is-loading` / `aria-busy` in `finally`) | role-match |

All analog paths above are git-tracked source files (`git ls-files` verified).

---

## Pattern Assignments

### Stream A — Invoice Autofill Handoff (`AUTO-01`, `AUTO-02`)

#### `luminosity/scripts/tracker/modals.js`
**Analog:** Self (`openInInvoiceGenerator`, lines 61–108).

**IIFE & namespace destructuring** (lines 9–38):
```javascript
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const { $, $$, dom, state, getProjectDates, getProjectPaidTotal, showToast } = T;
```

**Dual-store staging pattern** (lines 88–107):
```javascript
let staged = false;
try {
  const incomingLsKey = (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function')
    ? window.LuminosityAuth.getUserStorageKey('invoiceApp:incoming_project')
    : 'invoiceApp:incoming_project';
  if (incomingLsKey) {
    localStorage.setItem(incomingLsKey, JSON.stringify(payload));
    staged = true;
  }
} catch (e) {}
try {
  sessionStorage.setItem('invoiceApp:incoming_project', JSON.stringify(payload));
  staged = true;
} catch (e) {}
if (!staged) {
  showToast('Could not send the project to Invoice Studio: browser storage is unavailable or full.', 'error');
  return;
}
window.slideTransitionToInvoice();
```
- Preserve exact 13 payload keys in source order (`PAYLOAD_KEYS` in `tests/tracker/handoff.test.cjs` lines 17–20):
  `projectId, clientId, title, clientName, company, phone, email, deliverables, projectScope, date, payment, paid, stagedAt`.
- `date: p.pendingDate || start || new Date().toISOString().slice(0, 10)` (D-03).

#### `luminosity/scripts/invoices/app.js`
**Analog:** Self (`init`, lines 206–352).

**IIFE & namespace pattern** (lines 1–5):
```javascript
(function () {
  "use strict";

  const N = window.InvoiceStudio;
```
(Note: older invoice files use 6-space base indentation inside the IIFE; match surrounding lines when editing.)

**Staged payload read & corruption check** (lines 217–250):
```javascript
const readStaged = raw => {
  if (raw === null) return { corrupt: false, payload: null };
  try {
    const parsed = JSON.parse(raw);
    const ok = parsed !== null && typeof parsed === 'object' &&
      !Array.isArray(parsed) && typeof parsed.title === 'string';
    return ok ? { corrupt: false, payload: parsed } : { corrupt: true, payload: null };
  } catch (e) {
    return { corrupt: true, payload: null };
  }
};
```
- Pick newer `stagedAt` when both `localStorage` and `sessionStorage` contain valid payloads (lines 234–240).
- Clear staging **only** after `persistInvoiceDraft(incomingLsKey)` writes locally or to cloud (lines 52–63, D-06).
- **Sanitization helper (D-02):** Add a local helper inside `init()` (or right above it) rejecting `null`, `undefined`, `'null'`, `'undefined'`, `'NaN'`, and whitespace-only strings before assigning to `N.invoice.*`.
- **Client fallback matching (D-04):** After `await N.loadSavedClients()` (line 304), if `incomingProject` has no `clientId`, match exact case-insensitive `name` against `N.savedClients` using sanitized `clientName` or `title`.
- **Non-blocking warning notice (D-05):** Reuse `N.showInvoiceNotice(message, variant, sticky)` defined in `luminosity/scripts/invoices/form.js` lines 413–440:
```javascript
// form.js lines 413-427
function showInvoiceNotice(message, variant, sticky) {
  const noticeEl = document.getElementById('invoiceStatusNotice');
  if (!noticeEl) return;
  clearTimeout(invoiceNoticeTimer);
  invoiceNoticeTimer = null;
  noticeEl.textContent = String(message || '');
  if (noticeEl.classList) {
    noticeEl.classList.remove('is-error', 'is-warning');
    if (variant === 'error') noticeEl.classList.add('is-error');
    else if (variant === 'warning') noticeEl.classList.add('is-warning');
  }
  noticeEl.hidden = !message;
```
Pass `('warning')` (non-sticky, auto-dismisses after 5500ms) for incomplete handoffs; keep `('error', true)` (sticky with dismiss button) for corrupt payloads.

#### `tests/tracker/handoff.test.cjs` & `tests/invoices/app.test.cjs`
- Load pinned script order from `tests/_paths.cjs`:
  - Tracker: `runScripts(ctx, [TRACKER_STATE_JS])` then overrides, then `runScripts(ctx, [TRACKER_RENDER_JS, TRACKER_MODALS_JS])` (`tests/tracker/handoff.test.cjs` lines 115–122).
  - Invoices: `runScripts(ctx, INVOICES_SCRIPTS)` via `createInvoiceHarness(options)` (`tests/invoices/app.test.cjs` lines 257–399).
- Drive behavior through globals/events, never internal unexported functions.

---

### Stream B — Admin Password Reset Polish & Tests (`ADMN-01`, `ADMN-02`)

#### `api/admin/users.js`
**Analog:** Self (`handlePatch`, lines 167–324).
- **Already implemented:** `handlePatch` verifies cookie session first (handler lines 385–396), checks `UUID_RE.test(userId)`, validates `typeof body.password === 'string' && body.password.length >= 8` returning `PASSWORD_MIN_LEN_ERROR` (lines 189–191), checks `authLookupRes.status === 404`, and sends `PUT /auth/v1/admin/users/{userId}` with `{ password: body.password }` (lines 234–262).
- **No rebuild needed (D-07).** Confirm all response paths set `Cache-Control: no-store` and `Content-Type: application/json`.

#### `admin.html`
**Analog:** Self (`#resetPasswordForm`, lines 193–211).
- **Strict hygiene rules:** Zero inline `<script>` tags, zero `on*=` attributes, zero `style="..."` attributes, zero `<style>` tags.
- **Pattern to copy for Confirm New Password field** (lines 194–203):
```html
<div class="input-wrapper">
  <label class="input-label" for="resetNewPassword">New Password</label>
  <div class="input-field-box">
    <input type="password" id="resetNewPassword" class="portal-input portal-input--with-toggle" minlength="8" autocomplete="new-password" placeholder="Minimum 8 characters">
    <button type="button" class="toggle-pass-btn" id="toggleResetPassBtn" aria-label="Show password" title="Show password">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
    </button>
  </div>
</div>
```
Add matching `resetConfirmPassword` + `toggleResetConfirmPassBtn` inside `#resetPasswordForm`, keeping `#resetPasswordError` (`role="alert" aria-live="polite"`) below both fields.

#### `luminosity/scripts/admin/state.js`
**Analog:** Self (lines 26–61, 89–124).
- Add `resetConfirmPassword` and `toggleResetConfirmPassBtn` to `dom` map (lines 48–55).
- Reuse exported helpers:
  - `N.wirePasswordToggle(btn, input, showLabel, hideLabel)` (lines 90–101)
  - `N.showAlert(el, message, inputEl)` (lines 103–113) — sets `aria-invalid="true"`, triggers shake reflow, focuses `inputEl`
  - `N.clearAlert(el, inputs)` (lines 115–124) — pass **both** `[N.dom.resetNewPassword, N.dom.resetConfirmPassword]`
  - `N.showToast(message, type)` (lines 69–83)

#### `luminosity/scripts/admin/users.js`
**Analog:** Self (`closeAllModals`, lines 142–155).
- In `closeAllModals()`, reset `resetConfirmPassword.value = ''`, `type = 'password'`, and reset `toggleResetConfirmPassBtn` attributes/SVG back to `N.EYE_OPEN_SVG` and `'Show password'` (matching `resetNewPassword` / `toggleResetPassBtn` lines 148–154).
- Include `N.dom.resetConfirmPassword` in `N.clearAlert(N.dom.resetPasswordError, [...])`.

#### `luminosity/scripts/admin/app.js`
**Analog:** Self (lines 140–206).
- Wire confirm toggle: `N.wirePasswordToggle(N.dom.toggleResetConfirmPassBtn, N.dom.resetConfirmPassword, 'Show password', 'Hide password');` (alongside lines 140–142).
- Clear alert on `input` for **both** `resetNewPassword` and `resetConfirmPassword` (lines 161–163).
- In `resetPasswordForm` submit handler (lines 165–206):
  1. Validate `newPassword.length < 8` → `N.showAlert(..., N.PASSWORD_MIN_ERROR, N.dom.resetNewPassword)`.
  2. Validate `newPassword !== confirmPassword` → `N.showAlert(..., 'Passwords do not match. Re-enter both fields and try again.', N.dom.resetConfirmPassword)`.
  3. On recoverable API/network error, keep modal open and preserve input values so the admin can fix and retry (D-08).
  4. On `finally`, always restore `confirmResetPasswordBtn.disabled = false`, text `'Update Password'`, and remove `.is-loading`.

#### `tests/admin/users-api.test.cjs` & `tests/admin/console.test.cjs`
- `users-api.test.cjs`: reuse `makeEnvManager(t)`, `createFetchSpy()`, `stubFetch(t, spy)`, `usersEnv()`, `adminReq('PATCH', { body: ... })`, `createMockRes()`, `assertNoStore(res)`. Cover `200` reset, `401` unauth, `400` (<8 chars, non-string, malformed UUID), `404` missing user.
- `console.test.cjs`: reuse `createUnauthenticatedHarness()`, `unlock(h)`, `makeRowButton('reset-password', TEST_USER_UUID, 'maya')`, `assertCookieAuthInvariants(h)`. Drive `resetNewPassword` + `resetConfirmPassword` mismatch vs match submit flows, verify modal stays open and `fetch` is NOT called on mismatch.

---

### Stream C — Shared CSS-Only Loading States (`UXPL-01`, `UXPL-02`)

#### `luminosity/styles/loading.css` (new file)
**Analogs:** `luminosity/styles/admin.css` (tokens lines 1–28), `luminosity/styles/tracker.css` (tokens lines 1–33 & `prefers-reduced-motion` lines 581–585), `luminosity/styles/mobile.css` (`prefers-reduced-motion` lines 2218–2234).

**Color/token alignment across all 4 screens:**
| Screen | Dark/Light | Surface | Accent | Border |
|--------|------------|---------|--------|--------|
| Portal (`luminosity/index.html`) | Dark | `#1c1a17` (`--bg-surface`) | `#d9a463` (`--accent`) | `rgba(221, 215, 201, 0.12)` (`--border-subtle`) |
| Admin (`luminosity/styles/admin.css`) | Dark | `#1c1a17` (`--bg-surface`) | `#d9a463` (`--accent`) | `rgba(221, 215, 201, 0.12)` (`--border-subtle`) |
| Tracker (`luminosity/styles/tracker.css`) | Dark | `#1c1a17` (`--bg-surface`) | `#d9a463` (`--accent`) | `rgba(221, 215, 201, 0.1)` (`--border-subtle`) |
| Invoices (`luminosity/styles/invoices.css`) | Mixed (dark sidebar `#1c1a17`, light paper `#eceae3`) | `--sidebar-bg` / `--paper` | `#d9a463` (`--accent`) | `--field-border` / `--line` |

**Use CSS variable fallbacks** in `loading.css` so it renders cleanly on all 4 screens without redefining `:root`:
- `var(--accent, #d9a463)`
- `var(--bg-surface-elevated, #252220)`
- `var(--border-subtle, rgba(221, 215, 201, 0.12))`

**Required CSS primitives (D-10, D-11):**
1. **Shimmer skeletons:** `.skeleton`, `.skeleton-line`, `.skeleton-row`, `.skeleton-card` using subtle `linear-gradient` shimmer `@keyframes luminShimmer`.
2. **Slim top progress bar:** `.loading-progress-bar` (fixed top, `height: 2px`, gold accent gradient) activated by `.is-active` or `[aria-busy="true"]`.
3. **Button loading spinner:** `.btn.is-loading`, `.portal-btn.is-loading` using `::after` border spinner (preserve layout with `position: relative`, `pointer-events: none`, and transparent/shifted label only as needed without collapsing width).
4. **Reduced motion (`D-11`):** Match existing repo style (`tracker.css` line 581, `mobile.css` line 2218):
```css
@media (prefers-reduced-motion: reduce) {
  .skeleton,
  .skeleton-line,
  .skeleton-row,
  .skeleton-card,
  .loading-progress-bar.is-active,
  .btn.is-loading::after,
  .portal-btn.is-loading::after {
    animation: none;
  }
}
```
(Replace animation with static subtle opacity/border indicator inside the media block.)

#### HTML Link Placement (zero inline scripts, zero inline event handlers, zero CDN)
- `luminosity/index.html`: `<link rel="stylesheet" href="/luminosity/styles/loading.css">` inside `<head>`.
- `luminosity/tracker.html`: link immediately after `tracker.css` (line 24).
- `luminosity/invoices.html`: link after `invoices.css` / `mobile.css` (lines 33–34).
- `admin.html`: link after `admin.css` / `mobile.css` (lines 10–11).

#### JS Loading-State Hook Points (deterministic clearing in `finally`, D-12)
- `luminosity/scripts/portal/app.js` `setVerifyingState(active)` (lines 80–93): toggle `loginBtn.classList.toggle('is-loading', active)` and `loginBtn.setAttribute('aria-busy', active ? 'true' : 'false')` (already cleared on error/success/pageshow).
- `luminosity/scripts/admin/users.js` `renderLoadingRow()` (lines 12–16): replace plain text loading cell with CSS-only `.skeleton-line` rows (no inline `style="..."`!). Clear inside `fetchUsersList` `finally` / `renderUsersTable()`.
- `luminosity/scripts/admin/app.js` unlock / create / reset / delete submit handlers: toggle `.is-loading` + `aria-busy` alongside `disabled = true`, always clearing in `finally`.
- `luminosity/scripts/invoices/app.js` `setFormHydrating(hydrating)`: toggle top `.loading-progress-bar` / `aria-busy="true"` on hydration, cleared in `finally`.
- `luminosity/scripts/invoices/export.js`: toggle `.is-loading` on `#btnExportPdf` during PDF generation, cleared in `finally`.

---

## Shared Patterns

### Strict CSP & Hygiene (`tests/site/hygiene.test.cjs`, `tests/site/script-order.test.cjs`)
- Zero inline `<script>` blocks, zero `on*=` attributes, zero external script CDNs (`script-src 'self'`).
- `admin.html` additionally forbids **all** `style="..."` attributes and `<style>` tags.
- All new/edited JS files start with `'use strict';` (inside the IIFE for browser scripts, line 1 for `.test.cjs`).
- Do **not** alter pinned script load orders in `tests/_paths.cjs` unless adding a new JS file (Phase 15 adds only CSS, so `tests/_paths.cjs` stays unchanged).

### Error Handling & Accessibility
- Inline form alerts use `role="alert" aria-live="polite"`.
- Async buttons set `disabled = true` (and `.is-loading` + `aria-busy="true"`), always restored in `finally`.
- Toast notifications (`showToast`) escape text via `textContent` (no raw HTML injection).
- `escapeHTML` applied to every user/API string interpolated into `innerHTML` templates.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `luminosity/styles/loading.css` | shared CSS utility | presentation | No shared cross-screen utility stylesheet exists yet beyond `mobile.css`. Build using existing palette tokens and `prefers-reduced-motion` pattern from `tracker.css` / `mobile.css`. |

---

## File-Disjoint Ownership for Parallel Execution

Phase 15 splits cleanly into 3 disjoint work streams:

| Plan / Wave | Owns Exclusively | Notes |
|-------------|------------------|-------|
| **Stream A (Invoice Autofill)** | `luminosity/scripts/tracker/modals.js`, `luminosity/scripts/invoices/app.js`, `tests/tracker/handoff.test.cjs`, `tests/invoices/app.test.cjs` | Zero overlap with Admin or `loading.css`. |
| **Stream B (Admin Password Reset)** | `api/admin/users.js`, `admin.html`, `luminosity/scripts/admin/state.js`, `luminosity/scripts/admin/users.js`, `luminosity/scripts/admin/app.js`, `tests/admin/users-api.test.cjs`, `tests/admin/console.test.cjs` | Zero overlap with Stream A. |
| **Stream C (CSS-Only Loading States)** | `luminosity/styles/loading.css` (new), `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/invoices/export.js` | **Coordination note:** `admin.html`, `luminosity/scripts/admin/{users,app}.js`, and `luminosity/scripts/invoices/app.js` are touched by both Stream C and Stream A/B — either run Stream C in **Wave 2** after Streams A & B, or keep `loading.css` + HTML `<link>` + portal/export hooks in Wave 1 and apply the 3-line `.is-loading` hookups in Stream A/B directly. |

---

## Metadata

**Analog search scope:** `luminosity/scripts/{tracker,invoices,admin,portal}/`, `luminosity/styles/`, `api/admin/`, `tests/{tracker,invoices,admin}/`, `admin.html`, `luminosity/*.html`
**Files scanned:** 17
**Pattern extraction date:** 2027-01-02
