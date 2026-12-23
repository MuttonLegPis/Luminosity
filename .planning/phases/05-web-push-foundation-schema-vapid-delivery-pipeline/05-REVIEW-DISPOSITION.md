---
phase: 05
review: 05-REVIEW.md
titles: json
findings:
  - id: CR-01
    severity: critical
    disposition: open
    title: "SSRF and PostgREST validation bypass on Web Push subscription endpoints"
  - id: CR-02
    severity: critical
    disposition: open
    title: "Open-redirect bypasses in `sanitizeRelativeUrl()` in both `sw.js` and `api/_lib/push.js`"
  - id: CR-03
    severity: critical
    disposition: open
    title: "Fail-open authorization bypass when `studio_profiles` lookup fails"
  - id: CR-04
    severity: critical
    disposition: open
    title: "Unowned browser `PushSubscription` is silently auto-registered to the next user on a shared browser"
  - id: WR-01
    severity: warning
    disposition: open
    title: "Disabled-account `403` cleanup always fails on `DELETE /api/push/subscriptions`"
  - id: WR-02
    severity: warning
    disposition: open
    title: "`subscribe()` calls `pushManager.subscribe()` without waiting for an active Service Worker"
  - id: WR-03
    severity: warning
    disposition: open
    title: "`bootTracker()` awaits `LuminosityPush.initOnBoot()` inside `Promise.all` before `renderAll()`"
  - id: WR-04
    severity: warning
    disposition: open
    title: "Plaintext 4096-byte payload cap exceeds RFC 8291 encrypted 4 KB body limit"
  - id: WR-05
    severity: warning
    disposition: open
    title: "Offline or 5xx `/api/config` failures misclassify push state as `'unconfigured'`"
  - id: WR-06
    severity: warning
    disposition: open
    title: "Uncaught `trackerClient.focus()` rejection aborts `notificationclick` handling"
  - id: WR-07
    severity: warning
    disposition: open
    title: "`sendPushToUser()` counts failed `404`/`410` prune attempts as `pruned` and silently discards delivery errors"
  - id: WR-08
    severity: warning
    disposition: open
    title: "`handleSubscriptionChangedMessage()` overwrites `PUSH_REGISTERED_ENDPOINT_KEY` before reading fallback `oldEndpoint`"
  - id: WR-09
    severity: warning
    disposition: open
    title: "`readJsonBody()` corrupts split multi-byte UTF-8 chunks and does not parse `Buffer` bodies"
  - id: IN-01
    severity: info
    disposition: open
    title: "`sw.js` `install` handler calls `sw.skipWaiting()` without `event.waitUntil()`"
  - id: IN-02
    severity: info
    disposition: open
    title: "`subscribe()` does not verify `applicationServerKey` matches `cfg.vapidPublicKey` when reusing an existing `localSub`"
  - id: IN-03
    severity: info
    disposition: open
    title: "Unused `options.reason` property in `reconcile(options)`"
  - id: IN-04
    severity: info
    disposition: open
    title: "Already-defended-elsewhere — redundant single-column index `idx_push_subscriptions_user_id`"
open: 17
total: 17
recorded: 2026-12-23T10:39:42.183Z
---

# Phase 05: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| CR-01 | critical | open | - |
| CR-02 | critical | open | - |
| CR-03 | critical | open | - |
| CR-04 | critical | open | - |
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| WR-03 | warning | open | - |
| WR-04 | warning | open | - |
| WR-05 | warning | open | - |
| WR-06 | warning | open | - |
| WR-07 | warning | open | - |
| WR-08 | warning | open | - |
| WR-09 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
