---
status: testing
phase: 12-invoicing-fixes
source: [12-VERIFICATION.md]
started: 2026-12-30T12:17:20Z
updated: 2026-12-30T12:17:20Z
---

## Current Test

number: 1
name: Re-run database/schema.sql in the Supabase SQL Editor, then set a project to Pending on one device and reload the Tracker on another
expected: |
  The pending_date column exists and the recorded Pending day syncs across devices; the invoice date is the Pending day
awaiting: user response

## Tests

### 1. Re-run database/schema.sql in the Supabase SQL Editor, then set a project to Pending on one device and reload the Tracker on another
expected: The pending_date column exists and the recorded Pending day syncs across devices; the invoice date is the Pending day
result: [pending]

### 2. In the browser, set both localStorage and sessionStorage incoming_project keys to broken text, open Invoice Studio, dismiss the notice with the close button and with the keyboard, then reload
expected: The error notice appears once, is dismissible, does not auto-hide, and no notice shows after reload (stores were cleared)
result: [pending]

### 3. With no logo, and again after Remove logo: open the A4 sheet preview, the Defaults settings preview and an exported PDF
expected: All three show the dark box with a centred, unclipped gold 'L' — never the app's brand image or company initials
result: [pending]

### 4. Trigger the corrupt-handoff sticky notice and inspect the close button; resize below 900px
expected: Close button is right-floated, at least 32x32px on desktop and 44x44px under the max-width 900px toast block
result: [pending]

### 5. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): project saves are not blocked and the recorded Pending date is not erased when the live database lacks pending_date
expected: upsertProjectRows retries once without the column (tests/core/db.test.cjs L938-1032); mapDbToProject(row, prior) keeps the cached day on pull (L1037) and realtime (L1082)
result: [pending]

### 6. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): no already-saved invoice date is ever changed
expected: Handoff only dates newly generated invoices (modals.js L82); writeInvoiceToHistory never rewrites an existing entry; tests/invoices/app.test.cjs L654 asserts existing entries stay byte-identical
result: [pending]

### 7. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): saving never overwrites, renames or drops an existing history entry
expected: Collision regenerates a fresh id and keeps the old entry (data.js L253-262); tests assert distinct ids after two saves (L715, L757)
result: [pending]

### 8. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): an unchanged invoice reprinted is not counted twice in billed totals
expected: reuseUnchanged returns true without writing when the content fingerprint matches (data.js L245-252); test L785 asserts one entry and the same id after two prints
result: [pending]

### 9. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): discarding a corrupt handoff never deletes or overwrites the saved draft or invoice history
expected: The corrupt path only clears the two staging keys and shows the notice (app.js L253-262); test L1147 asserts the seeded draft is restored unchanged
result: [pending]

### 10. Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): no app brand image or company initials appear as a studio invoice logo when none is uploaded
expected: renderLogoImage appends a literal 'L' span, never initials() (state.js L257-272); unsafe data URLs are rejected (L252-255, L279-281); tests L919, L954, L971
result: [pending]

## Summary

total: 10
passed: 0
issues: 0
pending: 10
skipped: 0
blocked: 0

## Gaps