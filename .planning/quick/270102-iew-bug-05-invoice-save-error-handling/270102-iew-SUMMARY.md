---
phase: quick
plan: 270102-iew
status: complete
subsystem: invoices
tags: [invoices, error-handling, bug-05, local-storage, pdf-export]
key-files:
  modified:
    - luminosity/scripts/invoices/data.js
    - luminosity/scripts/invoices/form.js
    - luminosity/scripts/invoices/export.js
    - tests/invoices/app.test.cjs
commit: pending-coordinator-commit
completed: 2027-01-02
---

# Quick 270102-iew: BUG-05 Invoice Save Error Handling Summary

**3-state save outcome (`'saved' | 'savedLocally' | 'failed'`), honest warning/error notices in `form.js` and `export.js`, guarded Print/PDF save calls, and browser-agnostic PDF fallback copy.**

## Changes Made

### Task 1: 3-state save result in `data.js` and honest notices in `form.js`
- **`luminosity/scripts/invoices/data.js`**: Updated `writeInvoiceToHistory(inv, options)` to return `'failed'` on empty `cleanId`, `'saved'` on unchanged reprint early return under `options.reuseUnchanged`, and `savedOk ? 'saved' : (savedLocally ? 'savedLocally' : 'failed')` on completion.
- **`luminosity/scripts/invoices/form.js`**: Updated the `btnSaveInvoice` click handler to capture `status` from `N.saveCurrentInvoiceToHistory()` inside `try / catch / finally` (keeping `btn.disabled = false` in `finally`):
  - `'saved'`: plays `'save'` audio if available and flashes `'Saved'` (appending `' as #<newId>'` on reassignment).
  - `'savedLocally'`: skips `'save'` audio, shows an `is-warning` notice (`Cloud sync offline — invoice saved on this device only...`), and flashes `'Saved Locally'` (with optional `' as #<newId>'`).
  - `'failed'` or thrown error: skips `'save'` audio, flashes `'Not saved'`, and shows an `is-error` notice (`Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.`).

### Task 2: Guard save calls and fix PDF fallback copy in `export.js`
- **`luminosity/scripts/invoices/export.js`**:
  - Replaced `'PDF export failed in mobile browser. Opening print dialog instead.'` with `'PDF export failed in this browser. Opening the print dialog instead.'`.
  - Added `saveBeforeOutput()` inside `bindToolbar()` to wrap `N.saveCurrentInvoiceToHistory({ reuseUnchanged: true })` in `try/catch` for both `btnPrint` and `btnExportPdf`, surfacing appropriate notices for `'saved'` (reassigned id), `'savedLocally'` (`warning`), and `'failed'`/thrown (`error`) without blocking Print or PDF export.

### Task 3: Unit tests in `tests/invoices/app.test.cjs`
- Extended `'cloud-refused save flashes Saved Locally with the regenerated id'` to assert `invoiceStatusNotice` is visible, has `is-warning`, mentions `'saved on this device only'`, and includes the regenerated `#` id.
- Added `'total save failure flashes Not saved and shows error notice'`.
- Added `'saveCurrentInvoiceToHistory returns 3-state status across all outcomes'`.
- Added `'btnPrint and btnExportPdf show error notice when save throws but still run output'`.
- Added `'exportInvoiceAsPDF fallback notice does not blame mobile browser'`.

## Verification

- `npm run test:invoices` passed: **52/52 tests pass, 0 failures** (`duration_ms 216.745`).
- Verified `luminosity/scripts/invoices/export.js` contains no remaining `'mobile browser'` string and only the single guarded `saveCurrentInvoiceToHistory` call inside `saveBeforeOutput()`.
- Note: Full `npm test` and `git commit` deferred to coordinator per parallel execution instructions (`commit: pending-coordinator-commit`).

## Deviations from Plan

None - plan executed as written. (Note: `git commit` and full `npm test` were deferred to the coordinator as instructed mid-execution for parallel safety.)
