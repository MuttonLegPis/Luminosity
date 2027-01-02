---
phase: 14
review: 14-REVIEW.md
titles: json
findings:
  - id: CR-01
    severity: critical
    disposition: fixed
    title: "Reminders bottom sheet trapped behind its own backdrop and tab bar at 521px–768px"
  - id: CR-02
    severity: critical
    disposition: fixed
    title: "Admin Console mobile top bar overflows 360px–390px screens and clips `#lockConsoleBtn` off-screen"
  - id: WR-01
    severity: warning
    disposition: fixed
    title: "Invoice Studio mobile cloud status `aria-label` is permanently one transition behind actual sync state"
  - id: WR-02
    severity: warning
    disposition: fixed
    title: "Mobile Saved Invoices empty-state title renders invisible dark-on-dark (`#221f1c` on `#1c1a17`)"
  - id: WR-03
    severity: warning
    disposition: fixed
    title: "Mobile project card status picker dropdown is painted behind subsequent cards"
  - id: WR-04
    severity: warning
    disposition: fixed
    title: "Invoice Studio leaves mobile bottom sheets open when resizing across the 768px breakpoint"
  - id: WR-05
    severity: warning
    disposition: fixed
    title: "Invoice Studio CSV `MutationObserver` fires mobile toast notices on desktop viewports"
  - id: WR-06
    severity: warning
    disposition: fixed
    title: "`LuminosityMobileSheet.open()` overwrites sheet metadata without settling prior `onClose` or `opener` state"
  - id: IN-01
    severity: info
    disposition: open
    title: "Unused destructured variable `escapeHTML` in `tracker/mobile.js`"
  - id: IN-02
    severity: info
    disposition: open
    title: "Tapping \"New Draft\" on mobile Invoice Preview stays on Preview tab instead of switching to Edit"
  - id: IN-03
    severity: info
    disposition: open
    title: "`tel:` chip rendered when phone contains only `+` characters and no digits"
  - id: IN-04
    severity: info
    disposition: open
    title: "`mobile-sheet.js` is not loaded in any automated test suite"
open: 4
total: 12
recorded: 2026-12-30T15:44:45.533Z
---

# Phase 14: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| CR-01 | critical | fixed | 14-REVIEW-FIX.md |
| CR-02 | critical | fixed | 14-REVIEW-FIX.md |
| WR-01 | warning | fixed | 14-REVIEW-FIX.md |
| WR-02 | warning | fixed | 14-REVIEW-FIX.md |
| WR-03 | warning | fixed | 14-REVIEW-FIX.md |
| WR-04 | warning | fixed | 14-REVIEW-FIX.md |
| WR-05 | warning | fixed | 14-REVIEW-FIX.md |
| WR-06 | warning | fixed | 14-REVIEW-FIX.md |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row â€” the id is taken â€” and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
