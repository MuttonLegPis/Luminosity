---
phase: 12-invoicing-fixes
plan: 03
subsystem: invoicing
tags: [handoff, toast, browser-storage, logo, tdd, vanilla-js]

# Dependency graph
requires:
  - phase: 12-invoicing-fixes
    provides: "12-01 db layer: StudioDB kv store (landed earlier this phase)"
  - phase: 12-invoicing-fixes
    provides: "12-02 invoice id format and save integrity (landed earlier this phase)"
provides:
  - "Non-silent Tracker staging: error toast keeps the user on the Tracker when a project cannot be staged (modals.js)"
  - "Invoice Studio corrupt-handoff reporting: sticky dismissible error notice, both staging stores cleared, valid copy never hidden (app.js, form.js)"
  - "L-box logo fallback for empty or unsafe logos on sheet, Defaults preview and PDF (state.js, invoices.css)"
affects: [verify-work, print/export flows, future handoff features]

# Actuals (#2632) — pairs with the plan's `estimate` (55000 tokens, 3 tasks, confidence low)
actuals:
  tokens: 37000
  basis: touched
  tasks: 3
  commits: 5

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-store try blocks with a staged flag: one successful write stages the handoff, only double failure blocks (D-09)"
    - "readStaged shape gate: a staged copy counts only when it parses to a non-null, non-array object with a string title"
    - "Sticky notice mode on showInvoiceNotice: no auto-hide timer, prepended dismiss button; the next textContent assignment drops it"
    - "TDD red-green commit pairs per task (test(12-03) -> feat(12-03))"

key-files:
  created: []
  modified:
    - luminosity/scripts/tracker/modals.js
    - luminosity/scripts/invoices/app.js
    - luminosity/scripts/invoices/form.js
    - luminosity/scripts/invoices/state.js
    - luminosity/styles/invoices.css
    - tests/tracker/handoff.test.cjs
    - tests/invoices/app.test.cjs

key-decisions:
  - "One successful store write counts as staged; the handoff is blocked only when both stores reject the payload, and storage that throws on read is treated as no handoff (as before) (D-09)"
  - "An object without a string title and the empty string '' are corrupt; when no valid copy exists the corrupt copies are cleared from both stores and reported with a sticky notice — invoice:draft and history are never touched (D-10, T-12-08)"
  - "The empty-logo fallback is the literal letter 'L' via span.mono (not initials()), so one renderLogoImage edit covers the sheet, the Defaults preview and the PDF clone (INV-02, D-07, D-08)"

patterns-established:
  - "Error toasts own their own removal timer, so absence-of-navigation asserts check for the 360ms timer, not an empty timer list"
  - "Notice close buttons are created per call and dropped by the next textContent assignment, so no stale dismiss button survives a new notice"

requirements-completed: [INV-05, INV-02]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "Tracker handoff is non-silent: a missing project or both stores rejecting the payload keeps the user on the Tracker with an error toast; one successful store write still stages the payload and navigates (D-09)"
    requirement: INV-05
    verification:
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs#an unknown project id stages nothing, reports an error and navigates nowhere"
        status: pass
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs#PINNED (INV-05): both stores throwing keeps the Tracker put with an error toast"
        status: pass
      - kind: unit
        ref: "tests/tracker/handoff.test.cjs#PINNED (INV-05): only localStorage throwing still stages the session copy and navigates"
        status: pass
    human_judgment: false
  - id: D2
    description: "Invoice Studio reports a corrupt handoff: every malformed staged payload (unparseable, array, null, non-string, missing title, empty string) triggers the fixed sticky dismissible error notice and clears both staging stores; a valid copy is never hidden by a corrupt one; the saved draft and history are untouched (D-10)"
    requirement: INV-05
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#PINNED (INV-05): every malformed staged payload is reported, cleared from both stores, and the page boots"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#a corrupt copy never hides a valid one: the valid payload applies and no error notice shows"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#the corrupt-handoff notice is sticky: no auto-hide timer and the close button dismisses it"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#a seeded draft is restored unchanged after a corrupt handoff"
        status: pass
    human_judgment: false
  - id: D3
    description: "With no uploaded logo, an unsafe logo, or after Remove logo, the sheet, the Defaults preview and the exported PDF show the 'L' box (span.mono, literal L) instead of the app's brand image, whatever the company name; re-rendering leaves exactly one child (INV-02, D-07, D-08)"
    requirement: INV-02
    verification:
      - kind: unit
        ref: "tests/invoices/app.test.cjs#INV-02: an empty logo renders the L box on the sheet and in settings (PDF clones the sheet)"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#INV-02: Remove logo clears the stored logo and both previews show the L box"
        status: pass
      - kind: unit
        ref: "tests/invoices/app.test.cjs#settings merge onto defaults; unsafe logo data URLs rejected, safe ones kept"
        status: pass
    human_judgment: false
  - id: D4
    description: "Visual rendering of the sticky notice (close button placement, >=32px tap target, 44px on mobile) and the L glyph in the 48px settings preview box"
    verification: []
    human_judgment: true
    rationale: "CSS presentation is not covered by the vm-based unit tests; a human should confirm the notice and L box render correctly in a browser (including the exported PDF)."

# Metrics
duration: ~10min
completed: 2026-12-30
status: complete
commits: 5
plan_head_before: b6970d9e27dedb2e1a3635b1cc71feb792fb7921
plan_head_after: fd2078be426efa7a29527c520ab817142434325a
---

# Phase 12 Plan 03: Non-Silent Handoff and Logo Fallback Summary

**A broken Tracker→Invoice Studio handoff now speaks up on both pages (error toast on the Tracker, sticky dismissible notice on the invoice page), and an empty or unsafe logo shows the 'L' box instead of the app's brand mark**

## Performance

- **Duration:** ~10 min (started 11:42:00Z, last task commit 11:50:15Z)
- **Started:** 2026-12-30T11:42:00Z
- **Completed:** 2026-12-30T11:51:00Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments

- Non-silent Tracker staging (INV-05, D-09): a missing project shows 'That project no longer exists. Nothing was sent to Invoice Studio.' and a double store failure shows 'Could not send the project to Invoice Studio: browser storage is unavailable or full.' — in both cases the user stays on the Tracker. One successful store write still stages and navigates; the payload title is always a string.
- Corrupt-handoff reporting (INV-05, D-10): the invoice page shape-checks every staged copy (non-null, non-array object with a string title; '' is corrupt). With no valid copy, both staging stores are cleared and a sticky error notice explains nothing was imported, with a dismiss close button (no 5.5s auto-hide). A valid copy always wins; a corrupt one never hides it; invoice:draft and history are never touched.
- L-box logo fallback (INV-02, D-07, D-08): renderLogoImage renders span.mono 'L' for empty or unsafe logos instead of the brand image — one edit covers the sheet, the Defaults preview and the PDF (which clones the sheet DOM). The 48px settings preview gets a 20px glyph.
- Test coverage grew from 303 to 308 passing tests (7 suites): the two INV-05 throwing-storage characterization tests and the two brand-fallback logo tests were rewritten to the new behavior, plus five new behavior tests.

## Task Commits

Each task was committed atomically:

1. **Task 1: Tracker stays put and reports a failed handoff** (tracer) — `f8d16ad` (fix)
2. **Task 2: Invoice page reports and clears a corrupt handoff** — `5f340d4` (test, RED) + `62d1b92` (feat, GREEN)
3. **Task 3: Empty logo renders the L box** — `5c7324d` (test, RED) + `fd2078b` (feat, GREEN)

**Plan metadata:** captured by the final `docs(12-03)` commit (SUMMARY + STATE + ROADMAP + REQUIREMENTS).

_Note: Tasks 2-3 are TDD tasks with red-green commit pairs._

## Files Created/Modified

- `luminosity/scripts/tracker/modals.js` — `openInInvoiceGenerator`: error toast for a missing project; per-store try blocks with a staged flag, error toast + early return when neither store accepts the payload; `title: p.title || ''`.
- `luminosity/scripts/invoices/app.js` — `readStaged` shape gate inside the staging read; corrupt copies cleared via `clearIncomingProjectStaging` and reported through the sticky notice when no valid copy exists.
- `luminosity/scripts/invoices/form.js` — `showInvoiceNotice(message, variant, sticky)`: sticky mode skips the hide timer and prepends a `button.toast-close` (aria-label 'Dismiss notice', '×') that hides the notice.
- `luminosity/scripts/invoices/state.js` — `renderLogoImage`: safe data URLs still render their img; everything else renders `span.mono` with the literal 'L'.
- `luminosity/styles/invoices.css` — `.invoice-toast .toast-close` (float right, inherited color, 18px, >=32x32; 44x44 under max-width 900px) and `#settingsLogoPreview .mono { font-size: 20px; }`.
- `tests/tracker/handoff.test.cjs` — unknown-id test now asserts the error toast and the absence of the 360ms navigation timer; the throwing-storage PINNED test split into both-stores-fail (stays put) and one-store-fails (still navigates).
- `tests/invoices/app.test.cjs` — malformed-payload characterization rewritten over six corrupt shapes; new tests for mixed valid/corrupt copies, the sticky notice + close button, seeded-draft survival, the empty-logo L box, and the rewritten remove-logo/unsafe-logo expectations.

## Decisions Made

- Plan edges chosen by hand where the plan left them open (flagged assumption): one successful store write counts as staged; an object without a string title AND the empty string '' are corrupt; storage that throws on read is treated as no handoff (unchanged behavior).
- `JSON.stringify(payload)` stays inside each store's try block — payload is small and the old error-handling shape is preserved.
- The close button is created per notice call and dropped by the next `textContent` assignment, so no dismiss button survives a new notice; `prepend` is used because the page must not disturb the notice's text node order.
- The empty-logo fallback is the literal 'L' via `span.mono`, not `initials()` — the box must not depend on the company name (D-08), and the static markup already shows `<span class="mono">L</span>`.
- "Exactly one child after re-render" is structurally guaranteed: `renderLogoImage` clears via `textContent = ''` before a single append; tests assert the visible child.

## Deviations from Plan

None - plan executed exactly as written. TDD red-green commit pairs follow the canonical tdd.md contract, not a deviation.

## Issues Encountered

None. Baseline was green before edits; each RED failed exactly the intended tests (3 for Task 2, 3 for Task 3) with no collateral failures. The tracker harness has no `requestAnimationFrame`, so the error toast gets its 'show' class synchronously — asserted via `h.toasts`, not timing.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- The handoff is now observable end to end: failures speak up on both pages, corrupt staging self-heals (clear + report), and a valid copy always wins.
- Later phases can rely on `readStaged`'s shape contract (string title) and on `showInvoiceNotice`'s sticky mode.
- No blockers.

---
*Phase: 12-invoicing-fixes*
*Completed: 2026-12-30*

## Self-Check: PASSED

- All 7 modified source/test files and this SUMMARY exist.
- All 5 task commits (`f8d16ad`, `5f340d4`, `62d1b92`, `5c7324d`, `fd2078b`) are ancestors of HEAD.
- Full suite green: 308 tests / 7 suites / 0 failures (`npm test`).
- Coverage classified: 3/4 deliverables auto-covered, D4 routed to human judgment, 0 errors (`uat.classify-coverage`).