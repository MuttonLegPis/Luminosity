---
gsd_state_version: "1.0"
milestone: v0.1.1
milestone_name: alpha 0.1.1
current_phase: 7
current_phase_name: Daily Scheduled Dispatch & Notification Deep-Linking
status: planning
stopped_at: Phase 06 complete, ready to plan Phase 7
last_updated: "2026-12-24T04:59:57.916Z"
last_activity: 2026-12-24
last_activity_desc: Phase 06 complete, transitioned to Phase 7
state_head: fb1099c65c8c71159936262eb2938634909ce06c
progress:
  total_phases: 3
  completed_phases: 2
  total_plans: 11
  completed_plans: 11
  percent: 67
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-12-23)

**Core value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.
**Current focus:** Phase 06 — Reminders Tray Opt-In, Preferences & Test Notifications

## Current Position

Phase: 7 — Daily Scheduled Dispatch & Notification Deep-Linking
Plan: 2 plans (Wave 1: 07-01, Wave 2: 07-02)
Status: Planned — ready to execute
Last activity: 2026-12-24 — Phase 06 complete, transitioned to Phase 7


## Performance Metrics

**Velocity:**
- Total plans completed: 22
- Average duration: - min
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 3 | - | - |
| 2 | 2 | - | - |
| 3 | 3 | - | - |
| 4 | 3 | - | - |
| 05 | 6 | - | - |
| 06 | 5 | - | - |

**Recent Trend:**
- Last 5 plans: -
- Trend: -

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 01 P01 | 5 min | 2 tasks | 8 files |
| Phase 01 P02 | 3 min | 2 tasks | 2 files |
| Phase 01-multi-user-auth-data-isolation-security-foundation P03 | 1 min | 2 tasks | 5 files |
| Phase 02-sync-reliability-performance-hardening P01 | 4 min | 2 tasks | 6 files |
| Phase 02 P02 | 4 min | 2 tasks | 2 files |
| Phase 03 P01 | 5 min | 2 tasks | 6 files |
| Phase 03 P02 | 4 min | 2 tasks | 8 files |
| Phase 03 P03 | 2 min | 2 tasks | 6 files |
| Phase 04 P01 | 2 min | 2 tasks | 3 files |
| Phase 04 P02 | 3 min | 3 tasks | 10 files |
| Phase 04 P03 | 3 min | 3 tasks | 3 files |
| Phase 05 P01 | 4min | 3 tasks | 12 files |
| Phase 05 P02 | 3min | 2 tasks | 7 files |
| Phase 05 P03 | 5min | 3 tasks | 9 files |
| Phase 05 P04 | 4min | 3 tasks | 6 files |
| Phase 05 P05 | 4min | 3 tasks | 5 files |
| Phase 05 P06 | 2min | 3 tasks | 7 files |
| Phase 06 P03 | 2min | 3 tasks | 4 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Init]: Coarse 4-phase MVP roadmap derived from 25 v1 requirements (`AUTH`/`SEC`/`FIX-01` foundation → `FIX`/`SEC` hardening → Client & Reminder features → Mobile/Nav/Audio polish)
- [Init]: Per-user data isolation (`user_id` + PostgreSQL RLS) and admin-only account provisioning established in Phase 1 before transactional RPCs and new domain tables
- [Phase 01]: Map Studio User ID handles server-side to <studioUserId>@users.luminosity.internal for Supabase Auth password grants with studio_profiles.is_active enforcement
- [Phase 01]: Remove localStorage Supabase URL/key overrides in StudioDB so /api/config is the sole credential source
- [Phase 01]: Guard StudioDB.ensureReady() with initInFlight so concurrent calls share initPromise even after an error state
- [Phase 01]: Authenticated /api/admin/users via SHA-256 digests compared with crypto.timingSafeEqual against ADMIN_SECRET_KEY
- [Phase 01]: Rolled back auth.users creation in POST /api/admin/users when studio_profiles insertion fails to prevent orphan accounts
- [Phase 01-multi-user-auth-data-isolation-security-foundation]: Hydrated #activeUserChip via textContent and guarded #logoutBtn with disabled state and index.html fallback
- [Phase 01-multi-user-auth-data-isolation-security-foundation]: Preserved 'unsafe-inline' in vercel.json script-src and style-src until Phase 2 SEC-02 migrates inline handlers
- [Phase 02-sync-reliability-performance-hardening]: Eliminated all 50 Tracker inline onclick attributes via escapeHTML-escaped data-* attributes and delegated click listeners while keeping window.* helpers intact
- [Phase 02-sync-reliability-performance-hardening]: Replaced CSS selector interpolation in toggleStatusNavbar() and togglePayProjectDetails() with document.getElementById() and dataset matching
- [Phase 02-sync-reliability-performance-hardening]: Neutralized spreadsheet formula prefixes in exportProjectsCsv() via csvSafeCell() while keeping finite numeric columns unprefixed
- [Phase 02]: Tightened exportInvoiceAsPDF() draft-isolation check to targetInvoice === invoice so same-ID historical exports preserve invoice:draft
- [Phase 02]: Bound #leftTrackerStrip click handler in bindToolbar() while retaining window.slideTransitionToTracker on window
- [Phase 03]: Store client_id as default '' text on public.projects and public.invoices with (user_id, client_id) indexes
- [Phase 03]: Keep Invoice Studio manual Bill-To inputs intact on empty client reset while clearing stale fields when switching saved clients
- [Phase 03]: Bump Studio JSON backup payload to version 7 with optional clients array restore via StudioDB.replaceAllClients()
- [Phase 03]: Restrict state.lastListView to table or grid when toggling into clients or stats so returning to list view never loops
- [Phase 03]: Deduplicate imported clients by ID during backup Merge while preserving IDs so linked project clientId references stay intact
- [Phase 03]: Store targetDate alongside each dismissed projectId in reminders:prefs.dismissed so acknowledgments automatically clear if a project shoot/delivery date is rescheduled
- [Phase 03]: Select targetDate as startDate when both startDate and endDate are valid and startDate >= today, otherwise endDate
- [Phase 04]: Persist UI sound state in browser-level localStorage ('luminosity:sound_enabled' with 'luminosity:audio_enabled' fallback) and optional StudioDB 'audio:prefs' sync so mute preferences survive logout
- [Phase 04]: Enforce >= 50ms per-cue cooldowns, max 6 concurrent voices, and <= 0.06 gain (<= 0.03 for 'nav') in LuminosityAudio with silent no-op fallback when AudioContext is missing or throws
- [Phase 04]: Contain fixed ambient backdrops inside overflow-hidden .ambient-backdrop while converting index.html and admin.html to scrollable min-height: 100dvh viewports with >= 44px touch targets
- [Phase 04]: Allowlist window.location.hash and sessionStorage view names via HASH_TO_VIEW and VALID_TRACKER_VIEWS instead of passing arbitrary hash fragments to DOM selectors
- [Phase 04]: Clear luminosity:tracker:view inside LuminosityAuth.clearSession() so logging out resets remembered tab state
- [Phase 04]: Hide hover-only .right-edge-strip below 860px and expose #mobileInvoiceNavBtn (44px header pill) for touch-accessible Invoice Studio navigation
- [Phase 04]: Compare stagedAt timestamps when both localStorage and sessionStorage hold invoiceApp:incoming_project, and retain staged payload until storeSet('invoice:draft', ...) returns true
- [Phase 04]: Compute --sheet-scale = Math.max(0.25, Math.min(1, wrapWidth / 900)) and explicit .sheet-wrap height on <= 900px while preserving 900px paper layout and resetting transform: none !important in @media print
- [Phase 04]: Invoke LuminosityAudio.play(...) directly with defensive guards on save, delete, export, and user-initiated navigation while keeping boot initialization silent
- [Phase 05]: Pinned web-push@^3.6.7 (CommonJS 3.x line) in root package.json without type:module so Vercel api/*.js functions remain CommonJS-compatible
- [Phase 05]: Passed vapidDetails per web-push sendNotification call (TTL 86400s) in api/_lib/push.js to avoid global state mutation across concurrent serverless invocations
- [Phase 05]: Generated dedicated dark-theme obsidian/gold 'L' monogram PNG icon set (192/512/opaque 180 apple-touch-icon + transparent monochrome 72 badge) and standalone manifest.webmanifest pointing start_url to /tracker
- [Phase 05]: Implemented root push-only sw.js with zero fetch interception, zero IndexedDB/Cache usage, strict relative-URL/icon sanitization, and postMessage rotation/click channels (luminosity:push-subscription-changed, luminosity:notification-click)
- [Phase 05]: Combined AbortController with Promise.race timeout in deleteFromServer() so logout push cleanup completes within 3000ms and always unsubscribes locally
- [Phase 05]: Loaded assets/js/push.js before requireSession() on tracker.html and invoices.html and enforced shared-device isolation before VAPID/permission checks in reconcile()
- [Phase 05]: Fail closed with HTTP 502 on studio_profiles lookup errors and permit allowInactive DELETE /api/push/subscriptions for disabled-account cleanup (CR-03, WR-01)
- [Phase 05]: Enforce SSRF endpoint validation on ingest, DB CHECK constraints, fan-out DB row re-validation, 20-device per-user cap, and revoke direct authenticated INSERT/UPDATE on push_subscriptions (CR-01)
- [Phase 05]: Cap plaintext Web Push payloads at 3850 UTF-8 bytes (MAX_PLAINTEXT_PAYLOAD_BYTES) so RFC 8291 encrypted bodies stay strictly under 4096 bytes (WR-04)
- [Phase 05]: sw.js sanitizeRelativeUrl() rejects ASCII control chars/backslashes and validates WHATWG same-origin URL resolution against https://luminosity.local (CR-02)
- [Phase 05]: enforceSharedDeviceIsolation() unsubscribes any unowned local PushSubscription without exact storedOwner === activeUserId match and reconcile() forbids unowned auto-registration (CR-04)
- [Phase 05]: bootTracker() runs LuminosityPush.initOnBoot() fire-and-forget outside Promise.all and loadPushConfig() returns uncached { ok: false } -> reconnect-error on offline/5xx failures (WR-03, WR-05)
- [Phase 05]: Reject parsed.pathname.startsWith('//') and re-verify normalized URL origin against sentinel in sw.js and api/_lib/push.js (CR-01)
- [Phase 05]: Anchor chk_push_subscriptions_endpoint_https private-host exclusions to host boundaries and reject control/whitespace/empty DNS labels in parity with validateSubscriptionInput() (WR-01, WR-02)
- [Phase 05]: Validate SUPABASE_SERVICE_ROLE_KEY up front in authenticateRequest() returning HTTP 500 and remove dead post-auth guard in api/push/subscriptions.js (IN-01)
- [Phase 06]: Sync detected IANA timezone on both initOnBoot() and tray open (deduplicated once per user session) so Phase 7 has timezone data for any user
- [Phase 06]: Hydrate per-type push preferences on tray open and post-enable, guarding each toggle with per-key in-flight state and revert-on-failure

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 1 | Create v0.1.1-alpha branch, commit current changes, and push to origin | 2026-12-23 | 0edc15b | — |

## Deferred Items

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| *(none)* | | | | |

## Session Continuity

Last session: 2026-12-24T03:40:23.332Z
Stopped at: Phase 06 complete, ready to plan Phase 7
Resume file: None

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
