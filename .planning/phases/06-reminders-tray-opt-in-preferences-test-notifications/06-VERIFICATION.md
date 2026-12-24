---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
verified: 2026-12-24T03:57:30Z
status: human_needed
score: 4/4 must-haves verified
covered_files:
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-01-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-01-SUMMARY.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-02-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-02-SUMMARY.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-03-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-03-SUMMARY.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-04-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-04-SUMMARY.md
  - api/push/preferences.js
  - api/push/test.js
  - assets/js/push-tray-state.js
  - assets/js/push.js
  - assets/js/tracker-reminders.js
  - tests/push-preferences.test.cjs
  - tests/push-test-endpoint.test.cjs
  - tests/push-tray-prefs.test.cjs
  - tests/push-tray.test.cjs
  - tracker.html
covered_digest: "v4:sha256:46426027eb973e8063c950ea5553e9a1084bc0c87aaf2ce1622872cd62b24819"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 2/4
  gaps_closed:
    - "The Reminders tray clearly distinguishes and guides users through every state (default, granted-not-enabled, enabled, denied, unsupported, iOS needs Home Screen install, and server/reconnect error) without ever prompting automatically on page load."
    - "Users can independently toggle Shoot & Delivery Reminders and Payment / Invoice Due alerts (default ON once enabled), with preferences and detected browser IANA timezone persisted per user in cloud storage and enforced server-side."
  gaps_remaining: []
  regressions: []
deferred:
  - truth: "Server-side enforcement of Shoot & Delivery and Payment / Invoice Due toggles and stored IANA timezone during scheduled daily push dispatch."
    addressed_in: "Phase 7"
    evidence: "Phase 7 success criteria 1-3: daily scheduled Vercel serverless dispatcher evaluates Shoot & Delivery and Payment / Invoice Due alerts respecting user toggles and computing 'today' in each user's stored IANA timezone."
human_verification:
  - test: "Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable 'Device notifications' in #remindersTray on both, then click 'Send Test Notification' on one device."
    expected: "Button disables with spinner while in flight, resolves with 'Sent to 2 devices', and a real OS notification ('Test Notification' — 'Luminosity notifications are working') arrives on both devices even if both per-type toggles are OFF."
    why_human: "End-to-end VAPID delivery through browser push services (FCM/APNs/Mozilla) and OS notification display cannot be verified programmatically in Node unit tests."
  - test: "Open /tracker in regular iOS Safari (16.4+, not installed) and open the Reminders tray; then add Luminosity to the Home Screen, reopen from the Home Screen icon, and enable 'Device notifications'."
    expected: "Regular Safari shows the bell dot and the 'Install Luminosity on your Home Screen...' / 'Share > Add to Home Screen' guidance with toggle disabled; after installing and reopening, the toggle is enabled and grants push notifications on tap."
    why_human: "Real iOS WebKit standalone / PushManager gating requires physical iOS hardware or simulator."
---

# Phase 06: Reminders Tray Opt-In, Preferences & Test Notifications Verification Report

**Phase Goal:** Users can confidently opt in or out on each device from the Reminders bell/tray, see honest permission and iOS install status, configure independent alert types in the cloud, and verify delivery with a real test push.
**Verified:** 2026-12-24T03:57:30Z
**Status:** human_needed
**Re-verification:** Yes — after gap closure (`06-04`)

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Clicking the master device notification toggle in `#remindersTray` (pinned at top above `#remindersList`) requests browser permission only inside the user click gesture, flips optimistically with a spinner, subscribes and registers with the server, reverts with an inline error on failure, and displays ON only when permission is granted, a local `PushSubscription` exists, and server registration succeeded; turning it OFF removes only the current device. | ✓ VERIFIED | Quick regression check passed: `tests/push-tray.test.cjs` & `tests/push-client.test.cjs` pass; `tracker-reminders.js` unchanged since prior verification; zero `requestPermission` calls outside `subscribe()`. |
| 2 | The Reminders tray clearly distinguishes and guides users through every state (`default`, `granted-not-enabled`, `enabled`, `denied`, `unsupported`, `ios-install`, and `error`), shows a bell dot when not enabled/unsupported plus a one-line tray hint, and never prompts automatically on page load. | ✓ VERIFIED | **Gap closed (`a9f963c`):** `assets/js/push-tray-state.js:53-57` now evaluates `if (iosNeedsInstall)` before `else if (!supported)`. Non-standalone iOS Safari (`{ status: 'ios-needs-install', supported: false, iosNeedsInstall: true }`) resolves to `'ios-install'` with `toggleDisabled: true`, `Share > Add to Home Screen` hint, and `#remindersPushDot` visible, while genuinely unsupported browsers stay `'unsupported'` with `#remindersPushDot` hidden. Verified by updated assertions in `tests/push-tray.test.cjs:214-216, 313, 396-403`. |
| 3 | Users can independently toggle **Shoot & Delivery Reminders** and **Payment / Invoice Due** alerts (default ON once enabled, shown indented only when device is ON), with preferences and detected browser IANA timezone persisted per user in cloud storage via `GET/PUT /api/push/preferences` (400 on invalid timezone or non-boolean toggles). | ✓ VERIFIED | **Gap closed (`085e3a3`):** `api/push/preferences.js:18` now isolates push preferences under `PREFS_KV_KEY = 'push:prefs'`, completely separate from `assets/js/tracker-state.js`'s `REMINDERS_PREFS_KEY = 'reminders:prefs'` (confirmed untouched at lines 15, 858, 880, 897). Cross-module `node:vm` regression test in `tests/push-preferences.test.cjs:267-405` proves `TrackerApp.saveReminderPrefs()` never clobbers `push:prefs` and `PUT /api/push/preferences` never clobbers `reminders:prefs`. (Server-side dispatch enforcement deferred to Phase 7.) |
| 4 | Clicking **Send Test Notification** (visible only when device is ON) dispatches a real privacy-safe `test` push through `POST /api/push/test` (bypassing type toggles and daily dedupe), debounces while in flight with 5s cooldown (`429`), and reports accurate sent device count or clear zero-subscription (`404`) / unconfigured (`503`) / delivery failure (`502`) errors via `textContent`. | ✓ VERIFIED | Quick regression check passed: `tests/push-test-endpoint.test.cjs` (7/7) & `tests/push-tray-prefs.test.cjs` (10/10) pass; `api/push/test.js` and `assets/js/push.js` unchanged since prior verification. |

**Score:** 4/4 truths verified (0 present, behavior-unverified)

### Deferred Items

| # | Item | Addressed In | Evidence |
| --- | --- | --- | --- |
| 1 | Server-side enforcement of Shoot & Delivery and Payment / Invoice Due toggles and stored IANA timezone during scheduled daily push dispatch | Phase 7 | Phase 7 success criteria 1–3: daily scheduled Vercel serverless dispatcher evaluates Shoot & Delivery and Payment / Invoice Due alerts respecting user toggles and computing "today" in each user's stored IANA timezone. |

### Advisory (New Scope, Unevidenced)

None.

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `api/push/test.js` | Authenticated `POST /api/push/test` handler with cooldown and accurate counts | ✓ VERIFIED | Unchanged; 7/7 tests passing in `tests/push-test-endpoint.test.cjs`. |
| `api/push/preferences.js` | Authenticated `GET/PUT /api/push/preferences` handler persisting `{shoot, payment, timezone}` in `studio_kv` under `'push:prefs'` | ✓ VERIFIED | 216 lines, `PREFS_KV_KEY = 'push:prefs'` (isolated from `tracker-state.js`'s `'reminders:prefs'`), 6/6 tests passing in `tests/push-preferences.test.cjs`. |
| `assets/js/push-tray-state.js` | Pure 7-state tray mapper `LuminosityPushTrayState.deriveTrayState` | ✓ VERIFIED | 94 lines, checks `if (iosNeedsInstall)` before `else if (!supported)` at lines 53–57, loaded before `tracker-reminders.js`. |
| `assets/js/push.js` | Client `sendTest()`, `getPreferences()`, `savePreferences()`, `syncTimezone()` | ✓ VERIFIED | Unchanged; verified by `tests/push-client.test.cjs` & `tests/push-tray-prefs.test.cjs`. |
| `assets/js/tracker-reminders.js` | Tray push controls, optimistic toggle, retry, per-type switches, Send Test button, bell dot | ✓ VERIFIED | Unchanged; verified by `tests/push-tray.test.cjs` & `tests/push-tray-prefs.test.cjs`. |
| `tracker.html` | `#deviceNotificationsSection` at top of `#remindersTray`, `#remindersPushDot` in `#remindersBtn`, `#pushEnabledOptions` hidden by default, script order | ✓ VERIFIED | Unchanged; static wiring assertions pass. |
| `tests/push-test-endpoint.test.cjs` | Unit tests for `POST /api/push/test` | ✓ VERIFIED | 7/7 passing. |
| `tests/push-preferences.test.cjs` | Unit & cross-module regression tests for `GET/PUT /api/push/preferences` | ✓ VERIFIED | 6/6 passing, including `tracker-state.js` `saveReminderPrefs()` non-clobbering regression test. |
| `tests/push-tray.test.cjs` | Unit & static wiring tests for tray state and master toggle | ✓ VERIFIED | 9/9 passing, including realistic non-standalone iOS Safari fixture (`supported: false, iosNeedsInstall: true, status: 'ios-needs-install'`). |
| `tests/push-tray-prefs.test.cjs` | Unit, UI, and static tests for preferences, timezone sync, and Send Test | ✓ VERIFIED | 10/10 passing. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `api/push/test.js` | `api/_lib/push.js` | `sendPushToUser` + `buildNotificationPayload({ alertType: 'test' })` | ✓ WIRED | Verified at `api/push/test.js`. |
| `api/push/preferences.js` | `public.studio_kv` | Service-role REST GET/POST upsert `on_conflict=user_id,key` with `key = 'push:prefs'` | ✓ WIRED | Isolated from `tracker-state.js`'s `'reminders:prefs'`; cross-module test passes. |
| `assets/js/tracker-reminders.js` | `assets/js/push.js` | `LuminosityPush` API + `studio:push-state-change` | ✓ WIRED | Verified by `tests/push-tray.test.cjs` & `tests/push-tray-prefs.test.cjs`. |
| `assets/js/push-tray-state.js` | `tracker.html` | `<script src="assets/js/push-tray-state.js">` loaded before `tracker-reminders.js` | ✓ WIRED | Verified by static wiring test. |
| `assets/js/push.js` | `api/push/preferences.js` | Bearer-authenticated `GET`/`PUT /api/push/preferences` | ✓ WIRED | Verified by `tests/push-tray-prefs.test.cjs`. |
| `assets/js/push.js` | `api/push/test.js` | Bearer-authenticated `POST /api/push/test` | ✓ WIRED | Verified by `tests/push-tray-prefs.test.cjs`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `api/push/test.js` | `result` (`sent`, `total`, `failed`, `pruned`) | `sendPushToUser()` querying `public.push_subscriptions` + `webPushClient.sendNotification()` | Yes | ✓ FLOWING |
| `api/push/preferences.js` | `stored` (`shoot`, `payment`, `timezone`) | `GET/POST /rest/v1/studio_kv` (`key = 'push:prefs'`) | Yes (isolated from `reminders:prefs`) | ✓ FLOWING |
| `assets/js/tracker-reminders.js` | `derived` (`id`, `toggleOn`, `message`, `actionHint`) | `LuminosityPush.getState()` -> `deriveTrayState()` | Yes (iOS Safari resolves to `ios-install`) | ✓ FLOWING |
| `assets/js/tracker-reminders.js` | `prefsState` (`shoot`, `payment`) | `LuminosityPush.getPreferences()` -> `GET /api/push/preferences` | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Full push test suite (`tests/push-*.test.cjs`) | `npm run test:push` | 86/86 tests passed, 0 failed, 0 skipped (3.23s) | ✓ PASS |

### Probe Execution

No phase-declared or conventional `scripts/*/tests/probe-*.sh` probes exist for Phase 06.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| PREF-01 | `06-02-PLAN.md` | Master device toggle in Reminders bell/tray, gesture-only permission prompt, ON only when granted + subscribed + serverSynced, OFF removes current device only | ✓ SATISFIED | `tracker.html`, `assets/js/tracker-reminders.js`, `assets/js/push.js`, `tests/push-tray.test.cjs` |
| PREF-02 | `06-02-PLAN.md`, `06-04-PLAN.md` | Accurately renders all 7 permission/availability states including iOS Home Screen install without auto-prompting on load | ✓ SATISFIED | `assets/js/push-tray-state.js:53-57` evaluates `iosNeedsInstall` before `!supported`; verified by `tests/push-tray.test.cjs`. |
| PREF-03 | `06-01-PLAN.md`, `06-03-PLAN.md`, `06-04-PLAN.md` | Independent Shoot & Delivery and Payment / Invoice Due toggles (default ON) + IANA timezone persisted per user in cloud | ✓ SATISFIED | `api/push/preferences.js:18` uses isolated `studio_kv` key `'push:prefs'`; verified by `tests/push-preferences.test.cjs` cross-module regression test. (Server-side dispatch enforcement deferred to Phase 7.) |
| PREF-04 | `06-01-PLAN.md`, `06-03-PLAN.md` | Send Test Notification button triggers real server push (bypassing toggles & daily dedupe) with accurate sent device count or clear error | ✓ SATISFIED | `api/push/test.js`, `assets/js/push.js`, `assets/js/tracker-reminders.js`, `tests/push-test-endpoint.test.cjs`, `tests/push-tray-prefs.test.cjs` |

No orphaned requirements found in `REQUIREMENTS.md` for Phase 06.

### Anti-Patterns Found

None. Both prior blockers (`push-tray-state.js` priority inversion and `studio_kv` key collision) are resolved. No `TBD`/`FIXME`/`XXX` debt markers or `console.log` statements found in Phase 06 files.

### Human Verification Required

All automated checks and gap closures pass (`4/4`). Two live hardware/multi-device checks remain for human verification:

#### 1. Real Two-Device Push Delivery via Send Test Notification
**Test:** Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in `#remindersTray` on both, then click "Send Test Notification" on one device.
**Expected:** Button disables with spinner while in flight, resolves with `"Sent to 2 devices"`, and a real OS notification (`Test Notification` — `"Luminosity notifications are working"`) arrives on both devices even if both per-type toggles are OFF.
**Why human:** End-to-end VAPID delivery through browser push services (FCM/APNs/Mozilla) and OS notification display cannot be verified programmatically in Node unit tests.

#### 2. Real iOS Safari Non-Standalone vs Home Screen PWA Flow
**Test:** Open `/tracker` in regular iOS Safari (16.4+, not installed) and open the Reminders tray; then add Luminosity to the Home Screen, reopen from the Home Screen icon, and enable "Device notifications".
**Expected:** Regular Safari shows the bell dot and the `"Install Luminosity on your Home Screen..."` / `"Share > Add to Home Screen"` guidance with toggle disabled; after installing and reopening, the toggle is enabled and grants push notifications on tap.
**Why human:** Real iOS WebKit `standalone` / `PushManager` gating requires physical iOS hardware or simulator.

### Gaps Summary

No automated gaps remain. Both gaps from the initial verification (`06-VERIFICATION.md` at `2026-12-24T03:45:00Z`) are closed and verified by code inspection and `npm run test:push` (86/86 passing). Phase 06 is ready pending the two live hardware/multi-device human verification checks above.

---

_Verified: 2026-12-24T03:57:30Z_
_Verifier: the agent (gsd-verifier)_
