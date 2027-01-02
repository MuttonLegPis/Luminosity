---
phase: 15-quick-wins-ux-polish
plan: 01
subsystem: invoices-handoff
tags: [autofill, sanitization, handoff, tracker, invoices]
dependency_graph:
  requires: []
  provides:
    - Sanitized 13-key staging payload in Tracker handoff
    - Sanitized Invoice Studio hydration with ISO date validation
    - Case-insensitive savedClients fallback matching when clientId is absent
    - Non-blocking incomplete-handoff warning notices
  affects:
    - luminosity/scripts/tracker/modals.js
    - luminosity/scripts/invoices/app.js
tech-stack:
  added: []
  patterns:
    - Literal garbage-string sanitization ('null', 'undefined', 'NaN', whitespace-only)
    - UTC calendar round-trip ISO date validation (YYYY-MM-DD)
    - Case-insensitive savedClients fallback lookup
key-files:
  created:
    - .planning/phases/15-quick-wins-ux-polish/15-01-SUMMARY.md
  modified:
    - luminosity/scripts/tracker/modals.js
    - luminosity/scripts/invoices/app.js
    - tests/tracker/handoff.test.cjs
    - tests/invoices/app.test.cjs
decisions:
  - Updated the offline-draft handoff test seed to include clientName, deliverables, and payment so its exact warning-string check isolates the cloud-offline warning cleanly.
  - Preserved exact 13-key payload order and dual localStorage + sessionStorage staging semantics.
  - Combined cloud-offline and incomplete-handoff warnings into a single notice so neither overwrites the other.
metrics:
  completed: "2027-01-02"
  tasks_completed: 3
  tests_passed: 71
  tests_failed: 0
status: complete
coverage:
  - id: AUTO-01
    summary: "Sanitize Project Log -> Invoice Studio handoff payload and hydration, enforce ISO date precedence, and match savedClients case-insensitively when clientId is absent"
    verification:
      - command: "node --test tests/tracker/handoff.test.cjs tests/invoices/app.test.cjs"
        result: pass
    human_judgment: false
  - id: AUTO-02
    summary: "Surface non-blocking warning notice for incomplete valid handoffs while keeping corrupt payloads cleared with sticky error notice"
    verification:
      - command: "node --test tests/tracker/handoff.test.cjs tests/invoices/app.test.cjs"
        result: pass
    human_judgment: false
---

# Phase 15 Plan 01: Project Log -> Invoice Studio Autofill Hardening Summary

Hardened both sides of the Project Log -> Invoice Studio handoff (`AUTO-01`, `AUTO-02`) to strip literal garbage values, validate ISO dates with UTC calendar round-trip checks, recover client details via case-insensitive name match, and display non-blocking warning notices for incomplete handoffs without altering the 13-key payload contract or corrupt-handoff error handling.

## Accomplishments

- **Tracker handoff (`luminosity/scripts/tracker/modals.js`)**
  - Added local `sanitizeField(val)` to reject `null`, `undefined`, whitespace-only, and case-insensitive `'null'`, `'undefined'`, `'nan'`.
  - Added local `sanitizeISODate(val)` to validate `YYYY-MM-DD` with UTC calendar round-trip verification (rejecting dates like `'2026-02-31'`).
  - Applied sanitization across `clientId`, `title`, `clientName`, `company`, `phone`, `email`, `deliverables`, and `projectScope`.
  - Enforced `date` precedence: valid `pendingDate` -> valid `start` -> today's ISO date.
  - Guarded `payment` (`Number.isFinite` and `> 0`, else `0`) and `paid` (`Number.isFinite`, else `0`).
  - Preserved exact 13-key order (`projectId`, `clientId`, `title`, `clientName`, `company`, `phone`, `email`, `deliverables`, `projectScope`, `date`, `payment`, `paid`, `stagedAt`) and dual `localStorage` + `sessionStorage` writes.
- **Invoice Studio hydration (`luminosity/scripts/invoices/app.js`)**
  - Added local `sanitizeHandoffText(val)` and `sanitizeHandoffDate(val)` helpers matching Tracker rules.
  - Hardened `readStaged` to reject whitespace-only and literal `'null'`/`'undefined'`/`'nan'` `title` values as corrupt (keeping sticky error notice and staging cleanup).
  - Sanitized every incoming field during hydration, validated `N.invoice.date` with `N.todayISO()` fallback, guarded `incomingFee` and `advance` with `Number.isFinite`, and never mutated `N.settings`.
  - After `N.loadSavedClients()`, added exact case-insensitive trimmed name match fallback against `N.savedClients` when `N.invoice.clientId` is absent, filling `clientId` and any empty client contact fields.
  - Added `incompleteWarning` listing missing `'client name'`, `'project fee'`, and/or `'deliverables'`, displayed as a non-blocking `'warning'` notice when cloud draft commit succeeds or appended to the offline/error staged notice when cloud commit fails.
- **Tests (`tests/tracker/handoff.test.cjs`, `tests/invoices/app.test.cjs`)**
  - Added 3 new tests in `tests/tracker/handoff.test.cjs` covering garbage-string stripping with exact 13-key order, linked client sanitization + negative fee coercion, and ISO date precedence.
  - Updated 2 existing tests in `tests/invoices/app.test.cjs` (offline-draft seed and corrupt-plus-valid copy seed + `!is-error` assertion) and added 5 new tests covering garbage value sanitization + untouched studio defaults, invalid date fallback, case-insensitive `savedClients` fallback, non-blocking incomplete-handoff warning, and corrupt garbage/whitespace title handling.

## Verification

- `node --test tests/tracker/handoff.test.cjs tests/invoices/app.test.cjs`
  - **Result:** 71 passed, 0 failed (`240.6999ms`)
  - `tests/tracker/handoff.test.cjs`: 14 passed, 0 failed
  - `tests/invoices/app.test.cjs`: 57 passed, 0 failed

## Deviations from Plan

- **[Rule 1 - Test Alignment]** Updated `PINNED (INV-05): handoff with refusing cloud store still drafts locally and warns` in `tests/invoices/app.test.cjs` to seed `clientName`, `deliverables`, and `payment` so the exact warning string assertion continues to verify the cloud-offline warning cleanly without conflating it with the new incomplete-handoff warning.

## Git Status Note

Per orchestrator instructions, no `git add` or `git commit` commands were run so the orchestrator can commit Wave 1 plans atomically without `index.lock` collisions.

## Self-Check: PASSED

- All 4 owned files exist and pass tests.
- No files outside strict ownership were edited.
