---
phase: 261216-lkf
plan: 01
subsystem: ui
tags: [refactor, css, vanilla-js, iife, tracker, modularization]

# Dependency graph
requires: []
provides:
  - "Externalized tracker stylesheet at assets/css/tracker.css"
  - "Five cohesive zero-build vanilla JS IIFE modules under assets/js/tracker-{state,render,modals,io,app}.js"
  - "Streamlined tracker.html markup (652 lines) matching invoices.html architecture"
affects: [tracker, studio-db, invoices-handoff]

# Actuals (#2632)
actuals:
  tokens: 49325
  tasks: 3
  commits: 3
plan_head_before: 1430901224ce7646b63f4fe8e34766054644fe7c
plan_head_after: 16ab510d28dab058ac33ac6b79c40f403e99d57a

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Shared window.TrackerApp IIFE namespace across modular tracker-*.js scripts"
    - "Lazy/boot-safe DOM getter cache (TrackerApp.dom / initDom) allowing pure helpers in tracker-state.js to evaluate in headless Node vm"

key-files:
  created:
    - assets/css/tracker.css
    - assets/js/tracker-state.js
    - assets/js/tracker-render.js
    - assets/js/tracker-modals.js
    - assets/js/tracker-io.js
    - assets/js/tracker-app.js
  modified:
    - tracker.html

key-decisions:
  - "Used getter-backed TrackerApp.dom cache with typeof document guards in tracker-state.js so pure financial/date helpers evaluate safely in headless Node vm without a DOM"
  - "Preserved all 27 window.* global handlers verbatim for static HTML and dynamic template onclick attributes"
  - "Exposed named exportProjectsCsv and exportStudioBackup helpers on TrackerApp.io alongside bindEvents()"

patterns-established:
  - "Zero-build ordered IIFE scripts (tracker-state -> tracker-render -> tracker-modals -> tracker-io -> tracker-app) sharing window.TrackerApp"

requirements-completed:
  - TECH-DEBT-MONOLITHIC-TRACKER

# Metrics
duration: 9min
completed: 2026-12-16
status: complete
---

# Quick Task 261216-lkf Summary

**Extracted monolithic 3,724-line `tracker.html` into `assets/css/tracker.css` (1,074 lines) and five ordered zero-build vanilla JS IIFE modules (`tracker-{state,render,modals,io,app}.js`), reducing `tracker.html` to 652 lines of clean markup.**

## Performance

- **Duration:** 9 min
- **Started:** 2026-12-16T15:34:32Z
- **Completed:** 2026-12-16T15:43:55Z
- **Tasks:** 3
- **Files modified:** 7 (6 created, 1 modified)

## Accomplishments
- Extracted all 1,074 lines of inline CSS from `tracker.html` verbatim into `assets/css/tracker.css` and linked it in `<head>` with zero remaining `<style>` blocks.
- Split the 2,000-line inline script into five `'use strict'` vanilla JS IIFE modules (`tracker-state.js`, `tracker-render.js`, `tracker-modals.js`, `tracker-io.js`, `tracker-app.js`) coordinated through `window.TrackerApp` with zero ES module `import`/`export` syntax.
- Preserved `<head>` auth gate ordering (`auth.js` -> `LuminosityAuth.requireSession()` -> fonts -> `tracker.css` -> `@supabase/supabase-js@2` -> `db.js`), all `escapeHTML(...)` sanitization, all `StudioDB` persistence/Realtime hooks, and all 27 `window.*` inline event handlers.
- Verified `tracker-state.js` pure financial/date helpers and full 5-module initialization inside Node `vm` sandboxes alongside `node --check` syntax checks.

## Task Commits

Each task was committed atomically:

1. **Task 1: Extract inline CSS from tracker.html into assets/css/tracker.css** - `afb94f5` (refactor)
2. **Task 2: Extract state, rendering, and modals into modular tracker JS IIFEs** - `dd2e3ef` (refactor)
3. **Task 3: Extract data IO and app bootstrap, wire tracker.html, and verify parity** - `16ab510` (refactor)

## Files Created/Modified
- `tracker.html` (652 lines, down from 3,724) - Clean HTML markup linking `assets/css/tracker.css` and ordered `assets/js/tracker-*.js` scripts, keeping `LuminosityAuth.requireSession()` as the sole inline script.
- `assets/css/tracker.css` (1,074 lines) - Extracted CSS custom properties, layout, component styles, animations, responsive breakpoints, and `@media print` rules.
- `assets/js/tracker-state.js` (461 lines) - Constants, `TrackerApp.state`, lazy/boot-safe `TrackerApp.dom` getters, pure financial/date helpers, `StudioDB` persistence wrappers, and `showToast`.
- `assets/js/tracker-render.js` (513 lines) - Table, grid, completed drawer, SVG pie chart, KPI cards, header badge, status filter/view sync, and `window.{toggleCompletedProjects,toggleExpenseAccordion,toggleStatusNavbar,updateProjectStatus}`.
- `assets/js/tracker-modals.js` (731 lines) - Droplet modal, expense builder, payment ledger, receivables hub, printable summary modal, delete/reset confirmations, invoice generator handoff, and 23 `window.*` modal/handoff globals.
- `assets/js/tracker-io.js` (303 lines) - Unified JSON studio backup export/import (`merge`/`replace`) and CSV financial report export (`exportProjectsCsv`).
- `assets/js/tracker-app.js` (402 lines) - Form submit, sorting, filtering, search, keyboard shortcuts, cloud Realtime/focus listeners, overlay click-to-close, and `bootTracker()`.

## Decisions Made
- Used a getter-backed `TrackerApp.dom` cache with `typeof document` guards in `tracker-state.js` so pure calculation helpers evaluate cleanly in headless Node `vm` without requiring DOM globals.
- Added named `exportProjectsCsv` and `exportStudioBackup` methods on `TrackerApp.io` so IO helpers are directly inspectable as well as bound to `#exportCsvBtn` and `#exportBtn`.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- During Task 3's verification script, the initial naive regex `/\b(import|export)\s+/m` matched prose words inside `tracker-io.js` toast strings (`"No data to export"`), and a broad `window.<fn>(` scan matched the native `window.matchMedia(` browser call. Scoping the ES-module check to statement-start `/^\s*(import|export)\b/m` (alongside `node --check` classic Script parsing) and the global-handler check to `onclick="..."` attributes confirmed zero ES module syntax and 100% `window.*` handler coverage.

## User Setup Required

None - no external service configuration required.

## Verification Results

- `node --check` passed on all 5 extracted files (`tracker-state.js`, `tracker-render.js`, `tracker-modals.js`, `tracker-io.js`, `tracker-app.js`).
- HTML/script-order parity check passed: `tracker.html` has 0 `<style>` tags, 1 `assets/css/tracker.css` link, 1 inline `<script>` (`LuminosityAuth.requireSession()`), strict script load order (`auth.js` -> `@supabase/supabase-js@2` -> `db.js` -> `tracker-state.js` -> `tracker-render.js` -> `tracker-modals.js` -> `tracker-io.js` -> `tracker-app.js`), and all 27 required `window.*` globals plus every `onclick="window.*"` handler defined.
- Node `vm` pure-helper smoke test on `assets/js/tracker-state.js` passed (`getProjectExpensesTotal`, `getProjectPaidTotal`, `getProjectRemaining`, `isCompletedAndPaid`, `fmtMoney`, `fmtDateRange`, `getFilteredProjects`).
- Full 5-module Node `vm` boot smoke test with a minimal DOM stub passed with zero reference errors.

## Self-Check: PASSED

- All 7 target files exist on disk (`tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-{state,render,modals,io,app}.js`).
- All 3 task commits (`afb94f5`, `dd2e3ef`, `16ab510`) exist in `HEAD` ancestry.
- No stub/TODO/FIXME markers found in any created or modified file.

---
*Phase: 261216-lkf*
*Completed: 2026-12-16*
