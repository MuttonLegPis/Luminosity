# Requirements: Luminosity

**Defined:** 2026-12-23
**Milestone:** v0.1.1 alpha 0.1.1
**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## v0.1.1 Requirements

Requirements for the Web Push device notifications milestone. Each maps to roadmap phases.

### Core Web Push Infrastructure

- [x] **PUSH-01**: Service worker (`sw.js`) registered at root scope handles `push`, `notificationclick`, and `pushsubscriptionchange`, calling `registration.showNotification()` inside `event.waitUntil()` with short TTL so closed-app/background delivery works on supported platforms (including Web App Manifest support for iOS Home Screen install)
- [x] **PUSH-02**: VAPID-authenticated serverless subscription and send pipeline reads VAPID keys from environment variables (never hardcoded) and stores one `public.push_subscriptions` row per browser/device endpoint scoped by `user_id` with strict `auth.uid() = user_id` PostgreSQL RLS
- [x] **PUSH-03**: Multi-device fan-out sends notifications to all active subscriptions for a user, isolates per-device failures, reconciles local vs server subscriptions on load/tray open, and automatically prunes expired endpoints returning `404`/`410`
- [x] **PUSH-04**: Logout unsubscribes the current browser/device and deletes its server subscription row before clearing local caches; notification payloads remain privacy-safe (project title + generic due/overdue wording, no client contact details or raw financial amounts by default, under 4 KB)

### Reminders Tray Controls & Preferences

- [x] **PREF-01**: User can enable or disable notifications for the current device via a master toggle in the Reminders bell/tray, requesting browser permission only from a direct user gesture and displaying ON only when permission is granted, an active `PushSubscription` exists, and server registration succeeded
- [x] **PREF-02**: Reminders tray accurately renders all permission and availability states (`default`, `granted-not-enabled`, `enabled`, `denied`, `unsupported`, iOS needs Home Screen install, and server/reconnect error) with actionable guidance and never auto-prompts on page load
- [x] **PREF-03**: User can independently toggle **Shoot & Delivery Reminders** and **Payment / Invoice Due** alerts (user-level preferences, default ON once enabled, persisted in cloud alongside detected IANA timezone and enforced server-side)
- [x] **PREF-04**: User can click **Send Test Notification** in the Reminders tray to trigger a real server push (bypassing type toggles and daily dedupe) and receive accurate feedback on sent device count or clear failure/zero-subscription errors

### Daily Scheduled Server Dispatch

- [x] **DISP-01**: Scheduled serverless dispatcher (Vercel Cron / Schedule) evaluates **Shoot & Delivery Reminders** matching existing tray classification (non-completed projects, `startDate` if today/future else `endDate`, overdue or within user's lead-time days, skipping `dismissed[projectId] === targetDate`)
- [x] **DISP-02**: Scheduled serverless dispatcher evaluates **Payment / Invoice Due** alerts for projects where `endDate <= today` (falling back to `startDate`) and remaining balance `> 0` (`max(0, fee - sum(paymentRecords.amount))`), including completed-but-unpaid projects and excluding undated projects, repeating daily until resolved
- [x] **DISP-03**: Dispatcher computes "today" in each user's stored IANA timezone, enforces daily idempotency per `(user_id, project_id, alert_type, local_date)` to prevent duplicate sends across retries, skips disabled accounts (`studio_profiles.is_active = false`), and coalesces repeats using a per-item notification `tag`

### Notification Deep-Linking

- [x] **NAV-01**: Clicking a notification closes it and focuses an existing Tracker window or opens `/tracker?project=<id>` focused on the relevant project (clicking a test notification opens Tracker without a specific project)
- [x] **NAV-02**: Cold-start notification clicks preserve the target project across login (including iOS Home Screen fallback), display a clear toast if the project was deleted or missing, and never auto-acknowledge reminders on click

## Future Requirements

Deferred to v1.x / v2+ after validating real devices and daily scheduled dispatch.

### Push Enhancements (v1.x)

- **PUSH-05**: Device list and remote revoke UI showing subscribed browsers/devices with last-seen/last-success timestamps
- **PREF-05**: User-selectable daily delivery hour and manual timezone override
- **PREF-06**: Per-project snooze ("remind me tomorrow") or per-item mute
- **PREF-07**: Lock-screen privacy mode toggle (generic text vs detailed alert preview)
- **PREF-08**: Delivery diagnostics panel showing last test timestamp and per-device failure reasons
- **DISP-04**: Optional daily summary digest mode preserving click-to-project navigation

### Deferred Platform Features (v2+)

- **NAV-03**: Notification action buttons (Acknowledge / Mark Paid) once Safari supports actions and service-worker auth is safe
- **DISP-05**: Additional alert types (invoice sent, client follow-up, expense alerts) and optional email/SMS fallback

## Out of Scope

Explicitly excluded from v0.1.1 to protect UX, security, and platform compatibility.

| Feature | Reason |
|---------|--------|
| Prompting for notification permission on page load | Browsers block or auto-quiet unsolicited prompts; denial is sticky |
| In-app-only toasts or client-side `setInterval` timers as push substitute | Fails the core requirement of delivery while Luminosity is closed |
| Single subscription slot per user (last device wins) | Breaks multi-device delivery requirement |
| Per-device x per-type toggle matrix | Excessive UI/server complexity; one device toggle + two user-level type toggles is clearer |
| Auto-acknowledging reminders on notification click | Tapping to inspect a project must not silently mutate reminder acknowledgement state |
| Exposing client PII or raw balances on lock screens by default | Notifications are visible without authentication on locked/shared devices |
| Public self-service registration or cross-user shared workspaces | Remains admin-provisioned single-tenant per user |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PUSH-01 | Phase 5 | Complete |
| PUSH-02 | Phase 5 | Complete |
| PUSH-03 | Phase 5 | Complete |
| PUSH-04 | Phase 5 | Complete |
| PREF-01 | Phase 6 | Complete |
| PREF-02 | Phase 6 | Complete |
| PREF-03 | Phase 6 | Complete |
| PREF-04 | Phase 6 | Complete |
| DISP-01 | Phase 7 | Complete |
| DISP-02 | Phase 7 | Complete |
| DISP-03 | Phase 7 | Complete |
| NAV-01 | Phase 7 | Complete |
| NAV-02 | Phase 7 | Complete |

**Coverage:**
- v0.1.1 requirements: 13 total
- Mapped to phases: 13
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-23*
*Last updated: 2026-12-23 after v0.1.1 roadmap creation*
