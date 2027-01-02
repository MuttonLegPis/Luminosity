---
phase: 15-quick-wins-ux-polish
reviewed: 2027-01-02T09:30:00Z
depth: deep
files_reviewed: 21
files_reviewed_list:
  - admin.html
  - luminosity/index.html
  - luminosity/invoices.html
  - luminosity/tracker.html
  - luminosity/styles/admin.css
  - luminosity/styles/loading.css
  - luminosity/scripts/admin/app.js
  - luminosity/scripts/admin/state.js
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/invoices/app.js
  - luminosity/scripts/invoices/data.js
  - luminosity/scripts/invoices/export.js
  - luminosity/scripts/invoices/form.js
  - luminosity/scripts/portal/app.js
  - luminosity/scripts/tracker/app.js
  - luminosity/scripts/tracker/modals.js
  - tests/admin/console.test.cjs
  - tests/admin/users-api.test.cjs
  - tests/invoices/app.test.cjs
  - tests/site/loading.test.cjs
  - tests/tracker/handoff.test.cjs
findings:
  critical: 0
  warning: 6
  info: 6
  total: 12
status: issues_found
---

# Phase 15: Code Review Report

**Reviewed:** 2027-01-02T09:30:00Z
**Depth:** deep
**Range:** `aae5f06..HEAD` (5 commits, 21 files, excluding `.planning/`)
**Files Reviewed:** 21
**Status:** issues_found
**Verdict:** ISSUES FOUND (0 CRITICAL, 1 HIGH, 5 MEDIUM, 6 LOW)

## Summary

Reviewed all Phase 15 production and test changes covering invoice autofill sanitization & client fallback, admin reset-password confirmation, shared CSS-only loading primitives (`loading.css`), and loading/skeleton state wiring across Portal, Tracker, Invoices, and Admin. All 129 tests in the 5 touched suites pass (`node --test`).

No critical security vulnerabilities, XSS holes, or `localStorage`/studio-default mutations were found. Strict CSP (`script-src 'self'`), admin cookie invariants, and `try/finally` button-reset guards are preserved. However, **1 HIGH** stuck-loading bug (infinite skeleton rows on network error in Admin), **5 MEDIUM** robustness/correctness/test-gap issues, and **6 LOW** maintainability/accessibility/dead-CSS items should be addressed.

## Narrative Findings (AI reviewer)

## Warnings

### WR-01 [HIGH]: Admin users table stays stuck on infinite skeleton rows after network error

**File:** `luminosity/scripts/admin/users.js:125-127`
**Issue:** `fetchUsersList()` calls `renderLoadingRow()` before `try`, replacing `#usersTableBody` with 3 `.skeleton-row` shimmer placeholders. The `!resp.ok` branch correctly calls `renderUsersTable()` to restore previous users or the empty state, but the `catch (_)` block (network error / offline / timeout) only shows a toast and returns `false`, leaving the 3 animated skeleton rows stranded forever on screen.
**Fix:**
```js
    } catch (_) {
      N.showToast('Unable to reach studio authentication service. Refresh the page or check server configuration.', 'error');
      renderUsersTable();
      return false;
    } finally {
```

### WR-02 [MEDIUM]: Redundant conditional branch in invoice client fallback matching

**File:** `luminosity/scripts/invoices/app.js:372-376`
**Issue:** When matching a saved client during handoff import, both branches execute the exact same assignment (`N.invoice.billName = sanitizeHandoffText(matchedClient.name)`), and the `if` condition (`!sanitizeHandoffText(incomingProject.clientName) && !N.invoice.billName && matchedClient.name`) is completely subsumed by the `else if` condition (`!sanitizeHandoffText(N.invoice.billName) && matchedClient.name`). Additionally, `matchedClient.company`/`phone`/`email` are tested for raw truthiness instead of sanitized non-empty strings (harmless because `sanitizeHandoffText` returns `''`, but inconsistent).
**Fix:**
```js
            if (matchedClient) {
              if (!N.invoice.clientId && matchedClient.id) N.invoice.clientId = matchedClient.id;
              const matchedName = sanitizeHandoffText(matchedClient.name);
              const matchedCompany = sanitizeHandoffText(matchedClient.company);
              const matchedPhone = sanitizeHandoffText(matchedClient.phone);
              const matchedEmail = sanitizeHandoffText(matchedClient.email);
              if (!sanitizeHandoffText(N.invoice.billName) && matchedName) N.invoice.billName = matchedName;
              if (!sanitizeHandoffText(N.invoice.billCompany) && matchedCompany) N.invoice.billCompany = matchedCompany;
              if (!sanitizeHandoffText(N.invoice.billPhone) && matchedPhone) N.invoice.billPhone = matchedPhone;
              if (!sanitizeHandoffText(N.invoice.billEmail) && matchedEmail) N.invoice.billEmail = matchedEmail;
            }
```

### WR-03 [MEDIUM]: Negative `paid` / `advance` amounts are not clamped during handoff sanitization

**File:** `luminosity/scripts/tracker/modals.js:96-97`, `luminosity/scripts/invoices/app.js:335-336`
**Issue:** `payment` is sanitized with `Number.isFinite(rawFee) && rawFee > 0 ? rawFee : 0`, but `paid` / `advance` uses only `Number.isFinite(rawPaid) ? rawPaid : 0`. A malformed or negative payment record (`paid: -500`) leaks into `N.invoice.advance`, inflating the invoice balance due (`total - (-500)`).
**Fix:** Clamp `paid` / `advance` to non-negative values in both `tracker/modals.js` and `invoices/app.js`:
```js
const rawPaid = Number(incomingProject.paid);
N.invoice.advance = Number.isFinite(rawPaid) && rawPaid > 0 ? rawPaid : 0;
```

### WR-04 [MEDIUM]: Database table "Export PDF" button never receives `.is-loading` spinner styles

**File:** `luminosity/scripts/invoices/data.js:390,409`, `luminosity/styles/loading.css:160-161`
**Issue:** `renderDatabaseView()` passes the row `<button class="db-link" data-export="...">` to `N.exportInvoiceByIdAsPDF`, which adds `.is-loading` in `export.js:24`. However, `loading.css` only styles `.btn.is-loading` and `.portal-btn.is-loading`, so `.db-link.is-loading` receives no spinner, no `cursor: progress`, and no text hiding—it only swaps text to `"Generating..."`.
**Fix:** Either add `.db-link.is-loading` handling in `luminosity/styles/loading.css` (with an inline or offset spinner so the table cell doesn't collapse) or avoid adding `.is-loading` when the button is not `.btn`/`.portal-btn`.

### WR-05 [MEDIUM]: Shared global progress bar and `aria-busy` race on overlapping async operations

**File:** `luminosity/scripts/invoices/app.js:37-53`, `luminosity/scripts/invoices/form.js:327-365`, `luminosity/scripts/invoices/export.js:20-32,145-156`, `luminosity/scripts/tracker/app.js:85-102,184-198,1053-1065,1104-1113`
**Issue:** Multiple concurrent actions unconditionally set/clear `#invoiceProgressBar.is-active`, `#trackerProgressBar.is-active`, and `document.body[aria-busy]`. If a user saves an invoice and starts PDF export (or a Tracker `focus` resync overlaps with saving a project), whichever finishes first removes `.is-active` and `aria-busy="true"` while the other operation is still in flight.
**Fix:** Track an active-request counter (e.g., `let activeCount = 0;`) inside the loading helper so the progress bar and `aria-busy` are only cleared when `activeCount === 0` (clamped at `Math.max(0, activeCount - 1)`).

### WR-06 [MEDIUM]: Test gaps for loading error/offline recovery paths

**File:** `tests/site/loading.test.cjs`, `tests/admin/console.test.cjs`, `tests/invoices/app.test.cjs`
**Issue:** `tests/site/loading.test.cjs` relies on static source substring assertions (`includes(...)`) rather than behavioral tests. As a result, there is no automated test verifying:
1. `admin/users.js` `fetchUsersList()` clears skeleton rows and restores the table/empty state on network rejection (missed `WR-01`).
2. `invoices/data.js` `renderDatabaseView()` catch branch replaces skeleton rows with the error row and updates `#dbSummary`.
3. `invoices/form.js` `btnSaveInvoice` restores button/progress-bar/`aria-busy` state when `saveCurrentInvoiceToHistory()` rejects.
4. `admin.html` `#toggleResetConfirmPassBtn` toggles `#resetConfirmPassword.type` and `aria-pressed` correctly.
**Fix:** Add behavioral VM-harness assertions for the `catch`/`finally` paths in `tests/admin/console.test.cjs` and `tests/invoices/app.test.cjs` alongside the existing static hygiene checks in `tests/site/loading.test.cjs`.

## Info

### IN-01 [LOW]: Duplicated handoff sanitization and ISO date validation helpers

**File:** `luminosity/scripts/tracker/modals.js:72-91`, `luminosity/scripts/invoices/app.js:236-256`
**Issue:** `sanitizeField`/`sanitizeISODate` in `tracker/modals.js` and `sanitizeHandoffText`/`sanitizeHandoffDate` in `invoices/app.js` duplicate the exact same ~20 lines of logic, increasing the chance they drift apart.
**Fix:** Extract a shared helper on a core script already loaded on both pages (or keep a single documented contract test asserting identical behavior).

### IN-02 [LOW]: Dead CSS selectors in `loading.css`

**File:** `luminosity/styles/loading.css:18-20,98-110`
**Issue:** `.skeleton-card` is never referenced anywhere in HTML or JS. `.loading-surface-light` and `.paper` are also unused (`tracker.html` uses `.invoice-paper`, not `.paper`; only `.sheet` is used in `invoices.html`).
**Fix:** Remove `.skeleton-card`, `.loading-surface-light`, and `.paper` until a feature actually uses them.

### IN-03 [LOW]: `exportInvoiceAsPDF` disables mouse clicks but not keyboard activation

**File:** `luminosity/scripts/invoices/export.js:22-25`
**Issue:** Setting only `btnEl.style.pointerEvents = 'none'` blocks pointer clicks but still lets keyboard users trigger Enter/Space (the `isExportingPdf` flag prevents duplicate exports, so this is only an accessibility/UX mismatch).
**Fix:** Set `btnEl.disabled = true` on entry and restore `btnEl.disabled = false` in `finally` (matching `btnSaveInvoice`).

### IN-04 [LOW]: Inconsistent null guards after `await` in `renderDatabaseView()`

**File:** `luminosity/scripts/invoices/data.js:369-400`
**Issue:** Lines 338, 356, and 360 safely guard `if (tbody)` and `if (summaryEl)`, but lines 369, 374, 379, and 400 access `tbody.innerHTML` and `document.getElementById('dbSummary').textContent` directly after `await getHistoryIndex()`.
**Fix:** Reuse `const summaryEl = document.getElementById('dbSummary');` and guard `if (!tbody) return;` / `if (summaryEl) ...`.

### IN-05 [LOW]: `authFailed` early return in `invoices/app.js` leaves progress bar active if redirect stalls

**File:** `luminosity/scripts/invoices/app.js:167-169,418-424`
**Issue:** When `verifyServerSession()` returns `valid: false`, `init()` returns early and skips `setFormHydrating(false)` in `finally`. If the login redirect is blocked or slow, the user sees an indefinite progress bar on a disabled form.
**Fix:** Clear the progress bar (`#invoiceProgressBar`) while keeping form inputs disabled if auth fails, or let the redirect handle teardown cleanly with a brief inline status message.

### IN-06 [LOW]: Missing `aria-describedby="resetPasswordError"` on reset password inputs

**File:** `admin.html:224-243`
**Issue:** `#resetNewPassword` and `#resetConfirmPassword` do not declare `aria-describedby="resetPasswordError"`. `role="alert"` announces changes dynamically, but associating the inputs explicitly helps screen readers when validation moves focus to the offending field.
**Fix:** Add `aria-describedby="resetPasswordError"` to both `#resetNewPassword` and `#resetConfirmPassword`.

---

_Reviewed: 2027-01-02T09:30:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: deep_
