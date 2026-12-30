---
status: testing
phase: 11-backup-purge-test-safety-net-module-splits
source: [11-06-SUMMARY.md]
started: 2026-12-30T02:27:57Z
updated: 2026-12-30T02:27:57Z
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

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps
