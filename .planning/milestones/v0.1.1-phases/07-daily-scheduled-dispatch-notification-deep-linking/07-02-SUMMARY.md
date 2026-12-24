---
phase: 07-daily-scheduled-dispatch-notification-deep-linking
plan: 02
subsystem: notification-deep-linking
tags: [web-push, deep-linking, service-worker, auth, ios-pwa]
requires: [07-01]
provides:
  - Cold-start ?project=<id> preservation across auth redirects and login (with localStorage fallback)
  - Shared-device cleanup of pending deep-link project ID on logout
  - tracker-app.js consumePendingDeepLinkProject(), openDeepLinkedProject(), and SW notification-click handler
  - tests/push-deeplink.test.cjs
affects: [assets/js/auth.js, index.html, assets/js/tracker-app.js]
tech-stack:
  added: []
  patterns: [safe-id-allowlist, history-replaceState-strip, postMessage-warm-tab-focus]
key-files:
  created:
    - tests/push-deeplink.test.cjs
  modified:
    - assets/js/auth.js
    - index.html
    - assets/js/tracker-app.js
key-decisions:
  - "Persist pending deep-link project ID in localStorage['luminosity:pending_project_id'] (plus ?project=<id> URL param) so iOS Home Screen standalone PWA cold starts survive login"
  - "Clear luminosity:pending_project_id only on consume or explicit logout, never inside clearSession()"
  - "Never call acknowledgeReminder or mutate reminders:prefs.dismissed on notification click"
requirements-completed: [NAV-01, NAV-02]
completed: 2026-12-24
---

# Phase 07 Plan 02: Notification Deep-Linking & Cold-Start Preservation Summary

**Implemented warm-tab and cold-start Web Push notification deep-linking into Tracker projects with iOS Home Screen fallback, deleted-project toast handling, and zero auto-acknowledgement.**

## What Was Built
- Updated `assets/js/auth.js` with `capturePendingProjectFromUrl()`, `getPendingProjectId()`, and `clearPendingProject()`. `requireSession()` preserves valid `?project=<id>` targets across redirects to `index.html?project=<id>` and `localStorage`, while `logout()` clears the pending target for shared-device safety.
- Updated `index.html` to capture `?project=<id>` on `pageshow` and forward to `tracker.html?project=<id>` after successful login.
- Updated `assets/js/tracker-app.js` with `consumePendingDeepLinkProject()` (stripping `?project=` via `history.replaceState` after consuming), `openDeepLinkedProject(projectId, alertType)` (ignoring `alertType === 'test'`, showing `'That project is no longer available.'` toast when missing/deleted, never mutating `reminders:prefs.dismissed`), and a `navigator.serviceWorker` `message` listener for `luminosity:notification-click`.
- Created `tests/push-deeplink.test.cjs` covering NAV-01 and NAV-02.

## Verification
- `node --test tests/push-deeplink.test.cjs` — 4/4 tests passed (combined with Wave 1: 102/102 in `npm run test:push`).
