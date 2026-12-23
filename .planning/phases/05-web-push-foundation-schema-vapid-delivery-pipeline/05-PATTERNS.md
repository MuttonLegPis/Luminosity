# Phase 05: Web Push Foundation, Schema & VAPID Delivery Pipeline - Pattern Map

**Mapped:** 2026-12-23
**Files analyzed:** 19 (8 new files / asset sets, 11 modified files)
**Analogs found:** 16 / 19 (3 greenfield web-platform artifacts without codebase analogs: `package.json`, `manifest.webmanifest`, `sw.js`, plus monogram PNG icons)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `supabase-schema.sql` (modify) | migration | CRUD / DDL | `supabase-schema.sql` (existing tables, grants & RLS) | exact |
| `vercel.json` (modify) | config | request-response (edge headers/build) | `vercel.json` | exact |
| `.gitignore` (modify) | config | file-I/O | `.gitignore` | exact |
| `package.json` (new) | config | static-config | None (first npm manifest in repo) | no-analog |
| `manifest.webmanifest` (new) | config | static-config | None (first PWA manifest in repo) | no-analog |
| `assets/images/icons/*` (new) | asset | static-asset | `assets/images/logo-dark.png` (existing dark brand asset) | role-match |
| `sw.js` (new) | service-worker | event-driven (push/notification) | None (first service worker in repo) | no-analog |
| `api/_lib/auth.js` (new) | utility / middleware | request-response | `api/auth/session.js` & `api/admin/users.js` | exact |
| `api/_lib/push.js` (new) | service | batch / fan-out & request-response | `api/admin/users.js` (PostgREST service calls) | role-match |
| `api/config.js` (modify) | controller (serverless route) | request-response | `api/config.js` | exact |
| `api/push/subscriptions.js` (new) | controller (serverless route) | CRUD / request-response | `api/admin/users.js` & `api/auth/session.js` | exact |
| `assets/js/push.js` (new) | service (client IIFE) | event-driven & request-response | `assets/js/audio.js` & `assets/js/db.js` | role-match |
| `assets/js/auth.js` (modify) | service (client IIFE) | request-response & state | `assets/js/auth.js` | exact |
| `index.html` (modify) | view (HTML entry) | static-markup | `index.html` | exact |
| `tracker.html` (modify) | view (HTML entry) | static-markup | `tracker.html` | exact |
| `invoices.html` (modify) | view (HTML entry) | static-markup | `invoices.html` | exact |
| `assets/js/tracker-app.js` (modify) | controller (boot & events) | event-driven | `assets/js/tracker-app.js` | exact |
| `assets/js/tracker-reminders.js` (modify) | controller (UI tray) | event-driven | `assets/js/tracker-reminders.js` | exact |
| `assets/js/invoices.js` (modify) | controller (boot & events) | event-driven | `assets/js/invoices.js` | exact |

---

## Pattern Assignments

### `supabase-schema.sql` (migration, CRUD / DDL — modified)

**Analog:** `supabase-schema.sql` (existing `studio_kv`, grants, and RLS sections)

**Table + composite PK pattern** (lines 95-106):
```sql
create table if not exists public.studio_kv (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    key text not null,                                   -- e.g. 'settings', 'seq:2026-08', 'invoice:draft'
    value text not null,                                 -- JSON string or scalar string
    updated_at timestamptz default now(),
    primary key (user_id, key)
);

alter table public.studio_kv add column if not exists user_id uuid references auth.users(id) on delete cascade;

create index if not exists idx_studio_kv_user_id on public.studio_kv(user_id);
```
Copy this structure for `public.push_subscriptions` with columns `(user_id, endpoint, p256dh, auth, created_at, updated_at)` and composite `primary key (user_id, endpoint)` plus `idx_push_subscriptions_user_id` and `idx_push_subscriptions_endpoint` (supports cross-user stale-endpoint cleanup by `service_role`). Note: do NOT add `push_subscriptions` to `supabase_realtime` publication (push subscriptions are managed via `/api/push/subscriptions`, not realtime client streams).

**Grants & anon revocation pattern** (lines 272-297):
```sql
revoke all on table public.studio_kv from anon, public;
...
grant select, insert, update, delete on table public.studio_kv to authenticated;
...
grant all privileges on table public.studio_kv to service_role;
```

**Strict RLS pattern** (lines 302-340):
```sql
alter table public.studio_kv enable row level security;
...
drop policy if exists "Users manage own studio_kv" on public.studio_kv;
...
create policy "Users manage own studio_kv" on public.studio_kv
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
```

---

### `vercel.json` (config, request-response — modified)

**Analog:** `vercel.json` (lines 1-9, 42-84)

**Deployment & build settings** (lines 1-9):
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "buildCommand": null,
  "installCommand": null,
  "outputDirectory": ".",
  "cleanUrls": true,
```
Remove `"installCommand": null` (per D-10) so Vercel automatically installs `web-push` from root `package.json`, while retaining `"framework": null`, `"buildCommand": null`, and `"outputDirectory": "."`.

**Path-specific header rule pattern** (lines 71-84):
```json
    {
      "source": "/special/(.*)",
      "headers": [
        {
          "key": "x-vercel-enable-rewrite-caching",
          "value": "0"
        },
        {
          "key": "Cache-Control",
          "value": "no-store, no-cache, must-revalidate"
        }
      ]
    }
```
Append sibling rules in `"headers"` for:
- `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` (and `Service-Worker-Allowed: /` optional)
- `/manifest.webmanifest` with `Content-Type: application/manifest+json; charset=utf-8`

Note on existing CSP (line 67): `worker-src 'self' blob:` and `img-src 'self' data: blob:` and `connect-src 'self' https://*.supabase.co wss://*.supabase.co` are already permissive for root `/sw.js`, local icon PNGs, and `/api/push/*` requests.

---

### `api/_lib/auth.js` (utility / middleware, request-response — new)

**Analogs:** `api/auth/session.js` (lines 2-83, 152-194) and `api/admin/users.js` (lines 64-70, 93-101)

**CommonJS module & JSON body parser** (`api/auth/session.js` lines 2-36):
```javascript
async function readJsonBody(req) {
  if (req && req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch (_) {
        return null;
      }
    }
  }

  if (!req || typeof req.on !== 'function') {
    return {};
  }

  return new Promise(function (resolve) {
    let raw = '';
    req.on('data', function (chunk) {
      raw += chunk;
      if (raw.length > 65536) {
        resolve(null);
      }
    });
    req.on('end', function () {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        resolve(null);
      }
    });
    req.on('error', function () {
      resolve(null);
    });
  });
}
```

**Bearer token extraction & active-profile check** (`api/auth/session.js` lines 38-83, 152-194):
```javascript
function getBearerToken(req) {
  const headers = (req && req.headers) || {};
  const rawAuth = headers.authorization || headers.Authorization || '';
  if (typeof rawAuth !== 'string') return '';
  const match = rawAuth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function checkProfileActive(supabaseUrl, serviceRoleKey, userId, fallbackMeta) {
  let studioUserId = (fallbackMeta && fallbackMeta.studio_user_id) || '';
  let displayName = (fallbackMeta && fallbackMeta.display_name) || '';
  let isActive = true;

  if (serviceRoleKey && userId) {
    try {
      const profileRes = await fetch(
        `${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${encodeURIComponent(userId)}&select=studio_user_id,display_name,is_active&limit=1`,
        {
          method: 'GET',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`
          }
        }
      );

      if (profileRes.ok) {
        const rows = await profileRes.json();
        if (Array.isArray(rows) && rows.length > 0) {
          isActive = rows[0].is_active !== false;
          if (rows[0].studio_user_id) studioUserId = rows[0].studio_user_id;
          if (typeof rows[0].display_name === 'string' && rows[0].display_name) {
            displayName = rows[0].display_name;
          }
        }
      }
    } catch (_) {
      // Ignore profile enrichment failures when network/service query errors
    }
  }

  return {
    isActive: isActive,
    user: {
      id: userId,
      studioUserId: studioUserId,
      displayName: displayName || studioUserId
    }
  };
}
```

**Service headers & safe JSON parse** (`api/admin/users.js` lines 64-70, 93-101):
```javascript
async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
}

function serviceHeaders(serviceRoleKey, extra) {
  return Object.assign(
    {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`
    },
    extra || {}
  );
}
```

**Note on Vercel `_lib` convention:** Placing shared helpers under `api/_lib/` prevents Vercel from exposing them as public HTTP routes while allowing `require('../_lib/auth')` and `require('../_lib/push')` from `api/push/*.js` and `api/config.js`.

---

### `api/config.js` (controller, request-response — modified)

**Analog:** `api/config.js` (lines 1-30)

**Existing handler pattern** (lines 1-30):
```javascript
// Vercel Serverless Function to serve environment-configured public Supabase credentials
module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req && req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({
      configured: false,
      error: 'Method not allowed.'
    });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({
      configured: false,
      error: 'Supabase runtime environment variables are not configured.'
    });
  }

  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  return res.status(200).json({
    supabaseUrl: supabaseUrl,
    supabaseAnonKey: supabaseAnonKey,
    configured: true
  });
};
```
Extend the `200` JSON response with `vapidPublicKey` (empty string or `null` when absent) and `pushConfigured: Boolean(vapidPublicKey && vapidPrivateKey && vapidSubject)` — never failing `GET /api/config` when `VAPID_*` env vars are missing (D-11), and never exposing `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT`.

---

### `api/push/subscriptions.js` (controller, CRUD / request-response — new)

**Analogs:** `api/admin/users.js` (lines 103-118, 417-499) and `api/auth/session.js` (lines 85-100, 152-201)

**Method dispatch & response header pattern** (`api/admin/users.js` lines 460-499):
```javascript
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  ...
  const method = String(req && req.method || '').toUpperCase();

  try {
    if (method === 'GET') {
      return await handleGet(req, res, ...);
    }
    if (method === 'POST') {
      return await handlePost(req, res, ...);
    }
    if (method === 'DELETE') {
      return await handleDelete(req, res, ...);
    }
    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (_) {
    return res.status(502).json({
      error: 'Unable to reach studio push service. Refresh the page or try again.'
    });
  }
};
```

**Query param + JSON body fallback for `DELETE`** (`api/admin/users.js` lines 417-437):
```javascript
async function handleDelete(req, res, ...) {
  let endpoint = req && req.query && req.query.endpoint ? String(req.query.endpoint).trim() : '';

  if (!endpoint && req && req.url && req.url.includes('?')) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      endpoint = String(parsed.searchParams.get('endpoint') || '').trim();
    } catch (_) {
      endpoint = '';
    }
  }

  if (!endpoint) {
    const body = await readJsonBody(req);
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    endpoint = String(body.endpoint || '').trim();
  }
  ...
}
```

**PostgREST upsert/delete pattern** (`api/admin/users.js` lines 178-193, 369-380):
- Use `serviceHeaders(serviceRoleKey, { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' })` on `POST ${supabaseUrl}/rest/v1/push_subscriptions?on_conflict=user_id,endpoint` (or user-JWT PostgREST for user-scoped queries + `service_role` for cross-user stale-endpoint cleanup `DELETE ${supabaseUrl}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}&user_id=neq.${encodeURIComponent(userId)}` per D-09).
- Return `503` when `VAPID_*` env vars are absent (D-11).
- Validate `endpoint` (HTTPS URL), `p256dh`, and `auth` (non-empty base64url strings) before writing (D-12).

---

### `api/_lib/push.js` (service, batch / fan-out & request-response — new)

**Analog:** `api/admin/users.js` (native `fetch` PostgREST helpers, lines 64-70, 93-118) + `web-push` npm module (D-10)

**Config resolution & graceful unconfigured check** (mirrors `api/config.js` lines 13-22):
```javascript
function getVapidConfig() {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || '').trim();
  const configured = Boolean(publicKey && privateKey && subject);
  return { publicKey, privateKey, subject, configured };
}
```

**Supabase REST subscription fetch & `404`/`410` prune pattern** (mirrors `api/admin/users.js` lines 103-118):
- Query active rows: `GET ${supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=user_id,endpoint,p256dh,auth`
- Fan-out independently via `Promise.allSettled(...)` using `webPush.sendNotification(sub, serializedPayload, { TTL: ttlSeconds || 86400 })` (D-05).
- On rejection with `err.statusCode === 404 || err.statusCode === 410`, delete the expired row via `DELETE ${supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&endpoint=eq.${encodeURIComponent(row.endpoint)}`.
- Enforce privacy-safe payload builder (`title`, `body`, `tag`, `data: { url, projectId, alertType }`, `icon`, `badge`) and `Buffer.byteLength(json, 'utf8') < 4096` guard (D-04).

---

### `assets/js/push.js` (service, client IIFE `window.LuminosityPush` — new)

**Analogs:** `assets/js/audio.js` (lines 8-16, 86-101, 253-278, 558-569) and `assets/js/db.js` (lines 525-545)

**IIFE & browser-level localStorage pattern (outside user namespace)** (`assets/js/audio.js` lines 8-16, 86-101):
```javascript
(function (window) {
  'use strict';

  const PUSH_OWNER_USER_KEY = 'luminosity:push_owner_user_id';
  ...
  function safeLSGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeLSSet(key, value) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, String(value));
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }
```
Keep `luminosity:push_owner_user_id` outside `luminosity:u:<uid>:` so it persists across tab closes and detects when a different studio user signs in on the same browser (D-08), just like `luminosity:sound_enabled` in `assets/js/audio.js`.

**`/api/config` fetch pattern** (`assets/js/db.js` lines 525-545):
```javascript
try {
  const res = await fetch('/api/config');
  let cfg = null;
  try {
    cfg = await res.json();
  } catch (_) {
    cfg = null;
  }
  if (res.ok && cfg && cfg.pushConfigured && cfg.vapidPublicKey) {
    // Cache vapidPublicKey & pushConfigured
  }
} catch (_) {
  // Graceful fallback to unconfigured/offline state
}
```

**CustomEvent state broadcasting pattern** (`assets/js/audio.js` lines 253-266):
```javascript
function dispatchPushStateChange(snapshot) {
  try {
    if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
      window.dispatchEvent(new window.CustomEvent('studio:push-state-change', {
        detail: snapshot
      }));
    }
  } catch (_) {
    // Ignore event dispatch failures
  }
}
```

**Global namespace export** (`assets/js/audio.js` lines 558-569):
```javascript
window.LuminosityPush = {
  // initOnBoot, registerServiceWorker, reconcile, subscribe, unsubscribe,
  // cleanupOnLogout, getState, isSupported, isIosNeedsInstall, ...
};
```

---

### `assets/js/auth.js` (service, request-response & state — modified)

**Analog:** `assets/js/auth.js` (lines 449-473, 499-502, 580-592)

**Existing `logout(options)` to extend** (lines 449-473):
```javascript
  async function logout(options) {
    const session = getSession();
    if (session && session.access_token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + session.access_token
          },
          keepalive: true,
          cache: 'no-store'
        });
      } catch (_) {
        // Best-effort revocation; local wipe always proceeds
      }
    }

    const activeUser = getActiveUser();
    clearSession();
    clearUserCache(activeUser && activeUser.id);

    if (!options || !options.noRedirect) {
      window.location.replace('index.html');
    }
  }
```
Per D-06 and D-07: when `options && options.unsubscribePush === true`, run `await window.LuminosityPush.cleanupOnLogout(session)` (best-effort `DELETE /api/push/subscriptions` with ~3s `AbortController` timeout + local `subscription.unsubscribe()` + clear `PUSH_OWNER_USER_KEY`) **before** `POST /api/auth/logout` revokes the JWT and before `clearSession()` / `clearUserCache()`.

**Existing `401` vs `403` callers to differentiate** (`assets/js/auth.js` lines 499-502 & 580-592):
```javascript
// In refreshSession() (lines 499-502):
if (refreshRes.status === 401 || refreshRes.status === 403) {
  await logout({ unsubscribePush: refreshRes.status === 403 });
  return { valid: false, user: null };
}

// In verifyServerSession() (lines 580-592):
if (res.status === 401) {
  if (session.refresh_token) {
    return await refreshSession();
  }
  await logout({ unsubscribePush: false });
  return { valid: false, user: null };
}

if (res.status === 403) {
  await logout({ unsubscribePush: true });
  return { valid: false, user: null };
}
```
This strictly satisfies D-06: explicit logout and `403` disabled account unsubscribe push; routine `401` expiry preserves the browser subscription.

---

### `index.html`, `tracker.html`, `invoices.html` (views, static-markup — modified)

**Analogs:** Existing `<head>` blocks in `index.html` (lines 1-14), `tracker.html` (lines 1-19), `invoices.html` (lines 1-31)

**`<head>` script ordering & meta tags pattern** (`tracker.html` lines 1-19):
```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#12100e">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Luminosity">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/images/icons/apple-touch-icon-180.png">
<link rel="icon" type="image/png" sizes="192x192" href="/assets/images/icons/icon-192.png">
<title>LUMINOSITY — Studio Project Log &amp; Financials</title>
<script src="assets/js/auth.js"></script>
<script src="assets/js/audio.js"></script>
<script src="assets/js/push.js"></script>
<script>
  if (window.LuminosityAuth) window.LuminosityAuth.requireSession();
</script>
```
- `index.html`: add manifest, `theme-color`, and Apple Home Screen meta/icon links only — do **not** load/register `/sw.js` (D-03, D-16).
- `tracker.html` and `invoices.html`: add manifest + Apple Home Screen meta/icon links AND load `<script src="assets/js/push.js"></script>` after `assets/js/auth.js` so `window.LuminosityPush` is available to `LuminosityAuth.logout()` and page boot controllers.

---

### `assets/js/tracker-app.js` (controller, event-driven — modified)

**Analog:** `assets/js/tracker-app.js` (lines 798-813, 815-896)

**Explicit logout button handler** (lines 798-813):
```javascript
  const logoutBtn = $('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      if (logoutBtn.disabled) return;
      logoutBtn.disabled = true;
      try {
        if (window.LuminosityAuth && typeof window.LuminosityAuth.logout === 'function') {
          await window.LuminosityAuth.logout({ unsubscribePush: true });
        } else {
          window.location.replace('index.html');
        }
      } finally {
        logoutBtn.disabled = false;
      }
    });
  }
```

**Boot integration pattern** (lines 880-893 — mirrors `LuminosityAudio.syncFromCloud()`):
```javascript
    // 3. Automatically fetch fresh database from Supabase and re-render
    await Promise.all([
      loadProjects(),
      loadClients(),
      typeof loadReminderPrefs === 'function' ? loadReminderPrefs() : Promise.resolve(),
      (window.LuminosityAudio && typeof window.LuminosityAudio.syncFromCloud === 'function')
        ? window.LuminosityAudio.syncFromCloud()
        : Promise.resolve(),
      (window.LuminosityPush && typeof window.LuminosityPush.initOnBoot === 'function')
        ? window.LuminosityPush.initOnBoot().catch(() => {})
        : Promise.resolve()
    ]);
    renderAll();
```

---

### `assets/js/tracker-reminders.js` (controller, event-driven — modified)

**Analog:** `assets/js/tracker-reminders.js` (lines 118-139)

**Tray-open reconciliation hook** (lines 118-139):
```javascript
  function toggleRemindersTray(forceOpen) {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !state.isRemindersTrayOpen;
    state.isRemindersTrayOpen = next;
    if (dom.remindersTray) {
      dom.remindersTray.hidden = !next;
    }
    if (dom.remindersBtn) {
      dom.remindersBtn.setAttribute('aria-expanded', String(next));
    }
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('reminders-open', next);
    }
    if (next) {
      if (T.render && typeof T.render.closeStatusFilterDropdown === 'function') {
        T.render.closeStatusFilterDropdown();
      }
      renderReminders();
      if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
        window.LuminosityAudio.play('reminder');
      }
      if (window.LuminosityPush && typeof window.LuminosityPush.reconcile === 'function') {
        window.LuminosityPush.reconcile({ reason: 'tray-open' }).catch(() => {});
      }
    }
  }
```

---

### `assets/js/invoices.js` (controller, event-driven — modified)

**Analog:** `assets/js/invoices.js` (lines 1624-1675)

**Explicit logout button & boot hook** (lines 1630-1675):
- Update line 1637 `await window.LuminosityAuth.logout();` → `await window.LuminosityAuth.logout({ unsubscribePush: true });`.
- Right alongside `LuminosityAudio.syncFromCloud()` (line 1675), trigger non-blocking `window.LuminosityPush.initOnBoot().catch(() => {})` so `/sw.js` registers, shared-device mismatch cleanup runs, and `pushsubscriptionchange` messages sync even if a user opens Invoices directly.

---

### `.gitignore` (config, file-I/O — modified)

**Analog:** `.gitignore` (lines 1-18)

Add `node_modules/` under a `# Dependencies` section so `npm install` (introduced by `package.json` per D-10) never dirties git status.

---

## Shared Patterns

### Serverless Authentication & Active Profile Guard
**Source:** `api/auth/session.js` (lines 38-83, 152-194) → extract into `api/_lib/auth.js`
**Apply to:** `api/push/subscriptions.js` (and future Phase 6 `/api/push/test.js`)
```javascript
// 1. Set headers immediately
res.setHeader('Cache-Control', 'no-store');
res.setHeader('Content-Type', 'application/json');

// 2. Extract Bearer JWT and verify with Supabase /auth/v1/user
const token = getBearerToken(req);
if (!token) return res.status(401).json({ error: 'Authentication token required.' });
// GET ${supabaseUrl}/auth/v1/user with apikey: supabaseAnonKey, Authorization: Bearer ${token}
// 401 on invalid/expired user

// 3. Enforce studio_profiles.is_active via service_role
// GET ${supabaseUrl}/rest/v1/studio_profiles?user_id=eq.${userId}&select=studio_user_id,display_name,is_active&limit=1
// 403 if is_active === false
```

### Graceful Missing-Config Degradation (VAPID)
**Source:** `api/config.js` (lines 13-29) & D-11
**Apply to:** `api/config.js`, `api/_lib/push.js`, `api/push/subscriptions.js`
- `GET /api/config`: always returns `200` when Supabase env vars are set, adding `vapidPublicKey: pushConfigured ? vapidPublicKey : ''` and `pushConfigured: boolean`.
- `api/push/subscriptions.js`: checks `getVapidConfig().configured`; returns `503` `{ error: 'Web Push is not configured on this server.' }` when absent.
- Never hardcode VAPID keys or expose `VAPID_PRIVATE_KEY` in any response or client script.

### Zero-Build Browser Module Convention
**Source:** `assets/js/auth.js` (lines 8-10, 669-685), `assets/js/audio.js` (lines 9-10, 558-570)
**Apply to:** `assets/js/push.js`, `sw.js` (strict ES6+, no bundler, no `import`/`export`)
- Wrap browser modules in `(function (window) { 'use strict'; ... })(window);`.
- Guard cross-module calls (`if (window.LuminosityPush && typeof window.LuminosityPush.xxx === 'function')`).
- Wrap all `localStorage` / `sessionStorage` / `JSON.parse` calls in `try/catch` helpers (`safeLSGet`, `safeLSSet`, `safeLSRemove`).
- Emit cross-module state changes via `window.dispatchEvent(new CustomEvent('studio:push-state-change', { detail }))`.
- Never use `console.log`; use `console.warn` / `console.error` with a subsystem prefix for recoverable/unexpected errors.

### PostgreSQL Multi-Tenant Table & Strict RLS
**Source:** `supabase-schema.sql` (lines 95-106, 272-343)
**Apply to:** `public.push_subscriptions` in `supabase-schema.sql`
- Lowercase SQL keywords, `public.` schema qualification, `if not exists`, `drop policy if exists` for idempotent re-execution.
- `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`.
- Composite primary key `(user_id, endpoint)` matching `(user_id, key)` / `(user_id, id)` convention.
- `revoke all ... from anon, public;`, `grant select, insert, update, delete ... to authenticated;`, `grant all privileges ... to service_role;`.
- `enable row level security` + policy `for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)`.

---

## No Analog Found

Files with no close codebase analog (planner should follow `05-CONTEXT.md` decisions and standard Web Platform / npm conventions):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `package.json` | config | static-config | Repository has been zero-dependency until D-10 (`web-push` for Vercel Node runtime) |
| `manifest.webmanifest` | config | static-config | First PWA Web App Manifest in the repository (D-01, D-02, D-03) |
| `sw.js` | service-worker | event-driven | First root-scoped Service Worker in the repository (D-04, D-05, D-14, D-16) |
| `assets/images/icons/*` | asset | static-asset | New minimal dark-theme "L" monogram PNG set + monochrome notification badge (D-02); only `assets/images/logo-dark.png` exists today |

---

## Metadata

**Analog search scope:** Root (`/`, `api/`, `assets/js/`, `supabase-schema.sql`, `vercel.json`, `.gitignore`, `.vercelignore`, HTML entry points)
**Files scanned:** 16 tracked source files + 3 planning specs (`05-CONTEXT.md`, `REQUIREMENTS.md`, `ROADMAP.md`)
**Tracked-source gate:** Verified via `git ls-files` — 100% of referenced analog paths are git-tracked source files.
**Testing framework:** None configured in repository (verification uses Node syntax/unit scripts, SQL/RLS inspection, and live/browser smoke checks).
**Pattern extraction date:** 2026-12-23
