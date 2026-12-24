---
status: diagnosed
trigger: "Investigate issue: push-subscribe-localhost-vercel-dev — Enabling 'Device notifications' fails on localhost via `vercel dev` ('unable to reach studio push service' on Chrome, and 'could not subscribe this push notifications' on Brave)."
created: 2026-12-24T04:05:41Z
updated: 2026-12-24T04:08:00Z
---

## Current Focus
hypothesis: Confirmed two distinct causes: (1) Chrome fails at POST/GET /api/push/subscriptions because public.push_subscriptions does not exist on the live Supabase project (HTTP 404 PGRST205), which api/push/subscriptions.js catches and masks as HTTP 502 "Unable to reach studio push service. Refresh the page or try again."; (2) Brave fails earlier inside registration.pushManager.subscribe() (caught at assets/js/push.js:852-865 and masked as "Could not subscribe this browser to push notifications.") because Brave disables Google push messaging services by default.
test: Verified live localhost:3000 endpoints and live Supabase REST schema check.
expecting: Root cause confirmed with direct evidence.
next_action: Report structured root cause diagnosis to caller (goal: find_root_cause_only).

## Symptoms
expected: Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in #remindersTray on both, then click "Send Test Notification" on one device. Button disables with spinner while in flight, resolves with "Sent to 2 devices", and a real OS notification (Test Notification — "Luminosity notifications are working") arrives on both devices even if both per-type toggles are OFF.
actual: User reported: "unable to reach studio push service on chrome and could not subscribe this push notifications on brave browser, using it through local host on vercel dev"
errors: "unable to reach studio push service" (Chrome), "could not subscribe this push notifications" (Brave)
reproduction: Test 1 in UAT (running on localhost via `vercel dev`)
started: Discovered during Phase 6 UAT

## Eliminated
- hypothesis: "`vercel dev` is not routing `/api/push/*` or `/api/config` returns `pushConfigured: false` / missing VAPID keys."
  evidence: Probed running `vercel.exe dev` on port 3000 (PID 5016). `GET /api/config` returned HTTP 200 with `configured: true`, `pushConfigured: true`, and valid 87-char `vapidPublicKey`. `GET /api/push/subscriptions` returned HTTP 401 `{"error":"Authentication token required."}` confirming serverless routing works. `.env` defines all required keys (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY` len=87, `VAPID_PRIVATE_KEY` len=43, `VAPID_SUBJECT` len=24).
  timestamp: 2026-12-24T04:07:00Z

## Evidence
- timestamp: 2026-12-24T04:06:15Z
  checked: Code search for error strings across api/, assets/js/, tracker.html, sw.js, vercel.json
  found: |
    - `'Unable to reach studio push service. Refresh the page or try again.'` emitted at `api/push/subscriptions.js:190` and `api/push/test.js:123` (HTTP 502 catch-all).
    - `'Unable to reach studio push service.'` emitted at `assets/js/push.js:390, 506, 1147, 1210` (fetch rejection catch blocks).
    - `'Could not subscribe this browser to push notifications.'` emitted at `assets/js/push.js:862` (catch block around `registration.pushManager.subscribe()`).
  implication: Chrome's error matches the server catch-all masking error in `api/push/subscriptions.js:190` (or client fetch catch); Brave's error is unambiguously the `pushManager.subscribe()` catch at `assets/js/push.js:862`.

- timestamp: 2026-12-24T04:06:45Z
  checked: `npm run test:push`
  found: All 86 unit tests pass (86/86) because all tests mock `fetch` and never hit the live Supabase project.
  implication: Unit tests cannot catch missing live database migrations.

- timestamp: 2026-12-24T04:07:10Z
  checked: Live HTTP probe to `http://localhost:3000` (`vercel.exe dev`, PID 5016)
  found: `GET /api/config` -> 200 `{ configured: true, pushConfigured: true, vapidPublicKey: "BFn6p..." }`. `GET /api/push/subscriptions` -> 401 `{"error":"Authentication token required."}`.
  implication: Local Vercel dev server, routing, and env var loading are working properly.

- timestamp: 2026-12-24T04:07:35Z
  checked: Live Supabase PostgREST check (`GET /rest/v1/<table>?select=*&limit=1` using `.env` service role key)
  found: |
    - `studio_kv` -> HTTP 200
    - `studio_profiles` -> HTTP 200
    - `push_subscriptions` -> HTTP 404 `{"code":"PGRST205","details":null,"hint":null,"message":"Could not find the table 'public.push_subscriptions' in the schema cache"}`
  implication: The `public.push_subscriptions` table defined in `supabase-schema.sql:111-142` has NOT been created on the live Supabase project (`gtffdgujtkoqaprkohca`). Every authenticated call to `GET`/`POST` `/api/push/subscriptions` and `POST /api/push/test` throws inside `listUserSubscriptions()` (`api/_lib/push.js:252`), which is caught at `api/push/subscriptions.js:188-191` / `api/push/test.js:121-124` and returned as HTTP 502 `"Unable to reach studio push service. Refresh the page or try again."`.

- timestamp: 2026-12-24T04:07:45Z
  checked: `assets/js/push.js:844-865` and Brave Web Push behavior
  found: `subscribe()` calls `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` and catches all exceptions, discarding the real DOMException message (only `console.warn`) and returning `{ error: 'Could not subscribe this browser to push notifications.' }`.
  implication: Brave disables Google's push messaging service by default (`brave://settings/privacy` -> "Use Google services for push messaging"), causing `pushManager.subscribe()` to fail before any `/api/push/subscriptions` request is made. Even after enabling that setting, Brave would hit the same missing `public.push_subscriptions` table error until the schema migration is applied.

## Resolution
root_cause: "Two independent root causes: (1) [Blocker / Chrome & all browsers] The live Supabase project is missing the `public.push_subscriptions` table (PostgREST returns HTTP 404 `PGRST205: Could not find the table 'public.push_subscriptions' in the schema cache`). `listUserSubscriptions()` (`api/_lib/push.js:252`) throws on the 404, and `api/push/subscriptions.js:188-191` (and `api/push/test.js:121-124`) catches and masks it as HTTP 502 `'Unable to reach studio push service. Refresh the page or try again.'`. (2) [Brave-specific] `registration.pushManager.subscribe()` fails inside `assets/js/push.js:844-865` and is masked as `'Could not subscribe this browser to push notifications.'` because Brave disables Google push messaging services by default (`brave://settings/privacy` -> 'Use Google services for push messaging')."
fix: ""
verification: ""
files_changed: []
