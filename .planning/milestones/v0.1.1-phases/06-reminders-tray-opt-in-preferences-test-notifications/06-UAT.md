---
status: complete
phase: 06-reminders-tray-opt-in-preferences-test-notifications
source: [06-VERIFICATION.md]
started: 2026-12-24T03:58:00Z
updated: 2026-12-24T04:58:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Real Two-Device Push Delivery via Send Test Notification
expected: Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in #remindersTray on both, then click "Send Test Notification" on one device. Button disables with spinner while in flight, resolves with "Sent to 2 devices", and a real OS notification (Test Notification — "Luminosity notifications are working") arrives on both devices even if both per-type toggles are OFF.
result: issue
reported: "unable to reach studio push service on chrome and could not subscribe this push notifications on brave browser, using it through local host on vercel dev"
severity: blocker

### 2. Real iOS Safari Non-Standalone vs Home Screen PWA Flow
expected: Open /tracker in regular iOS Safari (16.4+, not installed) and open the Reminders tray; then add Luminosity to the Home Screen, reopen from the Home Screen icon, and enable "Device notifications". Regular Safari shows the bell dot and Home Screen install guidance ("Share > Add to Home Screen") with toggle disabled; after installing and reopening, the toggle is enabled and grants push notifications on tap.
result: pass

## Summary

total: 2
passed: 1
issues: 1
pending: 0
skipped: 0
blocked: 0

## Gaps

- gap_id: G-06-1
  truth: "Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable \"Device notifications\" in #remindersTray on both, then click \"Send Test Notification\" on one device. Button disables with spinner while in flight, resolves with \"Sent to 2 devices\", and a real OS notification (Test Notification — \"Luminosity notifications are working\") arrives on both devices even if both per-type toggles are OFF."
  status: resolved
  resolved_by: 06-05-PLAN.md
  resolved_at: 2026-12-24
  reason: "User reported: unable to reach studio push service on chrome and could not subscribe this push notifications on brave browser, using it through local host on vercel dev"
  severity: blocker
  test: 1
  root_cause: "Two independent root causes: (1) Live Supabase project (gtffdgujtkoqaprkohca) is missing public.push_subscriptions — PostgREST returns HTTP 404 PGRST205, which api/_lib/push.js:252 throws without error details and api/push/subscriptions.js:188-191 & api/push/test.js:121-124 mask as HTTP 502 'Unable to reach studio push service. Refresh the page or try again.'. (2) Brave disables Google's FCM push messaging service by default, causing pushManager.subscribe() in assets/js/push.js:844-865 to reject before hitting the API; the catch block discards the DOMException and displays the generic 'Could not subscribe this browser to push notifications.'."
  artifacts:
    - path: "supabase-schema.sql"
      issue: "Phase 5 migration creating public.push_subscriptions (lines 111-142, grants/RLS lines 316-394) has not been applied to live Supabase project gtffdgujtkoqaprkohca"
    - path: "api/_lib/push.js"
      issue: "listUserSubscriptions() (lines 244-253) throws generic error without logging or preserving Supabase error code/body (PGRST205)"
    - path: "api/push/subscriptions.js"
      issue: "Catch-all (lines 188-191) masks DB/schema errors as HTTP 502 'Unable to reach studio push service'"
    - path: "api/push/test.js"
      issue: "Catch-all (lines 121-124) masks DB/schema errors as HTTP 502 'Unable to reach studio push service'"
    - path: "assets/js/push.js"
      issue: "subscribe() catch block (lines 844-865) discards pushManager.subscribe() DOMException (e.g., Brave disabled push service) behind a generic message"
  missing:
    - "Apply supabase-schema.sql push_subscriptions table, constraints, grants, and RLS migration in live Supabase project gtffdgujtkoqaprkohca and verify GET /rest/v1/push_subscriptions returns 200"
    - "Log Supabase error details server-side and distinguish missing-table/PGRST205 schema errors from generic network/502 outages in api/_lib/push.js, api/push/subscriptions.js, and api/push/test.js"
    - "Surface actionable Brave/AbortError guidance in assets/js/push.js when pushManager.subscribe() fails (e.g., enable 'Use Google services for push messaging' in brave://settings/privacy)"
  debug_session: ".planning/debug/push-subscribe-localhost-vercel-dev.md"
