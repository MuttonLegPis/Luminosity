---
phase: 05
review: 05-REVIEW.md
titles: json
findings:
  - id: CR-01
    severity: critical
    disposition: open
    title: "Residual open-redirect bypass via dot-segment collapse in `sanitizeRelativeUrl()`"
  - id: WR-01
    severity: warning
    disposition: open
    title: "SQL `chk_push_subscriptions_endpoint_https` regex over-blocks valid public hosts and query strings"
  - id: WR-02
    severity: warning
    disposition: open
    title: "`validateSubscriptionInput()` accepts raw control chars, empty `@` authority, and empty DNS labels"
  - id: IN-01
    severity: info
    disposition: open
    title: "Unreachable `serviceRoleKey` guard in `api/push/subscriptions.js`"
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
open: 17
total: 17
recorded: 2026-12-23T17:11:51.501Z
---

# Phase 05: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| CR-01 | critical | open | - |
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |
| CR-02 | critical | open | - (not in the current review) |
| CR-03 | critical | open | - (not in the current review) |
| CR-04 | critical | open | - (not in the current review) |
| WR-03 | warning | open | - (not in the current review) |
| WR-04 | warning | open | - (not in the current review) |
| WR-05 | warning | open | - (not in the current review) |
| WR-06 | warning | open | - (not in the current review) |
| WR-07 | warning | open | - (not in the current review) |
| WR-08 | warning | open | - (not in the current review) |
| WR-09 | warning | open | - (not in the current review) |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
