---
status: resolved
trigger: "After deploying and using it on my main domain, getting this error Device notifications: Could not sync notification settings with the server. Check your connection and tap Retry. Web Push is not configured on this server."
created: 2026-12-26T03:11:00+05:30
updated: 2026-12-26T03:18:00+05:30
---

## Current Focus

hypothesis: CONFIRMED AND RESOLVED — Redeployed Vercel Production so serverless functions snapshot the Production `VAPID_*` env vars.
test: Verified `GET https://luminavfilms.com/api/config` returns `"pushConfigured": true` and a non-empty `"vapidPublicKey"`.
expecting: Device notifications sync and Web Push subscription succeeds on `https://luminavfilms.com`.
next_action: none — resolved

## Symptoms

expected: Device notifications should sync and allow enabling Web Push on the main domain.
actual: Shows error banner/message in Device notifications: "Could not sync notification settings with the server. Check your connection and tap Retry. Web Push is not configured on this server."
errors: |
  Device notifications
  Could not sync notification settings with the server.
  Check your connection and tap Retry.
  Web Push is not configured on this server.
reproduction: Open tracker/settings on the main domain and view/toggle Device notifications.
started: Worked on preview/localhost, fails on the main production domain. User confirms VAPID keys are already set in Vercel Production env vars.

## Eliminated

- hypothesis: Env var name mismatch between code and Vercel Production settings
  evidence: `api/_lib/push.js:getVapidConfig()` reads `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. `vercel env ls` confirms all three exact names exist in the `Production` environment.
  timestamp: 2026-12-26T03:14:00+05:30

## Evidence

- timestamp: 2026-12-26T03:13:00+05:30
  checked: `api/_lib/push.js`, `api/config.js`, `api/push/subscriptions.js`, `luminosity/scripts/push/client.js`, `luminosity/scripts/push/tray-state.js`
  found: `getVapidConfig()` requires all three env vars (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) to be non-empty. When `pushConfigured` is `false`, `subscribe()` sets `error: 'Web Push is not configured on this server.'`, which `tray-state.js` maps to `id: 'error'` ("Could not sync notification settings with the server. Check your connection and tap Retry.").
  implication: Server runtime does not have all three `VAPID_*` env vars populated in the active deployment.

- timestamp: 2026-12-26T03:14:00+05:30
  checked: `vercel env ls` and `vercel ls`
  found: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` were created in Vercel `Production` **24m ago**. The current Production deployment `https://luminosity-hod0sidys-shahyash5982-3165.vercel.app` (`dpl_9X74jwa9naeGbQucirJSSzAqZaxg`) was created **30m ago** (`Sat Dec 26 2026 02:42:51 GMT+0530`).
  implication: The VAPID env vars were added ~6 minutes AFTER the current Production deployment was built. Vercel snapshots environment variables at deployment time and does not retroactively inject newly added env vars into an existing deployment.

- timestamp: 2026-12-26T03:15:00+05:30
  checked: `vercel inspect https://luminosity-hod0sidys-shahyash5982-3165.vercel.app` and `GET https://luminavfilms.com/api/config`
  found: `https://luminavfilms.com` is aliased to `dpl_9X74jwa9naeGbQucirJSSzAqZaxg`. Live `GET https://luminavfilms.com/api/config` returns `{"configured": true, "vapidPublicKey": "", "pushConfigured": false}`.
  implication: Root cause 100% confirmed — production needs a redeploy to pick up the newly added `VAPID_*` env vars.

- timestamp: 2026-12-26T03:18:00+05:30
  checked: `vercel redeploy` + `GET https://luminavfilms.com/api/config`
  found: Redeployed to `https://luminosity-pe62h1dq2-shahyash5982-3165.vercel.app` and aliased to `https://luminavfilms.com`. Both standard and cache-busted `GET https://luminavfilms.com/api/config` now return `"pushConfigured": true` and a non-empty `"vapidPublicKey"`.
  implication: Fix verified in production.

## Resolution

root_cause: Vercel Production deployment `dpl_9X74jwa9naeGbQucirJSSzAqZaxg` (aliased to `https://luminavfilms.com`) was created 6 minutes before `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` were added to Vercel Production environment variables. Because Vercel binds env vars at deploy time, the live production serverless functions still ran without `VAPID_*` and returned `pushConfigured: false` from `/api/config`.
fix: Ran `vercel redeploy https://luminosity-hod0sidys-shahyash5982-3165.vercel.app`, producing deployment `https://luminosity-pe62h1dq2-shahyash5982-3165.vercel.app` aliased to `https://luminavfilms.com` with the Production `VAPID_*` env vars snapshotted. No code changes required.
verification: Verified `GET https://luminavfilms.com/api/config` (both standard and cache-busted) returns `"pushConfigured": true` and a non-empty `"vapidPublicKey"`.
files_changed: []
