---
phase: 12-invoicing-fixes
plan: 02
subsystem: invoicing
tags: [invoice, id-generation, history, tdd, vanilla-js]

# Dependency graph
requires:
  - phase: 12-invoicing-fixes
    provides: "12-01 db layer: StudioDB kv store and nextInvoiceSeq counter (landed earlier this phase)"
provides:
  - "MONXYYX invoice id format with history-aware monthly sequence (state.js generateInvoiceId)"
  - "Collision-safe saves: regenerate on collision, serialized save chain, never overwrite (data.js)"
  - "'Saved as #<id>' confirmation with label restore (form.js)"
  - "Unchanged reprint keeps its id and adds no history entry (data.js invoiceContent + export.js reuseUnchanged)"
affects: [12-03, database view, print/export flows]

# Actuals (#2632) — pairs with the plan's `estimate` (65000 tokens, 3 tasks)
actuals:
  tokens: 49000
  basis: touched
  tasks: 3
  commits: 5

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Page-level promise chain serializing concurrent saves (saveChain in data.js)"
    - "Content fingerprint (fixed key-order JSON) for unchanged-copy detection"
    - "TDD red-green commit pairs per task (test(12-02) -> feat(12-02))"

key-files:
  created: []
  modified:
    - luminosity/scripts/invoices/state.js
    - luminosity/scripts/invoices/data.js
    - luminosity/scripts/invoices/form.js
    - luminosity/scripts/invoices/export.js
    - tests/invoices/app.test.cjs

key-decisions:
  - "Old-style id regex bounded to 3 sequence digits and scanned only when the entry's month matches, so legacy ids never feed the new sequence (T-12-05)"
  - "Save chain captures the invoice object at call time and swallows rejections, so one failed save cannot block later ones and a mid-save invoice switch cannot misdirect a write"
  - "reuseUnchanged fingerprint excludes id/idSeq and per-item metadata with fixed key order, so stored and live objects compare equal"

patterns-established:
  - "flashButton stores the original label in dataset.label once, so repeat flashes restore correctly"
  - "Async action buttons disable during the operation and re-enable in finally"

requirements-completed: [INV-03, INV-04]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "New invoice id format MONXYYX: month letters, random leading digit(s), 2-digit monthly sequence raised above the highest in the cloud counter and this month's history, random trailing digit; sequence below 100 gets one leading digit, 100+ gets two"
    requirement: INV-03
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#invoice id generation suite (shape regexes, sequence bump over counter and history, collision retry, byte-identical-seeds acceptance)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Existing ids untouched: '#' is display-only on the sheet, Database table and delete confirmation; ids are stored bare (D-01)"
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#e2e boot asserts '#' metaId and bare stored ids; database table renders '#' + id"
        status: pass
    human_judgment: false
  - id: D3
    description: "Save never overwrites: a colliding id regenerates while the old entry is kept, overlapping saves serialize to one entry, and the button confirms 'Saved as #<new id>' ('Saved Locally as #...' when the cloud refuses) before restoring its label (D-02, D-03, T-12-04)"
    requirement: INV-04
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#hand-typed id that already exists is replaced on save with a visible new id"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#cloud-refused save flashes Saved Locally with the regenerated id"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#two save clicks before the first finishes add one entry"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#button label returns to its original text after two flashes within 1400ms"
        status: pass
    human_judgment: false
  - id: D4
    description: "Print and Export PDF of an invoice identical to its saved copy keep its id and add no history entry; an edited one is saved under a new id with the 'Saved as #' notice (D-11)"
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#print twice on an unchanged invoice keeps one entry and the same id"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#edit then print saves under a new id and shows the Saved as notice"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#loaded invoice exports under its own id without a new entry"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#print queued behind an unfinished save produces one entry"
        status: pass
    human_judgment: false

# Metrics
duration: ~30min (approximate)
completed: 2026-12-30
status: complete
commits: 5
plan_head_before: 01fac54f6e13170448cb4655998ddc36fdf5f123
plan_head_after: 059a232a2298772a0c78998cd7394e395939ae26
---

# Phase 12 Plan 02: Invoice ID Format and Save Integrity Summary

**MONXYYX invoice ids with history-aware monthly numbering, collision-safe serialized saves that never overwrite, 'Saved as #<id>' confirmations, and unchanged reprints that keep their id**

## Performance

- **Duration:** ~30 min (approximate — session start not recorded; first task commit 17:03 +05:30)
- **Started:** 2026-12-30T11:33:28Z (first task commit, lower bound)
- **Completed:** 2026-12-30T11:40:00Z
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments

- New invoice id format `MONXYYX` (INV-03): month letters, random leading digit(s), 2-digit monthly sequence taken above the highest found in the cloud counter and this month's history, random trailing digit; sequence below 100 gets one leading digit, 100+ gets two. Old-style ids are never read with the new digit positions.
- History-aware numbering (INV-04): only whole-number sequences count, old-ID reads bounded to 3 sequence digits and scoped to the matching month, so legacy entries cannot skew the next number.
- Save never overwrites (D-02, T-12-04): a colliding id regenerates via `N.generateInvoiceId`, the field/sheet/chip update to the new id, the old entry is kept, and saves run on a page-level chain so overlapping clicks cannot clobber each other.
- Confirmation UX (D-03): the Save button flashes 'Saved as #<new id>' ('Saved Locally as #...' when the cloud refuses), disables during the save, and restores its original label via `dataset.label`.
- Unchanged reprints (D-11): Print and Export PDF pass `reuseUnchanged`; when the live invoice matches its stored copy by content fingerprint, the id is kept and no entry is added. An edited invoice saves under a new id with the 'Saved as #' notice.

## Task Commits

Each task was committed atomically:

1. **Task 1: New invoice id format with history-aware numbering** (tracer) — `af0bdff` (feat)
2. **Task 2: Save never overwrites** — `0f84b00` (test, RED) + `00ac7f4` (feat, GREEN)
3. **Task 3: Unchanged reprint keeps the id** — `480511d` (test, RED) + `059a232` (feat, GREEN)

**Plan metadata:** captured by the final `docs(12-02)` commit (SUMMARY + STATE + ROADMAP + REQUIREMENTS).

_Note: Tasks 2-3 are TDD tasks with red-green commit pairs._

## Files Created/Modified

- `luminosity/scripts/invoices/state.js` — `generateInvoiceId(isoDate, target)`: history-aware sequence scan, old-ID regex bounded to 3 digits and month-scoped, safe-integer guard, 10 random combos per sequence, `seq`/`seqMonth` recorded on the summary.
- `luminosity/scripts/invoices/data.js` — `saveChain` serialization, `writeInvoiceToHistory` with collision regeneration and `reuseUnchanged` content-fingerprint check (`invoiceContent`); same-id filter removed.
- `luminosity/scripts/invoices/form.js` — Save handler disables the button, flashes 'Saved as #<id>' / 'Saved Locally as #<id>', re-enables in `finally`; `flashButton` stores the original label in `dataset.label`.
- `luminosity/scripts/invoices/export.js` — Print and Export PDF handlers pass `{ reuseUnchanged: true }` and show the 'Saved as #' notice only when the id was reassigned.
- `tests/invoices/app.test.cjs` — 14 new/updated tests: id shapes, sequence bumps, collision retry, save-never-overwrites, serialization, label restore, PDF filename after regeneration, unchanged-reprint behaviors.

## Decisions Made

- Old-style id regex `^MON(\d{2,3})\d{2}$` bounded to 3 sequence digits and only scanned when the entry's month matches the target month (T-12-05) — legacy ids cannot feed the new sequence.
- The save chain captures `N.invoice` at call time and resets on rejection — an in-flight invoice switch cannot misdirect a write, and one failed save cannot block later ones.
- `invoiceContent` fingerprint uses fixed key order and excludes `id`/`idSeq`/item metadata — stored and freshly merged objects compare equal regardless of key order.
- Per the plan, the PDF filename test reads the id dynamically from `#invoiceIdInput` (the second export uses the regenerated id now shown in the field).

## Deviations from Plan

None - plan executed exactly as written. TDD red-green commit pairs follow the canonical tdd.md contract, not a deviation.

## Issues Encountered

None. Baseline was green (21/21) before edits; each RED failed exactly the intended tests (6 for Task 2, 4 for Task 3) with no collateral failures.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Invoice ids are now stable, collision-safe and history-aware; later phases can rely on `generateInvoiceId` and the save chain.
- The Database view (12-01 scope) already renders ids with a display '#' consistent with D-01.
- No blockers.

## Self-Check: PASSED

- All 5 modified source/test files and this SUMMARY exist.
- All 5 task commits (`af0bdff`, `0f84b00`, `00ac7f4`, `480511d`, `059a232`) are ancestors of HEAD.
- Coverage classified: 4/4 deliverables auto-covered, 0 errors (`uat.classify-coverage`).

---
*Phase: 12-invoicing-fixes*
*Completed: 2026-12-30*