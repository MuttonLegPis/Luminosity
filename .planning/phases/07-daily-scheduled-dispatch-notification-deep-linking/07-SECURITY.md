---
phase: "07"
slug: "daily-scheduled-dispatch-notification-deep-linking"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-24"
---

# Phase 07 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Vercel Cron / External Caller -> `/api/push/dispatch` | Publicly routable serverless endpoint guarded strictly by `CRON_SECRET` Bearer token (fail-closed if unset, timing-safe SHA-256 comparison) | `Authorization` header, HTTP method |
| Serverless (`api/push/dispatch.js`) -> Supabase PostgreSQL (`service_role`) | Privileged cross-tenant batch reads (`push_subscriptions`, `studio_profiles`, `studio_kv`, `projects`) and writes (`push_dispatch_log`), isolated per `user_id` | `user_id`, profile `is_active`, prefs JSON, minimal project fields, idempotency keys |
| Browser / Client -> Supabase PostgreSQL (`public.push_dispatch_log`) | Service-role-only idempotency table with RLS enabled and all `anon`/`public`/`authenticated` privileges revoked | Blocked for all client roles |
| Serverless (`api/_lib/push-dispatch.js`) -> External Push Services (`web-push`) | Outbound RFC 8291 encrypted push notifications carrying privacy-safe titles/status and relative deep-link URLs | Project title, generic due/overdue wording, deterministic `tag`, `/tracker?project=<id>` |
| Untrusted URL Query / `localStorage` -> `assets/js/auth.js` & `index.html` | Cold-start `?project=<id>` deep-link preserved across login redirects and iOS Home Screen standalone launches | Sanitized `projectId` (`^[A-Za-z0-9_-]{1,128}$`), `luminosity:pending_project_id` |
| Service Worker (`sw.js`) -> Tracker Window (`assets/js/tracker-app.js`) | `luminosity:notification-click` `postMessage` and consumed `?project=<id>` deep-link opening an authenticated user's project modal | `projectId`, `alertType` |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-07-01 | Spoofing | `api/push/dispatch.js`, `vercel.json` | critical | mitigate | Enforces `GET`/`POST` (`405` otherwise), sets `Cache-Control: no-store`, fails closed (`500`) when `CRON_SECRET` is unset, and validates `Authorization: Bearer` via SHA-256 + `crypto.timingSafeEqual` (`401` on mismatch) | closed |
| T-07-02 | Elevation of Privilege | `supabase-schema.sql` (`public.push_dispatch_log`) | high | mitigate | `public.push_dispatch_log` enforces composite PK `(user_id, project_id, alert_type, local_date)`, `CHECK` constraints (`alert_type`, `YYYY-MM-DD`), `REVOKE ALL` from `anon, public, authenticated`, `GRANT ALL` to `service_role`, and RLS enabled with zero client policies | closed |
| T-07-03 | Elevation of Privilege | `api/push/dispatch.js` (`isUserProfileActive`) | high | mitigate | Checks `studio_profiles.is_active` via `service_role` before loading prefs/projects or sending; fails closed (`false`) on lookup error or non-array response and skips `is_active === false` accounts | closed |
| T-07-04 | Information Disclosure | `api/push/dispatch.js`, `api/_lib/push-dispatch.js` | high | mitigate | Every `service_role` query (`studio_kv`, `projects`, `push_dispatch_log`, `push_subscriptions`) explicitly scopes by `encodeURIComponent(userId)` so tenant data and idempotency slots never cross users | closed |
| T-07-05 | Information Disclosure | `api/_lib/push-dispatch.js`, `api/push/dispatch.js`, `api/_lib/push.js` | high | mitigate | Project query omits client PII; evaluators emit only project title and generic due/overdue wording (zero client contact details or raw financial balances); `buildAlertPayload()` delegates to `buildNotificationPayload()` (`<= 3850` byte cap, sanitized relative URL) | closed |
| T-07-06 | Tampering / Open Redirect | `assets/js/auth.js`, `index.html`, `assets/js/tracker-app.js`, `api/_lib/push-dispatch.js` | high | mitigate | Strict allowlist `SAFE_PROJECT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/` validates `?project=<id>` at capture, login redirect, URL consume, and payload build; fixed relative targets (`index.html`, `tracker.html`, `/tracker`); missing IDs show static toast without echoing input | closed |
| T-07-07 | Information Disclosure | `assets/js/auth.js`, `assets/js/tracker-app.js` | medium | mitigate | `logout()` unconditionally calls `clearPendingProject()` removing `localStorage['luminosity:pending_project_id']`; `consumePendingDeepLinkProject()` clears storage and strips `?project=` via `history.replaceState` on consume | closed |
| T-07-08 | Denial of Service | `api/push/dispatch.js`, `api/_lib/push-dispatch.js` | medium | mitigate | Atomic `push_dispatch_log` PK claim deduplicates retries (`409`/`23505`), releases slot only on zero-sent transient failure, validates IANA timezone with `'UTC'` fallback, and isolates each user in `try/catch` | closed |
| T-07-09 | Tampering | `assets/js/tracker-app.js` (`openDeepLinkedProject`) | low | mitigate | Opens project modal via `window.openEditProject(safeId)` without calling `acknowledgeReminder` or mutating `reminders:prefs.dismissed` | closed |
| T-07-10 | Tampering | `assets/js/tracker-app.js` (SW `message` listener) | low | mitigate | Validates `data.type === 'luminosity:notification-click'`, ignores `alertType === 'test'`, sanitizes `projectId` against `SAFE_DEEPLINK_ID_RE`, and only opens projects present in the authenticated user's `state.projects` | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

*None.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-24 | 10 | 10 | 0 | gsd-security-auditor (ASVS L1 verification + `npm run test:push` 102/102 passing) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-24
