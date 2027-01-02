---
phase: 14-app-like-mobile-redesign
fixed_at: 2026-12-30T15:43:27Z
review_path: D:/Codespace/Luminosity/.planning/phases/14-app-like-mobile-redesign/14-REVIEW.md
iteration: 1
findings_in_scope: 8
fixed: 8
skipped: 0
status: all_fixed
---

# Phase 14: Code Review Fix Report

**Fixed at:** 2026-12-30T15:43:27Z
**Source review:** D:/Codespace/Luminosity/.planning/phases/14-app-like-mobile-redesign/14-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 8 (`critical_warning` scope: 2 Critical, 6 Warning; 4 Info findings out of scope)
- Fixed: 8
- Skipped: 0

## Verification

- **Execution environment:** main checkout (`workflow.use_worktrees: false` in `.planning/config.json`, branch `v0.1.3-alpha`).
- **Per-fix checks:**
  - Tier 1 (re-read modified hunks and surrounding context): passed for all 8 fixes.
  - Tier 2 (`node -c` syntax parse): passed for all JavaScript edits (`luminosity/scripts/invoices/mobile.js`, `luminosity/scripts/invoices/form.js`, `luminosity/scripts/core/mobile-sheet.js`).
  - Tier 3 (CSS fallback accepting Tier 1): passed for all CSS edits (`luminosity/styles/mobile.css`).

## Fixed Issues

### CR-01: Reminders bottom sheet trapped behind its own backdrop and tab bar at 521px–768px

**Files modified:** `luminosity/styles/mobile.css`
**Commit:** 175a3b6
**Applied fix:** Added `z-index: 110;` to `body.page-tracker.reminders-open .header` inside `@media screen and (max-width: 768px)` so the header stacking context lifts `#remindersTray` above `body.page-tracker.reminders-open::after` (`z-index: 90`) and `.m-tabbar` (`z-index: 60`) across the entire `<= 768px` range.

### CR-02: Admin Console mobile top bar overflows 360px–390px screens and clips `#lockConsoleBtn` off-screen

**Files modified:** `luminosity/styles/mobile.css`
**Commit:** 16d4f6d
**Applied fix:** Added `body.page-admin .brand > div { min-width: 0; overflow: hidden; }` so the flex item wrapping `.brand-title` can shrink and truncate cleanly on narrow `360px–390px` viewports without pushing `.header-actions` or `#lockConsoleBtn` off-screen.

### WR-01: Invoice Studio mobile cloud status `aria-label` is permanently one transition behind actual sync state

**Files modified:** `luminosity/scripts/invoices/mobile.js`, `luminosity/scripts/invoices/form.js`
**Commit:** 7841bde
**Applied fix:** Updated `updateCloudAccessibility(e)` in `luminosity/scripts/invoices/mobile.js` to read `e.detail.status` from `studio:db-status` before falling back to `dot.classList`, attached a `MutationObserver` on `#mobileCloudDot` watching `class` attribute changes, exposed `N.updateCloudAccessibility`, and mirrored status dot class updates plus accessible label synchronization onto `#mobileCloudDot` inside `updatePersistNoteStatus()` in `luminosity/scripts/invoices/form.js`.

### WR-02: Mobile Saved Invoices empty-state title renders invisible dark-on-dark (`#221f1c` on `#1c1a17`)

**Files modified:** `luminosity/styles/mobile.css`
**Commit:** 3d8b928
**Applied fix:** Set dark-surface text tokens on `body.page-invoices #dbTable tbody td.db-empty` (`color: var(--m-text-2)`), `.db-empty-title` (`color: var(--m-text)`), and `.db-empty-body` (`color: var(--m-text-2)`) inside `@media screen and (max-width: 768px)`.

### WR-03: Mobile project card status picker dropdown is painted behind subsequent cards

**Files modified:** `luminosity/styles/mobile.css`
**Commit:** 6a71437
**Applied fix:** Disabled the inherited `cardAppear` animation (`animation: none;`) on `body.page-tracker .project-card.m-card` so cards do not remain trapped in individual transform stacking contexts, and added `body.page-tracker .project-card.m-card:has(.status-navbar-popup.open) { z-index: 20; }` to elevate any card with an open status menu above sibling cards.

### WR-04: Invoice Studio leaves mobile bottom sheets open when resizing across the 768px breakpoint

**Files modified:** `luminosity/scripts/invoices/mobile.js`
**Commit:** bec7e86
**Applied fix:** Updated the `matchMedia('(max-width: 768px)')` `onChange` handler in `bindMobileChrome()` to close all open mobile sheets via `LuminosityMobileSheet.closeAll()` (with fallback `closeSheet(...)` for `mobileSavedSheet`, `mobileRowSheet`, and `mobileConfirmSheet`) whenever the viewport exits `<= 768px`.

### WR-05: Invoice Studio CSV `MutationObserver` fires mobile toast notices on desktop viewports

**Files modified:** `luminosity/scripts/invoices/mobile.js`
**Commit:** 8ea8fb5
**Applied fix:** Gated the `#btnExportCsv` `MutationObserver` callback on `typeof N.isMobile === 'function' && N.isMobile()` so desktop CSV exports no longer emit redundant mobile toast notices.

### WR-06: `LuminosityMobileSheet.open()` overwrites sheet metadata without settling prior `onClose` or `opener` state

**Files modified:** `luminosity/scripts/core/mobile-sheet.js`
**Commit:** 0d1cec1
**Applied fix:** Added `if (activeSheets.has(sheetEl)) { close(sheetEl); }` at the start of `open(sheetEl, options)` so re-opening an already-open sheet settles its prior `onClose` callback and resets its prior `opener`'s `aria-expanded` state before storing new metadata.

---

_Fixed: 2026-12-30T15:43:27Z_
_Fixer: the agent (gsd-code-fixer)_
_Iteration: 1_
