---
phase: 02-sync-reliability-performance-hardening
reviewed: 2026-12-17T05:08:51Z
depth: standard
files_reviewed: 9
files_reviewed_list:
  - assets/css/tracker.css
  - assets/js/invoices.js
  - assets/js/tracker-app.js
  - assets/js/tracker-io.js
  - assets/js/tracker-modals.js
  - assets/js/tracker-render.js
  - assets/js/tracker-state.js
  - invoices.html
  - tracker.html
findings:
  critical: 0
  warning: 0
  info: 3
  total: 3
  necessity: 0
status: clean
---

# Phase 02: Code Review Report

**Reviewed:** 2026-12-17T05:08:51Z
**Depth:** standard
**Files Reviewed:** 9
**Status:** clean

## Summary

Re-verification completed after fix commits `63df519` through `c140c33` (`02-REVIEW-FIX.md`). All 7 Critical and Warning findings (`CR-01`, `CR-02`, `WR-01`–`WR-05`) have been verified fixed across `assets/js/invoices.js`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-app.js`, and `assets/js/tracker-io.js`, with `node --check` passing on all 6 JavaScript files and zero new regressions introduced.

No Critical or Warning issues remain (`status: clean`). Three non-blocking Info items (`IN-01`–`IN-03`) remain documented below for future cleanup. Necessity review (`necessity-review.md`) found zero provable necessity defects (`necessity: 0`).

### Verified Fixed (Commits `63df519`–`c140c33`)

- **CR-01 (`63df519`):** `escapeHtml()` in `assets/js/invoices.js` now preserves `0` and escapes `item.qty`, `item.price`, and all `formatCurrency(...)` results across `renderItemRows()`, `renderPreview()`, `#subtotalsBlock`, and `renderDatabaseView()`, while leaving `.textContent` summaries unescaped.
- **CR-02 (`c422bec`):** `escapeHTML()` in `assets/js/tracker-state.js` preserves `0`, `fmtDateSingle()` strictly validates `^(\d{4})-(\d{1,2})-(\d{1,2})$`, and all `fmtDateRange()`, `fmtDateSingle()`, and `amount` HTML template sinks in `assets/js/tracker-render.js` and `assets/js/tracker-modals.js` are escaped with `escapeHTML()`.
- **WR-01 (`c5a6017`):** `exportInvoiceAsPDF()`, `#btnExportPdf`, and `#btnPrint` in `assets/js/invoices.js` are guarded by `isExportingPdf` with full `try`/`finally` state cleanup.
- **WR-02 (`3c95410`):** `window.slideTransitionToTracker` is defined before `init()`, UI/tab/toolbar/logout listeners bind synchronously at the start of `init()`, and form/mutation controls remain disabled via `setFormHydrating(true)` until hydration completes.
- **WR-03 (`a64ce52`):** `renderStatusPieChart()` in `assets/js/tracker-render.js` clears `onmouseenter` and `onmouseleave` on `#statusPieLegend .status-legend-row` when `totalCount <= 0`.
- **WR-04 (`6f84a9f`):** `assets/js/tracker-modals.js` tracks/clears `dropletOpenTimer` and `dropletCloseTimer` and guards `closeDropletModal()` when `#dropletOverlay` is not open; `Escape` in `assets/js/tracker-app.js` only calls `closeDropletModal()` when open or opening.
- **WR-05 (`c140c33`):** `handleBackupFileChange()` in `assets/js/tracker-io.js` filters out non-object/array entries and uses `normalizeImportedProjects()` to clone entries, deduplicate/assign `uid()` IDs, and normalize `paymentRecords` to `[]` in both merge and replace flows.

## Narrative Findings (AI reviewer)

## Info

### IN-01: Global keyboard shortcuts ignore `<select>` focus and non-project modal overlays

**File:** `assets/js/tracker-app.js:446-465`
**Issue:** `/` (`line 446`), `?` (`line 450`), and `1`/`2`/`3` (`line 455`) only exclude `'form, input, textarea'` (omitting `select`), and the `N` shortcut (`line 462`) checks only three specific overlays instead of `!document.body.classList.contains('modal-open')`, allowing `N` to open the New Project modal while `#dataModalOverlay`, `#shortcutsModalOverlay`, `#invoiceModalOverlay`, or `#confirmModalOverlay` is open.
**Fix:** Check `!document.activeElement.closest('form, input, textarea, select')` and `!document.body.classList.contains('modal-open')` consistently across global keybindings.

### IN-02: Unused `initials()` helper and permanently hidden duplicate buttons in Invoice Studio

**File:** `invoices.html:249, 326` and `assets/js/invoices.js:228-234, 586, 1097`
**Issue:** `initials(name)` (`assets/js/invoices.js:228-234`) is never called anywhere in the codebase, and `#btnNewInvoiceMain` (`invoices.html:249`, `invoices.js:1097`) and `#btnExportBackup2` (`invoices.html:326`, `invoices.js:586`) are permanently `display:none` duplicates with bound listeners.
**Fix:** Remove the dead helper and hidden duplicate buttons if they are no longer needed.

### IN-03: Block `<div>` children nested inside `<button class="pay-progress-mini">`

**File:** `assets/js/tracker-render.js:75-84, 109, 140-152`
**Issue:** Converting `.pay-progress-mini` to `<button type="button">` left inner `<div>` elements inside `<button>`, which violates HTML5 phrasing-content rules. Line 150 also keeps a redundant `cursor:pointer;` style on an inner `<span>`, and line 109 (`renderProjectGridCard`) omits the `(paid > 0 ? 100 : 0)` fallback present in `renderProjectTableRow` (`line 63`).
**Fix:** Replace inner `<div>` elements inside `<button class="pay-progress-mini">` with `<span>` elements (keeping CSS `display: flex`/`block`) and align the `paidPct` fallback on line 109.

---

_Reviewed: 2026-12-17T05:08:51Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
