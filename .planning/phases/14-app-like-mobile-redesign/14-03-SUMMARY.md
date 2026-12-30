---
phase: 14-app-like-mobile-redesign
plan: 03
subsystem: tracker-mobile-content
tags: [mobile, tracker, projects-cards, clients-cards, kpi-strip, bottom-sheet, a11y, xss]
requires:
  - phase: 14-app-like-mobile-redesign
    provides: Shared mobile.css, LuminosityMobileSheet, Tracker mobile shell (14-02)
provides:
  - Mobile Project cards with tappable status pill, payment progress bar, Payments/Invoice actions, and overflow menu
  - Horizontal snap-scrolling KPI strip, status chip scroller, collapsible Dates filter, and Sort selector on Tracker Projects
  - Mobile Client cards with linked project count, billed total, sanitized tel/mailto chips, Edit/Delete actions, and Create Project menu
  - Single-column mobile Analytics layout and Completed & Paid drawer label
affects: [14-04, 14-05]
tech-stack:
  added: []
  patterns:
    - "Mobile-only card branches (renderProjectMobileCard, renderClientMobileCard) gated on TrackerApp.isMobile() leaving desktop templates untouched"
    - "Sanitized tel: (digits and + only) and mailto: (percent-encoded with @ restored) contact chip hrefs"
    - "Shared #mobileCardSheet bottom sheet serving both project overflow actions and client Create Project action"
key-files:
  created: []
  modified:
    - luminosity/scripts/tracker/render.js
    - luminosity/scripts/tracker/clients.js
    - luminosity/scripts/tracker/mobile.js
    - luminosity/styles/mobile.css
    - luminosity/tracker.html
    - tests/tracker/mobile.test.cjs
key-decisions:
  - "Use overflow-x: clip on mobile html/body so horizontal page scroll is blocked without breaking position: sticky headers"
  - "Render status popup option labels inside .status-nav-square only when showLabel is passed so desktop status pickers remain byte-for-byte unchanged"
  - "Reuse #mobileCardSheet for both project actions (Financial Summary, Clone, Delete) and client actions (Create Project)"
metrics:
  duration: 5m
  completed: "2026-12-30"
status: complete
commits: 2
plan_head_before: 68333e3c93f4b06c46495e3b41d8b8bfa8b6d231
plan_head_after: d7714cd7f664367aa7685f10584287ac87934eb3
actuals:
  tokens: 31000
  basis: touched
  tasks: 2
  commits: 2
coverage:
  - id: mobile-projects-cards-controls
    description: "Mobile project cards, status picker with label, card overflow menu, KPI strip, filter/date/sort controls, drawer label, and single-column analytics"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/tracker/mobile.test.cjs"
        status: pass
  - id: mobile-clients-cards-actions
    description: "Mobile client cards with billed total, sanitized tel/mailto chips, Create Project menu, and escaped mobile delete copy"
    human_judgment: false
    verification:
      - kind: unit
        ref: "tests/tracker/mobile.test.cjs"
        status: pass
  - id: mobile-360px-text-wrapping-visual
    description: "At 360px long project titles clamp to two lines, long emails wrap anywhere, and no button text wraps out of its 44px row"
    human_judgment: true
    rationale: "Visual rendering and text wrapping across 360/390/768px viewports are collected in plan 14-05 browser verification"
---

# Phase 14 Plan 03: Tracker Mobile Content Summary

Completed Tracker mobile content for `MOB-02` at `<= 768px`: Projects tab KPI strip, horizontal filter chips, collapsible Dates filter, Sort selector, mobile Project cards with status pills and `#mobileCardSheet` actions, Completed & Paid drawer label, single-column Analytics, and Clients tab mobile cards with billed totals and sanitized `tel:`/`mailto:` contact chips.

## Accomplishments

- **Projects tab mobile cards & status picker (`luminosity/scripts/tracker/render.js`, `luminosity/styles/mobile.css`):** Added `renderProjectMobileCard(p)` gated on `T.isMobile()` and optional `showLabel` parameter on `renderStatusPickerHTML`, rendering 2-line clamped title buttons, tappable status pills with 44px popup options, linked client name, em dash for unset dates, 4px payment progress bar, and equal 44px `Payments`/`Invoice` buttons while keeping desktop grid cards unchanged.
- **Projects KPI strip, controls, card menu, drawer & analytics (`luminosity/tracker.html`, `luminosity/scripts/tracker/mobile.js`, `luminosity/styles/mobile.css`):** Added `#mobileKpiStrip` (Remaining Payments button opening `window.openPaymentsModal`, Gross Revenue, Net Profit, Projects), full-width 48px search, horizontal `#statusFilterMenu` chip scroller, `#mobileDateChip` toggling `.dates-open`, `#mobileSortSelect` driving `state.sortColumn`/`state.sortDirection`, `#mobileCardSheet` (Financial Summary, Clone Project, Delete Project) plus card-body tap to edit, `Completed & Paid` mobile drawer label (`.lbl-mobile.m-only`), UI-contract mobile empty states, and single-column Analytics cards.
- **Clients tab mobile cards, contact chips & actions (`luminosity/scripts/tracker/clients.js`, `luminosity/scripts/tracker/mobile.js`, `luminosity/styles/mobile.css`):** Added `renderClientMobileCard(c)` with linked project count and billed total (sum of linked project fees via `fmtMoney`), sanitized `tel:` (digits and `+` only) and `mailto:` (`encodeURIComponent` with `%40` restored to `@`) 44px contact chips omitted when empty, `Edit Client`/`Delete Client` buttons, `#mobileCardSheet` `Create Project` action, mobile toolbar layout, empty state copy, and escaped mobile delete confirmation copy.
- **Unit & security test coverage (`tests/tracker/mobile.test.cjs`):** Added 8 new tests covering mobile project card actions, `<script>` escaping, unset date em dash, desktop grid preservation, `#mobileSortSelect`, client billed total calculation, `mailto:` query-injection encoding, omitted contact chips, and XSS escaping in client cards and delete confirmation.

## Task Commits

1. **Task 1: Projects tab - cards, card menu, KPI strip, chips, drawer, analytics** — `e6074d6`
2. **Task 2: Clients tab - cards with billed total, contact chips and actions** — `d7714cd`

## Verification Results

- `npm test`: **351 passing, 0 failing** across all suites (`push`, `site`, `core`, `invoices`, `tracker`, `admin`, `auth`), +8 new tests in `tests/tracker/mobile.test.cjs`.
- `git diff --exit-code 2970485 -- luminosity/styles/tracker.css luminosity/styles/invoices.css luminosity/styles/admin.css`: exited `0` (desktop stylesheets untouched).
- `tests/site/mobile.test.cjs`: passed (`mobile.css` strict `@media screen and (max-width: 768px)` scoping intact).

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED
- All modified files verified on disk.
- Both task commits (`e6074d6`, `d7714cd`) verified as ancestors of `HEAD`.
- `uat.classify-coverage` verified clean.
