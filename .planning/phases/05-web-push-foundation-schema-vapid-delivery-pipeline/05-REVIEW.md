---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
reviewed: 2026-12-23T10:38:05Z
depth: standard
files_reviewed: 20
files_reviewed_list:
  - package.json
  - vercel.json
  - supabase-schema.sql
  - api/_lib/auth.js
  - api/_lib/push.js
  - api/config.js
  - api/push/subscriptions.js
  - manifest.webmanifest
  - sw.js
  - assets/js/push.js
  - assets/js/auth.js
  - assets/js/tracker-app.js
  - assets/js/tracker-reminders.js
  - assets/js/invoices.js
  - index.html
  - tracker.html
  - invoices.html
  - tests/push-pipeline.test.cjs
  - tests/push-sw.test.cjs
  - tests/push-client.test.cjs
findings:
  critical: 4
  warning: 9
  info: 4
  total: 17
  necessity: 1
status: issues_found
---

# Phase 05: Code Review Report

**Reviewed:** 2026-12-23T10:38:05Z
**Depth:** standard
**Files Reviewed:** 20
**Status:** issues_found

## Summary

Reviewed all 20 files added or modified across Phase 05 (`05-01`, `05-02`, `05-03`) covering the PostgreSQL `public.push_subscriptions` schema, Vercel serverless auth/push pipeline (`api/_lib/auth.js`, `api/_lib/push.js`, `api/config.js`, `api/push/subscriptions.js`), PWA manifest and root push-only Service Worker (`manifest.webmanifest`, `sw.js`, `vercel.json`), client Web Push lifecycle and auth/logout integration (`assets/js/push.js`, `assets/js/auth.js`, `assets/js/tracker-app.js`, `assets/js/tracker-reminders.js`, `assets/js/invoices.js`, `index.html`, `tracker.html`, `invoices.html`), and the 36-test Node suite (`tests/push-*.test.cjs`).

The architecture, module isolation, and offline/timeout logout ordering are well-structured, and all 36 unit tests pass. However, adversarial review uncovered **4 critical defects** and **9 warnings** that should be resolved before shipping Phase 06/07:

1. **SSRF & PostgREST validation bypass (`CR-01`)**: `validateSubscriptionInput` permits private/loopback/link-local HTTPS hosts and credentialed URLs, `authenticated` has unrestricted direct PostgREST `INSERT`/`UPDATE` on `public.push_subscriptions` with no `CHECK` constraints, and `sendPushToUser` dispatches VAPID-signed HTTP requests to DB endpoints without re-validating them or capping per-user device count.
2. **Open-redirect bypasses in `sanitizeRelativeUrl` (`CR-02`)**: `sw.js` accepts `/\t/evil.example` and `/\n/evil.example` (which WHATWG `URL` strips to `https://evil.example/`), and `api/_lib/push.js` accepts `/\evil.example` (normalized to `https://evil.example/`).
3. **Fail-open disabled-account check (`CR-03`)**: `checkProfileActive` in `api/_lib/auth.js` silently returns `isActive: true` when the `studio_profiles` lookup errors or returns a non-OK HTTP status.
4. **Silent shared-browser opt-in takeover (`CR-04`)**: `reconcile()` in `assets/js/push.js` auto-registers any pre-existing browser `PushSubscription` when `luminosity:push_owner_user_id` is absent instead of unsubscribing it.
5. **Broken `403` disabled-account server cleanup (`WR-01`)** and **first-visit `pushManager.subscribe()` without active SW (`WR-02`)**, plus Tracker boot render blocking (`WR-03`), RFC 8291 encrypted payload size overshoot (`WR-04`), offline config misclassification (`WR-05`), and smaller robustness issues (`WR-06`–`WR-09`).

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: SSRF and PostgREST validation bypass on Web Push subscription endpoints

**File:** `api/_lib/push.js:34-79, 297-318` (and `supabase-schema.sql:111-122, 311`)
**Issue:** Three gaps combine into an SSRF and outbound request amplification vulnerability:
1. `validateSubscriptionInput()` (`api/_lib/push.js:55-64`) only checks `parsedUrl.protocol === 'https:' && parsedUrl.hostname`. It allows loopback, link-local, and private IP targets (`https://127.0.0.1/...`, `https://localhost/...`, `https://[::1]/...`, `https://169.254.169.254/...`, `https://10.0.0.1/...`, `https://192.168.1.1/...`), URLs with embedded credentials (`https://user:pass@host`), non-443 ports, and arbitrary non-push hosts.
2. `supabase-schema.sql:311` grants `select, insert, update, delete on table public.push_subscriptions to authenticated;` with **no `CHECK` constraints** on `endpoint`, `p256dh`, or `auth` (`supabase-schema.sql:111-118`). Because every authenticated browser holds the Supabase URL, anon key, and its own JWT, a user can bypass `/api/push/subscriptions` via PostgREST and insert arbitrary plain `http://` internal URLs (e.g., `http://169.254.169.254/latest/meta-data/`) or an unbounded number of rows.
3. `sendPushToUser()` (`api/_lib/push.js:297-318`) passes every `row.endpoint` from PostgreSQL directly to `webPush.sendNotification(...)` without re-validating the endpoint or capping rows per user, causing Vercel serverless functions to emit outbound requests bearing signed VAPID `Authorization` headers (which embed `VAPID_SUBJECT`) to attacker-chosen targets.

**Fix:**
1. Harden `validateSubscriptionInput()` to reject credentials (`username`/`password`), non-443 ports, IP literals, `localhost`, `.local`/`.internal` hostnames, and optionally restrict to known browser push service host suffixes (or non-private FQDNs).
2. Re-validate each DB row with `validateSubscriptionInput()` inside `sendPushToUser()` before calling `webPush.sendNotification()` and skip/prune invalid rows.
3. Add SQL `CHECK` constraints on `public.push_subscriptions` (and consider revoking direct `insert, update` from `authenticated` if all writes flow through `/api/push/subscriptions`), plus enforce a per-user subscription cap (e.g., 20 devices) in `handlePost`.

```js
// api/_lib/push.js
const DISALLOWED_HOST_RE = /^(localhost|.*\.localhost|.*\.local|.*\.internal|\d{1,3}(?:\.\d{1,3}){3}|\[.*\])$/i;

if (
  !parsedUrl ||
  parsedUrl.protocol !== 'https:' ||
  !parsedUrl.hostname ||
  parsedUrl.username ||
  parsedUrl.password ||
  (parsedUrl.port && parsedUrl.port !== '443') ||
  DISALLOWED_HOST_RE.test(parsedUrl.hostname) ||
  !parsedUrl.hostname.includes('.')
) {
  return { valid: false, error: 'Push subscription endpoint must be a valid public HTTPS push service URL.' };
}

// Inside sendPushToUser() before webPush.sendNotification():
const rowCheck = validateSubscriptionInput({
  endpoint: row.endpoint,
  p256dh: row.p256dh,
  auth: row.auth
});
if (!rowCheck.valid) {
  return { endpoint: row.endpoint, status: 'failed', statusCode: 0, pruned: false };
}
```

```sql
-- supabase-schema.sql (idempotent hardening on public.push_subscriptions)
alter table public.push_subscriptions
  drop constraint if exists chk_push_subscriptions_endpoint_https,
  add constraint chk_push_subscriptions_endpoint_https
    check (endpoint ~ '^https://[^/\s]+' and char_length(endpoint) <= 2048);
```

### CR-02: Open-redirect bypasses in `sanitizeRelativeUrl()` in both `sw.js` and `api/_lib/push.js`

**File:** `sw.js:33-42`, `api/_lib/push.js:81-91`
**Issue:** Both URL sanitizers can be bypassed to navigate users to an external origin under WHATWG URL parsing (verified in Node):
- In `sw.js:37`, `/^\/(?!\/|\\)/.test(trimmed)` accepts `'/\t/evil.example'`, `'/\n/evil.example'`, and `'/\r/evil.example'` because the second character is whitespace rather than `/` or `\`. WHATWG `URL` strips ASCII tab, CR, and LF before parsing, so `clients.openWindow('/\t/evil.example')` and `trackerClient.navigate('/\t/evil.example')` resolve to **`https://evil.example/`**.
- In `api/_lib/push.js:84`, `!trimmed.startsWith('/') || trimmed.startsWith('//')` fails to reject a leading backslash (`'/\evil.example'`), which WHATWG `URL` normalizes to **`https://evil.example/`**.

**Fix:** Reject control characters (`\u0000-\u001f`, `\u007f`) and backslashes, then parse against a fixed same-origin base and verify `parsed.origin === baseOrigin`:

```js
// sw.js and api/_lib/push.js
function sanitizeRelativeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/tracker';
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
    if (parsed.origin !== sentinel || !parsed.pathname.startsWith('/')) {
      return '/tracker';
    }
    return (parsed.pathname + parsed.search + parsed.hash).slice(0, 512);
  } catch (_) {
    return '/tracker';
  }
}
```

### CR-03: Fail-open authorization bypass when `studio_profiles` lookup fails

**File:** `api/_lib/auth.js:90-128, 187-200`
**Issue:** `checkProfileActive()` initializes `let isActive = true;` and silently swallows both non-OK HTTP responses (`!profileRes.ok`, e.g., PostgREST 500/502/503) and network exceptions in its `catch (_)` block, returning `{ isActive: true }`. If an admin has deactivated a user (`studio_profiles.is_active = false`), any transient Supabase PostgREST error or outage causes `authenticateRequest()` to **fail open** and authorize the disabled user across all `/api/push/*` endpoints.

**Fix:** Distinguish a verified lookup from a failed lookup so `authenticateRequest()` fails closed with `502` when `studio_profiles` cannot be verified:

```js
// api/_lib/auth.js
async function checkProfileActive(supabaseUrl, serviceRoleKey, userId, fallbackMeta, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  let studioUserId = (fallbackMeta && fallbackMeta.studio_user_id) || '';
  let displayName = (fallbackMeta && fallbackMeta.display_name) || '';

  if (!serviceRoleKey || !userId) {
    return { ok: false, isActive: false, user: null };
  }

  let profileRes = null;
  try {
    profileRes = await doFetch(
      `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=studio_user_id,display_name,is_active&limit=1`,
      { method: 'GET', headers: serviceHeaders(serviceRoleKey) }
    );
  } catch (_) {
    return { ok: false, isActive: false, user: null };
  }

  if (!profileRes || !profileRes.ok) {
    return { ok: false, isActive: false, user: null };
  }

  const rows = await parseJsonSafe(profileRes);
  if (!Array.isArray(rows)) {
    return { ok: false, isActive: false, user: null };
  }

  let isActive = true;
  if (rows.length > 0) {
    isActive = rows[0].is_active !== false;
    if (rows[0].studio_user_id) studioUserId = rows[0].studio_user_id;
    if (typeof rows[0].display_name === 'string' && rows[0].display_name) {
      displayName = rows[0].display_name;
    }
  }

  return {
    ok: true,
    isActive: isActive,
    user: { id: userId, studioUserId: studioUserId, displayName: displayName || studioUserId }
  };
}

// In authenticateRequest():
if (!profile.ok) {
  return {
    ok: false,
    status: 502,
    error: 'Unable to verify studio account status. Please try again.'
  };
}
```

### CR-04: Unowned browser `PushSubscription` is silently auto-registered to the next user on a shared browser

**File:** `assets/js/push.js:288-312, 533-570`
**Issue:** `enforceSharedDeviceIsolation()` (`line 292`) only unsubscribes an existing browser `PushSubscription` when `storedOwner` is truthy AND `storedOwner !== activeUserId`. If `luminosity:push_owner_user_id` is absent from `localStorage` (e.g., `localStorage` was cleared/evicted while the Service Worker + `PushSubscription` persisted, or `safeLSSet` failed in restricted storage) while a prior user's `localSub` still exists, `reconcile()` enters `if (localSub && (!storedOwner || storedOwner === activeUser.id))` (`line 537`), gets `registered: false` for the newly signed-in user, and silently invokes `POST /api/push/subscriptions` (`line 556`). This both deletes the prior user's server row and silently enrolls the new user into Web Push without explicit opt-in consent—contradicting `handleSubscriptionChangedMessage()` (`line 950`), which already refuses to register when `!storedOwner`.

**Fix:** Treat any `localSub` without a matching `storedOwner === activeUserId` as stale/unowned in `enforceSharedDeviceIsolation()` and unsubscribe it immediately, and require `storedOwner === activeUser.id` in `reconcile()`:

```js
// assets/js/push.js — enforceSharedDeviceIsolation()
if (activeUserId && localSub && (!storedOwner || storedOwner !== activeUserId)) {
  if (typeof localSub.unsubscribe === 'function') {
    try {
      await localSub.unsubscribe();
    } catch (err) {
      console.warn('LuminosityPush shared-device unsubscribe error:', err);
    }
  }
  safeLSRemove(PUSH_OWNER_USER_KEY);
  safeLSRemove(PUSH_REGISTERED_ENDPOINT_KEY);
  return {
    clearedStaleOwner: true,
    subscription: null
  };
}

// assets/js/push.js — reconcile() line 537
if (localSub && storedOwner === activeUser.id) {
```

## Warnings

### WR-01: Disabled-account `403` cleanup always fails on `DELETE /api/push/subscriptions`

**File:** `api/push/subscriptions.js:158`, `api/_lib/auth.js:194-200`, `assets/js/auth.js:512, 605` (masked by `tests/push-client.test.cjs:513-544`)
**Issue:** When an admin disables an account (`studio_profiles.is_active = false`), `assets/js/auth.js` (`verifyServerSession()` and `refreshSession()`) explicitly calls `logout({ unsubscribePush: true })`, which calls `LuminosityPush.cleanupOnLogout(session)` → `DELETE /api/push/subscriptions`. However, `api/push/subscriptions.js:158` calls `authenticateRequest(req)` identically for all methods, and `authenticateRequest()` rejects `is_active === false` with `403` even on `DELETE`. Thus the server-side deletion always fails with `403`, leaving the disabled user's subscription row orphaned in `public.push_subscriptions`. This integration bug was hidden because `tests/push-client.test.cjs:531` stubbed `DELETE /api/push/subscriptions` to return `200`.
**Fix:** Support an `allowInactive: boolean` option on `authenticateRequest()` in `api/_lib/auth.js`, and pass `allowInactive: method === 'DELETE'` in `api/push/subscriptions.js` so a user with a valid Supabase JWT can always remove their own push subscription during deactivation logout. Add a backend test in `tests/push-pipeline.test.cjs` verifying `DELETE /api/push/subscriptions` succeeds (200) for an inactive account while `GET`/`POST` still return `403`.

### WR-02: `subscribe()` calls `pushManager.subscribe()` without waiting for an active Service Worker

**File:** `assets/js/push.js:217-242, 765-795`
**Issue:** `navigator.serviceWorker.register('/sw.js', { scope: '/' })` resolves as soon as the registration is created—while the Service Worker is still in the `installing` state and `registration.active` is `null`. Under the W3C Push API (Chrome, Firefox, Safari), calling `registration.pushManager.subscribe()` before `registration.active` is non-null throws `InvalidStateError` / `AbortError` (`Registration failed - no active Service Worker`), causing first-visit opt-in to fail.
**Fix:** Wait for an active Service Worker before subscribing:

```js
// assets/js/push.js — inside subscribe()
let registration = await registerServiceWorker();
if (registration && !registration.active && window.navigator.serviceWorker && window.navigator.serviceWorker.ready) {
  try {
    registration = await window.navigator.serviceWorker.ready;
  } catch (_) {
    // Fall through to validation check below
  }
}
```

### WR-03: `bootTracker()` awaits `LuminosityPush.initOnBoot()` inside `Promise.all` before `renderAll()`

**File:** `assets/js/tracker-app.js:893-903`
**Issue:** Unlike `assets/js/invoices.js:1678-1680` (which runs `LuminosityPush.initOnBoot().catch(() => {})` fire-and-forget), `bootTracker()` awaits `LuminosityPush.initOnBoot()` inside `await Promise.all([...])` prior to `renderAll()`. Because `initOnBoot()` performs Service Worker registration plus up to three un-timeouted network calls (`/api/config`, `GET /api/push/subscriptions`, `POST /api/push/subscriptions`), any slow or hung push request delays rendering freshly synced projects, clients, and reminders in the Tracker UI.
**Fix:** Move `window.LuminosityPush.initOnBoot().catch(() => {})` outside `await Promise.all([...])` so it runs truly non-blocking in parallel with `renderAll()`.

### WR-04: Plaintext 4096-byte payload cap exceeds RFC 8291 encrypted 4 KB body limit

**File:** `api/_lib/push.js:11, 168-181`
**Issue:** `MAX_PUSH_PAYLOAD_BYTES = 4096` caps the **unencrypted** JSON payload at `< 4096` UTF-8 bytes, but `web-push`'s RFC 8291 `aes128gcm` encryption adds ~103–120 bytes of framing, padding, and auth-tag overhead (verified against the installed `web-push@3.6.7`: a 4050-byte JSON string encrypts to 4153 bytes; 4095 bytes encrypts to 4215 bytes). Push services (FCM, APNs, Autopush) enforce the 4096-byte ceiling on the encrypted HTTP body and reject larger payloads with `413 Payload Too Large`.
**Fix:** Reserve headroom for encryption overhead by capping plaintext payloads at `<= 3850` UTF-8 bytes (e.g., `MAX_PLAINTEXT_PAYLOAD_BYTES = 3850`) so encrypted request bodies stay strictly under 4096 bytes.

### WR-05: Offline or 5xx `/api/config` failures misclassify push state as `'unconfigured'`

**File:** `assets/js/push.js:244-286, 501-516`
**Issue:** When `fetch('/api/config')` fails due to offline connectivity or a transient 5xx error, `loadPushConfig()` returns `{ pushConfigured: false, vapidPublicKey: '' }`—indistinguishable from a genuine `200` `{ pushConfigured: false }` response. `reconcile()` then transitions state to `status: 'unconfigured', subscribed: false, serverSynced: false`, hiding an already-enabled user's subscription state during temporary offline periods.
**Fix:** Return `{ ok: false, pushConfigured: false, vapidPublicKey: '' }` on network/5xx errors in `loadPushConfig()`. In `reconcile()`, when `!cfg.ok`, preserve `subscribed` status if `isolation.subscription` exists and emit `status: 'reconnect-error'` (or an offline warning) instead of `'unconfigured'`.

### WR-06: Uncaught `trackerClient.focus()` rejection aborts `notificationclick` handling

**File:** `sw.js:201-220`
**Issue:** `await trackerClient.focus()` is not wrapped in `try/catch` (unlike `trackerClient.navigate()` on lines 212–217). If `focus()` rejects (e.g., browser focus restrictions or the target tab closing mid-click), `trackerClient.postMessage()`, `trackerClient.navigate()`, and the `sw.clients.openWindow(targetUrl)` fallback are never reached and `event.waitUntil()` rejects.
**Fix:** Wrap `trackerClient.focus()` in `try/catch`, and if both focusing and messaging fail, fall back to `sw.clients.openWindow(targetUrl)`.

### WR-07: `sendPushToUser()` counts failed `404`/`410` prune attempts as `pruned` and silently discards delivery errors

**File:** `api/_lib/push.js:322-375`
**Issue:** When `pruneSubscription()` returns `false` or throws (`prunedOk = false`), `sendPushToUser()` still returns `status: 'pruned'` and increments `pruned += 1` (`line 364`), misreporting failed database cleanups as successful prunes. In addition, the `catch (err)` block discards `err.message` without logging, making VAPID misconfiguration or upstream push-service errors (400/401/403/413/429) invisible in Vercel server logs.
**Fix:** Only report `status: 'pruned'` and increment `pruned` when `prunedOk === true` (otherwise report `status: 'failed'` with `pruneFailed: true` and increment `failed`), and log non-404/410 send failures via `console.warn('Web Push sendNotification error:', statusCode, err && err.message)` without logging sensitive keys.

### WR-08: `handleSubscriptionChangedMessage()` overwrites `PUSH_REGISTERED_ENDPOINT_KEY` before reading fallback `oldEndpoint`

**File:** `assets/js/push.js:960-969`
**Issue:** Per the W3C Push API, `event.oldSubscription` in `pushsubscriptionchange` is nullable (Firefox and Safari can omit it), leaving `data.oldEndpoint` empty. `handleSubscriptionChangedMessage()` writes `nextEndpoint` to `PUSH_REGISTERED_ENDPOINT_KEY` on line 963 before checking `data.oldEndpoint` on line 966, overwriting the locally tracked previous endpoint and leaving the rotated-out endpoint row orphaned on the server.
**Fix:** Read `const previousEndpoint = safeLSGet(PUSH_REGISTERED_ENDPOINT_KEY) || '';` before overwriting `localStorage`, then compute `const oldEndpoint = (typeof data.oldEndpoint === 'string' && data.oldEndpoint.trim()) || previousEndpoint;`.

### WR-09: `readJsonBody()` corrupts split multi-byte UTF-8 chunks and does not parse `Buffer` bodies

**File:** `api/_lib/auth.js:8, 35-46`
**Issue:** On line 8, `if (typeof req.body === 'object') return req.body;` returns a raw `Buffer` unparsed when `Buffer.isBuffer(req.body)` is true. On line 43, `raw += chunkBuf.toString('utf8')` decodes each stream chunk independently instead of concatenating buffers first, corrupting multi-byte UTF-8 characters split across chunk boundaries into `U+FFFD`.
**Fix:** Handle `Buffer.isBuffer(req.body)` by checking `req.body.length <= MAX_JSON_BODY_BYTES` and calling `JSON.parse(req.body.toString('utf8'))`; in the stream reader, accumulate `chunks.push(chunkBuf)` and decode once with `Buffer.concat(chunks).toString('utf8')` in the `'end'` listener.

## Info

### IN-01: `sw.js` `install` handler calls `sw.skipWaiting()` without `event.waitUntil()`

**File:** `sw.js:128-132`
**Issue:** `sw.skipWaiting()` returns a Promise, unlike `activate` which wraps `sw.clients.claim()` in `event.waitUntil()`.
**Fix:** Pass `event.waitUntil(sw.skipWaiting())` when `event && typeof event.waitUntil === 'function'`.

### IN-02: `subscribe()` does not verify `applicationServerKey` matches `cfg.vapidPublicKey` when reusing an existing `localSub`

**File:** `assets/js/push.js:779-794`
**Issue:** If VAPID keys are ever rotated on the server while an existing browser `localSub` exists for the active user, `subscribe()` reuses `localSub` without comparing `localSub.options.applicationServerKey` against `urlBase64ToUint8Array(cfg.vapidPublicKey)`.
**Fix:** Compare the existing subscription's `applicationServerKey` bytes against the decoded `cfg.vapidPublicKey` and unsubscribe/re-subscribe on mismatch.

### IN-03: Unused `options.reason` property in `reconcile(options)`

**File:** `assets/js/push.js:455`
**Issue:** Callers pass `{ reason: 'boot' }` (`assets/js/push.js:1017`) and `{ reason: 'tray-open' }` (`assets/js/tracker-reminders.js:148`), but `reconcile()` never reads `options.reason`.
**Fix:** Remove the unused property or persist/emit it in `state` if Phase 6 UI diagnostics require it.

### IN-04: Already-defended-elsewhere — redundant single-column index `idx_push_subscriptions_user_id`

**File:** `supabase-schema.sql:121`
**Category:** necessity
**Issue:** `primary key (user_id, endpoint)` (`supabase-schema.sql:118`) already creates a B-tree index with `user_id` as the leading column, which PostgreSQL uses directly for all `user_id = ...` queries and RLS filters. The separate `idx_push_subscriptions_user_id` index duplicates write amplification on `user_id` (note: this mirrors the convention used on `clients`/`projects`/`invoices`/`studio_kv`, and `tests/push-pipeline.test.cjs:659` asserts its existence, so removal is an optional schema/test cleanup decision).
**Fix:** Keep for schema symmetry or drop `idx_push_subscriptions_user_id` alongside its assertion in `tests/push-pipeline.test.cjs:659`.

---

_Reviewed: 2026-12-23T10:38:05Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
