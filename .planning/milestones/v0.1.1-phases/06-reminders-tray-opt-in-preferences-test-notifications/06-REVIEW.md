---
phase: 06-reminders-tray-opt-in-preferences-test-notifications
reviewed: 2026-12-24T03:45:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - api/push/test.js
  - api/push/preferences.js
  - assets/js/push-tray-state.js
  - assets/js/push.js
  - assets/js/tracker-reminders.js
  - tracker.html
  - tests/push-test-endpoint.test.cjs
  - tests/push-preferences.test.cjs
  - tests/push-tray.test.cjs
  - tests/push-tray-prefs.test.cjs
findings:
  critical: 1
  warning: 5
  info: 3
  total: 9
  necessity: 1
status: issues_found
---

# Phase 06: Code Review Report

**Reviewed:** 2026-12-24T03:45:00Z
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

Reviewed all Phase 06 serverless endpoints (`api/push/test.js`, `api/push/preferences.js`), client push/tray modules (`assets/js/push.js`, `assets/js/push-tray-state.js`, `assets/js/tracker-reminders.js`), markup/styles (`tracker.html`), and their `node:test` suites, cross-referencing `api/_lib/auth.js`, `api/_lib/push.js`, `assets/js/tracker-state.js`, `assets/js/db.js`, and `vercel.json`.

Security posture for Phase 06 is strong on authentication, user isolation, XSS (`textContent` used consistently for all dynamic push status/error/result strings), SSRF (delegated to `api/_lib/push.js`), and PII-free test payloads. However, **one critical data-loss bug (`CR-01`)** was found: `api/push/preferences.js` shares the `studio_kv` key `reminders:prefs` with `assets/js/tracker-state.js`, and `saveReminderPrefs()` strips and overwrites the row with only `{ leadDays, dismissed }`, silently erasing user push opt-outs (`shoot`, `payment`) and `timezone` whenever a user changes lead time or acknowledges a reminder. Five additional warnings cover preference-toggle concurrency races, stale UI error/result state, unhandled `unconfigured` server state, and premature test-push cooldown arming.

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: Shared `studio_kv` key `reminders:prefs` is clobbered by `saveReminderPrefs()`, wiping push preferences and timezone

**File:** `api/push/preferences.js:18,142-151` (interacting with `assets/js/tracker-reminders.js:483-544` and `assets/js/tracker-state.js:15,750-771,881-897`)
**Issue:** `api/push/preferences.js` persists `{ shoot, payment, timezone, updatedAt }` in `public.studio_kv` under `key = 'reminders:prefs'` and shallow-merges on `PUT` to avoid clobbering `leadDays` and `dismissed`. However, `assets/js/tracker-state.js` writes to the exact same `studio_kv` key (`REMINDERS_PREFS_KEY = 'reminders:prefs'`) inside `saveReminderPrefs()`, which is called by `setLeadDays()`, `acknowledgeReminder()`, and `restoreAcknowledgedReminders()` in `assets/js/tracker-reminders.js`. Because `normalizeReminderPrefs()` returns only `{ leadDays, dismissed }` and `saveReminderPrefs()` upserts `JSON.stringify(next)` via `StudioDB.storeSet('reminders:prefs', payload)` (`assets/js/db.js:1832-1840`), **any lead-time change or reminder acknowledgment silently wipes `shoot`, `payment`, `timezone`, and `updatedAt` from Supabase**. Opted-out alert types (`shoot: false` / `payment: false`) revert to `true` on the next read, and Phase 7 loses the user's IANA timezone.
**Fix:** Move push preferences to a dedicated `studio_kv` key (e.g., `push:prefs`) in `api/push/preferences.js` so client-side `StudioDB.storeSet('reminders:prefs', ...)` and server-side `PUT /api/push/preferences` never contend on the same row:
```js
// api/push/preferences.js
const PREFS_KV_KEY = 'push:prefs';
```
*(If keeping `reminders:prefs` is required for Phase 7 compatibility, `saveReminderPrefs()` in `assets/js/tracker-state.js` must read and preserve non-tracker keys before writing, though a separate key is strongly preferred to eliminate cross-writer lost-update races.)*

## Warnings

### WR-01: Concurrent per-type preference toggles can lose updates due to per-key `prefBusy` + non-atomic read-modify-write

**File:** `assets/js/tracker-reminders.js:222,242-272` & `api/push/preferences.js:130-177`
**Issue:** `tracker-reminders.js` guards clicks per key (`const prefBusy = { shoot: false, payment: false }`), allowing `Shoot & Delivery` and `Payment / Invoice Due` switches to dispatch two `PUT /api/push/preferences` requests concurrently (or overlap with `syncTimezone()`). Because `api/push/preferences.js:handlePut` performs a non-atomic `GET` -> merge -> `POST` upsert, two overlapping requests can both read `{ shoot: true, payment: true }` and the second write will overwrite the first write's change in Supabase while the UI shows both toggles OFF.
**Fix:** Serialize `savePreferences` requests in `assets/js/push.js` through a module-level promise queue (or use a single shared busy lock across both switches in `tracker-reminders.js`) so only one `PUT /api/push/preferences` runs at a time:
```js
// assets/js/push.js
let prefsWriteQueue = Promise.resolve();
function savePreferences(patch) {
  const run = () => savePreferencesInternal(patch);
  const next = prefsWriteQueue.then(run, run);
  prefsWriteQueue = next.catch(() => {});
  return next;
}
```

### WR-02: `loadPrefs()` races with `handlePrefToggle()` and overwrites local toggle state with defaults on fetch failure

**File:** `assets/js/tracker-reminders.js:234-240,456-460` & `assets/js/push.js:1179-1198`
**Issue:** Opening `#remindersTray` fires `loadPrefs()` asynchronously without tracking request order or disabling the preference switches. If a user toggles a switch before the initial `GET /api/push/preferences` finishes, the stale `GET` response overwrites `prefsState` and flips the switch back in the UI even though the `PUT` succeeded. Furthermore, `LuminosityPush.getPreferences()` returns `{ shoot: true, payment: true, timezone: null }` on network/server errors without an `ok` flag, so a transient GET failure silently resets the UI switches to ON.
**Fix:** Return `{ ok: true/false, shoot, payment, timezone }` from `getPreferences()` (or guard `loadPrefs()` with a mutation generation counter) so failed fetches preserve current `prefsState` and stale `GET` responses never clobber a newer user toggle:
```js
let prefsMutationSeq = 0;

async function loadPrefs() {
  if (!window.LuminosityPush || typeof window.LuminosityPush.getPreferences !== 'function') return;
  const seqAtStart = prefsMutationSeq;
  const p = await window.LuminosityPush.getPreferences();
  if (!p || p.ok === false || seqAtStart !== prefsMutationSeq) return;
  prefsState.shoot = p.shoot !== false;
  prefsState.payment = p.payment !== false;
  renderPrefs();
}
```

### WR-03: Server `unconfigured` push state is unhandled in `deriveTrayState()`, showing a broken toggle and permanent bell dot

**File:** `assets/js/push-tray-state.js:44-69` (interacting with `assets/js/push.js:615-628`)
**Issue:** When VAPID environment variables are not configured on the server, `LuminosityPush.reconcile()` emits `{ status: 'unconfigured', supported: true, pushConfigured: false, error: '' }`. `deriveTrayState()` does not handle `status === 'unconfigured'`, so it falls through to `'default'` (or `'granted-not-enabled'`) with `toggleDisabled: false` and displays `#remindersPushDot`. Clicking the toggle then fails with `'Web Push is not configured on this server.'`, transitioning to `'error'` with a Retry button that clears the error and loops back to `'default'`.
**Fix:** Handle `status === 'unconfigured'` in `deriveTrayState()` (either mapping it to `unsupported` or adding a dedicated disabled state) and hide `#remindersPushDot` when push is unconfigured on the server:
```js
const supported = s.supported !== false && status !== 'unsupported' && status !== 'unconfigured';
```

### WR-04: `lastInlinePushError` and `lastTestResultText` persist across unrelated state transitions

**File:** `assets/js/tracker-reminders.js:103-116,134-141,175-193,342-347`
**Issue:**
1. If `subscribe()` fails and sets `lastInlinePushError`, and the push state subsequently recovers to `enabled` via `studio:push-state-change` (e.g., background `reconcile` or service worker rotation sync), `lastInlinePushError` is never cleared, leaving a red error message displayed while the toggle is ON.
2. When a user sends a test notification (`lastTestResultText = 'Sent to 1 device'`), toggles notifications OFF, and toggles them back ON, `lastTestResultText` is never cleared and immediately displays the stale result.
**Fix:** Clear `lastInlinePushError = ''` when `derived.id === 'enabled'` (or in the `studio:push-state-change` handler on transition to `enabled`), and clear `lastTestResultText = ''` / `lastTestResultIsError = false` when toggling master push OFF/ON or closing the tray.

### WR-05: Per-user test-push cooldown in `api/push/test.js` is armed before checking for subscriptions and is instance-local only

**File:** `api/push/test.js:12-21,48-59,89-98`
**Issue:**
1. `lastTestSentByUser.set(auth.user.id, now)` is called at line 59 before `sendPushToUser` runs. If the user has 0 registered devices (`404`, zero push requests sent) or VAPID is unconfigured (`503`), the server still locks them out with `429` for 5 seconds on retry — inconsistent with `assets/js/push.js:1143-1155`, which only arms the client cooldown on `200` and `429`.
2. Because `lastTestSentByUser` is an in-memory `Map` in a Vercel Serverless Function, concurrent requests or cold starts across separate instances do not share the cooldown state.
**Fix:** Set `lastTestSentByUser.set(auth.user.id, now)` only after `result && result.total > 0` (or delete the entry when returning `404`/`503`). If strict cross-instance rate limiting is required, persist the cooldown timestamp in Supabase (`studio_kv` or a dedicated column/table).

## Info

### IN-01: Caught server errors are silently swallowed without logging in `api/push/test.js` and `api/push/preferences.js`

**File:** `api/push/test.js:113-117`, `api/push/preferences.js:204-208`
**Issue:** Both top-level `catch (_)` handlers return `502` without calling `console.error(...)`, making unexpected Supabase or `web-push` failures invisible in Vercel logs.
**Fix:** Log the error message safely (without tokens, endpoints, or PII) using `console.error('Push test handler error:', err && err.message ? err.message : err)` before returning `502`.

### IN-02: `LuminosityPush.savePreferences()` silently drops `timezone: null`

**File:** `assets/js/push.js:1207`
**Issue:** `api/push/preferences.js:76-78` explicitly supports `timezone: null` to clear a stored timezone, but `savePreferences(patch)` only forwards `typeof patch.timezone === 'string'`, silently omitting `null`.
**Fix:** Change the condition to `if (patch && (typeof patch.timezone === 'string' || patch.timezone === null)) body.timezone = patch.timezone;`.

### IN-03: Cargo-culted pattern — `MAX_COOLDOWN_ENTRIES` map pruning in a stateless serverless function

**File:** `api/push/test.js:11-21`
**Category:** necessity
**Issue:** `pruneCooldownMap` caps an in-memory `Map` at 1,000 entries inside a short-lived Vercel serverless function (`vercel.json` / `api/push/test.js`) for an admin-provisioned studio app, and only triggers once `size >= 1000`. Because serverless instances recycle and do not share memory, this cap adds branching without solving distributed rate limiting.
**Fix:** Remove if cooldown is moved to a durable store (see `WR-05`), or leave as a lightweight guard if single-instance in-memory throttling is intentionally retained.

---

_Reviewed: 2026-12-24T03:45:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
