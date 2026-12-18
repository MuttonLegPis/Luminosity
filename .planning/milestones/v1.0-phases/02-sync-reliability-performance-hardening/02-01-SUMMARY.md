---
phase: 02-sync-reliability-performance-hardening
plan: 01
subsystem: ui
tags: [xss, csv-injection, event-delegation, accessibility, tracker, vanilla-js]

# Dependency graph
requires:
  - phase: 01-multi-user-auth-data-isolation-security-foundation
    provides: Per-user localStorage cache namespacing (LuminosityAuth.getUserStorageKey), StudioDB RLS scoping, and SRI/CSP headers
provides:
  - Inline-onclick-free Tracker HTML shell and renderers with escapeHTML-escaped data-* event delegation (SEC-02)
  - Semantic <button type="button"> triggers, :focus-visible focus rings, aria-expanded accordion toggling, 44px .modal-close hit targets, and icon-only aria-labels
  - Safe getElementById / dataset lookups in toggleStatusNavbar() and togglePayProjectDetails() immune to special-character IDs
  - Spreadsheet formula-safe csvSafeCell() neutralizing =/+/-/@/\t/\r in Tracker CSV exports while preserving finite numbers (SEC-03)
  - Regression verification of FIX-05 (cloud backup), FIX-08 (\u2022 pie readout), FIX-09 (user-scoped projects-data migration), and FIX-11 (active-view rendering, 150ms debounced search, single-row saveProject, incremental realtime patching)
affects: [02-02-PLAN, 03-client-directory-shoot-reminders, 04-mobile-experience-navigation-flow-audio-feedback]

# Actuals (#2632)
actuals:
  tokens: 11634
  tasks: 2
  commits: 2
commits: 2
plan_head_before: 32952ba6ec8670b62c56e2a090f0e363e978b198
plan_head_after: 8bcdecd96c917611edc0bc71c7eed87e8c4e064f

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Delegated click handlers on stable overlay/view containers matching e.target.closest('[data-action]')"
    - "escapeHTML()-escaped data-project-id, data-payment-id, and data-picker-id attributes on all dynamic action templates"
    - "csvSafeCell() helper prefixing ' on leading formula characters before RFC-4180 double-quote escaping"
    - "ID/dataset lookup via document.getElementById() and Array.from(...).find(el => el.dataset.payId === id) instead of CSS selector interpolation"

key-files:
  created: []
  modified:
    - tracker.html
    - assets/css/tracker.css
    - assets/js/tracker-render.js
    - assets/js/tracker-modals.js
    - assets/js/tracker-io.js
    - assets/js/tracker-app.js

key-decisions:
  - "Retained all window.* helpers intact on window and dispatched to them from delegated click listeners on #tableView, #gridView, #dropletOverlay, and modal overlays"
  - "Replaced CSS selector interpolation in togglePayProjectDetails() with Array.from(document.querySelectorAll('.pay-project-card')).find(el => el.dataset.payId === id) alongside document.getElementById('statusNav_' + id) in toggleStatusNavbar()"
  - "Applied csvSafeCell() to all CSV headers and string cells while keeping finite numbers unprefixed so financial columns stay numeric in spreadsheets"

patterns-established:
  - "SEC-02 delegation pattern: escapeHTML() on all data-* attributes + closest('[data-action]') listener on stable parent container"
  - "SEC-03 CSV formula neutralization pattern: /^[\s\u0000-\u001f]*[=+\-@\t\r]/ prefixing with ' prior to RFC-4180 quoting"

requirements-completed:
  - SEC-02
  - SEC-03
  - FIX-05
  - FIX-08
  - FIX-09
  - FIX-11

coverage:
  - id: D1
    description: "Eliminated all inline onclick= attributes across tracker.html and assets/js/tracker-*.js via escapeHTML()-escaped data-* event delegation and accessible <button type=\"button\"> controls"
    requirement: "SEC-02"
    verification:
      - kind: unit
        ref: "node --check assets/js/tracker-*.js && Node/VM DOM + delegation verification (PLAN01_TASK1_OK, PLAN01_TASK2_OK)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Neutralized spreadsheet formula prefixes (=, +, -, @, tab, CR) in Tracker exportProjectsCsv() via csvSafeCell() while keeping finite numbers unprefixed and revoking Blob URLs"
    requirement: "SEC-03"
    verification:
      - kind: unit
        ref: "Node/VM csvSafeCell & exportProjectsCsv test (PLAN01_TASK1_OK)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Verified Tracker FIX-05 (cloud backup via StudioDB), FIX-08 (\u2022 pie readout), FIX-09 (user-scoped projects-data migration), and FIX-11 (active-view rendering, 150ms debounced search, single-row saveProject, incremental realtime patching)"
    requirement: "FIX-11"
    verification:
      - kind: unit
        ref: "Node/VM Tracker regression suite (PLAN01_TASK2_OK)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Live browser visual/UX spot-check for :focus-visible ring contrast, 44px .modal-close touch hit targets, SVG pie chart hover rendering, and 150ms debounced search responsiveness"
    requirement: "SEC-02"
    verification: []
    human_judgment: true
    rationale: "Flagged Assumptions in 02-01-PLAN.md require live browser visual/touch inspection during end-of-phase UAT"

# Metrics
duration: 4 min
completed: 2026-12-17
status: complete
---

# Phase 02 Plan 01: Tracker Event Delegation, CSV Formula Hardening & Regression Verification Summary

**Eliminated all 50 inline `onclick=` attributes across `tracker.html` and `assets/js/tracker-*.js` with `escapeHTML()`-escaped `data-*` delegation, semantic `<button>` resets, safe non-selector ID lookups, and `csvSafeCell()` formula injection neutralization.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-17T04:48:22Z
- **Completed:** 2026-12-17T04:52:42Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Removed every inline `onclick=` attribute from `tracker.html` (19), `assets/js/tracker-render.js` (18), `assets/js/tracker-modals.js` (10), `assets/js/tracker-io.js` (1), and `assets/js/tracker-app.js` (2), replacing them with `escapeHTML()`-escaped `data-action` / `data-project-id` / `data-payment-id` / `data-picker-id` / `data-status` / `data-preset` attributes and delegated click listeners.
- Converted `.pay-progress-mini`, `.expense-breakdown-title`, and `.preset-chip` elements to semantic `<button type="button">` controls with CSS resets in `assets/css/tracker.css`, `:focus-visible` outlines, `aria-expanded` toggling, `44px` minimum `.modal-close` hit targets, and explicit `aria-label` attributes on icon-only buttons.
- Added `csvSafeCell()` in `assets/js/tracker-io.js` to neutralize leading `=`, `+`, `-`, `@`, `\t`, and `\r` formula payloads in `exportProjectsCsv()` while preserving finite numbers (including negative net profit) and revoking Blob URLs via `URL.revokeObjectURL()`.
- Hardened `toggleStatusNavbar()` and `togglePayProjectDetails()` against special-character IDs, and verified `FIX-05`, `FIX-08`, `FIX-09`, and `FIX-11` Tracker behaviors under user-namespaced storage in Node/VM tests.

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end Tracker SEC-02 delegated event slice, accessible button resets, and SEC-03 CSV formula neutralization** - `4549ae3` (feat)
2. **Task 2: Complete Tracker modal SEC-02 delegation and run Tracker FIX-05/FIX-08/FIX-09/FIX-11 regression verification** - `8bcdecd` (feat)

## Files Created/Modified
- `tracker.html` - Removed all 19 inline `onclick=` attributes, converted 7 `.preset-chip` spans to `<button type="button">`, and added `aria-label` attributes on `.modal-close` and `#searchClearBtn`.
- `assets/css/tracker.css` - Added semantic `<button>` resets for `.pay-progress-mini`, `.expense-breakdown-title`, and `.preset-chip`, `:focus-visible` accent rings, and `44px` minimum `.modal-close` sizing.
- `assets/js/tracker-render.js` - Escaped `data-*` attributes across status pickers, table rows, and grid cards; converted progress and expense-accordion triggers to semantic buttons; toggled `aria-expanded`; switched `toggleStatusNavbar()` to `document.getElementById('statusNav_' + id)`.
- `assets/js/tracker-modals.js` - Escaped `data-*` attributes and `id` values across payment ledger, receivables window, and delete confirmation templates; added icon-only `aria-label`s; replaced `querySelector` interpolation in `togglePayProjectDetails()` with safe dataset matching.
- `assets/js/tracker-io.js` - Added `csvSafeCell()` formula neutralization to `exportProjectsCsv()` and replaced inline `onclick` on backup import Cancel button with `data-action="close-all-modals"`.
- `assets/js/tracker-app.js` - Bound `#rightInvoiceStrip` and delegated `click` listeners across `#tableView`, `#gridView`, `#dropletOverlay`, and all modal overlays; migrated reset confirm buttons to `data-action`.

## Decisions Made
- Retained all existing `window.*` helpers (`openEditProject`, `confirmDeleteProject`, `openPaymentRecorder`, `updateProjectStatus`, `duplicateProject`, `toggleCompletedProjects`, `toggleExpenseAccordion`, `addPresetExpense`, `slideTransitionToInvoice`, `closeAllModals`, etc.) intact on `window` and invoked them from delegated listeners.
- Applied `csvSafeCell()` uniformly across all CSV headers and string cells while keeping finite numeric columns (`quoted`, `paid`, `remaining`, `expenses`, `profit`) unprefixed numeric literals.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Replaced CSS selector interpolation in `togglePayProjectDetails()`**
- **Found during:** Task 2 (`assets/js/tracker-modals.js`)
- **Issue:** `togglePayProjectDetails(id)` queried ``document.querySelector(`.pay-project-card[data-pay-id="${id}"]`)``, which throws a DOM `SyntaxError` if `p.id` contains quotes, brackets, or angle brackets (mirroring the `toggleStatusNavbar()` selector bug).
- **Fix:** Replaced the interpolated `querySelector` call with `Array.from(document.querySelectorAll('.pay-project-card')).find(el => el.dataset.payId === id) || null`.
- **Files modified:** `assets/js/tracker-modals.js`
- **Verification:** Verified in Node/VM test with `nastyId = '\'"><svg onload=alert(1)>'`.
- **Committed in:** `8bcdecd` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Necessary for SEC-02 untrusted-ID safety in `tracker-modals.js`. No scope creep.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Tracker (`tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-*.js`) is completely free of inline `onclick=` attributes and ready for Plan `02-02` (Invoice Studio `SEC-02`/`SEC-03`/`FIX-04` hardening and `StudioDB` multi-user sync/RPC regression verification).

## Self-Check: PASSED
- Files verified present on disk: `tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`
- Task commits verified in HEAD ancestry: `4549ae3`, `8bcdecd`

---
*Phase: 02-sync-reliability-performance-hardening*
*Completed: 2026-12-17*
