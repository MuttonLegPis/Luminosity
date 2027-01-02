---
status: complete
phase: 15-quick-wins-ux-polish
source: 15-01-SUMMARY.md, 15-02-SUMMARY.md, 15-03-SUMMARY.md, 15-04-SUMMARY.md
started: 2027-01-02T09:37:14Z
updated: 2027-01-02T09:54:18Z
---

## Current Test

[testing complete]

## Tests

### 1. Tracker to Invoice Studio Autofill & Incomplete-Handoff Warning
expected: Launch Official Invoice from a complete project row and an incomplete project row. Complete project autofills all fields cleanly without overwriting studio defaults or showing "null"/"undefined"; incomplete project populates available fields and shows a non-blocking warning toast listing missing fields.
result: pass
notes: "User requested change: do not include project title in the line-item description — keep only deliverables in description in Invoice Studio."

### 2. Admin Reset Password Modal (Confirm Field, Validation & Live Reset)
expected: Open /admin, click Reset Password on a user, and confirm the modal shows New Password and Confirm New Password fields with independent visibility toggles, clean spacing, and readable #f87171 inline error text. Submitting mismatched passwords shows an inline error without calling the API and keeps both inputs; typing in either field clears the error. Submitting matching valid passwords (8+ chars) updates the password via Supabase Auth Admin API, closes the modal, clears/masks both fields, and shows a success toast.
result: pass

### 3. Loading States, Reduced Motion & PDF Export Exclusion
expected: Across Portal (/luminosity/login), Tracker (/luminosity/tracker), Invoice Studio (/luminosity/invoices), and Admin (/admin), shimmer skeleton rows, slim top progress bar, and button spinners appear during loading/sync/save/export and clear cleanly on success, empty, or error (no stuck spinners/skeletons; readable spinner contrast on gold mobile Export PDF button). With OS "Reduce motion" enabled, animations switch to static fallbacks. Exported A4 PDFs never include the top progress bar.
result: pass

## Summary

total: 3
passed: 3
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none yet]
