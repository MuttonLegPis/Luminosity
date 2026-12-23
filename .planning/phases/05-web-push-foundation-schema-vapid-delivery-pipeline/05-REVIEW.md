---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
reviewed: 2026-12-23T17:10:08Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - api/_lib/auth.js
  - api/_lib/push.js
  - api/push/subscriptions.js
  - supabase-schema.sql
  - sw.js
  - assets/js/push.js
  - assets/js/tracker-app.js
  - tests/push-pipeline.test.cjs
  - tests/push-sw.test.cjs
  - tests/push-client.test.cjs
findings:
  critical: 1
  warning: 2
  info: 4
  total: 7
  necessity: 1
status: issues_found
---

# Phase 05: Code Review Report

**Reviewed:** 2026-12-23T17:10:08Z
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

Reviewed all 10 files modified by gap-closure plans `05-04` and `05-05` (`api/_lib/auth.js`, `api/_lib/push.js`, `api/push/subscriptions.js`, `supabase-schema.sql`, `sw.js`, `assets/js/push.js`, `assets/js/tracker-app.js`, and `tests/push-{pipeline,sw,client}.test.cjs`) at `standard` depth and executed the full 51-test Phase 05 Node test suite (51/51 passing).

### Prior Finding Verification (05-04 & 05-05)

| Prior ID | Status | Verification Notes |
|---|---|---|
| `CR-01` | **Resolved** (with follow-up warnings `WR-01`, `WR-02`) | `validateSubscriptionInput()` blocks IP literals via `net.isIP`, non-443 ports, credentials, single-label hosts, `localhost`, and `.localhost`/`.local`/`.internal`/`.home.arpa`; `sendPushToUser()` re-validates every DB row; `handlePost` caps 20 devices per user; `supabase-schema.sql` revokes `insert, update` from `authenticated` and adds `CHECK` constraints. |
| `CR-02` | **Partially resolved -> Re-opened as `CR-01`** | Prior `/\t/`, `/\n/`, `/\r/`, and `/\` bypasses are blocked, but dot-segment normalization (`/.//evil.example`, `/a/..//evil.example`) still outputs `'//evil.example'`, resolving cross-origin to `https://evil.example/`. |
| `CR-03` | **Resolved** | `checkProfileActive()` returns `{ ok: false }` on missing `serviceRoleKey`, network error, non-OK HTTP status, or non-array response, causing `authenticateRequest()` to fail closed with `502`. |
| `CR-04` | **Resolved** | `enforceSharedDeviceIsolation()` unsubscribes any `localSub` whose `storedOwner` is missing or mismatches `activeUserId`, and `reconcile()` requires `storedOwner === activeUser.id`. |
| `WR-01` | **Resolved** | `authenticateRequest()` accepts `allowInactive: method === 'DELETE'`, allowing disabled accounts to delete their own push row (`200`) while `GET`/`POST` remain `403`. |
| `WR-02` | **Resolved** | `subscribe()` awaits `navigator.serviceWorker.ready` when `registration.active` is null before calling `pushManager.subscribe()`. |
| `WR-03` | **Resolved** | `bootTracker()` invokes `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget outside `Promise.all` after `renderAll()`. |
| `WR-04` | **Resolved** | Plaintext payload ceiling lowered to `MAX_PLAINTEXT_PAYLOAD_BYTES = 3850` bytes and verified against real `web-push` RFC 8291 encryption (`< 4096` bytes). |
| `WR-05` | **Resolved** | `loadPushConfig()` returns `{ ok: false }` without caching transient failures; `reconcile()` and `subscribe()` emit `reconnect-error` and preserve owned `subscribed` state. |
| `WR-06` | **Resolved** | `trackerClient.focus()` and `trackerClient.postMessage()` are wrapped in `try/catch` with `sw.clients.openWindow(targetUrl)` fallback when both fail. |
| `WR-07` | **Resolved** | `sendPushToUser()` only counts `pruned` when `pruneSubscription()` succeeds, otherwise reports `status: 'failed', pruneFailed: true`, and logs delivery/prune warnings without secrets. |
| `WR-08` | **Resolved** | `handleSubscriptionChangedMessage()` captures `previousEndpoint` before overwriting `PUSH_REGISTERED_ENDPOINT_KEY` and deletes it when `data.oldEndpoint` is empty. |
| `WR-09` | **Resolved** | `readJsonBody()` parses raw `Buffer` bodies with 64 KB cap and concatenates stream `Buffer` chunks before UTF-8 decoding. |
| `IN-01` | **Resolved** | `sw.js` `install` handler passes `sw.skipWaiting()` into `event.waitUntil()`. |

### Remaining Defects

Adversarial review identified **1 Critical (BLOCKER)** defect, **2 Warnings**, and **4 Info** items:

1. **Residual dot-segment open-redirect bypass (`CR-01`, BLOCKER)**: Both `sw.js` and `api/_lib/push.js` `sanitizeRelativeUrl()` collapse `/.//evil.example` and `/a/..//evil.example` to `'//evil.example'` because `parsed.pathname.startsWith('//')` is not rejected after `new URL(trimmed, sentinel)`.
2. **Over-broad SQL `CHECK` negative regex (`WR-01`, WARNING)**: `chk_push_subscriptions_endpoint_https` lacks a host-end boundary and uses `[^/]*` instead of `[^/?#:\s]*`, falsely rejecting legitimate public hostnames or query parameters containing `.local`/`.internal`/`localhost`.
3. **Un-normalized control chars, empty `@`, and empty DNS labels in `validateSubscriptionInput()` (`WR-02`, WARNING)**: Raw CR/LF/tabs, `https://@host/...`, and `https://.com/...` pass JS validation and return raw un-normalized strings, causing JS/SQL validation drift (`502` instead of `400`).

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: Residual open-redirect bypass via dot-segment collapse in `sanitizeRelativeUrl()`

**File:** `sw.js:33-53`, `api/_lib/push.js:108-127`
**Classification:** BLOCKER
**Issue:** Prior finding `CR-02` is not fully closed. Both `sanitizeRelativeUrl()` implementations reject leading `//` and `/\` before calling `new URL(trimmed, 'https://luminosity.local')`, and then verify `parsed.origin !== sentinel || !parsed.pathname.startsWith('/')`. However, WHATWG URL dot-segment resolution collapses `/.//evil.example`, `/..//evil.example`, and `/a/..//evil.example` into `parsed.pathname === '//evil.example'` while keeping `parsed.origin === 'https://luminosity.local'`. Because `parsed.pathname.startsWith('//')` is never checked after resolution, `sanitizeRelativeUrl()` returns `'//evil.example'` verbatim (verified in Node):

- `pushLib.sanitizeRelativeUrl('/.//evil.example')` -> `'//evil.example'`
- `new URL('//evil.example', 'https://studio.luminosity.app').href` -> **`'https://evil.example/'`**

When `sw.js` passes this value to `sw.clients.openWindow(targetUrl)` or `trackerClient.navigate(targetUrl)`, the browser treats it as a protocol-relative URL and navigates the user to `https://evil.example/`.

**Fix:** Reject `parsed.pathname.startsWith('//')` after `new URL(trimmed, sentinel)` and verify the final returned string resolves same-origin against `sentinel` in both `sw.js` and `api/_lib/push.js`, and add `'/.//evil.example'`, `'/..//evil.example'`, and `'/a/..//evil.example'` regression cases to `tests/push-sw.test.cjs` and `tests/push-pipeline.test.cjs`:

```js
// sw.js and api/_lib/push.js
function sanitizeRelativeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/tracker'; // DEFAULT_URL in sw.js
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('/') || /^\/[\/\\]/.test(trimmed)) {
    return '/tracker';
  }
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) {
    return '/tracker';
  }
  try {
    const sentinel = 'https://luminosity.local';
    const parsed = new URL(trimmed, sentinel);
    if (
      parsed.origin !== sentinel ||
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//')
    ) {
      return '/tracker';
    }
    const normalized = (parsed.pathname + parsed.search + parsed.hash).slice(0, 512);
    if (normalized.startsWith('//') || new URL(normalized, sentinel).origin !== sentinel) {
      return '/tracker';
    }
    return normalized;
  } catch (_) {
    return '/tracker';
  }
}
```

## Warnings

### WR-01: SQL `chk_push_subscriptions_endpoint_https` regex over-blocks valid public hosts and query strings

**File:** `supabase-schema.sql:124-131`
**Classification:** WARNING
**Issue:** The negative hostname regex in `chk_push_subscriptions_endpoint_https`:
```sql
and endpoint !~* '^https://(localhost|[^/]*\.localhost|[^/]*\.local|[^/]*\.internal|[^/]*\.home\.arpa|\d{1,3}(\.\d{1,3}){3}|\[)'
```
has two anchoring defects:
1. No end-of-host delimiter follows the blocked suffixes, so valid public domains like `https://push.local.example.com/sub`, `https://push.localized.example.com/sub`, `https://push.internal-cdn.example.com/sub`, or `https://localhosted.example.com/sub` are rejected by PostgreSQL even though `validateSubscriptionInput()` accepts them.
2. `[^/]*` matches across `?`, `#`, and `:`, so any valid endpoint without a path whose query string contains `.local` or `.internal` (e.g., `https://push.example.com?region=us.local`) is falsely rejected by the database constraint and surfaces as a `502` from `/api/push/subscriptions`.

**Fix:** Restrict the host wildcard to `[^/?#:\s]*`, anchor blocked host alternatives to an optional trailing dot, optional `:443`, and host boundary `(/|\?|#|$)`, and reject control/whitespace characters:

```sql
alter table public.push_subscriptions
    drop constraint if exists chk_push_subscriptions_endpoint_https,
    add constraint chk_push_subscriptions_endpoint_https
        check (
            char_length(endpoint) <= 2048
            and endpoint !~ '[[:cntrl:][:space:]]'
            and endpoint ~ '^https://[^/\s@:?#]+\.[^/\s@:?#]+(:443)?(/|\?|$)'
            and endpoint !~* '^https://((localhost|[^/?#:\s]*\.(localhost|local|internal|home\.arpa)|\d{1,3}(\.\d{1,3}){3})\.?(:443)?(/|\?|#|$)|\[)'
        );
```

### WR-02: `validateSubscriptionInput()` accepts raw control chars, empty `@` authority, and empty DNS labels

**File:** `api/_lib/push.js:51-106`
**Classification:** WARNING
**Issue:** `validateSubscriptionInput()` relies on WHATWG `new URL(endpoint)` and returns the original raw `endpoint` string verbatim. Because WHATWG `URL` silently strips ASCII `\t`, `\r`, and `\n` before parsing and permits empty userinfo (`https://@fcm.googleapis.com/push`) and empty DNS labels (`https://.com/push`, `https://foo..bar/push`), all of the following currently pass validation (verified in Node):
- `'https://fcm.googleapis.com/\r\nX-Injected: 1'` -> `valid: true`, stored with raw `\r\n`
- `'https://@fcm.googleapis.com/push'` -> `valid: true`, then rejected by PostgreSQL `CHECK` (turning a client `400` into a `502 Failed to save push subscription`)
- `'https://.com/push'` and `'https://foo..bar/push'` -> `valid: true`

**Fix:** Reject control/whitespace characters in `endpoint`, reject `@` anywhere in the raw authority segment, and require every DNS label in `host.split('.')` to be non-empty before accepting:

```js
// api/_lib/push.js — inside validateSubscriptionInput()
if (
  !endpoint ||
  endpoint.length > MAX_ENDPOINT_LENGTH ||
  /[\u0000-\u001f\u007f\s]/.test(endpoint)
) {
  return { valid: false, error: 'Push subscription endpoint must be a valid HTTPS URL.' };
}

const rawAuthority = endpoint.slice('https://'.length).split(/[/?#]/)[0];
if (rawAuthority.includes('@')) {
  return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
}

// After computing normalized `host`:
const hostLabels = host.split('.');
if (hostLabels.length < 2 || hostLabels.some(function (label) { return !label; })) {
  return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
}
```

## Info

### IN-01: Unreachable `serviceRoleKey` guard in `api/push/subscriptions.js`

**File:** `api/push/subscriptions.js:176-180` (and `api/_lib/auth.js:110-116, 204-209`)
**Classification:** WARNING
**Issue:** Because `checkProfileActive()` now returns `{ ok: false }` when `!serviceRoleKey` and `authenticateRequest()` immediately returns `{ ok: false, status: 502 }`, the `if (!auth.supabaseConfig.serviceRoleKey)` `500` check at `api/push/subscriptions.js:176-180` is unreachable dead code, and a misconfigured server missing `SUPABASE_SERVICE_ROLE_KEY` returns `502` instead of `500`.
**Fix:** Validate `!supabaseConfig.serviceRoleKey` at the top of `authenticateRequest()` (returning `500` alongside missing `supabaseUrl`/`supabaseAnonKey`) and remove the dead branch in `api/push/subscriptions.js:176-180`.

### IN-02: `subscribe()` does not verify `applicationServerKey` matches `cfg.vapidPublicKey` when reusing an existing `localSub`

**File:** `assets/js/push.js:837-863`
**Classification:** WARNING
**Issue:** If VAPID keys are ever rotated on the server while an existing browser `localSub` exists for the active user, `subscribe()` reuses `localSub` without comparing `localSub.options.applicationServerKey` against `urlBase64ToUint8Array(cfg.vapidPublicKey)`.
**Fix:** Compare the existing subscription's `applicationServerKey` bytes against the decoded `cfg.vapidPublicKey` and unsubscribe/re-subscribe on mismatch.

### IN-03: Unused `options.reason` property in `reconcile(options)`

**File:** `assets/js/push.js:508`
**Classification:** WARNING
**Issue:** Callers pass `{ reason: 'boot' }` (`assets/js/push.js:1085`) and `{ reason: 'tray-open' }` (`assets/js/tracker-reminders.js:148`), but `reconcile()` never reads `options.reason`.
**Fix:** Remove the unused property or persist/emit it in `state` if Phase 6 UI diagnostics require it.

### IN-04: Already-defended-elsewhere — redundant single-column index `idx_push_subscriptions_user_id`

**File:** `supabase-schema.sql:121`
**Category:** necessity
**Classification:** WARNING
**Issue:** `primary key (user_id, endpoint)` (`supabase-schema.sql:118`) already creates a B-tree index with `user_id` as the leading column, which PostgreSQL uses directly for all `user_id = ...` queries and RLS filters. The separate `idx_push_subscriptions_user_id` index duplicates write amplification on `user_id` (note: this mirrors the convention used on `clients`/`projects`/`invoices`/`studio_kv`, and `tests/push-pipeline.test.cjs:668` asserts its existence, so removal is an optional schema/test cleanup decision).
**Fix:** Keep for schema symmetry or drop `idx_push_subscriptions_user_id` alongside its assertion in `tests/push-pipeline.test.cjs:668`.

---

_Reviewed: 2026-12-23T17:10:08Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
