---
phase: 02-sync-reliability-performance-hardening
plan: 02
subsystem: ui
tags: [xss, csv-injection, pdf-export, supabase, rls, rpc, sync, invoices]

# Dependency graph
requires:
  - phase: 01-multi-user-auth-data-isolation-security-foundation
    provides: Per-user localStorage cache namespacing (LuminosityAuth.getUserStorageKey), StudioDB auth.uid() RLS scoping, and SRI/CSP headers
  - phase: 02-sync-reliability-performance-hardening
    plan: 01
    provides: Tracker SEC-02 delegation and SEC-03 csvSafeCell() pattern
provides:
  - Inline-onclick-free Invoice Studio HTML shell (#leftTrackerStrip wired in bindToolbar() while retaining window.slideTransitionToTracker) (SEC-02)
  - Spreadsheet formula-safe csvSafeCell() in exportInvoicesCsv() neutralizing =/+/-/@/\t/\r while keeping finite numbers unprefixed and revoking Blob URLs (SEC-03, FIX-02)
  - Identity-based targetInvoice === invoice draft isolation in exportInvoiceAsPDF() preventing same-ID historical exports from mutating invoice:draft (FIX-04)
  - End-to-end Node/VM regression verification of FIX-02..FIX-07, FIX-09..FIX-11, and SEC-01 across assets/js/invoices.js, assets/js/db.js, and supabase-schema.sql
affects: [03-client-directory-shoot-reminders, 04-mobile-experience-navigation-flow-audio-feedback]

# Actuals (#2632)
actuals:
  tokens: 721
  tasks: 2
  commits: 1
commits: 1
plan_head_before: 9c82c2f4dd174e8ec5f3b82c74d5c1a948638300
plan_head_after: a49f5f065c6c6cc3d3b5027cdc711dd18087c37f

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Identity comparison (targetInvoice === invoice) for historical PDF export draft isolation"
    - "csvSafeCell() neutralizing /^[\s\u0000-\u001f]*[=+\-@\t\r]/ prior to RFC-4180 quoting across Invoice Studio CSV register"
    - "bindToolbar() click listener registration for #leftTrackerStrip without inline onclick attributes"

key-files:
  created: []
  modified:
    - invoices.html
    - assets/js/invoices.js

key-decisions:
  - "Tightened exportInvoiceAsPDF() draft-isolation check from targetInvoice.id === invoice.id to targetInvoice === invoice so exporting a historical snapshot with the same ID as the active draft still engages suppressDraftAutosave and restores the active draft in finally"
  - "Bound #leftTrackerStrip click handler in bindToolbar() while keeping window.slideTransitionToTracker on window for backwards compatibility"
  - "Applied csvSafeCell() to all CSV headers and string cells in exportInvoicesCsv() while leaving finite numeric totals/subtotals/discounts/advances unprefixed"

patterns-established:
  - "Object-identity guard (targetInvoice === invoice) for safe modal/export preview swapping without corrupting active drafts"

requirements-completed:
  - FIX-02
  - FIX-03
  - FIX-04
  - FIX-05
  - FIX-06
  - FIX-07
  - FIX-09
  - FIX-10
  - FIX-11
  - SEC-01
  - SEC-02
  - SEC-03

coverage:
  - id: D1
    description: "Removed inline onclick= from #leftTrackerStrip in invoices.html and bound click listener in bindToolbar() while retaining window.slideTransitionToTracker"
    requirement: "SEC-02"
    verification:
      - kind: unit
        ref: "grep -c 'onclick=' invoices.html assets/js/invoices.js === 0 && Node/VM listener test (PLAN02_TASK1_OK)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Replaced csvEscape() with csvSafeCell() in exportInvoicesCsv() neutralizing leading formula payloads (=, +, -, @, tab, CR) while keeping finite numbers unprefixed, revoking Blob URLs, and flashing 'No invoices' when empty"
    requirement: "SEC-03"
    verification:
      - kind: unit
        ref: "Node/VM exportInvoicesCsv formula + negative number + Blob revocation + empty test (PLAN02_TASK1_OK)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Tightened exportInvoiceAsPDF() to targetInvoice === invoice so same-ID historical PDF exports isolate #sheet with suppressDraftAutosave = true and restore the active draft without overwriting invoice:draft"
    requirement: "FIX-04"
    verification:
      - kind: unit
        ref: "Node/VM same-ID exportInvoiceByIdAsPDF draft-isolation test (PLAN02_TASK1_OK)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Verified SEC-01 logo sanitization (isSafeLogoDataUrl / renderLogoImage / mergeSettingsFromJson) and FIX-03/FIX-05/FIX-06/FIX-07/FIX-09/FIX-10/FIX-11 across StudioDB, invoices.js, and supabase-schema.sql"
    requirement: "FIX-10"
    verification:
      - kind: unit
        ref: "Node/VM StudioDB + PostgreSQL RPC + Invoice Studio regression suite (PLAN02_TASK2_OK)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Live browser A4 PDF print/html2pdf fidelity, printInvoiceCleanly() fallback, and live Supabase WebSocket Realtime ordering across tabs"
    requirement: "FIX-02"
    verification: []
    human_judgment: true
    rationale: "Flagged Assumptions in 02-02-PLAN.md require live browser and Supabase UAT inspection"

# Metrics
duration: 4 min
completed: 2026-12-17
status: complete
---

# Phase 02 Plan 02: Invoice Studio Hardening & StudioDB Regression Verification Summary

**Eliminated the remaining inline `onclick=` handler on `#leftTrackerStrip` in `invoices.html`, hardened `exportInvoicesCsv()` with `csvSafeCell()` formula neutralization, fixed same-ID historical PDF draft isolation in `exportInvoiceAsPDF()`, and verified `FIX-02`–`FIX-11` and `SEC-01` across `invoices.js`, `db.js`, and `supabase-schema.sql`.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-17T04:53:36Z
- **Completed:** 2026-12-17T04:58:08Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Removed `onclick="window.slideTransitionToTracker(event)"` from `#leftTrackerStrip` in `invoices.html` and attached `addEventListener('click', window.slideTransitionToTracker)` in `bindToolbar()` inside `assets/js/invoices.js`, achieving zero inline `onclick=` attributes across Invoice Studio (`SEC-02`).
- Replaced `csvEscape()` with `csvSafeCell()` in `assets/js/invoices.js` (`exportInvoicesCsv()`), prefixing `'` on string cells matching `/^[\s\u0000-\u001f]*[=+\-@\t\r]/` while preserving finite numeric columns (including negative totals), revoking Blob URLs via `URL.revokeObjectURL()`, and flashing `No invoices` when empty without creating a Blob (`SEC-03`, `FIX-02`).
- Tightened `exportInvoiceAsPDF()` from `targetInvoice.id === invoice.id` to `targetInvoice === invoice` so historical snapshots sharing the active draft's ID still suppress draft autosave, swap `#sheet`, hide `#leftTrackerStrip` / `#slideCurtainLeft`, and restore the active draft in `finally` (`FIX-04`).
- Executed Node/VM regression verification across `assets/js/db.js`, `assets/js/invoices.js`, and `supabase-schema.sql`, confirming `FIX-03` offline delete tombstones, `FIX-05` cloud backup I/O, `FIX-06` concurrent `ensureReady()` recovery, `FIX-07` atomic `next_invoice_seq` + collision retry, `FIX-09` user-scoped cache migration, `FIX-10` transactional RPCs + PGRST202 fallbacks + per-tab Realtime echo suppression, `FIX-11` conditional `#stageDatabaseView` re-render, and `SEC-01` logo sanitization (`PLAN02_TASK1_OK`, `PLAN02_TASK2_OK`).

## Task Commits

Each task was committed atomically:

1. **Task 1: Invoice Studio SEC-02 link binding, SEC-03 csvSafeCell() hardening, FIX-04 draft-isolation fix, and FIX-02/SEC-01 verification** - `a49f5f0` (feat)
2. **Task 2: Multi-user StudioDB & PostgreSQL RPC regression suite (FIX-03, FIX-05, FIX-06, FIX-07, FIX-09, FIX-10, FIX-11, SEC-01)** - Verification-only task (no code defects found; all assertions passed against `db.js`, `invoices.js`, and `supabase-schema.sql`)

**Plan metadata:** Committed with `docs(02-02): complete Invoice Studio hardening and StudioDB verification plan`

## Files Created/Modified
- `invoices.html` - Removed inline `onclick` attribute from `#leftTrackerStrip`.
- `assets/js/invoices.js` - Bound `#leftTrackerStrip` click listener in `bindToolbar()`, replaced `csvEscape()` with `csvSafeCell()` in `exportInvoicesCsv()`, and tightened `exportInvoiceAsPDF()` draft-isolation check to `targetInvoice === invoice`.

## Decisions Made
- Retained `window.slideTransitionToTracker` on `window` and bound `#leftTrackerStrip` via `addEventListener('click', window.slideTransitionToTracker)` inside `bindToolbar()`.
- Changed `exportInvoiceAsPDF()`'s identity check from `targetInvoice.id === invoice.id` to `targetInvoice === invoice` so historical invoice snapshots never mutate `invoice:draft` even on ID collisions.
- Applied `csvSafeCell()` across all CSV headers and string cells while leaving finite numbers unprefixed so financial columns retain numeric types.

## Deviations from Plan

None - plan executed as written (Task 2 verification uncovered zero code defects in `db.js`, `invoices.js`, or `supabase-schema.sql`).

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 2 (`02-01` and `02-02`) is complete: Tracker and Invoice Studio are free of inline `onclick=` attributes, CSV exports neutralize formula injection payloads, historical PDF exports preserve active drafts, and `StudioDB` sync/tombstone/RPC invariants are verified against Phase 1 multi-user `user_id` RLS.
- Ready for Phase 2 verification / UAT and Phase 3 (`03-client-directory-shoot-reminders`).

## Self-Check: PASSED
- Files verified present on disk: `invoices.html`, `assets/js/invoices.js`, `assets/js/db.js`, `supabase-schema.sql`
- Task commit verified in HEAD ancestry: `a49f5f0`

---
*Phase: 02-sync-reliability-performance-hardening*
*Completed: 2026-12-17*
