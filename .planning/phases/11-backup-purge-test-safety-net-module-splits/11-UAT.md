---
status: testing
phase: 11-backup-purge-test-safety-net-module-splits
source: [11-06-SUMMARY.md]
started: 2026-12-30T02:27:57Z
updated: 2026-12-30T06:56:32Z
---

## Current Test

number: 1
name: Sign in at /luminosity/login (run `vercel dev` in the repo root first)
expected: |
  Tracker loads and the cloud indicator shows connected
awaiting: user response

## Tests

Cross-cutting (all steps): run `vercel dev` in the repo root (a plain static server has no /api) with DevTools Console open. Throughout: no console error or 404 that production does not also show.

### 1. Sign in at /luminosity/login
expected: Tracker loads and the cloud indicator shows connected
result: [pending]

### 2. Add, edit and delete a test project and a test client; reload
expected: Changes persist after reload
result: [pending]

### 3. Open a project in Invoice Studio, save the invoice, open it from the history list, export CSV and PDF
expected: The invoice is prefilled from the project, saved, listed, and both files download
result: [pending]

### 4. In the Reminders tray enable push alerts, send a test, change both preferences, disable
expected: A notification arrives and the preferences survive a reload
result: [pending]

### 5. At /admin unlock, create a test user, reset its password, disable and enable it, delete it, reload, then Lock Console
expected: Each action shows its toast, the reload keeps the console unlocked, locking returns to the gate and the page is styled as before; compare anything odd with the current production site, which still runs the unsplit files
result: [pending]

### 6. Residual-exposure closure (11-01 backstop): submit D:/Codespace/Luminosity-purge-safety/github-support-request.txt at support.github.com; ask GitHub to delete or detach refs/pull/1..3/head, run GC and clear cached views; confirm before publishing v0.1.3-alpha
expected: GitHub-side pull-request refs no longer serve the pre-purge commits; only then publish the rewritten v0.1.3-alpha branch
result: [pending]

### 7. Safety-folder decision: after the data is no longer needed, delete D:/Codespace/Luminosity-purge-safety (bundle, backup copies, stash patch still contain client data)
expected: User decides when and whether to remove the out-of-repo safety copy; until then it must not be committed or shared
result: [pending]

### 8. unverified-prohibition — human review recommended: 11-02 'MUST NOT use real client data or real secret values as test fixtures' and 'MUST NOT weaken, skip or delete an existing assertion to make a suite pass'
expected: Human spot-check of tests/core, tests/invoices, tests/admin fixtures confirms no real client data and no weakened assertions
result: [pending]

## Summary

total: 8
passed: 0
issues: 0
pending: 8
skipped: 0
blocked: 0

## Gaps
