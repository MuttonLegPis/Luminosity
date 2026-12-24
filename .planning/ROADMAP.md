# Roadmap: Luminosity

## Milestones

- ✅ **v1.0 MVP** — Phases 1–4 (shipped 2026-12-18)
- 🚧 **v0.1.1 alpha 0.1.1** — Phases 5–7 (in progress)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–4) — SHIPPED 2026-12-18</summary>

- [x] **Phase 1: Multi-User Auth, Data Isolation & Security Foundation** (3/3 plans) — completed 2026-12-17
- [x] **Phase 2: Sync Reliability, Performance & Hardening** (2/2 plans) — completed 2026-12-17
- [x] **Phase 3: Client Directory & Shoot Reminders** (3/3 plans) — completed 2026-12-17
- [x] **Phase 4: Mobile Experience, Navigation Flow & Audio Feedback** (3/3 plans) — completed 2026-12-18

Archive: [v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md) · [v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)

</details>

### 🚧 v0.1.1 alpha 0.1.1 (In Progress)

**Milestone Goal:** Add real device Web Push notifications for shoot/delivery reminders and overdue project balances, delivered even when Luminosity is closed.

- [x] **Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline** - Root service worker, Web App Manifest, RLS-protected `push_subscriptions` schema, VAPID serverless fan-out with `404`/`410` pruning, and logout/privacy safeguards (completed 2026-12-24)
- [x] **Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications** - Reminders bell/tray device opt-in state machine, persisted per-type toggles and timezone, and real Send Test Notification workflow (completed 2026-12-24)
- [x] **Phase 7: Daily Scheduled Dispatch & Notification Deep-Linking** - Daily Vercel scheduled dispatcher for shoot/delivery and unpaid overdue alerts with timezone idempotency, plus Tracker notification click deep-linking (completed 2026-12-24)

## Phase Details

### Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline

**Goal**: Users have a secure, multi-device Web Push infrastructure with a root service worker, RLS-scoped subscription storage, VAPID-signed fan-out delivery, automatic stale endpoint pruning, and safe logout cleanup.
**Depends on**: Phase 4
**Requirements**: PUSH-01, PUSH-02, PUSH-03, PUSH-04
**Success Criteria** (what must be TRUE):
  1. A root-scoped service worker (`sw.js`) registers cleanly, receives Web Push payloads even when no Luminosity tab is open, displays privacy-safe notifications via `registration.showNotification()` inside `event.waitUntil()` with short TTL, and handles `pushsubscriptionchange`.
  2. Authenticated users can register and delete browser push subscriptions via serverless endpoints backed by `public.push_subscriptions` with `auth.uid() = user_id` RLS, reading VAPID keys strictly from environment variables (never hardcoded in client or server source).
  3. Sending a notification to a user fans out across every active browser/device endpoint independently so one failed endpoint never blocks others, while `404`/`410` responses automatically prune stale rows and client boot/tray open reconciles local vs server registration.
  4. Logging out of Luminosity unsubscribes the current browser/device and removes its server subscription row before clearing local caches, and default payloads exclude client PII and raw financial balances while staying well under 4 KB.
**Plans**: 6/6 plans complete (3 gap-closure plans added)

Plans:
**Wave 1**
- [x] 05-01-PLAN.md — Serverless VAPID pipeline, `public.push_subscriptions` schema/RLS, `/api/push/subscriptions`, `/api/config` extension, and automated pipeline tests
- [x] 05-02-PLAN.md — Dark-theme "L" monogram PWA/notification icons, `manifest.webmanifest`, root push-only `sw.js`, and automated Service Worker tests

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 05-03-PLAN.md — Client `assets/js/push.js` manager, logout/403/401 and shared-device cleanup, boot/tray reconciliation, HTML PWA tags, and client tests

**Wave 3 (Gap Closure)** *(blocked on Wave 1 & Wave 2 completion)*
- [x] 05-04-PLAN.md — Backend & schema gap closure: fail-closed `studio_profiles` auth, SSRF/URL hardening, `CHECK` constraints + grant tightening, disabled-account `DELETE`, `< 4 KB` encrypted payload ceiling, prune accounting, and UTF-8/Buffer JSON parsing
- [x] 05-05-PLAN.md — Service Worker & client gap closure: `sw.js` control-char URL sanitization & `focus()` fallback, unowned shared-device isolation, active-SW wait on `subscribe()`, non-blocking Tracker boot, offline config state, and rotation `oldEndpoint` fallback

**Wave 4 (Gap Closure)** *(blocked on Wave 3 completion)*
- [x] 05-06-PLAN.md — Residual `CR-01` dot-segment open-redirect fix (`sw.js`, `api/_lib/push.js`), `WR-01`/`WR-02` JS/SQL endpoint validation parity (`supabase-schema.sql`, `api/_lib/push.js`), and `IN-01` missing `SUPABASE_SERVICE_ROLE_KEY` early-500 cleanup (`api/_lib/auth.js`, `api/push/subscriptions.js`)

**UI hint**: no

### Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications

**Goal**: Users can confidently opt in or out on each device from the Reminders bell/tray, see honest permission and iOS install status, configure independent alert types in the cloud, and verify delivery with a real test push.
**Depends on**: Phase 5
**Requirements**: PREF-01, PREF-02, PREF-03, PREF-04
**Success Criteria** (what must be TRUE):
  1. Clicking the master device notification toggle in the Reminders tray requests browser permission only inside the user gesture, subscribes and registers with the server, and displays ON only when permission is granted, a local `PushSubscription` exists, and server registration succeeded; turning it off removes only the current device.
  2. The Reminders tray clearly distinguishes and guides users through every state (`default`, `granted-not-enabled`, `enabled`, `denied`, `unsupported`, iOS needs Home Screen install, and server/reconnect error) without ever prompting automatically on page load.
  3. Users can independently toggle **Shoot & Delivery Reminders** and **Payment / Invoice Due** alerts (default ON once enabled), with preferences and detected browser IANA timezone persisted per user in cloud storage and enforced server-side.
  4. Clicking **Send Test Notification** dispatches a real push through the server (bypassing type toggles and daily dedupe), debounces while in flight, and reports accurate sent device count or a clear failure/zero-subscription error.
**Plans**: 5/5 plans complete (2 gap-closure plans added)
**Wave 1**
- [x] 06-01-PLAN.md
- [x] 06-02-PLAN.md
- [x] 06-04-PLAN.md — Gap closure: iOS Safari tray state priority (`PREF-02`) and isolated `push:prefs` `studio_kv` key (`PREF-03`)
- [x] 06-05-PLAN.md — Gap closure (`G-06-1`): `PGRST205` schema-missing 503 diagnostics & logging, Brave/`AbortError` subscribe guidance, and live `public.push_subscriptions` migration checkpoint

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 06-03-PLAN.md

**UI hint**: yes

### Phase 7: Daily Scheduled Dispatch & Notification Deep-Linking

**Goal**: Users receive accurate, deduplicated daily device alerts for active shoot/delivery reminders and overdue unpaid project balances, and tapping any notification opens Tracker focused directly on the relevant project.
**Depends on**: Phase 6
**Requirements**: DISP-01, DISP-02, DISP-03, NAV-01, NAV-02
**Success Criteria** (what must be TRUE):
  1. The daily scheduled Vercel serverless dispatcher evaluates active **Shoot & Delivery Reminders** using exact tray parity (non-completed projects, `startDate` if today/future else `endDate`, within user's lead-time days, respecting `dismissed[projectId] === targetDate`) and respects the user's Shoot & Delivery toggle.
  2. The daily dispatcher evaluates **Payment / Invoice Due** alerts for projects where `endDate <= today` (falling back to `startDate`) and remaining balance `> 0` (including completed-but-unpaid, excluding undated projects), repeating daily until balance is paid, date moves forward, project is deleted, or the toggle is off.
  3. Dispatch calculates "today" using each user's stored IANA timezone, deduplicates with a persisted `(user_id, project_id, alert_type, local_date)` idempotency key across cron retries, skips accounts where `studio_profiles.is_active = false`, and sets per-item notification `tag` values to coalesce repeats.
  4. Tapping an alert closes the notification and focuses an open Tracker tab or opens `/tracker?project=<id>` focused on that project (while tapping a test notification opens Tracker without a project).
  5. Cold-start clicks preserve the target project across login (with iOS Home Screen fallback), display a clear toast instead of crashing if the project was deleted, and never auto-acknowledge shoot/delivery reminders on click.
**Plans**: 2/2 plans complete

Plans:
**Wave 1**
- [x] 07-01-PLAN.md — `public.push_dispatch_log` schema/RLS, `api/_lib/push-dispatch.js` evaluators & idempotency, `api/push/dispatch.js` CRON_SECRET endpoint, `vercel.json` daily cron schedule, and `tests/push-dispatch.test.cjs`

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 07-02-PLAN.md — Cold-start `?project=<id>` login preservation (`auth.js`, `index.html`), `tracker-app.js` deep-linking & SW `postMessage` click handler with deleted-project toast, and `tests/push-deeplink.test.cjs`

**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 5 → 6 → 7

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Multi-User Auth, Data Isolation & Security Foundation | v1.0 | 3/3 | Complete | 2026-12-17 |
| 2. Sync Reliability, Performance & Hardening | v1.0 | 2/2 | Complete | 2026-12-17 |
| 3. Client Directory & Shoot Reminders | v1.0 | 3/3 | Complete | 2026-12-17 |
| 4. Mobile Experience, Navigation Flow & Audio Feedback | v1.0 | 3/3 | Complete | 2026-12-18 |
| 5. Web Push Foundation, Schema & VAPID Delivery Pipeline | v0.1.1 | 6/6 | Complete    | 2026-12-24 |
| 6. Reminders Tray Opt-In, Preferences & Test Notifications | v0.1.1 | 5/5 | Complete    | 2026-12-24 |
| 7. Daily Scheduled Dispatch & Notification Deep-Linking | v0.1.1 | 2/2 | Complete | 2026-12-24 |
