---
phase: 14-app-like-mobile-redesign
plan: 04
subsystem: invoices-mobile-layout
tags: [mobile, invoices, tabs, action-bar, saved-cards, bottom-sheet, a11y, xss]
requires:
  - phase: 14-app-like-mobile-redesign
    provides: Shared mobile.css, LuminosityMobileSheet, Tracker mobile shell (14-02, 14-03)
provides:
  - Invoice Studio 4-tab mobile bottom bar (Edit, Preview, Saved, Defaults) and frosted top bar with cloud sync status
  - Smart default tab on mobile boot (Preview on valid Tracker handoff, Edit on direct visit or corrupt handoff)
  - Contextual sticky mobile action bar (Edit: Save Invoice + Preview Invoice; Preview: New Draft + Print Invoice + Export PDF) and Defaults Log Out
  - Saved Invoices mobile card layout with sort chip scroller, per-card overflow menu (Duplicate, Export PDF), list overflow menu (CSV, Backup, Restore), and non-native delete confirmation sheet
affects: [14-05]
tech-stack:
  added: []
  patterns:
    - "InvoiceStudio.showMobileTab / syncMobileTabs bridge keeping mobile tab bar and contextual action bar synchronized with desktop switchTab / setMobileMode"
    - "Button proxying + guarded MutationObserver label mirroring so hydration guards, save-before-export, and Generating... disable states stay in one place"
    - "Strict #sheet CSS isolation guard in tests/site/mobile.test.cjs ensuring zero mobile rules affect PDF/print output"
key-files:
  created:
    - luminosity/scripts/invoices/mobile.js
  modified:
    - luminosity/invoices.html
    - luminosity/styles/mobile.css
    - luminosity/scripts/invoices/state.js
    - luminosity/scripts/invoices/export.js
    - luminosity/scripts/invoices/app.js
    - luminosity/scripts/invoices/data.js
    - tests/_paths.cjs
    - tests/invoices/app.test.cjs
    - tests/site/mobile.test.cjs
key-decisions:
  - "Delegate mobile Save/New/Print/Export/Log Out buttons to existing desktop button clicks and mirror status text via guarded MutationObserver so hydration guards and save-before-export logic remain single-sourced"
  - "Support both LuminosityMobileSheet and a built-in hidden/onClose fallback in invoices/mobile.js so confirmDelete and sheets work cleanly in both the browser and the VM unit test harness"
  - "Keep #dbTable thead as a horizontal chip scroller on mobile so column sorting remains reachable without table horizontal overflow"
metrics:
  duration: 10m
  completed: "2026-12-30"
status: complete
commits: 3
plan_head_before: dcd9a782055eaf5f8e9a8d71bcd4e5e30b3838ce
plan_head_after: fdf57f3d68f2b420c42391d80108baa22e3926ef
actuals:
  tokens: 46000
  basis: touched
  tasks: 3
  commits: 3
coverage:
  - id: invoices-mobile-tabs-and-smart-default
    description: "Four-tab mobile bar (Edit, Preview, Saved, Defaults), frosted top bar with cloud dot, mobile corrupt-handoff notice, and D-12 smart default tab (Preview on handoff, Edit on direct visit)"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs"
        status: pass
      - kind: unit
        ref: "tests/site/mobile.test.cjs"
        status: pass
  - id: invoices-mobile-action-bar-and-logout
    description: "Contextual sticky action bar (Edit: Save + Preview; Preview: New + Print + Export; hidden on Saved/Defaults), mirrored status/disable states, hydration gating, and Defaults Log Out"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs"
        status: pass
  - id: invoices-mobile-saved-cards-and-confirm-sheet
    description: "Saved invoices card layout, horizontal sort chips, per-card Duplicate/Export PDF sheet, list CSV/Backup/Restore sheet, escaped data-more/aria-label attributes, and mobile delete confirm sheet"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs"
        status: pass
  - id: invoices-mobile-visual-and-print-parity
    description: "At 360/390/768px A4 preview scaling, long text wrapping without breaking 44px button rows, and identical printed/exported PDF output across viewports"
    human_judgment: true
    rationale: "Visual layout at 360/390/768px and real-browser print/PDF parity are verified in plan 14-05"
---

# Phase 14 Plan 04: Invoice Studio Mobile Layout Summary

Implemented the app-like mobile layout for Invoice Studio (`MOB-03`, `<= 768px`) with a four-tab bottom bar, frosted top bar, smart default tab on Tracker handoff, contextual sticky action bar, and Saved Invoices card register with bottom-sheet menus and delete confirmation while keeping `769px–900px`, desktop stylesheets, and `#sheet` PDF/print output untouched.

## Accomplishments

- **Four-tab navigation, top bar & smart default tab (`luminosity/scripts/invoices/mobile.js`, `state.js`, `export.js`, `app.js`, `luminosity/invoices.html`, `luminosity/styles/mobile.css`):** Added `N.isMobile()`, `N.activeTab`, `N.showMobileTab()`, and `N.syncMobileTabs()`, hooked `switchTab` and `setMobileMode` to keep `#mobileTabBar` in sync, restyled `#mobileModeBar` as the 56px frosted top bar with title and `#mobileCloudBtn`/`#mobileCloudDot`, opened Preview on valid Tracker handoff (D-12) and Edit on direct visit or corrupt handoff with the mobile sticky notice, wired `INVOICES_MOBILE_JS` into `tests/_paths.cjs`, and added the `#sheet` selector isolation guard to `tests/site/mobile.test.cjs`.
- **Contextual sticky action bar, preview fit & Defaults logout (`luminosity/invoices.html`, `luminosity/scripts/invoices/mobile.js`, `app.js`, `luminosity/styles/mobile.css`):** Added `#mobileActionBar` fixed above `#mobileTabBar` (Save Invoice + Preview Invoice on Edit; New Draft + Print Invoice + Export PDF on Preview; hidden on Saved and Defaults), proxied clicks to desktop handlers, mirrored save and `Generating...` export states via guarded `MutationObserver` (disabling Export PDF while generating), included `#mobileActionBar button` in `setFormHydrating`, and placed `#mobileLogoutBtn` at the end of `#panel-settings`.
- **Saved invoice cards, overflow menus & delete confirmation sheet (`luminosity/scripts/invoices/data.js`, `luminosity/scripts/invoices/mobile.js`, `luminosity/invoices.html`, `luminosity/styles/mobile.css`):** Added `db-date`, `db-client`, `db-total` cell classes and escaped `data-more` buttons, mobile empty-state and button copy (`Load Invoice` / `Delete Invoice`), `#mobileSavedMoreBtn` → `#mobileSavedSheet` (CSV Export, Backup JSON, Restore JSON with CSV notice mirroring), per-card `[data-more]` → `#mobileRowSheet` (Duplicate, Export PDF with `Generating PDF...` notice), and `N.confirmDelete(id)` → `#mobileConfirmSheet` resolving `false` on Keep/backdrop/close/Escape while preserving native `confirm` on desktop.

## Task Commits

1. **Task 1: Four-tab bar, top bar and the smart default tab** — `362c883`
2. **Task 2: Contextual action bar, A4 preview fit and log out in Defaults** — `4c6f7a5`
3. **Task 3: Saved invoice cards, menus and delete confirmation sheet** — `fdf57f3`

## Verification Results

- `npm test`: **all 7 suites passing, 0 failing** (`test:push`, `test:site` 31/31, `test:core`, `test:invoices` 48/48, `test:tracker`, `test:admin` 55/55, `test:auth` 30/30).
- `git diff --exit-code 2970485 -- luminosity/styles/tracker.css luminosity/styles/invoices.css luminosity/styles/admin.css`: exited `0` (desktop stylesheets untouched).
- `luminosity/scripts/invoices/mobile.js`: zero `setProperty` calls and zero custom scale calculations (reuses existing `updateMobileSheetScale` and `--sheet-scale`).
- `graphify update .`: completed cleanly.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED
- All created and modified files verified on disk.
- All three task commits (`362c883`, `4c6f7a5`, `fdf57f3`) verified as ancestors of `HEAD`.
- `uat.classify-coverage` verified clean.
