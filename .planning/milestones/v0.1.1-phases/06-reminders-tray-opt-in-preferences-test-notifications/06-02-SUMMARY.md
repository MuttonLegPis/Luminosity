---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
plan: 02
status: complete
subsystem: ui
tags: [web-push, reminders-tray, opt-in, state-machine, accessibility]
requires:
  - assets/js/push.js
  - assets/js/tracker-reminders.js
  - tracker.html
provides:
  - assets/js/push-tray-state.js
  - Device notifications section in #remindersTray
  - Bell dot indicator (#remindersPushDot) in #remindersBtn
  - tests/push-tray.test.cjs
affects:
  - tracker.html
  - assets/js/tracker-reminders.js
tech-stack:
  added: []
  patterns:
    - Pure IIFE state mapper with CommonJS guard for Node unit testing
    - Optimistic toggle UI with spinner and revert-on-failure inline error
    - Fixed copy table rendered via textContent (no innerHTML injection)
key-files:
  created:
    - assets/js/push-tray-state.js
    - tests/push-tray.test.cjs
  modified:
    - assets/js/tracker-reminders.js
    - tracker.html
key-decisions:
  - "Device notifications section uses scoped inline styles in tracker.html to avoid modifying files outside plan scope (assets/css/tracker.css untouched)."
  - "Retry action in error state calls LuminosityPush.reconcile({ reason: 'retry' }) and keeps #pushMasterToggle enabled for direct recovery."
  - "Bell dot (#remindersPushDot) positioned at bottom-right of #remindersBtn so it stays visually distinct from #remindersBadge count at top-right."
requirements-completed: [PREF-01, PREF-02]
actuals:
  tokens: 9444
  tasks: 3
  commits: 3
plan_head_before: de27d87d111c1184cd893f44321601d010738838
plan_head_after: 3cac57464e44e870c2aca026cc08c149fe287f17
completed: 2026-12-23
---

# Phase 06 Plan 02: Tray Opt-In UI Summary

**Pure seven-state push tray mapper, optimistic master device toggle with inline error/retry, and unobtrusive bell dot indicator wired into the Reminders tray.**

## Tasks Executed

| Task | Name | Commit | Key Files |
| --- | --- | --- | --- |
| 1 | Master toggle end-to-end (tracer) | `611ba0d` | `assets/js/push-tray-state.js`, `assets/js/tracker-reminders.js`, `tracker.html`, `tests/push-tray.test.cjs` |
| 2 | Seven-state guidance copy and disabled behavior (TDD) | `a649181` | `assets/js/tracker-reminders.js`, `tests/push-tray.test.cjs` |
| 3 | Bell dot and tray hint + static wiring tests | `3cac574` | `tracker.html`, `assets/js/tracker-reminders.js`, `tests/push-tray.test.cjs` |

## What Was Built

- **`assets/js/push-tray-state.js`**: IIFE exposing `window.LuminosityPushTrayState.deriveTrayState` (and `module.exports` for Node tests). Enforces strict priority order (`unsupported` > `ios-install` > `denied` > `error` > `enabled` > `granted-not-enabled` > `default`). Returns `{ id, toggleOn, toggleDisabled, message, actionHint }`, with `toggleOn: true` strictly when `permission === 'granted' && subscribed && serverSynced` and `toggleDisabled: true` for `unsupported`, `ios-install`, and `denied`. All 7 states carry distinct non-empty guidance copy.
- **`tracker.html`**:
  - Added `#deviceNotificationsSection` at the top of `#remindersTray`, above `#remindersList` and the lead-time bar, with master switch (`role="switch"`, `aria-checked`), spinner (`#pushToggleSpinner`), status line (`#pushStatusText`), one-line action hint (`#pushActionHint`), inline error row (`#pushErrorRow`, `#pushErrorText`), and Retry button (`#pushRetryBtn`).
  - Added `#remindersPushDot` inside `#remindersBtn`, visually separate from `#remindersBadge`.
  - Loaded `assets/js/push-tray-state.js` immediately before `assets/js/tracker-reminders.js`.
  - Added minimal scoped `<style>` rules matching existing CSS custom properties.
- **`assets/js/tracker-reminders.js`**:
  - Renders the device notifications section and bell dot using `textContent` only (mitigating T-06-06).
  - Handles `#pushMasterToggle` click: optimistic ON + spinner then `LuminosityPush.subscribe()` inside the click gesture (D-04, D-05), reverting with inline error on failure; when ON, calls `LuminosityPush.unsubscribe()` (D-06).
  - Handles `#pushRetryBtn` click: calls `LuminosityPush.reconcile({ reason: 'retry' })`.
  - Re-renders on `studio:push-state-change` and on tray open.
  - Bell dot is hidden when derived state is `enabled` or `unsupported`, and shown otherwise (D-03).
  - Zero `Notification.requestPermission` call sites added.
- **`tests/push-tray.test.cjs`**: 9 unit/static tests covering state priority, strict `enabled` gating, optimistic ON/spinner, revert-on-failure inline error, OFF unsubscribe, `studio:push-state-change` re-render, distinct 7-state copy and disabled flags, error retry calling `reconcile({ reason: 'retry' })`, bell dot visibility across all 7 states, and static wiring/no-`requestPermission` assertions.

## Verification Results

- Task 1: `node --test tests/push-tray.test.cjs` — 5/5 passed
- Task 2 (TDD):
  - RED: `node --test tests/push-tray.test.cjs` — 6/7 passed, 1 failed (retry handler missing)
  - GREEN: `node --test tests/push-tray.test.cjs` — 7/7 passed
- Task 3: `npm run test:push` — 75/75 passed (0 failed, 0 skipped)

## Deviations from Plan

- Scoped CSS for the new tray section and bell dot was placed inline in `tracker.html` rather than editing `assets/css/tracker.css` to stay strictly within `files_modified` (and aligned with `06-CONTEXT.md`).
- In `tests/push-tray.test.cjs`, the retry argument assertion checks `length` and `.reason === 'retry'` rather than `assert.deepEqual` due to `vm.runInContext` cross-realm object prototype differences.

## Threat Model Check

- **T-06-05 (permission prompt):** No `requestPermission` call in `assets/js/tracker-reminders.js` or `assets/js/push-tray-state.js`; verified by static test.
- **T-06-06 (innerHTML status text):** All status, hint, and error strings are rendered via `textContent` from fixed copy table or error string.
- **T-06-SC (npm installs):** No packages added or modified.

## Known Stubs

None.

## Self-Check: PASSED

- Created/modified files verified: `assets/js/push-tray-state.js`, `assets/js/tracker-reminders.js`, `tracker.html`, `tests/push-tray.test.cjs`.
- Commits verified: `611ba0d`, `a649181`, `3cac574`.
- Full test suite green: `npm run test:push` (75/75 passing).
