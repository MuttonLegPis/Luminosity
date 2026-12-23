# Feature Research

**Domain:** Web Push device notifications for studio shoot/delivery reminders and payment alerts (Luminosity v0.1.1 alpha)
**Researched:** 2026-12-23
**Confidence:** MEDIUM overall — platform facts are HIGH where multiple official sources agree (MDN, WebKit, Apple, web.dev, Vercel); product behavior recommendations and competitor patterns are opinionated synthesis and marked as such.

**Basis legend used in tables:**
- **Verified** — confirmed against official platform/library documentation (cross-checked where possible).
- **Pattern** — expected product behavior synthesized from platform guidance and mainstream notification UX; not a formal benchmark.
- **Assumption** — reasonable design choice or inference that should be confirmed before planning.

**Scope note:** This file covers only the new Web Push milestone features. Existing features (bell/tray, reminder classification, auth/session, Tracker project modal, Supabase RLS, Vercel hosting) are referenced only where they create dependencies or constraints.

---

## Key Platform Realities (How Web Push Works)

Verified unless noted. These facts drive every feature decision below.

1. **Permission is per-origin and must be requested from a user gesture.** `Notification.permission` is `default`, `granted`, or `denied`. Once `denied`, the page cannot prompt again; the user must change browser/site settings. Chrome/Firefox/Safari all require or strongly expect a user gesture; Chrome's quieter UI can auto-block prompts after repeated denials. ([MDN Notification.permission](https://developer.mozilla.org/en-US/docs/Web/API/Notification/permission_static), [MDN PushManager.subscribe](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe), [web.dev Permission UX](https://web.dev/articles/push-notifications-permissions-ux), [Chromium quieter UI](https://blog.chromium.org/2020/01/introducing-quieter-permission-ui-for.html))
2. **A subscription is a browser-profile/device capability, not a user preference.** `PushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` returns a `PushSubscription` with a unique endpoint and encryption keys. Each browser profile/device gets its own endpoint; the server must store one record per subscription and fan out to all of a user's subscriptions. ([MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [MDN PushSubscription](https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription), [web.dev Push overview](https://web.dev/articles/push-notifications-overview))
3. **Delivery happens through the browser's push service and a service worker.** The server signs requests with VAPID keys and sends via the push service; the browser wakes the service worker and dispatches a `push` event. The service worker must call `registration.showNotification()` inside `event.waitUntil()`; otherwise Chrome may display a generic fallback notification. ([MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [web.dev Handling messages](https://web.dev/articles/push-notifications-handling-messages), [web-push README](https://github.com/web-push-libs/web-push))
4. **Closed-app delivery is real but platform-dependent.** On Android, the OS wakes the browser and service worker. On iOS/iPadOS, Home Screen web apps receive pushes via APNs even when closed. On desktop, push arrives while the browser process is running (it may have no open windows); if the browser is fully closed, push does not arrive. ([web.dev Push FAQ](https://web.dev/articles/push-notifications-faq), [WebKit iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/))
5. **Subscriptions expire and must be pruned.** Push services return `404` or `410` when a subscription is invalid; delete that subscription. `pushsubscriptionchange` signals rotation/revocation, but support varies, so reconcile on app load as well. Payloads above the minimum 4096-byte support limit return `413`. ([web.dev Common issues](https://web.dev/articles/push-notifications-common-issues-and-reporting-bugs), [MDN pushsubscriptionchange](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event), [MDN PushSubscription](https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription))
6. **iOS/Safari is the main constraint.** iOS/iPadOS 16.4+ supports Web Push only for web apps added to the Home Screen; Safari tabs have no `Notification` API and cannot subscribe. iOS/iPadOS 26 defaults every Home Screen addition to web-app mode unless the user turns off "Open as Web App"; older iOS requires a manifest with `display: standalone`/`fullscreen` (or legacy meta tag). Permission still requires direct user interaction inside the installed web app. Safari macOS 16.1+ supports Web Push. ([WebKit iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [WebKit Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/), [Apple Web Push docs](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers))
7. **Click handling uses `notificationclick`.** The handler closes the notification, focuses an existing window, or calls `clients.openWindow(url)`. On Safari, action buttons are not supported, and there is a reported iOS bug where a closed Home Screen web app opened via `clients.openWindow(url)` lands on the base URL rather than the deep link — plan a fallback. ([MDN notificationclick](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/notificationclick_event), [WebKit bug 259212](https://bugs.webkit.org/show_bug.cgi?id=259212), [progressivewebapps iOS notes](https://progressivewebapps.com/background/ios-web-push/))
8. **Scheduling platform reality (Vercel):** Legacy Vercel Cron Jobs are UTC-only; Vercel Schedules support IANA timezones and jitter. Hobby timing is not exact-minute (legacy cron: once per day within the scheduled hour; Schedules: 1–15 minute jitter, Hobby can run every 15 minutes). Daily delivery must therefore be described as "daily", not "at an exact minute". ([Vercel Cron Jobs](https://vercel.com/docs/schedules/cron-jobs), [Vercel Schedules](https://vercel.com/docs/schedules))

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = the notification system feels broken, deceptive, or unsafe.

| Feature | Why Expected | Complexity | Notes / Explicit Behavior | Basis |
|---------|--------------|------------|---------------------------|-------|
| Device opt-in control in the Reminders bell/tray | Users need a clear, intentional way to turn device notifications on; browsers forbid silent opt-in | MEDIUM | A master "Notifications on this device" toggle/CTA in the tray. Clicking enable must request permission inside the click handler, then subscribe and register with the server. Never auto-prompt on page load. Show ON only when permission is granted **and** a local subscription exists **and** the server confirms registration. | Verified + Pattern |
| Permission and availability state handling | Users get confused or stuck when the browser blocks, the device is unsupported, or iOS needs installation | MEDIUM | Explicit states: default, granted-not-enabled, enabled, denied, unsupported, iOS needs Home Screen install, server unavailable. Denied shows instructions to re-enable in browser/site settings and cannot re-prompt. Unsupported disables the control with a short reason. iOS Safari tab shows Add to Home Screen guidance. See state matrix below. | Verified |
| Per-device disable / unsubscribe | Users expect turning notifications off to stop them on this device without affecting other devices | MEDIUM | Turning the device toggle off calls `PushSubscription.unsubscribe()` and deletes that device's server subscription. Browser permission may remain granted; re-enabling can usually resubscribe without a new prompt. Other devices remain subscribed. | Verified + Pattern |
| Independent per-type toggles | Milestone requirement; users want control over reminder noise vs money alerts | LOW–MEDIUM | Two user-level toggles: **Shoot & Delivery Reminders** and **Payment / Invoice Due**. Both default ON once the user opts in (recommended). Turning one off stops that type on all of the user's devices while the other continues. Toggles remain editable even when this device is not enabled, with a note that they apply when notifications are enabled. Test notifications ignore these toggles. | Pattern (requirement) |
| Persisted preferences enforced server-side | A toggle that only hides UI is a lie; push is sent by the server | MEDIUM | Store push prefs in the cloud per user (extend or add to existing `reminders:prefs` in `studio_kv` or a dedicated table). The daily dispatcher must read the current prefs at send time, so changes apply to the next dispatch without redeploying. Beware existing `normalizeReminderPrefs()` drops unknown keys — extend it deliberately or use a separate key. | Verified (architecture dependency) |
| Send Test Notification button | Users need confidence the whole pipeline works before trusting daily alerts | MEDIUM | Button in the tray; disabled with explanation when this device is not enabled/unsupported/permission blocked. Sends a real push through the server, bypassing type toggles and daily dedupe. Show sending state, then result: sent count (e.g., "Sent to 2 devices") or clear failure/zero-subscription error; never report success on 0 deliveries. Clicking the test opens Tracker (no project). Debounce while in flight. | Pattern |
| Push delivery while app/tab is closed | Core milestone goal; in-app toasts/timers do not satisfy it | HIGH | Service worker `push` handler displays the notification via `showNotification()` inside `event.waitUntil()`. No dependency on an open tab. Must degrade honestly where the platform cannot deliver: desktop requires browser process running; iOS requires Home Screen web app; OS notifications/Focus/battery settings can suppress. Use short TTL (e.g., 24h or less) so stale daily alerts do not arrive days late. | Verified |
| Daily shoot/delivery alerts per active item | Milestone requirement; must match what the tray shows | HIGH | Server dispatch mirrors existing tray classification: non-completed projects; target date = start date when start is today/future, otherwise end date (single-date projects use that date); active = overdue or due within the user's chosen lead time (1/3/7/14 days); suppress when `dismissed[projectId] === targetDate`. One alert per active item per local day. Stops when acknowledged, completed, date changes/passes out of window, project deleted, or type toggle off. | Verified (existing behavior parity) |
| Daily payment/invoice due alerts per active item | Milestone requirement; the new alert type users will rely on for collections | HIGH | Rule: project's end/delivery date has been reached (`endDate <= today`, using the existing date fallback where end defaults to start) **and** remaining balance > 0 (`max(0, fee - sum(paymentRecords.amount))`). Include completed-but-unpaid projects; exclude projects with no date. No acknowledgement state: repeats daily until balance is paid, end date moves to the future, project is deleted, or type toggle off. One alert per active item per local day. | Pattern (requirement) |
| Daily idempotency and local-date correctness | Duplicate alerts or day-early/day-late alerts erode trust | MEDIUM | Compute "today" in the user's local timezone (store IANA timezone detected from the browser), not UTC. Deduplicate with an idempotency key of user + project + type + local date so cron retries/overlapping runs do not double-send. Delivery time is approximate (Vercel jitter), which is acceptable for a daily reminder. | Verified (timezone) + Pattern |
| Multi-device fan-out and stale subscription cleanup | Requirement: every browser/device where the user opted in receives alerts | MEDIUM | Store one row per subscription endpoint per user (endpoint unique, keys, user agent/device label, timestamps). Send to all active rows; isolate per-device failures so one dead endpoint does not block others. On `404`/`410`, delete that row. Handle `pushsubscriptionchange` when available and reconcile local subscription vs server record on tray open/boot. | Verified + Pattern |
| Click notification opens Tracker focused on the project | Milestone requirement; a notification that does nothing on tap feels broken | MEDIUM–HIGH | `notificationclick` closes the notification, focuses an existing Tracker window and opens the project (postMessage or deep-link), or opens `/tracker?project=<id>`. Handle cold start while logged out: preserve the target through login and open the project after boot. If the project is missing/deleted, open Tracker and show a toast rather than a blank/error screen. See click behavior section. | Verified + Pattern |
| Notification content, coalescing, and privacy | Users must identify the project and reason at a glance; lock screens are visible to others | LOW–MEDIUM | Title/body identify project title + alert type + due/overdue/balance wording. Keep payload small (well under 4 KB). Use a `tag` per project+type (optionally including date) so re-sends replace the prior alert rather than stacking. Do not include client names, contact data, or full financial details by default; project title + generic due wording is safer on lock screens. | Verified (tag/payload) + Pattern |
| Logout and shared-device cleanup | Luminosity enforces per-user isolation; a shared browser must not leak another user's project alerts | LOW–MEDIUM | On logout, unsubscribe this device and delete its server subscription (or at minimum delete the server row) before clearing caches. On next user login, they must opt in fresh. When an admin disables/deletes a user, stop dispatch for that user (check `studio_profiles.is_active` in the dispatcher and/or remove subscriptions on disable). | Pattern (security/privacy expectation) |

### Differentiators (Competitive Advantage)

Features that add real value beyond the milestone baseline. Defer unless the core is solid.

| Feature | Value Proposition | Complexity | Notes | Basis |
|---------|-------------------|------------|-------|-------|
| Device list and remote revoke | Users can see which phones/laptops are subscribed, when each last received/tested, and remove lost/old devices | MEDIUM | Needs device labels (UA-derived or user-editable), last-seen/last-success timestamps, and a settings surface beyond the tray. Useful once users have 3+ devices. | Pattern |
| User-selectable delivery time / timezone | Daily alerts arrive at a useful local time (e.g., 8 AM) instead of an arbitrary UTC window | MEDIUM–HIGH | Store IANA timezone and preferred hour; requires hourly dispatch or dynamic per-user schedules. Vercel Schedules supports timezone per schedule; per-user schedules add moving parts. | Verified (platform capability) + Pattern |
| Snooze / remind me tomorrow / per-item mute | Lets users silence one noisy project without disabling a whole alert type | MEDIUM | Add per-project snooze-until date to prefs; server dispatch respects it. Complements existing acknowledge (shoot/delivery only) and could give payment alerts a pause option. | Pattern |
| Daily digest option | One summary notification when many items are active, reducing notification spam | MEDIUM | Conflicts with the current "daily alerts per active item" requirement; offer only as an opt-in mode after v1 and define how it interacts with per-item tags/clicks. | Pattern |
| Lock-screen privacy mode | Generic notification text (e.g., "A project reminder is due") for users who share devices or lock screens | LOW–MEDIUM | User-level toggle; still opens the relevant project on click. Pairs well with the default privacy-safe content recommendation. | Pattern |
| Delivery diagnostics / last test status | Shows "Last test sent 2 min ago" and surfaces per-device failures, reducing support confusion | LOW–MEDIUM | Can be local-only for test result plus server-side last-success timestamp on subscription rows. | Pattern |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create platform, UX, or security problems.

| Anti-Feature | Why Requested | Why Problematic | Alternative | Basis |
|--------------|---------------|-----------------|-------------|-------|
| Prompting for notification permission on page load or first visit | "Faster opt-in" | Browsers block or quiet-UI it; users deny reflexively and denial is sticky; web.dev calls this the worst UX. | Opt-in control inside the Reminders tray; request only on click; optionally explain value before the browser prompt (double-permission pattern). | Verified |
| In-app-only "push" (toast/WebSocket when tab is open) or client-side `setInterval` reminders | Simpler, no server push | Fails the "works when app is closed" requirement; timers stop when tab/browser closes. | Service worker + Web Push + server-side daily dispatch; keep in-app tray as the source of truth. | Verified |
| Treating "permission granted" as "notifications enabled" | Easy UI state check | Permission can be granted while no subscription exists or server registration failed; user sees ON but gets nothing. | Single state machine: enabled = permission granted + active `PushSubscription` + confirmed server row. Show error/retry otherwise. | Verified + Pattern |
| One subscription slot per user (last device wins) | Simpler schema | Breaks the multi-device requirement; enabling on a phone silently stops laptop alerts. | One row per subscription endpoint per user; fan out to all; delete only the endpoint being disabled. | Verified |
| Disabling all devices when the user turns off notifications on one device | "Off means off" assumption | User expects device-level control; silently disabling their phone from their laptop is surprising. | Device master toggle removes only this device; per-type toggles are separate user-level controls. | Pattern |
| Per-device × per-type toggle matrix | Maximum granularity | UI and server logic explode (devices × types); users cannot reason about it; conflicts with milestone's simple two-type toggle requirement. | One device master toggle + two user-level type toggles. | Assumption (recommended simplification) |
| Notification action buttons in v1 (Acknowledge / Mark Paid from notification) | Seems convenient | Safari/iOS does not support notification actions; service worker action handlers cannot rely on tab session/auth; adds security and sync complexity. | Single tap opens Tracker on the project; user acts there. Revisit when Safari support and auth model make it safe. | Verified (Safari limitation) + Pattern |
| Browser sniffing instead of feature detection | "Show the right message per browser" | User agents are unreliable/spoofed; iOS behavior depends on install mode, not just browser name. | Feature-detect (`serviceWorker`, `PushManager`, `Notification`, `Notification.permission`); add an install-mode check only for iOS guidance. | Verified (WebKit guidance) |
| Putting full client names, balances, or invoice details in lock-screen notifications by default | More informative | Leaks financial/client PII on locked or shared devices; notification content is visible without authentication. | Project title + generic due/overdue wording by default; offer privacy mode/detail toggle later. | Pattern |
| Auto-acknowledging a shoot/delivery reminder when its notification is clicked | Fewer repeats | Users often tap to inspect the project without intending to dismiss the reminder; silently changes tray/badge state and suppresses future alerts. | Click opens the project only; acknowledgment stays an explicit tray action. | Pattern (recommended behavior) |
| Replacing per-item daily alerts with a single digest in v1 | Less noise | Conflicts with the milestone requirement of daily alerts per active item and makes "open the relevant project" ambiguous. | Per-item notifications with per-item tags; add digest as an opt-in later. | Pattern (requirement conflict) |
| High-frequency or "as soon as overdue" repeated pushes | Feels responsive | Spammy; browsers/OS can throttle or block abusive notifications; violates daily cadence. | Once per active item per local day; stop on resolution; use TTL so missed pushes expire rather than arrive late. | Verified (platform guidance) + Pattern |

---

## Expected Behavior by State

### Opt-in and Permission State Matrix

| State | Detection | Tray UI | User action / behavior |
|-------|-----------|---------|------------------------|
| **Unsupported** | Missing `serviceWorker`, `PushManager`, or `Notification`; or `PushManager` unavailable in this context | Device toggle disabled/off; short reason ("Device notifications aren't supported in this browser") | No prompt; no error toast on load. Suggest a supported browser. |
| **iOS needs Home Screen install** | iOS/iPadOS and not running as installed Home Screen web app (or `Notification` unavailable in Safari tab) | Toggle disabled/off with guidance: Share → Add to Home Screen; on iOS 26+ leave "Open as Web App" on | No prompt in Safari tab. If the user opens the installed app, state becomes Default and opt-in works. |
| **Default (not asked)** | `Notification.permission === 'default'` and no prior opt-in flag | Toggle OFF; clear "Enable notifications on this device" CTA | Click triggers `Notification.requestPermission()` inside the gesture. If granted → subscribe + register → Enabled. If dismissed (still `default`) → stay OFF quietly. If denied → Denied state. |
| **Granted, not opted in** | `Notification.permission === 'granted'` but no local opt-in flag/subscription (e.g., permission granted earlier or in another tab) | Toggle OFF; enabling does not need a browser prompt | Click subscribes + registers → Enabled. Do not silently subscribe without an opt-in flag unless the user previously opted in on this device. |
| **Enabled** | Permission granted + active `PushSubscription` + server registration confirmed | Toggle ON; label "Notifications enabled on this device"; per-type toggles and Send Test enabled | Turning toggle off unsubscribes this device and removes its server row. Permission remains granted. |
| **Denied** | `Notification.permission === 'denied'` | Toggle OFF/disabled; message explaining notifications are blocked and how to re-enable in browser/site settings (iOS: Settings → Notifications) | Cannot re-prompt programmatically. Re-check state when tray opens or window regains focus; if user re-enabled in settings, allow opt-in again. |
| **Granted but subscription missing / server registration failed** | Permission granted, but `pushManager.getSubscription()` is null, expired, or server save failed | Toggle OFF or "Reconnect" error state; never show ON | Clicking enable re-subscribes and re-registers; show error toast on failure. Reconcile on boot/tray open and on `pushsubscriptionchange`. |
| **Permission revoked externally after enabling** | On tray open/boot/focus, permission is no longer `granted` or `getSubscription()` is null | Switch to Denied or OFF state; remove/ignore stale local flag | Server will prune on `404`/`410`; optionally notify user in tray that this device is no longer subscribed. |
| **Server / VAPID not configured or offline** | Config fetch or subscription API fails | Toggle disabled/off with "Notifications unavailable right now" | No broken tray; retry on next open. Test returns a clear failure. |
| **Enabled but both type toggles off** | Device enabled; both type toggles false | Device toggle ON; note "No alert types selected" | Device stays subscribed; no daily alerts; Send Test still works. |

**Important:** Browser permission is per origin/browser profile, not per Luminosity user. A granted permission on a shared browser does not mean the current user is subscribed; always track user-level opt-in and device subscription separately.

### Device and Multi-Device Behavior

- **One subscription per browser profile/device.** A user with a laptop Chrome profile, a phone Home Screen app, and a tablet gets three independent subscriptions. Enabling on one does not enable the others.
- **Fan-out to all subscribed devices.** Daily dispatch sends each active alert to every active subscription row for that user. Per-subscription failures are logged/isolated; one `404`/`410` only removes that row.
- **Per-type toggles and acknowledgement are user-level.** Turning off Payment / Invoice Due affects all devices. Acknowledging a shoot/delivery reminder (existing tray state) suppresses that item's future pushes on all devices. Lead-time preference applies to server classification too.
- **Disabling affects only this device.** The server row for that endpoint is deleted; other devices continue. If the user later re-enables, a fresh subscription is created and registered.
- **Test notification behavior (recommended):** send to all active subscriptions for the user and report the count (e.g., "Test sent to 2 devices"), or at minimum send to this device and report clearly. Do not fail silently when zero subscriptions exist; show "No subscribed devices" error. Test bypasses type toggles, lead-time rules, acknowledgement, and daily dedupe. Disable button while sending and debounce.
- **Logout / shared device:** logout unsubscribes this device and deletes its subscription row so a different user on the same browser does not receive the previous user's project alerts. Admin disable/delete should stop dispatch for that user.
- **Stale cleanup:** handle `404`/`410` on send by deleting the row; handle `pushsubscriptionchange` by re-subscribing and updating the server when possible; reconcile local subscription vs server on tray open and app boot (covers browsers where `pushsubscriptionchange` is unreliable).
- **Not required for v1:** a full device-management list with labels/revoke controls. Show this-device state and optionally "also enabled on other devices" copy; defer the list to v1.x.

### Notification Trigger and Content Expectations

| Alert type | Active rule | Stop rule | Daily behavior |
|------------|-------------|-----------|----------------|
| **Shoot & Delivery Reminders** | Mirror existing `classifyProjectReminders()`: skip `status === 'completed'`; target date = start date if start is today/future when both dates exist, otherwise end date; single-date projects use that date. Active when overdue (`target < today`) or due within chosen lead time (`0 <= diff <= leadDays`). Suppress when `dismissed[projectId] === targetDate`. | Acknowledged in tray, completed, target date moves outside active window, project deleted, or type toggle off. | At most one notification per active item per local day. Overdue items keep alerting daily until acknowledged/resolved. |
| **Payment / Invoice Due** | Project end/delivery date reached (`endDate <= today`, using existing start-as-end fallback when end is missing) and remaining balance > 0 (`max(0, fee - sum(paymentRecords.amount))`). Include completed-but-unpaid projects; skip projects with no date. | Remaining balance becomes 0 (payment recorded), end date moved to future, project deleted, or type toggle off. No acknowledgement state in v1. | At most one notification per active item per local day, repeating daily until resolved. |

Additional behavior expectations:

- **Daily cadence / dedupe:** "Daily" means once per active item per local day, not every hour and not on every app open. Use an idempotency key (user + project + type + local date) so cron retries or overlapping runs cannot duplicate.
- **Local timezone:** Evaluate dates against the user's local calendar date, not UTC. Store the browser's IANA timezone with prefs/subscription; without it, users near midnight can receive alerts a day early or late. Exact delivery minute is not guaranteed (Vercel schedule jitter); copy should say daily, not a precise time.
- **Multiple active items:** Each active item gets its own notification. If a project is both a shoot/delivery reminder and payment-due on the same day, two notifications (one per type) are acceptable; unique tags per project+type keep them distinct.
- **Content:** identify project title, alert type, and due/overdue status; include a short body. Keep payload small (push services only guarantee 4096 bytes; return `413` if too large). Use `tag` per project+type (optionally date-scoped) so the latest alert replaces an older one for the same item instead of stacking; do not rely on `renotify` behavior across platforms.
- **Test notification:** content clearly says it is a test; bypasses toggles/rules; clicking opens Tracker (no specific project) and closes the notification.
- **Click is not acknowledgement:** opening the project from a notification should not mark a shoot/delivery reminder acknowledged; that remains an explicit tray action. Payment due has no acknowledgement in v1.
- **Best-effort delivery:** Push is not guaranteed. OS notification settings, Focus/DND, battery optimization, offline devices, expired TTL, browser being closed on desktop, or iOS not being installed can all suppress delivery. The in-app tray remains the source of truth; UI copy should not promise guaranteed delivery.

### Click-to-Open Behavior

1. **On notification click:** close the notification (`event.notification.close()`), read `data.projectId`/`data.type`/`data.url` from the payload.
2. **If a Tracker window is already open:** find it with `clients.matchAll({ type: 'window', includeUncontrolled: true })`, focus it, and ask it to open the project (e.g., `postMessage` with projectId; Tracker calls existing `openEditProject(id)`). If multiple Tracker windows exist, focus one deterministically.
3. **If no Tracker window is open:** open `/tracker?project=<id>` with `clients.openWindow(url)`. Use a query parameter (not the hash) because Tracker already uses the hash for view state (`#table`, `#grid`, `#analytics`, `#clients`).
4. **Cold start / logged out (critical dependency):** current auth stores the session in tab-scoped `sessionStorage`; `requireSession()` redirects to `index.html` with no return URL, and login always redirects to `tracker.html`. A new tab opened from a notification has no session, so the project target will be lost unless auth/login gains a return-to mechanism and Tracker consumes the deep link after boot. Recommended: preserve the deep link through login (validate it is an internal tracker path), then open the project once project data has loaded.
5. **Tracker boot timing:** `openEditProject(id)` requires the project to be present in `state.projects`. Deep-link handling must wait for the initial project load/render (including offline cache) and retry once; if the project is missing/deleted, open Tracker normally and show a toast.
6. **iOS closed-PWA caveat:** there is a reported WebKit bug where `clients.openWindow(specificUrl)` from a notification opens the Home Screen app at its base URL when the app was closed. Fallback: in the service worker, persist the pending `projectId` (e.g., IndexedDB/Cache API) before opening; Tracker reads and consumes the pending target on boot if the URL has no project param. Verify on a real iPhone before declaring iOS click-to-project done.
7. **Test notification click:** opens Tracker (no project target) or closes cleanly; it must not dead-end.
8. **Do not auto-acknowledge** on click (see anti-features).

### Browser and Platform Constraints

| Platform | Support | Constraints / Required behavior | Basis |
|----------|---------|--------------------------------|-------|
| **All platforms** | Push API requires secure context (HTTPS) and an active service worker | Vercel already serves HTTPS/HSTS. Register a root-scoped service worker (e.g., `/sw.js`) so it controls `/tracker`; CSP in `vercel.json` already includes `worker-src 'self' blob:`. Service worker script must be public (not behind auth) and not cached so updates propagate. | Verified |
| **Chrome / Edge desktop** | Full Web Push + VAPID | Push arrives while browser process is running (may have no windows); fully closed browser = no delivery. Permission requests need user gesture; Chrome quiet UI can auto-block after repeated denials. Notification actions supported. Payload >4096 bytes → `413`; `404`/`410` → prune. | Verified |
| **Chrome Android** | Full Web Push + VAPID | Android OS wakes the browser and service worker even when browser/app is closed; battery optimization/OEM settings may delay. Clicking notification may open browser UI rather than standalone unless PWA launch heuristics apply. | Verified |
| **Firefox desktop / Android** | Full Web Push + VAPID | Permission prompt requires user gesture (Firefox 72+). Firefox limits quota of push messages that do not generate notifications; notification-generating pushes are exempt. Desktop requires browser running. Notification actions supported in recent versions. | Verified |
| **Safari macOS 16.1+** | Web Push + VAPID | Works in Safari. VAPID subject must be a real `mailto:`/`https:` URI — Apple rejects localhost-style subjects with `403 BadJwtToken`. No silent/invisible push. Notification action buttons not supported. Focus modes can suppress. Push endpoints are under `*.push.apple.com`. | Verified |
| **Safari iOS / iPadOS 16.4+** | Web Push only in Home Screen web apps | Safari tab has no `Notification` API; user must Add to Home Screen and open the installed web app. Permission only after direct user interaction inside that app. iOS 16.4–18 need manifest `display: standalone`/`fullscreen` (or legacy `apple-mobile-web-app-capable`); iOS/iPadOS 26 defaults every Home Screen addition to web app unless user turns off "Open as Web App" (turning it off yields a Safari bookmark with no push). Removing the Home Screen icon deletes app data and subscription. Focus modes can suppress. No notification action buttons. Closed-PWA `openWindow(url)` deep-link caveat above. | Verified + MEDIUM (bug) |
| **OS-level settings (all mobile/desktop)** | User can disable notifications for the browser/app at OS level, enable Focus/DND, or restrict background activity | App cannot detect all OS-level suppressions. Treat push as best-effort; keep in-app tray as source of truth; include troubleshooting copy in the tray (check system/browser notification settings). | Verified (platform docs) + Pattern |
| **Vercel scheduling** | Serverless daily dispatch | Legacy Cron Jobs: UTC only, Hobby timing within the scheduled hour. Schedules: IANA timezone per schedule, 1–15 min jitter, Hobby can run every 15 min. Protect the dispatch endpoint (private function/secret header) so arbitrary callers cannot trigger sends. | Verified |

---

## Feature Dependencies

```
Service worker + VAPID config + push sender endpoint
    └──required by──> Device opt-in control
                         └──requires──> Subscription persistence (one row per device endpoint)
                                              └──required by──> Multi-device fan-out
                                                                    └──required by──> Daily dispatch (shoot/delivery + payment due)

Per-type toggles ──require──> cloud prefs persistence + server-side enforcement
Daily shoot/delivery ──requires──> classification parity with existing tray + leadDays/dismissed state
Daily payment due ──requires──> endDate/remaining-balance rule + timezone-aware local date
Send Test Notification ──requires──> SW + active subscription + server sender (NOT cron/prefs)
Click-to-open project ──requires──> notificationclick handler + Tracker deep link + auth return-to
Logout cleanup ──enhances──> shared-device privacy (and admin disable stops dispatch)
```

### Dependency Notes

- **Device opt-in requires the full pipeline:** service worker registration, VAPID public key delivery, `PushManager.subscribe()` with `userVisibleOnly: true`, and a server API that stores endpoint/keys per user. Without server confirmation, the UI must not show "enabled".
- **Daily dispatch requires server-side data access:** the dispatcher must read projects, `studio_kv` reminder prefs (or new push prefs), `studio_profiles.is_active`, and subscription rows using the Supabase service role (bypassing RLS) while keeping browser access RLS-scoped. Subscriptions should not be stored as a single synced KV value because they are per-device and sensitive.
- **Shoot/delivery push requires parity with existing tray logic:** `classifyProjectReminders()` in `assets/js/tracker-state.js` is client-side and uses `getLocalTodayISO()`. The server must replicate its target-date rule, completed exclusion, lead-day window, and `dismissed[projectId] === targetDate` suppression exactly, or the tray badge and push alerts will disagree. If the server cannot share code directly (CommonJS vs browser IIFE), document the rule and add parity tests.
- **Payment/invoice due is a new rule, not currently in the tray:** it uses existing project fields (`payment` fee, `paymentRecords`, dates via `getProjectDates`, remaining via `getProjectRemaining`). Clarify in UI that this alert is tied to project balance/end date, not to invoices in Invoice Studio. Recommend including completed-but-unpaid projects and excluding projects with no date.
- **Push prefs must survive existing normalization:** `normalizeReminderPrefs()` returns only `{ leadDays, dismissed }` and drops unknown fields. Either extend it (and all callers/tests) to preserve push prefs, or store push prefs under a separate `studio_kv` key/table. Also note the known offline KV overwrite issue in `CONCERNS.md` — a server-read prefs record should not be lost because of offline local edits.
- **Click-to-open depends on auth and Tracker changes that do not exist yet:** `LuminosityAuth.requireSession()` redirects to `index.html` without a return URL; `index.html` login always redirects to `tracker.html`; session lives in tab-scoped `sessionStorage`. Deep-link support (`?project=<id>`) plus login return-to is a hard dependency for cold-start click behavior. Existing Tracker view hashes must remain untouched.
- **iOS depends on a web app manifest / installability:** Luminosity currently has no manifest or `apple-touch-icon` links in its HTML entry points. Add a manifest with `display: standalone`, icons, and `id` (plus `apple-touch-icon`) so older iOS opens the Home Screen app as a web app; on iOS 26 the manifest is optional but still good practice. Without install guidance, iOS users in Safari tabs will only ever see "unsupported".
- **Logout/admin disable integration:** `LuminosityAuth.logout()` already clears the active user's caches; add this-device unsubscribe + server deletion there. `api/admin/users.js` PATCH disable/DELETE should stop dispatch (at minimum the dispatcher checks `is_active`; ideally also clean subscriptions).
- **Scheduling/config dependency:** Vercel Cron/Schedule endpoint, VAPID keypair in server env (private key never client-side), public key via `/api/config` or a dedicated endpoint, and a new Supabase subscriptions table with RLS. Legacy Cron is UTC-only; Schedules support timezone. Use a secret/private target for the dispatch endpoint.
- **Conflict — per-item alerts vs digest:** current requirement is daily alerts per active item; a single digest would conflict. Keep digest as a later opt-in mode.
- **Conflict — auto-acknowledge on click vs explicit acknowledgement:** click-to-open must not silently mutate acknowledgement state.
- **Conflict — notification actions vs Safari:** do not rely on action buttons; single tap is the cross-platform path.

---

## MVP Definition

### Launch With (v1)

Minimum viable product that satisfies the milestone and is honest on every platform.

- [ ] **Service worker + VAPID push pipeline** — root-scoped SW (`push`, `notificationclick`, `pushsubscriptionchange` handlers), server send endpoint, subscriptions table with RLS, VAPID env keys.
- [ ] **Device opt-in/out in Reminders tray** — master toggle with user-gesture permission request, subscribe/unsubscribe, server registration confirmation, and explicit behavior for default/granted/denied/unsupported/iOS-needs-install/server-error states.
- [ ] **Per-type toggles** — Shoot & Delivery Reminders and Payment / Invoice Due, persisted per user, server-enforced, default ON when notifications are enabled.
- [ ] **Send Test Notification** — real push through server, bypasses toggles/dedupe, reports delivery count/failures, click opens Tracker.
- [ ] **Closed-app push delivery** — SW `push` shows notification via `showNotification()` inside `waitUntil()`; short TTL; best-effort messaging.
- [ ] **Daily shoot/delivery dispatch** — server-side rule matching existing tray classification (lead days, acknowledged state, completed exclusion), one alert per active item per local day.
- [ ] **Daily payment/invoice due dispatch** — end date reached + remaining balance > 0, one alert per active item per local day, repeats until resolved.
- [ ] **Multi-device fan-out + cleanup** — one row per endpoint, send to all, isolate failures, prune `404`/`410`, handle `pushsubscriptionchange`/reconcile on load.
- [ ] **Click-to-open project** — focus existing Tracker tab + open project, or open `/tracker?project=<id>`; preserve target through login on cold start; missing-project toast; iOS pending-target fallback.
- [ ] **Privacy/safety basics** — content without client/financial detail by default; logout unsubscribes this device; admin-disabled users get no dispatch; no permission prompt on load.

### Add After Validation (v1.x)

Add once real devices (especially iPhone) and daily cron have been validated.

- [ ] **Device list / remote revoke** — when users report multiple devices or lost-device concerns.
- [ ] **User-selectable delivery time / timezone** — when users complain alerts arrive at a bad local time.
- [ ] **Snooze / per-item mute** — when daily payment repeats become noisy.
- [ ] **Lock-screen privacy toggle** — when users share devices or request more detail.
- [ ] **Delivery diagnostics / last test status** — when support confusion appears.
- [ ] **Daily digest mode** — only as an explicit opt-in that preserves click-to-project.

### Future Consideration (v2+)

Defer until core push reliability and adoption are established.

- [ ] **Notification action buttons (Acknowledge / Mark Paid)** — defer until Safari supports actions and service-worker auth/state can be made safe.
- [ ] **Additional alert types** (invoice sent, client follow-up, expense) — avoid scope creep now.
- [ ] **Email/SMS fallback** — only if push best-effort gaps prove material for business-critical payment reminders.
- [ ] **Per-device per-type granularity** — likely never worth the UI/server complexity.

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Device opt-in/out + permission state handling | HIGH | MEDIUM | P1 |
| Per-type toggles + server enforcement | HIGH | MEDIUM | P1 |
| Send Test Notification | HIGH | MEDIUM | P1 |
| Closed-app push delivery (SW + VAPID) | HIGH | HIGH | P1 |
| Daily shoot/delivery alerts (tray parity) | HIGH | HIGH | P1 |
| Daily payment/invoice due alerts | HIGH | HIGH | P1 |
| Multi-device fan-out + stale cleanup | HIGH | MEDIUM | P1 |
| Click-to-open project (incl. cold-start login) | HIGH | MEDIUM–HIGH | P1 |
| Local-date correctness + daily idempotency | HIGH | MEDIUM | P1 |
| Logout / admin-disable cleanup | HIGH (privacy) | LOW–MEDIUM | P1 |
| Privacy-safe notification content | MEDIUM | LOW | P1 |
| Device list / remote revoke | MEDIUM | MEDIUM | P2 |
| User-selectable delivery time / timezone | MEDIUM | MEDIUM–HIGH | P2 |
| Snooze / per-item mute | MEDIUM | MEDIUM | P2 |
| Lock-screen privacy toggle | MEDIUM | LOW–MEDIUM | P2 |
| Delivery diagnostics / last test status | MEDIUM | LOW–MEDIUM | P2 |
| Daily digest mode | LOW–MEDIUM | MEDIUM | P3 |
| Notification action buttons | MEDIUM | HIGH | P3 |
| Extra alert types | LOW | MEDIUM | P3 |

**Priority key:** P1 = must have for launch; P2 = should have, add when possible; P3 = nice to have, future consideration.

---

## Competitor Feature Analysis

Pattern synthesis from mainstream calendar/task/team-chat notification UX and platform guidance; not a formal competitor audit. Confidence: LOW–MEDIUM for specific product behavior, HIGH for platform constraints.

| Feature | Calendar apps (typical) | Task/reminder apps (typical) | Team chat / desktop apps (typical) | Our Approach |
|---------|-------------------------|------------------------------|------------------------------------|--------------|
| Opt-in location | Notification settings panel; per-calendar toggles | Settings → Notifications; browser notification toggle | Per-workspace/device settings; explicit enable button | Inside Reminders bell/tray (contextual, matches milestone) |
| Blocked/unsupported handling | Instructions to change browser settings; some show disabled state | Often weak; better apps show "blocked in browser" | Desktop apps show OS-level permission guidance | Explicit state matrix + iOS Add to Home Screen guidance |
| Test notification | Varies; many lack it | Some offer "send test notification" | Common for integrations/desktop notifications | Dedicated Send Test Notification button with delivery count |
| Multi-device | Per-device enable; all enabled devices get alerts | Usually per-device; account-level settings | Per-device + per-workspace; device list in some | Per-device master toggle; all subscribed devices receive; device list deferred |
| Per-type toggles | Per-calendar/event reminders | Project/list/type toggles | Channel/mention controls | Two user-level toggles: Shoot & Delivery; Payment / Invoice Due |
| Click behavior | Opens event/calendar | Opens task/project | Opens channel/message | Focus/open Tracker on the relevant project modal |
| Closed-app delivery | Web push/PWA where supported; mobile app | Web push/PWA; mobile app | Desktop/mobile app push | Service worker + VAPID + server daily dispatch; honest platform limits |
| Privacy on lock screen | Event title often shown | Task title often shown | Sender/message preview configurable | Project title + generic due wording by default; privacy mode later |

---

## Open Questions and Assumptions to Confirm

1. **Daily delivery time / timezone:** milestone says daily scheduled dispatch but not a user-chosen time. Assumption: use the browser's IANA timezone for date correctness and a single daily schedule with jitter; per-user delivery time is v1.x. Confirm whether a fixed UTC run is acceptable for the first release.
2. **Test target:** recommended sending to all subscribed devices with a count; confirm whether users expect the test only on the device they tapped it on.
3. **Per-type toggle defaults:** assumed both ON once the user enables notifications; confirm no preference for "Shoot & Delivery on, Payment off" by default.
4. **Payment due inclusion rules:** recommended include completed-but-unpaid projects, exclude projects with no end/start date, and trigger on `endDate <= today`. Confirm these boundaries.
5. **Click-to-open cold start:** requires auth return-to + Tracker deep-link work; confirm that adding `?project=<id>` and login redirect preservation is in scope for this milestone (otherwise clicking while logged out cannot satisfy the requirement).
6. **iOS install experience:** adding a web app manifest/apple-touch-icon and "Add to Home Screen" guidance is a prerequisite for iOS push; confirm this is in scope.
7. **Logout cleanup:** assumed logout unsubscribes the device; confirm whether users should stay subscribed across logout on their personal device (privacy vs convenience tradeoff).
8. **Click and acknowledgement:** assumed click does not acknowledge; confirm no expectation that opening the project dismisses the reminder.
9. **Browser-closed desktop behavior:** desktop users may expect notifications with the browser fully quit; platform docs say delivery requires the browser process running. UI copy must set expectations.
10. **iOS closed-PWA deep-link bug:** verify on a real iPhone (current iOS) whether `clients.openWindow` honors the project URL; if not, implement the pending-target fallback before calling click-to-project complete.

---

## Sources

Confidence notes: Official primary sources were fetched directly and cross-checked. Provider-tier from `classify-confidence`: `websearch --verified` = MEDIUM; `context7` = MEDIUM; raw `webfetch` = LOW (treated as primary-source input, corroborated where possible). Platform facts marked HIGH above are corroborated by at least two official sources (e.g., MDN + WebKit + web.dev). Fast-moving iOS details should be re-verified against current iOS release notes during implementation.

- [MDN — Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) — service worker requirement, `PushManager.subscribe`, subscription endpoint uniqueness, `push`/`pushsubscriptionchange` events. (Last modified May 2025; official)
- [MDN — PushManager.subscribe()](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe) — `userVisibleOnly`, `applicationServerKey`/VAPID, user-gesture requirement (Firefox 72+). (Updated Jun 2025; official)
- [MDN — Notification.permission](https://developer.mozilla.org/en-US/docs/Web/API/Notification/permission_static) — `default`/`granted`/`denied` semantics. (Official)
- [MDN — ServiceWorkerRegistration.showNotification()](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification) — options (`tag`, `data`, `actions`, `renotify`, `requireInteraction`), permission/active worker errors. (Updated Oct 2026; official)
- [MDN — notificationclick event](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/notificationclick_event) — focus existing client or `clients.openWindow`. (Updated Oct 2026; official)
- [MDN — push event](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/push_event) — payload handling. (Updated Oct 2026; official)
- [MDN — pushsubscriptionchange event](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event) — rotation/revocation; support varies. (Updated Oct 2026; official)
- [MDN — PushSubscription](https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription) — endpoint, keys, `expirationTime`, `unsubscribe()`. (Updated Nov 2026; official)
- [MDN — Push API Best Practices](https://developer.mozilla.org/en-US/docs/Web/API/Push_API/Best_Practices) — ethical opt-in, browser mitigations, user interaction. (2023; official)
- [web.dev — Push notifications overview](https://web.dev/articles/push-notifications-overview) — permission → subscribe → send → service worker → notification pipeline; push service queueing; TTL/urgency/topic. (Google; official guidance)
- [web.dev — Permission UX](https://web.dev/articles/push-notifications-permissions-ux) — user-gesture opt-in, double-permission pattern, settings panel, bad UX of page-load prompts, blocked permission cannot be re-requested, offer opt-out. (Google; official guidance)
- [web.dev — Handling push events](https://web.dev/articles/push-notifications-handling-messages) — `event.waitUntil()` requirement and Chrome default notification fallback. (Google; official guidance)
- [web.dev — Notification behavior](https://web.dev/articles/push-notifications-notification-behaviour) — click handling, `tag`, `renotify`, `requireInteraction`. (Google; official guidance)
- [web.dev — Push FAQ](https://web.dev/articles/push-notifications-faq) — Android wakes browser; desktop requires browser process running; closed-browser behavior; standalone launch heuristics. (Google; official guidance)
- [web.dev — Common issues and reporting bugs](https://web.dev/articles/push-notifications-common-issues-and-reporting-bugs) — 404/410 delete subscription; 413 payload >4096 bytes; 429 rate limits; VAPID authorization failures. (Google; official guidance)
- [WebKit — Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) — iOS/iPadOS 16.4 Home Screen web app requirement, user-gesture permission, APNs, Focus, Badging, manifest ID. (Feb 2023; official Apple/WebKit)
- [WebKit — Safari 26 features](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) — iOS/iPadOS 26 default Home Screen web-app behavior and Open as Web App toggle. (2025; official Apple/WebKit)
- [Apple Developer — Sending web push notifications in web apps and browsers](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) — Safari web push requirements; no invisible push. (Official Apple)
- [web-push README](https://github.com/web-push-libs/web-push) — VAPID key generation, `sendNotification`, TTL/urgency/topic, Safari localhost subject rejection, browser support table. (Library docs; official for library)
- [Chromium Blog — Quieter permission UI for notifications](https://blog.chromium.org/2020/01/introducing-quieter-permission-ui-for.html) — Chrome quieter UI / auto-blocking. (Official Chromium; 2020, still relevant)
- [Vercel — Cron Jobs (legacy)](https://vercel.com/docs/schedules/cron-jobs) — UTC-only schedules, Hobby timing within scheduled hour, GET requests, cron headers. (Official Vercel; updated Nov 2026)
- [Vercel — Schedules](https://vercel.com/docs/schedules) — timezone support, jitter, static/dynamic schedules, plan cadence notes. (Official Vercel; updated Dec 2026)
- [WebKit Bug 259212](https://bugs.webkit.org/show_bug.cgi?id=259212) and [Stack Overflow 79373769](https://stackoverflow.com/questions/79373769/clients-openwindowspecificurl-opens-the-base-url-instead-of-specificurl-when-o) — reported iOS closed-PWA `clients.openWindow(url)` base-URL behavior. (Community/bug tracker; MEDIUM confidence — verify on device)
- [progressivewebapps.com — Web Push on iOS & Safari](https://progressivewebapps.com/background/ios-web-push/) — iOS timeline, Home Screen only, notification actions unsupported on Safari, iOS 26 notes. (Secondary; corroborated with WebKit blog; MEDIUM)
- [Luminosity codebase](file:///workspaces/Luminosity) — `assets/js/tracker-state.js` (`classifyProjectReminders`, `normalizeReminderPrefs`, `getProjectDates`, `getProjectRemaining`), `assets/js/tracker-reminders.js`, `tracker.html` tray markup, `assets/js/auth.js` (`requireSession`, `logout`, `sessionStorage`), `index.html` login redirect, `vercel.json` CSP (`worker-src 'self' blob:`), `.planning/codebase/CONCERNS.md`. (Direct code inspection; HIGH for existing behavior)

---

*Feature research for: Web Push device notifications (Luminosity v0.1.1 alpha)*
*Researched: 2026-12-23*
