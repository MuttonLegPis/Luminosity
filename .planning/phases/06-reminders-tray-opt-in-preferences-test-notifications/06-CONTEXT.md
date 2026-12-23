# Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications - Context

**Gathered:** 2026-12-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Users opt in/out of device Web Push from the Reminders bell/tray, see honest permission/iOS/server state, configure two independent alert toggles (Shoot & Delivery, Payment / Invoice Due) plus detected IANA timezone persisted per user in the cloud and enforced server-side, and verify delivery with a real Send Test Notification. Requirements: PREF-01, PREF-02, PREF-03, PREF-04. Scheduled dispatch and notification deep-linking are Phase 7.

</domain>

<decisions>
## Implementation Decisions

### Tray layout (discussed)
- **D-01:** Device-notification controls live in a NEW "Device notifications" section pinned at the TOP of the existing `#remindersTray`, above the shoot/delivery reminder list.
- **D-02:** Master device toggle row on top. The two per-type toggles (Shoot & Delivery Reminders, Payment / Invoice Due) appear indented beneath it ONLY when this device is ON. The Send Test Notification button sits at the bottom of the section (also only when ON).
- **D-03:** Discoverability is unobtrusive: a small dot on the header bell (`#remindersBtn` / `#remindersBadge` area) when this device is not yet enabled, plus a one-line hint inside the tray. No banners, popups, or modals, and never an automatic permission request.
- **D-04:** Enabling is optimistic: the master toggle flips immediately and shows a spinner on the row while permission + subscribe + server register run; on any failure it reverts to OFF with an inline error message.

### Carried forward (locked by ROADMAP / Phase 5)
- **D-05:** `Notification.requestPermission()` only inside the user's click gesture, never on load, SW registration, or reconcile (Phase 5 P2).
- **D-06:** Master toggle shows ON only when permission is granted AND a local `PushSubscription` exists AND server registration succeeded; turning OFF removes only the current device (`LuminosityPush.unsubscribe()`).
- **D-07:** Tray must distinguish states: default, granted-not-enabled, enabled, denied, unsupported, iOS needs Home Screen install, server/reconnect error (source: `LuminosityPush.getState()` in `assets/js/push.js`).
- **D-08:** Both per-type alerts default ON once enabled; prefs and detected IANA timezone persist per user in cloud storage and must be server-readable for Phase 7 enforcement.
- **D-09:** Send Test Notification dispatches through the server (bypasses type toggles and daily dedupe), debounces while in flight, and reports accurate sent device count or a clear failure/zero-subscription error. Payloads stay privacy-safe (no PII/balances).

### the agent's Discretion
Not discussed; planner/researcher decide, honoring the locked decisions above:
- State-guidance copy/depth for each of the seven states (inline status line + one action recommended as the default pattern).
- Preference storage mechanism (`studio_kv` key such as `reminders:prefs`-style vs a new table) and timezone update policy (auto-detect on login recommended); must be readable by the service-role dispatcher.
- Send Test cooldown length, result message wording, test notification text, and the server endpoint shape (extends existing `api/_lib/push.js` `sendPushToUser` with alert type `test`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Roadmap & requirements
- `.planning/ROADMAP.md` - Phase 6 goal and success criteria
- `.planning/REQUIREMENTS.md` - PREF-01..PREF-04
- `.planning/PROJECT.md` - milestone v0.1.1 goals

### Phase 5 foundation
- `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-CONTEXT.md` - locked push decisions
- `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-VERIFICATION.md` - verified behaviors and prohibitions
- `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-UAT.md` - deferred Test 2 (real two-device push); can be exercised once Send Test exists

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `assets/js/push.js` - `window.LuminosityPush`: `getState()`, `subscribe()`, `unsubscribe()`, `reconcile({reason})`, `isIosNeedsInstall()`, `initOnBoot()`
- `assets/js/tracker-reminders.js` - `toggleRemindersTray()` already calls `LuminosityPush.reconcile({reason:'tray-open'})`; header bell `#remindersBtn`, `#remindersBadge`, tray `#remindersTray`
- `api/_lib/push.js` - `sendPushToUser`, `buildNotificationPayload` (alert titles include `test`), `getVapidConfig`; `api/_lib/auth.js` - `authenticateRequest`; `api/push/subscriptions.js` - endpoint pattern
- `assets/js/db.js` `StudioDB.storeGet/storeSet` (`studio_kv`) with `reminders:prefs` key already used for dismissed reminders (`tracker-app.js`, `T.REMINDERS_PREFS_KEY`)

### Established Patterns
- Delegated `data-action` handlers (no inline `on*=`), escapeHTML for rendered strings, CSP-safe markup
- CommonJS Vercel `api/*.js`, fail closed on auth/profile errors, tests under `tests/*.test.cjs` run via `npm run test:push`

### Integration Points
- New Send Test endpoint under `api/push/` reusing `authenticateRequest` + `sendPushToUser`
- Tray section rendered by `tracker-reminders.js`; styles in `tracker.html`

</code_context>

<specifics>
## Specific Ideas

- Tray section is top-of-tray with nested toggles; bell dot as the only nudge.

</specifics>

<deferred>
## Deferred Ideas

- Real two-device closed-app push verification (05-UAT Test 2) - run after Send Test exists.

</deferred>

---

*Phase: 06-reminders-tray-opt-in-preferences-test-notifications*
*Context gathered: 2026-12-24*
