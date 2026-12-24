# Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline - Context

**Gathered:** 2026-12-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver the core multi-device Web Push infrastructure for Luminosity: a root-scoped service worker (`sw.js`), Web App Manifest and dark-theme PWA/notification icon set (enabling iOS Home Screen Web Push), RLS-protected `public.push_subscriptions` schema, VAPID-authenticated serverless subscription and fan-out send pipeline with `404`/`410` stale endpoint pruning, local/server subscription reconciliation, and safe logout / shared-device / privacy-safe payload handling.

Out of scope for Phase 5: Reminders bell/tray opt-in UI controls, preference toggles, and Send Test Notification UI (Phase 6); daily Vercel scheduled dispatcher and Tracker notification click deep-link focus/toast handling (Phase 7); device list/remote revoke UI (`PUSH-05`, deferred to v1.x).

</domain>

<decisions>
## Implementation Decisions

### PWA Manifest & Notification Identity
- **D-01:** Configure the Web App Manifest (`manifest.webmanifest`) with `start_url: "/tracker"`, `scope: "/"`, and `display: "standalone"`, so launching from the Home Screen lands directly in Project Tracker when a session is active and falls back to `/` (Portal) via `LuminosityAuth.requireSession()` when logged out.
- **D-02:** Generate a fresh minimal dark-theme **"L" monogram** icon set separate from `assets/images/logo-dark.png` for PWA Home Screen icons (`192x192`, `512x512`, iOS `180x180` `apple-touch-icon`) and push notification icon/monochrome badge assets.
- **D-03:** Link `manifest.webmanifest` and Apple Home Screen meta/icon tags across all user-facing pages (`index.html`, `tracker.html`, `invoices.html`) so users can install to the iOS/Android Home Screen from either Portal or Tracker.
- **D-04:** Standardize privacy-safe notification payloads (strictly under 4 KB, excluding client contact PII and raw financial amounts by default) using the alert type as the notification `title` (e.g., `Shoot Reminder`, `Payment Due`, `Test Notification`) and `<Project Title> — <generic status>` as the notification `body` (e.g., `Summer Lookbook — due in 2 days`, `Summer Lookbook — balance past due`).
- **D-05:** Set default Web Push delivery TTL to **24 hours (`86400` seconds)** so offline devices still receive the day's reminder without older days' alerts piling up indefinitely.

### Logout & Shared-Device Cleanup
- **D-06:** Trigger push subscription unsubscribe and server row deletion on **explicit user Log Out** and **disabled account (`403`)** only; preserve the browser push subscription on routine `401` token expiry and tab closes (which clear tab-scoped `sessionStorage`) so closed-app background notifications keep working.
- **D-07:** During logout, issue a best-effort server delete (`DELETE /api/push/subscriptions`) with a short timeout (~3 seconds) **before** revoking the JWT via `POST /api/auth/logout`; even if offline or the server request fails/times out, always call `subscription.unsubscribe()` locally, clear local caches, and complete logout (relying on `404`/`410` auto-pruning on the next push to remove any leftover server row).
- **D-08:** Track the last subscribed `user_id` in browser-level `localStorage` (outside the per-user namespace); when a different studio user signs in / boots an authenticated page on the same browser and a local `PushSubscription` exists for a prior user, immediately call `subscription.unsubscribe()` so the previous user's alerts stop arriving on that browser, leaving the new user opted-out until they explicitly enable notifications.
- **D-09:** Scope `public.push_subscriptions` uniqueness per `(user_id, endpoint)` with strict `auth.uid() = user_id` PostgreSQL RLS (matching existing composite key conventions in `supabase-schema.sql`), and have the serverless subscription registration endpoint remove any stale cross-user row sharing the exact same `endpoint` when a device registers. — **Reversibility:** costly — Changing primary/unique keys and RLS policies later requires an ALTER/migration script in `supabase-schema.sql` and updates to server upsert logic.

### VAPID Server Runtime & Config
- **D-10:** Add a minimal root `package.json` with the `web-push` npm dependency for RFC 8291 (`aes128gcm`) encryption and RFC 8292 VAPID signing in Vercel serverless functions, and remove `"installCommand": null` from `vercel.json` so Vercel installs server dependencies while keeping the frontend 100% zero-build static HTML/CSS/JS. — **Reversibility:** costly — Introduces `package.json` / `package-lock.json` and Vercel dependency installation into the deployment pipeline.
- **D-11:** Read VAPID keys strictly from environment variables (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, never hardcoded) and extend `GET /api/config` (`api/config.js`) to return `vapidPublicKey` and `pushConfigured: boolean` with graceful degradation: when `VAPID_*` env vars are absent, `GET /api/config` still returns `200` with `pushConfigured: false` (so Login/Tracker/Invoices work normally) while push API endpoints return `503`.
- **D-12:** Expose a dedicated Vercel serverless endpoint `/api/push/subscriptions` (`GET`, `POST`, `DELETE`) for browser subscription status, registration, and removal — authenticating via Bearer JWT, enforcing `studio_profiles.is_active`, validating `endpoint` + `p256dh` + `auth` keys, and performing cross-user stale-endpoint cleanup alongside RLS.
- **D-13:** Keep the `public.push_subscriptions` table schema minimal (`user_id`, `endpoint`, `p256dh`, `auth`, `created_at`, `updated_at`), deferring extra device/delivery diagnostic columns until needed in a future milestone. — **Reversibility:** reversible (additive columns can be added later without breaking existing rows).

### Subscription Drift & Background Rotation
- **D-14:** Handle `pushsubscriptionchange` in `sw.js` without storing auth credentials in IndexedDB: re-subscribe locally via `registration.pushManager.subscribe()` using the previous `applicationServerKey`, post the rotated subscription to any open Luminosity window via `postMessage` for immediate server sync, and rely on boot/tray-open reconciliation to sync the new endpoint on next app open if no tab was open.
- **D-15:** During boot and Reminders tray-open reconciliation, if an active local `PushSubscription` exists and belongs to the current user (per browser-level owner marker) but is missing or stale on the server, silently auto-re-register it with `/api/push/subscriptions`; surface a reconnect/error state (consumed by Phase 6 UI) only if re-registration fails or the browser dropped the local subscription unexpectedly.
- **D-16:** Keep root `/sw.js` strictly push-focused (`install`, `activate`, `push`, `notificationclick`, `pushsubscriptionchange`) with **no `fetch` interception or offline static asset caching**; register `/sw.js` on authenticated app pages (`tracker.html`, `invoices.html`) and activate updates immediately with `skipWaiting()` + `clients.claim()`.

### the agent's Discretion
- Exact visual styling/colors of the minimal dark-theme "L" monogram PNG icons and monochrome badge (consistent with Luminosity's dark obsidian/glow aesthetic in `index.html` and `tracker.html`).
- Internal module layout for shared serverless helpers (e.g., `api/_lib/push.js`, `api/_lib/http.js` or `api/_lib/auth.js`) and the client push helper module (`assets/js/push.js` exposing `window.LuminosityPush`) following the IIFE global-namespace pattern.
- Exact `Cache-Control: no-cache` headers for `/sw.js` and `Content-Type` headers for `/manifest.webmanifest` in `vercel.json`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone & Phase Specs
- `.planning/PROJECT.md` — Core value, v0.1.1 milestone goal, architectural constraints, and prior key decisions
- `.planning/REQUIREMENTS.md` — `PUSH-01` through `PUSH-04` requirements plus `PREF-*` / `DISP-*` / `NAV-*` downstream contracts
- `.planning/ROADMAP.md` — Phase 5 goal, success criteria, and boundary against Phases 6 and 7

### Codebase Architecture & Existing Implementation
- `vercel.json` — Clean URL rewrites, CSP (`worker-src 'self' blob:`, `img-src 'self' data: blob:`), security headers, and `"installCommand": null` (to be updated per D-10)
- `api/config.js` — Existing `GET /api/config` endpoint to extend with `vapidPublicKey` and `pushConfigured` (per D-11)
- `api/auth/session.js` — Existing Bearer JWT verification + `studio_profiles.is_active` pattern to mirror/share in `/api/push/*`
- `api/auth/logout.js` — Existing server-side session revocation endpoint
- `assets/js/auth.js` — `LuminosityAuth.logout()`, `refreshSession()`, `verifyServerSession()`, `clearSession()`, and `luminosity:auth_session` / per-user cache lifecycle (D-06, D-07, D-08)
- `supabase-schema.sql` — Existing multi-tenant DDL, composite PKs, RLS (`auth.uid() = user_id`), grants, and idempotent migration conventions
- `tracker.html` and `invoices.html` — Authenticated entry points where `/sw.js`, `manifest.webmanifest`, and `assets/js/push.js` integrate

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `api/auth/session.js` — Already validates Bearer JWTs against Supabase `/auth/v1/user` and checks `studio_profiles.is_active` using `SUPABASE_SERVICE_ROLE_KEY`; shared helper extraction (`api/_lib/`) can eliminate copy-paste across new `/api/push/*` handlers.
- `api/config.js` — Already serves public runtime config (`supabaseUrl`, `supabaseAnonKey`, `configured`) with `Cache-Control: s-maxage=60, stale-while-revalidate` and is fetched on boot by `assets/js/db.js`.
- `assets/js/auth.js` — Exposes `LuminosityAuth.getSession()`, `getActiveUser()`, `logout(options)`, and emits `luminosity:session-updated`; `logout()` is called from `#logoutBtn` handlers (`tracker.html`, `invoices.html`) and automatically on 401/403 in `refreshSession()` / `verifyServerSession()`.
- `assets/js/audio.js` — Demonstrates the browser-level `localStorage` preference pattern (persisted outside user-scoped prefix so it survives logout) plus clean IIFE global namespace (`window.LuminosityAudio`) and `CustomEvent` broadcasting.

### Established Patterns
- Zero-build static frontend: all browser JS uses ES6+ IIFEs attaching namespaces on `window` (`window.LuminosityAuth`, `window.StudioDB`, `window.LuminosityAudio`, `window.TrackerApp`) with no `import`/`export` syntax.
- Serverless functions under `api/` use CommonJS (`module.exports = async function handler(req, res)`), native `fetch`, and `Cache-Control: no-store` on authenticated/mutating responses.
- PostgreSQL tables in `supabase-schema.sql` use `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, composite PKs, `anon`/`public` privilege revocation, `authenticated` RLS `auth.uid() = user_id`, and `service_role` full grants.
- CSP in `vercel.json` already permits `worker-src 'self' blob:` and `img-src 'self' data: blob:` and `connect-src 'self' https://*.supabase.co wss://*.supabase.co`.

### Integration Points
- `assets/js/auth.js` (`logout`, `refreshSession`, `verifyServerSession`): Differentiate explicit user logout & `403` disabled account from routine `401` token expiry (e.g., via `options.unsubscribePush` flag) and invoke push cleanup before calling `/api/auth/logout`.
- `tracker.html` & `invoices.html`: Include `manifest.webmanifest` / `apple-touch-icon` links, load `assets/js/push.js` after `auth.js`, register `/sw.js`, listen for `navigator.serviceWorker` `message` events (from `pushsubscriptionchange`), and run boot/shared-device reconciliation.
- `index.html`: Include `manifest.webmanifest` and Apple Home Screen icon/meta tags without registering `/sw.js` (per D-03, D-16).
- `api/_lib/push.js` (new): Reusable multi-device VAPID fan-out sender using `web-push`, `Promise.allSettled` per-device failure isolation, automatic `404`/`410` endpoint pruning, and payload size guard (< 4 KB), ready to be called by Phase 6 test-send and Phase 7 scheduled dispatch.

</code_context>

<specifics>
## Specific Ideas

- Fresh minimal dark-theme "L" monogram icon set rather than resizing `assets/images/logo-dark.png`.
- Notification banner copy uses alert type as title (`Shoot Reminder`, `Payment Due`, `Test Notification`) and `<Project Title> — <generic status>` in body.
- Keep `public.push_subscriptions` lean (no diagnostic columns in Phase 5) and keep `sw.js` strictly push-only (no `fetch` handler).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope. (Device list/remote revoke UI `PUSH-05`, tray opt-in/preferences/test button UI `PREF-01`–`04`, and daily cron dispatch/deep-link UI `DISP-01`–`03`/`NAV-01`–`02` remain in their planned future phases/milestones.)

</deferred>

---

*Phase: 05-web-push-foundation-schema-vapid-delivery-pipeline*
*Context gathered: 2026-12-23*
