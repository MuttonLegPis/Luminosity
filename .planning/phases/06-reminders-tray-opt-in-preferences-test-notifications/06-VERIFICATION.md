---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
verified: 2026-12-24T03:45:00Z
status: gaps_found
score: 2/4 must-haves verified
covered_files:
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-01-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-01-SUMMARY.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-02-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-02-SUMMARY.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-03-PLAN.md
  - .planning/phases/06-reminders-tray-opt-in-preferences-test-notifications/06-03-SUMMARY.md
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
covered_digest: "v4:sha256:4fde5afcab8c097f7d1d2778e071a08a3ec952dbefdc94db82b745185d89c901"
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "The Reminders tray clearly distinguishes and guides users through every state (default, granted-not-enabled, enabled, denied, unsupported, iOS needs Home Screen install, and server/reconnect error) without ever prompting automatically on page load."
    status: failed
    reason: "deriveTrayState() checks !supported before iosNeedsInstall, misclassifying real non-standalone iOS Safari (where PushManager/Notification are absent so push.js emits { status: 'ios-needs-install', supported: false, iosNeedsInstall: true }) as 'unsupported' instead of 'ios-install' and hiding the bell dot."
    artifacts:
      - path: "assets/js/push-tray-state.js"
        issue: "Lines 53-57 check `if (!supported)` before `else if (iosNeedsInstall)`, inverting the priority in `assets/js/push.js:601-612`."
      - path: "tests/push-tray.test.cjs"
        issue: "Line 191 asserts the inverted priority (`{ supported: false, iosNeedsInstall: true } -> 'unsupported'`) and uses a synthetic `{ supported: true, iosNeedsInstall: true }` fixture."
    missing:
      - "Evaluate `if (iosNeedsInstall)` before `else if (!supported)` in `assets/js/push-tray-state.js` so `{ status: 'ios-needs-install', supported: false, iosNeedsInstall: true }` resolves to `'ios-install'`."
      - "Update `tests/push-tray.test.cjs` to assert that real iOS Safari state (`supported: false, iosNeedsInstall: true, status: 'ios-needs-install'`) maps to `'ios-install'` with `#remindersPushDot` visible."
  - truth: "Users can independently toggle Shoot & Delivery Reminders and Payment / Invoice Due alerts (default ON once enabled), with preferences and detected browser IANA timezone persisted per user in cloud storage and enforced server-side."
    status: failed
    reason: "api/push/preferences.js stores {shoot, payment, timezone, updatedAt} under public.studio_kv key 'reminders:prefs', which is the same key overwritten verbatim by tracker-state.js saveReminderPrefs() with only {leadDays, dismissed}. Changing lead time (1d/3d/7d/14d) or acknowledging/restoring any reminder in #remindersTray erases persisted shoot, payment, and timezone preferences from cloud storage."
    artifacts:
      - path: "api/push/preferences.js"
        issue: "Shares `PREFS_KV_KEY = 'reminders:prefs'` with `assets/js/tracker-state.js` (`REMINDERS_PREFS_KEY = 'reminders:prefs'`)."
      - path: "assets/js/tracker-state.js"
        issue: "Lines 744-765 (`normalizeReminderPrefs`) strip all keys except `leadDays` and `dismissed`, and lines 873-889 (`saveReminderPrefs`) overwrite `studio_kv` row `reminders:prefs` via `StudioDB.storeSet`."
    missing:
      - "Isolate push preferences in their own `studio_kv` key (e.g. `push:prefs` in `api/push/preferences.js`) so `tracker-state.js` reminder lead-time/dismissal writes can never clobber `shoot`/`payment`/`timezone` (or preserve unknown fields in `tracker-state.js` `saveReminderPrefs`, though a separate key avoids client/server last-write-wins races)."
      - "Add a regression test verifying that saving lead-time or acknowledging a reminder does not erase persisted push preferences or timezone."
deferred:
  - truth: "Server-side enforcement of Shoot & Delivery and Payment / Invoice Due toggles and stored IANA timezone during scheduled daily push dispatch."
    addressed_in: "Phase 7"
    evidence: "Phase 7 success criteria 1-3: daily scheduled Vercel serverless dispatcher evaluates Shoot & Delivery and Payment / Invoice Due alerts respecting user toggles and computing 'today' in each user's stored IANA timezone."
---

# Phase 06: Reminders Tray Opt-In, Preferences & Test Notifications Verification Report

**Phase Goal:** Users can confidently opt in or out on each device from the Reminders bell/tray, see honest permission and iOS install status, configure independent alert types in the cloud, and verify delivery with a real test push.
**Verified:** 2026-12-24T03:45:00Z
**Status:** gaps_found
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Clicking the master device notification toggle in `#remindersTray` (pinned at top above `#remindersList`) requests browser permission only inside the user click gesture, flips optimistically with a spinner, subscribes and registers with the server, reverts with an inline error on failure, and displays ON only when permission is granted, a local `PushSubscription` exists, and server registration succeeded; turning it OFF removes only the current device. | ✓ VERIFIED | `tracker.html:259-276` places `#deviceNotificationsSection` before `#remindersList`; `assets/js/tracker-reminders.js:133-197` flips `aria-checked` optimistically, shows `#pushToggleSpinner`, calls `LuminosityPush.subscribe()` inside the click handler, reverts with `#pushErrorText` on failure, and calls `LuminosityPush.unsubscribe()` when turning OFF; `assets/js/push-tray-state.js:60` enforces `permission === 'granted' && subscribed && serverSynced`; zero `requestPermission` calls outside `subscribe()`. Verified by `tests/push-tray.test.cjs` & `tests/push-client.test.cjs`. |
| 2 | The Reminders tray clearly distinguishes and guides users through every state (`default`, `granted-not-enabled`, `enabled`, `denied`, `unsupported`, `ios-install`, and `error`), shows a bell dot when not enabled/unsupported plus a one-line tray hint, and never prompts automatically on page load. | ✗ FAILED | **BLOCKER:** `assets/js/push-tray-state.js:53-57` checks `if (!supported)` before `else if (iosNeedsInstall)`. On real non-standalone iOS Safari (16.4+), `PushManager`/`Notification` are absent until Home Screen installation, so `assets/js/push.js:601-612` (`reconcile()`) emits `{ status: 'ios-needs-install', supported: false, iosNeedsInstall: true }`. `deriveTrayState()` misclassifies this as `'unsupported'` instead of `'ios-install'` and hides `#remindersPushDot`. |
| 3 | Users can independently toggle **Shoot & Delivery Reminders** and **Payment / Invoice Due** alerts (default ON once enabled, shown indented only when device is ON), with preferences and detected browser IANA timezone persisted per user in cloud storage via `GET/PUT /api/push/preferences` (400 on invalid timezone or non-boolean toggles). | ✗ FAILED | **BLOCKER:** `api/push/preferences.js:18` stores `{ shoot, payment, timezone, updatedAt }` in `public.studio_kv` under `key = 'reminders:prefs'`, colliding with `assets/js/tracker-state.js:15` (`REMINDERS_PREFS_KEY = 'reminders:prefs'`). `tracker-state.js:744-765` (`normalizeReminderPrefs`) strips all fields except `{ leadDays, dismissed }` and `saveReminderPrefs()` (`tracker-state.js:873-889`) overwrites the entire `studio_kv` row via `StudioDB.storeSet('reminders:prefs', payload)` (`assets/js/db.js:1825`). Any lead-time change or reminder acknowledge/restore in `#remindersTray` wipes `shoot`, `payment`, and `timezone` from cloud storage. |
| 4 | Clicking **Send Test Notification** (visible only when device is ON) dispatches a real privacy-safe `test` push through `POST /api/push/test` (bypassing type toggles and daily dedupe), debounces while in flight with 5s cooldown (`429`), and reports accurate sent device count or clear zero-subscription (`404`) / unconfigured (`503`) / delivery failure (`502`) errors via `textContent`. | ✓ VERIFIED | `api/push/test.js:1-133` validates `POST`, VAPID config (`503`), `authenticateRequest` (`401`/`403`), 5s per-user cooldown (`429` + `Retry-After`), sends privacy-safe `alertType: 'test'` via `sendPushToUser` without reading prefs or dedupe, returns `404` on 0 subs and `502` when `sent === 0`; `assets/js/push.js:1084-1143` deduplicates in-flight calls and enforces 5s client cooldown; `assets/js/tracker-reminders.js:273-314` renders count or verbatim error via `textContent`. Verified by `tests/push-test-endpoint.test.cjs` & `tests/push-tray-prefs.test.cjs`. |

**Score:** 2/4 truths verified (0 present, behavior-unverified)

### Deferred Items

| # | Item | Addressed In | Evidence |
| --- | --- | --- | --- |
| 1 | Server-side enforcement of Shoot & Delivery and Payment / Invoice Due toggles and stored IANA timezone during scheduled daily push dispatch | Phase 7 | Phase 7 success criteria 1–3: daily scheduled Vercel serverless dispatcher evaluates Shoot & Delivery and Payment / Invoice Due alerts respecting user toggles and computing "today" in each user's stored IANA timezone. |

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `api/push/test.js` | Authenticated `POST /api/push/test` handler with cooldown and accurate counts | ✓ VERIFIED | 133 lines, substantive, wired from `assets/js/push.js:1104`, tested by `tests/push-test-endpoint.test.cjs` (7/7 pass). |
| `api/push/preferences.js` | Authenticated `GET/PUT /api/push/preferences` handler persisting `{shoot, payment, timezone}` in `studio_kv` | ⚠️ COLLISION | 215 lines, substantive and tested in isolation (5/5 pass), but collides on `studio_kv` key `'reminders:prefs'` with `assets/js/tracker-state.js` `saveReminderPrefs()`. |
| `assets/js/push-tray-state.js` | Pure 7-state tray mapper `LuminosityPushTrayState.deriveTrayState` | ✗ BUGGY | 94 lines, loaded in `tracker.html:990` before `tracker-reminders.js:991`, but checks `!supported` before `iosNeedsInstall`, breaking real iOS Safari detection. |
| `assets/js/push.js` | Client `sendTest()`, `getPreferences()`, `savePreferences()`, `syncTimezone()` | ✓ VERIFIED | Lines 1084–1220 implement all 4 methods with bearer auth, in-flight dedupe, cooldown, and boot-time timezone sync (`initOnBoot`). |
| `assets/js/tracker-reminders.js` | Tray push controls, optimistic toggle, retry, per-type switches, Send Test button, bell dot | ✓ VERIFIED | Lines 30–357 implement all tray interactions using `textContent` only; zero `requestPermission` calls. |
| `tracker.html` | `#deviceNotificationsSection` at top of `#remindersTray`, `#remindersPushDot` in `#remindersBtn`, `#pushEnabledOptions` hidden by default, script order | ✓ VERIFIED | Lines 248–310 and 990–991 match all layout and script-ordering requirements. |
| `tests/push-test-endpoint.test.cjs` | Unit tests for `POST /api/push/test` | ✓ VERIFIED | 7/7 passing. |
| `tests/push-preferences.test.cjs` | Unit tests for `GET/PUT /api/push/preferences` | ✓ VERIFIED | 5/5 passing (does not cover interaction with `tracker-state.js`). |
| `tests/push-tray.test.cjs` | Unit & static wiring tests for tray state and master toggle | ⚠️ MISLEADING | 9/9 passing, but line 191 asserts the buggy `{ supported: false, iosNeedsInstall: true } -> 'unsupported'` priority. |
| `tests/push-tray-prefs.test.cjs` | Unit, UI, and static tests for preferences, timezone sync, and Send Test | ✓ VERIFIED | 10/10 passing. |

### Key Link Verification

| From | To | Via | Status | Details |
| --- | --- | --- | --- | --- |
| `api/push/test.js` | `api/_lib/push.js` | `sendPushToUser` + `buildNotificationPayload({ alertType: 'test' })` | ✓ WIRED | Verified at `api/push/test.js:5-9, 64-80`. |
| `api/push/preferences.js` | `public.studio_kv` | Service-role REST GET/POST upsert `on_conflict=user_id,key` | ⚠️ PARTIAL | Wired at `api/push/preferences.js:100-175`, but shares key `'reminders:prefs'` with `assets/js/tracker-state.js` which overwrites the row without preserving push fields. |
| `assets/js/tracker-reminders.js` | `assets/js/push.js` | `LuminosityPush.getState/subscribe/unsubscribe/reconcile/sendTest/getPreferences/savePreferences/syncTimezone` + `studio:push-state-change` | ✓ WIRED | Verified at `assets/js/tracker-reminders.js:62-357, 456-468`. |
| `assets/js/push-tray-state.js` | `tracker.html` | `<script src="assets/js/push-tray-state.js">` loaded before `tracker-reminders.js` | ✓ WIRED | Verified at `tracker.html:990-991`. |
| `assets/js/push.js` | `api/push/preferences.js` | Bearer-authenticated `GET`/`PUT /api/push/preferences` | ✓ WIRED | Verified at `assets/js/push.js:1145-1212`. |
| `assets/js/push.js` | `api/push/test.js` | Bearer-authenticated `POST /api/push/test` | ✓ WIRED | Verified at `assets/js/push.js:1084-1143`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| --- | --- | --- | --- | --- |
| `api/push/test.js` | `result` (`sent`, `total`, `failed`, `pruned`) | `sendPushToUser()` querying `public.push_subscriptions` + `webPushClient.sendNotification()` | Yes | ✓ FLOWING |
| `api/push/preferences.js` | `stored` (`shoot`, `payment`, `timezone`) | `GET/POST /rest/v1/studio_kv` (`key = 'reminders:prefs'`) | Yes, but clobbered by `tracker-state.js` | ⚠️ CLOBBERED |
| `assets/js/tracker-reminders.js` | `derived` (`id`, `toggleOn`, `message`, `actionHint`) | `LuminosityPush.getState()` -> `deriveTrayState()` | Misclassifies iOS Safari (`supported: false, iosNeedsInstall: true`) | ⚠️ MISCLASSIFIED |
| `assets/js/tracker-reminders.js` | `prefsState` (`shoot`, `payment`) | `LuminosityPush.getPreferences()` -> `GET /api/push/preferences` | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| --- | --- | --- | --- |
| Full push test suite (`tests/push-*.test.cjs`) | `npm run test:push` | 85/85 tests passed, 0 failed, 0 skipped (3.23s) | ✓ PASS |

### Probe Execution

No phase-declared or conventional `scripts/*/tests/probe-*.sh` probes exist for Phase 06.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| --- | --- | --- | --- | --- |
| PREF-01 | `06-02-PLAN.md` | Master device toggle in Reminders bell/tray, gesture-only permission prompt, ON only when granted + subscribed + serverSynced, OFF removes current device only | ✓ SATISFIED | `tracker.html:259-276`, `assets/js/tracker-reminders.js:133-197`, `assets/js/push.js:762-923`, `tests/push-tray.test.cjs` |
| PREF-02 | `06-02-PLAN.md` | Accurately renders all 7 permission/availability states including iOS Home Screen install without auto-prompting on load | ✗ BLOCKED | `assets/js/push-tray-state.js:53-57` misclassifies real non-standalone iOS Safari (`supported: false, iosNeedsInstall: true`) as `unsupported` instead of `ios-install`. |
| PREF-03 | `06-01-PLAN.md`, `06-03-PLAN.md` | Independent Shoot & Delivery and Payment / Invoice Due toggles (default ON) + IANA timezone persisted per user in cloud | ✗ BLOCKED | `assets/js/tracker-state.js` `saveReminderPrefs()` overwrites shared `studio_kv` key `'reminders:prefs'`, erasing `shoot`, `payment`, and `timezone` whenever lead time or reminder dismissals are saved. (Server-side dispatch enforcement deferred to Phase 7.) |
| PREF-04 | `06-01-PLAN.md`, `06-03-PLAN.md` | Send Test Notification button triggers real server push (bypassing toggles & daily dedupe) with accurate sent device count or clear error | ✓ SATISFIED | `api/push/test.js`, `assets/js/push.js:1084-1143`, `assets/js/tracker-reminders.js:273-314`, `tests/push-test-endpoint.test.cjs`, `tests/push-tray-prefs.test.cjs` |

No orphaned requirements found in `REQUIREMENTS.md` for Phase 06.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| --- | --- | --- | --- | --- |
| `assets/js/push-tray-state.js` | 53-57 | Priority inversion (`!supported` checked before `iosNeedsInstall`) | 🛑 Blocker | Breaks iOS Home Screen install guidance on every real non-standalone iOS Safari device. |
| `api/push/preferences.js` / `assets/js/tracker-state.js` | 18 / 15, 873-889 | Shared mutable `studio_kv` key (`reminders:prefs`) with unmerged client full-row overwrite | 🛑 Blocker | Silently wipes cloud push alert toggles and IANA timezone whenever user changes lead-time or acknowledges/restores a reminder. |

No `TBD`/`FIXME`/`XXX` debt markers or `console.log` statements found in Phase 06 files.

### Human Verification Required

Once the two blockers above are resolved, verify the following in live environments:

#### 1. Real Two-Device Push Delivery via Send Test Notification
**Test:** Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in `#remindersTray` on both, then click "Send Test Notification" on one device.
**Expected:** Button disables with spinner while in flight, resolves with `"Sent to 2 devices"`, and a real OS notification (`Test Notification` — `"Luminosity notifications are working"`) arrives on both devices even if both per-type toggles are OFF.
**Why human:** End-to-end VAPID delivery through browser push services (FCM/APNs/Mozilla) and OS notification display cannot be verified programmatically in Node unit tests.

#### 2. Real iOS Safari Non-Standalone vs Home Screen PWA Flow
**Test:** Open `/tracker` in regular iOS Safari (16.4+, not installed) and open the Reminders tray; then add Luminosity to the Home Screen, reopen from the Home Screen icon, and enable "Device notifications".
**Expected:** Regular Safari shows the bell dot and the `"Install Luminosity on your Home Screen..."` / `"Share > Add to Home Screen"` guidance with toggle disabled; after installing and reopening, the toggle is enabled and grants push notifications on tap.
**Why human:** Real iOS WebKit `standalone` / `PushManager` gating requires physical iOS hardware or simulator.

### Gaps Summary

Although all 85 automated Node tests in `npm run test:push` pass and the server endpoints, client API helpers, and tray DOM wiring are cleanly built, **two high-impact integration bugs block Phase 06 goal achievement**:

1. **iOS Safari state misclassification (`PREF-02`):** `assets/js/push-tray-state.js` checks `!supported` before `iosNeedsInstall`, inverting `assets/js/push.js`'s `reconcile()` contract. On real non-standalone iOS Safari where `PushManager`/`Notification` do not exist until Home Screen installation (`supported: false, iosNeedsInstall: true`), the tray renders `'unsupported'` instead of `'ios-install'` and hides the bell dot.
2. **Cloud preferences clobbering (`PREF-03`):** `api/push/preferences.js` shares `studio_kv` key `'reminders:prefs'` with `assets/js/tracker-state.js`. While the server merges on PUT, `tracker-state.js`'s `saveReminderPrefs()` strips all keys except `{ leadDays, dismissed }` and overwrites the entire `studio_kv` row whenever the user changes reminder lead time or acknowledges/restores a reminder, silently erasing `shoot`, `payment`, and `timezone`.

---

_Verified: 2026-12-24T03:45:00Z_
_Verifier: the agent (gsd-verifier)_
