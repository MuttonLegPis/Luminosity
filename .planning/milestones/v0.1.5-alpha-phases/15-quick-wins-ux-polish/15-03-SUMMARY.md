---
phase: 15-quick-wins-ux-polish
plan: 03
subsystem: ui-loading
tags: [css, loading, skeleton, progress-bar, spinner, reduced-motion, csp, a11y]
dependency-graph:
  requires: []
  provides:
    - Shared CSS-only loading primitives (`luminosity/styles/loading.css`)
    - Deterministic loading feedback across Portal, Tracker, and Invoice Studio
  affects:
    - `admin.html` linkage in Plan 15-04
tech-stack:
  added:
    - Pure CSS loading system (`luminosity/styles/loading.css`)
  patterns:
    - Surface-aware CSS custom properties (dark default + `.loading-surface-light, .sheet, .paper`)
    - Deterministic `try/finally` loading-state cleanup with `aria-busy`
    - `prefers-reduced-motion: reduce` static fallbacks
    - `html2canvas` `ignoreElements` exclusion for `.loading-progress-bar`
key-files:
  created:
    - luminosity/styles/loading.css
    - tests/site/loading.test.cjs
  modified:
    - luminosity/index.html
    - luminosity/scripts/portal/app.js
    - luminosity/tracker.html
    - luminosity/scripts/tracker/app.js
    - luminosity/invoices.html
    - luminosity/scripts/invoices/export.js
    - luminosity/scripts/invoices/form.js
    - luminosity/scripts/invoices/data.js
decisions:
  - Kept all loading animations pure CSS with zero JS timers, zero external URLs, and zero inline handlers for strict `script-src 'self'` CSP compliance.
  - Added the 3 requested parity additions (Invoice Save spinner/bar, Invoice Database skeleton rows, Tracker project Save spinner/bar) for full `UXPL-01` / D-10 coverage.
status: complete
metrics:
  tasks: 3
  completed: 2027-01-02
---

# Phase 15 Plan 03: Shared Loading System & Deterministic Feedback Summary

Created the shared CSS-only loading system (`luminosity/styles/loading.css`) and wired deterministic `try/finally` loading states across Portal, Tracker, and Invoice Studio — including the 3 `gsd-plan-checker` parity additions — with full `prefers-reduced-motion` static fallbacks, strict CSP compliance, and `html2canvas` PDF capture exclusion.

## Accomplishments

1. **Created `luminosity/styles/loading.css`:**
   - Surface-aware custom properties on `:root` (dark defaults) and overrides on `.loading-surface-light, .sheet, .paper` (light Invoice Studio sheet surfaces).
   - Shimmer skeletons: `.skeleton`, `.skeleton-line` (`--sm`, `--md`, `--lg`), `.skeleton-row`, `.skeleton-card` (`@keyframes luminShimmer`).
   - Slim fixed top progress bar: `.loading-progress-bar` activated by `.is-active` or `body[aria-busy="true"]` (`@keyframes luminProgress`).
   - Button spinners: `.btn.is-loading`, `.portal-btn.is-loading` preserving width with `color: transparent` and centered `16px × 16px` border spinner (`@keyframes luminSpin`), using `--loading-spinner-ink` (`#12100e`) on gold primary buttons for AA contrast.
   - `@media (prefers-reduced-motion: reduce)` disables all infinite keyframes (`animation: none`) and substitutes static border/opacity indicators.
   - Zero JS, zero external URLs, zero `@import`.

2. **Linked `loading.css` and wired deterministic loading states:**
   - `luminosity/index.html`: linked `/luminosity/styles/loading.css`.
   - `luminosity/scripts/portal/app.js`: `setVerifyingState(active)` toggles `#loginBtn.is-loading` and `aria-busy` on `#loginBtn` and `#loginForm`, clearing deterministically on error, success transition, and `pageshow`.
   - `luminosity/tracker.html`: linked `/luminosity/styles/loading.css` and added `#trackerProgressBar` (`.loading-progress-bar`, `role="progressbar"`, `aria-hidden="true"`).
   - `luminosity/scripts/tracker/app.js`: added `setTrackerLoading(active)` and `renderTrackerTableSkeletons()`, wired into `bootTracker()` (skeletons only when `!hasOptimisticData`) and focus re-sync with `try/finally` cleanup.
   - `luminosity/invoices.html`: linked `/luminosity/styles/loading.css` and added `#invoiceProgressBar` (`.loading-progress-bar`, `role="progressbar"`, `aria-hidden="true"`).
   - `luminosity/scripts/invoices/export.js`: added `element.classList?.contains('loading-progress-bar')` to `html2canvas.ignoreElements`; toggled `.is-loading`, `aria-busy`, and `#invoiceProgressBar.is-active` during PDF export with cleanup in `finally`.

3. **Implemented 3 Parity Additions (`UXPL-01` / D-10):**
   - `luminosity/scripts/invoices/form.js`: `#btnSaveInvoice` toggles `.is-loading`, `aria-busy`, `#invoiceProgressBar.is-active`, and `body[aria-busy="true"]` during Save, clearing in `finally`.
   - `luminosity/scripts/invoices/data.js`: `renderDatabaseView()` renders `.skeleton-row` placeholders in `#dbTableBody` while awaiting `getHistoryIndex()`, with `try/catch` error handling clearing cleanly on success/empty/error.
   - `luminosity/scripts/tracker/app.js`: `#projectForm` submit handler disables `#modalSaveBtn`, toggles `.is-loading` + `aria-busy`, and runs `setTrackerLoading(true)` during save, clearing in `finally`.

4. **Added `tests/site/loading.test.cjs`:**
   - Verifies `loading.css` rules, no `javascript:`/`expression(`/external URLs/`@import`, and `prefers-reduced-motion: reduce` fallbacks.
   - Verifies `loading.css` linkage and strict CSP hygiene (zero inline `<script>`, zero inline `on*=` handlers) on Portal, Tracker, and Invoices.
   - Verifies `.loading-progress-bar` with `role="progressbar"` in Tracker and Invoices.
   - Verifies `ignoreElements` exclusion and deterministic loading/cleanup wiring across all 5 JS files.

## Verification

Command:
```text
node --test tests/site/loading.test.cjs tests/site/hygiene.test.cjs tests/site/script-order.test.cjs tests/tracker/state.test.cjs tests/invoices/app.test.cjs
```
Note: Invoice unit tests live in `tests/invoices/app.test.cjs` (there are no separate `export.test.cjs`, `form.test.cjs`, or `data.test.cjs` files in `tests/invoices/`).

Result: **89 passed, 0 failed** (duration: `249.78ms`).

## Deviations from Plan

- Included the 3 orchestrator-requested parity additions (`invoices/form.js`, `invoices/data.js`, and `#modalSaveBtn` in `tracker/app.js`).
- Did **not** run `git add` or `git commit` per orchestrator instructions for parallel Wave 1 execution.

## Self-Check: PASSED

- All created/modified files are within the strict ownership list.
- Zero inline scripts, zero inline event handlers, zero external script/CSS URLs introduced.
- All 89 targeted tests pass.
