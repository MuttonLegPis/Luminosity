---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
plan: 04
subsystem: push-notifications
tags:
  - gap-closure
  - web-push
  - ios-safari
  - preferences
  - studio_kv
status: complete
completed: 2026-12-24
key-files:
  created: []
  modified:
    - assets/js/push-tray-state.js
    - tests/push-tray.test.cjs
    - api/push/preferences.js
    - tests/push-preferences.test.cjs
requirements-completed:
  - PREF-02
  - PREF-03
commits:
  - a9f963c
  - 085e3a3
---

# Phase 06 Plan 04: Gap Closure Summary

Closed the two blocking verification gaps identified in `06-VERIFICATION.md`: non-standalone iOS Safari misclassification in `deriveTrayState()` (`PREF-02`) and `studio_kv` key collision between `/api/push/preferences` and `tracker-state.js` (`PREF-03`).

## Tasks Completed

| Task | Name | Commit | Files Modified |
| ---- | ---- | ------ | -------------- |
| 1 | Fix iOS Safari state priority in `push-tray-state.js` and update `push-tray.test.cjs` | `a9f963c` | `assets/js/push-tray-state.js`, `tests/push-tray.test.cjs` |
| 2 | Isolate cloud push preferences on `studio_kv` key `'push:prefs'` and add `tracker-state.js` regression test | `085e3a3` | `api/push/preferences.js`, `tests/push-preferences.test.cjs` |

## Changes Made

### Task 1 — iOS Safari State Priority (`PREF-02`, `D-03`, `D-07`)
- Reordered the first two conditional branches in `deriveTrayState()` inside [push-tray-state.js](file:///D:/Codespace/Luminosity/assets/js/push-tray-state.js) so `if (iosNeedsInstall)` is evaluated before `else if (!supported)`.
- Restores parity with `assets/js/push.js` `reconcile()`: real non-standalone iOS Safari (`{ status: 'ios-needs-install', supported: false, iosNeedsInstall: true }`) now resolves to `'ios-install'` with `toggleDisabled: true`, `Share > Add to Home Screen` guidance, and `#remindersPushDot` visible, while genuinely unsupported browsers (`{ status: 'unsupported', supported: false, iosNeedsInstall: false }`) stay `'unsupported'` with `#remindersPushDot` hidden.
- Updated priority, 7-state copy, and bell-dot assertions in [push-tray.test.cjs](file:///D:/Codespace/Luminosity/tests/push-tray.test.cjs) to exercise realistic non-standalone iOS Safari and unsupported fixtures.

### Task 2 — Cloud Push Preferences Isolation (`PREF-03`, `D-08`)
- Changed `PREFS_KV_KEY` in [preferences.js](file:///D:/Codespace/Luminosity/api/push/preferences.js) from `'reminders:prefs'` to `'push:prefs'` (keeping `handler.PREFS_KV_KEY` exported) and updated file/inline doc comments noting isolation from `assets/js/tracker-state.js`'s `'reminders:prefs'` row.
- Left `assets/js/tracker-state.js` untouched so its `'reminders:prefs'` key remains dedicated to `{ leadDays, dismissed }`.
- Updated `studio_kv` key assertions in [push-preferences.test.cjs](file:///D:/Codespace/Luminosity/tests/push-preferences.test.cjs) for `'push:prefs'` and added a cross-module `node:vm` regression test running real `assets/js/tracker-state.js` `saveReminderPrefs()` / `loadReminderPrefs()` against the same in-memory `studio_kv` store used by `api/push/preferences.js`.

## Verification Results

- Task 1 (`node --test tests/push-tray.test.cjs`): **9/9 pass, 0 fail, 0 skipped** (69.59 ms)
- Final (`npm run test:push` / `node --test tests/push-*.test.cjs`): **86/86 pass, 0 fail, 0 skipped** (3227.14 ms)
- `graphify update .`: completed (code graph up to date)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed VM realm prototype mismatch in cross-module test assertion**
- **Found during:** Task 2
- **Issue:** `assert.deepEqual(loadedReminderPrefs, { leadDays: 14, dismissed: {} })` failed under `node:assert/strict` because `loadedReminderPrefs` originated from the `node:vm` context's `Object.prototype`.
- **Fix:** Normalized `loadedReminderPrefs` via `JSON.parse(JSON.stringify(loadedReminderPrefs))` before strict deep equality comparison.
- **Files modified:** `tests/push-preferences.test.cjs`
- **Commit:** `085e3a3`

## Self-Check: PASSED

- Created/modified files verified on disk:
  - `assets/js/push-tray-state.js` — FOUND
  - `tests/push-tray.test.cjs` — FOUND
  - `api/push/preferences.js` — FOUND
  - `tests/push-preferences.test.cjs` — FOUND
- Commits verified in git history:
  - `a9f963c` — `fix(06-04): evaluate iosNeedsInstall before !supported in deriveTrayState`
  - `085e3a3` — `fix(06-04): isolate push preferences on studio_kv key push:prefs`
- Automated verification: `npm run test:push` exited 0 (86/86 pass, 0 fail, 0 skipped).
