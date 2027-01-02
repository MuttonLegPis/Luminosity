---
phase: quick
plan: 270102-iew
type: execute
wave: 1
depends_on: []
files_modified:
  - luminosity/scripts/invoices/data.js
  - luminosity/scripts/invoices/form.js
  - luminosity/scripts/invoices/export.js
  - tests/invoices/app.test.cjs
autonomous: true
---

<objective>
Fix BUG-05 (invoice save error handling): return a 3-state result (`'saved' | 'savedLocally' | 'failed'`) from `writeInvoiceToHistory`, handle `'failed'` and `'savedLocally'` honestly in `form.js` using `showInvoiceNotice`, guard both `saveCurrentInvoiceToHistory` calls in `export.js` with `try/catch` and fix the PDF fallback copy so it does not blame "mobile browser", and cover all paths with unit tests in `tests/invoices/app.test.cjs`.

Purpose: Prevent silent data-loss misconceptions when cloud sync and/or localStorage fail during invoice save, print, or PDF export, and ensure PDF fallback copy is accurate on all devices.
Output: Updated `data.js`, `form.js`, `export.js`, and `tests/invoices/app.test.cjs` passing `npm test`.
</objective>

<context>
@.planning/phases/12-invoicing-fixes/12-UI-REVIEW.md
@.planning/phases/11-backup-purge-test-safety-net-module-splits/11-UI-REVIEW.md
@luminosity/scripts/invoices/data.js
@luminosity/scripts/invoices/form.js
@luminosity/scripts/invoices/export.js
@tests/invoices/app.test.cjs
</context>

<tasks>

<task type="auto">
  <name>Task 1: Return 3-state save result in data.js and wire honest notices in form.js</name>
  <files>luminosity/scripts/invoices/data.js, luminosity/scripts/invoices/form.js</files>
  <action>
In `luminosity/scripts/invoices/data.js`, update `writeInvoiceToHistory(inv, options)` (lines 237–303) so every exit path returns one of `'saved' | 'savedLocally' | 'failed'` instead of a boolean:
- Empty `cleanId` guard (line 239): return `'failed'` instead of `false`.
- Unchanged reprint early return under `options.reuseUnchanged` (line 249): return `'saved'` instead of `true`.
- Final return (lines 294–302): keep computing `savedOk` and `savedLocally` and calling `await N.persistInvoiceDraft()` when `savedLocally` is true, then return `savedOk ? 'saved' : (savedLocally ? 'savedLocally' : 'failed')`.

In `luminosity/scripts/invoices/form.js`, update the `btnSaveInvoice` click handler (lines 314–338):
- Store the awaited result in `status` (e.g., `const status = await N.saveCurrentInvoiceToHistory();`) inside a `try / catch / finally` block (keep `btn.disabled = false` in `finally`).
- On `status === 'saved'`: play `'save'` via `window.LuminosityAudio.play('save')` when available, build `label = 'Saved'` (appending `' as #' + newId` when `newId && newId !== cleanId`), and call `flashButton('btnSaveInvoice', label)`.
- On `status === 'savedLocally'`: do NOT play the `'save'` success audio; route through the existing `is-warning` notice variant by calling `showInvoiceNotice('Cloud sync offline — invoice saved on this device only' + (newId && newId !== cleanId ? ' as #' + newId : '') + '.', 'warning')`, and flash `flashButton('btnSaveInvoice', 'Saved Locally' + (newId && newId !== cleanId ? ' as #' + newId : ''))`.
- On `status === 'failed'` (or in `catch` when `saveCurrentInvoiceToHistory` rejects): do NOT play audio; call `flashButton('btnSaveInvoice', 'Not saved')` and `showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error')`.
- Keep changes strictly scoped to `writeInvoiceToHistory` and the `btnSaveInvoice` click handler; do not alter `btnSaveSettings`, `saveChain`, or `showInvoiceNotice`.
  </action>
  <verify>
    <automated>npm run test:invoices</automated>
  </verify>
  <done>`writeInvoiceToHistory` returns `'saved'`, `'savedLocally'`, or `'failed'` on all paths; `btnSaveInvoice` flashes `'Not saved'` + `is-error` notice on total failure or throw, and shows an `is-warning` notice with "saved on this device only" copy on offline local-only saves.</done>
</task>

<task type="auto">
  <name>Task 2: Guard save calls and fix PDF fallback copy in export.js</name>
  <files>luminosity/scripts/invoices/export.js</files>
  <action>
In `luminosity/scripts/invoices/export.js`:
- Line 101: replace `'PDF export failed in mobile browser. Opening print dialog instead.'` with `'PDF export failed in this browser. Opening the print dialog instead.'`.
- In `bindToolbar()` (lines 267–283), wrap both `await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true })` calls (`btnPrint` at line 273 and `btnExportPdf` at line 280) in `try/catch` via a small helper function `saveBeforeOutput()` inside `export.js` so a throwing or failed save never silently blocks Print or Export PDF:
  - Record `const idBefore = N.invoice.id;` and call `const status = await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true });` inside `try`.
  - If `status === 'saved'`: if `N.invoice.id !== idBefore`, call `N.showInvoiceNotice('Saved as #' + N.invoice.id);`.
  - If `status === 'savedLocally'`: call `N.showInvoiceNotice('Cloud sync offline — invoice saved on this device only' + (N.invoice.id !== idBefore ? ' as #' + N.invoice.id : '') + '.', 'warning');`.
  - If `status === 'failed'` or the `await` throws: call `N.showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error');`.
  - After `saveBeforeOutput()` resolves, proceed to `N.printInvoiceCleanly()` (for `btnPrint`) or `await exportInvoiceAsPDF(N.invoice, e.target)` (for `btnExportPdf`).
- Keep changes minimal and strictly scoped to `export.js`.
  </action>
  <verify>
    <automated>npm run test:invoices</automated>
  </verify>
  <done>Both Print and Export PDF handlers catch save rejections and handle all 3 save statuses with appropriate notices without blocking output, and the html2pdf catch fallback copy no longer blames "mobile browser".</done>
</task>

<task type="auto">
  <name>Task 3: Add and update unit tests in tests/invoices/app.test.cjs</name>
  <files>tests/invoices/app.test.cjs</files>
  <action>
Update and extend `tests/invoices/app.test.cjs`:
1. In the existing `'cloud-refused save flashes Saved Locally with the regenerated id'` test (around line 750), add assertions that `h.el('invoiceStatusNotice').hidden` is `false`, `h.el('invoiceStatusNotice').classList.contains('is-warning')` is `true`, and its `textContent` mentions `'saved on this device only'` (and the regenerated `#` id).
2. Add tests covering:
   - Total save failure (both `h.setStoreSetInterceptor(() => false)` and `h.localStorage.setItem` throwing): `btnSaveInvoice` flashes `'Not saved'`, `invoiceStatusNotice` is visible with `is-error` class and `'Invoice could not be saved'` copy, and `saveCurrentInvoiceToHistory()` returns `'failed'`.
   - 3-state return values from `h.window.InvoiceStudio.saveCurrentInvoiceToHistory()`: `'saved'` on success and unchanged reprint (`{ reuseUnchanged: true }`), `'savedLocally'` when cloud refuses but localStorage succeeds, and `'failed'` when both fail or invoice id is empty.
   - `btnPrint` and `btnExportPdf` when `StudioDB.storeSet` throws (or `saveCurrentInvoiceToHistory` rejects): `invoiceStatusNotice` is visible with `is-error` class, `h.printCalls.length` still increments on `btnPrint`, and `html2pdf` still runs on `btnExportPdf`.
   - `exportInvoiceAsPDF` fallback copy when `html2pdf().set().from().save()` rejects: `invoiceStatusNotice.textContent` equals `'PDF export failed in this browser. Opening the print dialog instead.'` and does not contain `'mobile browser'`.
3. Run the full test suite (`npm test`) to confirm zero regressions across all suites.
  </action>
  <verify>
    <automated>npm test</automated>
  </verify>
  <done>All new and updated tests in `tests/invoices/app.test.cjs` pass, and the full `npm test` suite exits 0.</done>
</task>

</tasks>

<verification>
- `npm run test:invoices` passes with all 3-state save, notice, print/export catch, and PDF fallback tests green.
- `npm test` passes across all suites (`test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`).
- `luminosity/scripts/invoices/data.js`, `form.js`, and `export.js` contain no remaining boolean returns from `writeInvoiceToHistory`, no unguarded `saveCurrentInvoiceToHistory` calls in `export.js`, and no `'mobile browser'` string in the PDF fallback message.
</verification>

<success_criteria>
- `writeInvoiceToHistory` returns `'saved' | 'savedLocally' | 'failed'`.
- `form.js` flashes `'Not saved'` and shows an `is-error` notice on `'failed'`/throw; routes `'savedLocally'` through the `is-warning` notice with device-only copy.
- `export.js` wraps both `saveCurrentInvoiceToHistory({ reuseUnchanged: true })` calls in `try/catch` and uses `'PDF export failed in this browser. Opening the print dialog instead.'`.
- Unit tests in `tests/invoices/app.test.cjs` cover every new path and `npm test` exits 0.
</success_criteria>

<output>
Create `.planning/quick/270102-iew-bug-05-invoice-save-error-handling/270102-iew-SUMMARY.md` when done.
</output>
