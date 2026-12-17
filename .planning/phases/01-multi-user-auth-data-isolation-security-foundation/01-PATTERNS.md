# Phase 01: Multi-User Auth, Data Isolation & Security Foundation - Pattern Map

**Mapped:** 2026-12-16
**Files analyzed:** 13
**Analogs found:** 13 / 13 (11 exact/self-refactoring or direct UI/module matches, 2 skeleton/role matches for new serverless routes)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `api/config.js` | config (serverless endpoint) | request-response | `api/config.js` | exact (self) |
| `api/auth/login.js` (`api/auth/*.js`) | controller (serverless endpoint) | request-response | `api/config.js` | role-match (handler skeleton only; new server-side auth logic) |
| `api/admin/users.js` (`api/admin/*.js`) | controller (serverless endpoint) | CRUD | `api/config.js` | role-match (handler skeleton only; new Supabase Admin API logic) |
| `index.html` | view / page controller (login portal) | request-response | `index.html` | exact (self) |
| `admin.html` | view / page controller (admin console) | CRUD | `index.html` (gate card) + `tracker.html` / `assets/css/tracker.css` (header, table, modals, toasts) | exact (composite UI analog) |
| `tracker.html` | view / workspace shell | CRUD | `tracker.html` | exact (self) |
| `invoices.html` | view / workspace shell | CRUD | `invoices.html` | exact (self) |
| `assets/js/auth.js` | service (session & auth guard) | request-response | `assets/js/auth.js` | exact (self) |
| `assets/js/db.js` | repository (cloud sync & local cache) | CRUD + streaming (Realtime) | `assets/js/db.js` | exact (self) |
| `assets/js/tracker-app.js` | controller (workspace bootstrap & events) | event-driven / CRUD | `assets/js/tracker-app.js` | exact (self) |
| `assets/js/invoices.js` | controller (invoice engine & storage) | CRUD / file-I/O | `assets/js/invoices.js` | exact (self) |
| `supabase-schema.sql` | migration (DDL, RLS, RPCs) | batch / DDL | `supabase-schema.sql` | exact (self) |
| `vercel.json` | config (rewrites & HTTP headers) | config | `vercel.json` | exact (self) |

---

## Pattern Assignments

### `api/config.js` (config, request-response)

**Analog:** `api/config.js` (modify in place to remove hardcoded fallback literals per `SEC-05`)

**Serverless handler & env lookup pattern** (`api/config.js` lines 1-15):
```javascript
// Vercel Serverless Function to securely serve public Supabase credentials
// Pre-configured with your Supabase Project credentials for seamless deployment
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gtffdgujtkoqaprkohca.supabase.co';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0ZmZkZ3VqdGtvcWFwcmtvaGNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxODIwNzcsImV4cCI6MjEwNTc1ODA3N30.atwFY20fXNW3bOwEYp7DqmLghkVWfvGQNHcoDfPIIWc';

  return res.status(200).json({
    supabaseUrl: supabaseUrl.trim(),
    supabaseAnonKey: supabaseAnonKey.trim(),
    configured: true
  });
}
```
- **What to change:** Remove the hardcoded fallback URL and JWT literals on lines 7-8; return `500` or `{ configured: false }` when required env vars (`SUPABASE_URL` / `SUPABASE_ANON_KEY`) are missing instead of falling back to bundled credentials.

---

### `api/auth/login.js` & `api/auth/*.js` (controller, request-response)

**Analog:** `api/config.js` (only existing file under `api/`; provides CommonJS Vercel Node.js handler signature and env var conventions)

**CommonJS handler & JSON response pattern** (`api/config.js` lines 3-14):
```javascript
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '...';
  ...
  return res.status(200).json({
    ...
  });
}
```
- **Adaptation notes for `api/auth/*.js`:**
  - Use `module.exports = async function handler(req, res) { ... }` (note: zero-dependency repo currently has no `package.json`, so prefer built-in Node `fetch` / `crypto` against Supabase Auth REST `/auth/v1/token?grant_type=password` and `/auth/v1/logout`, or explicitly declare dependencies if adding `@supabase/supabase-js` for serverless).
  - Set `res.setHeader('Cache-Control', 'no-store')` on auth responses (never cache login/session responses with `s-maxage`).
  - Enforce `req.method === 'POST'` (return `405` JSON error otherwise).

---

### `api/admin/users.js` & `api/admin/*.js` (controller, CRUD)

**Analog:** `api/config.js` (Vercel CommonJS serverless pattern) + `assets/js/db.js` (structured `{ success, message }` / JSON error convention)

**Serverless export & env var reading pattern** (`api/config.js` lines 3-8):
```javascript
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '...';
```
- **Adaptation notes for `api/admin/*.js`:**
  - Read `process.env.ADMIN_SECRET_KEY` and `process.env.SUPABASE_SERVICE_ROLE_KEY` exclusively inside server handlers (never expose in `/api/config` or `assets/js/`).
  - Compare admin secret header/token using constant-time `crypto.timingSafeEqual`.
  - Set `res.setHeader('Cache-Control', 'no-store')` and `Content-Type: application/json`.
  - Support CRUD via `req.method` (`GET` list, `POST` create with `409` duplicate handle check, `PATCH` password reset / disable, `DELETE` remove user).

---

### `index.html` (view / page controller, request-response)

**Analog:** `index.html` (modify in place to replace single passcode field with Studio User ID + Password calling server auth)

**Head session reset & card markup pattern** (`index.html` lines 7-10, 446-467):
```html
<script src="assets/js/auth.js"></script>
<script>
  if (window.LuminosityAuth) window.LuminosityAuth.clearSession();
</script>
```
```html
      <form class="login-form" id="loginForm" onsubmit="event.preventDefault(); triggerCinematicLogin();">
        <div class="input-wrapper">
          <label class="input-label" for="passKey">Studio Access Passcode</label>
          <div class="input-field-box">
            <input type="password" id="passKey" class="portal-input" placeholder="Enter passcode" autocomplete="current-password" autofocus>
            <button type="button" class="toggle-pass-btn" id="togglePassBtn" aria-label="Show passcode" title="Show passcode">
              <svg id="togglePassEye" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>
          <div class="input-error" id="loginError" role="alert" aria-live="polite"></div>
        </div>

        <button type="submit" class="portal-btn" id="loginBtn" title="Launch Luminosity Studio">
          <span id="loginBtnText">ENTER STUDIO PORTAL</span>
          <svg id="loginBtnArrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </form>
```

**Error shake, password toggle, & cinematic shutter transition pattern** (`index.html` lines 560-670):
```javascript
  let isNavigating = false;
  const passInput = document.getElementById('passKey');
  const loginError = document.getElementById('loginError');
  const togglePassBtn = document.getElementById('togglePassBtn');
  const togglePassEye = document.getElementById('togglePassEye');

  function clearLoginError() {
    passInput.classList.remove('is-error');
    loginError.classList.remove('visible');
    loginError.textContent = '';
  }

  function showLoginError(message) {
    passInput.classList.remove('is-error');
    void passInput.offsetWidth; // Force reflow so repeated invalid submits replay shake
    passInput.classList.add('is-error');
    loginError.textContent = message;
    loginError.classList.add('visible');
    passInput.focus();
    if (passInput.value.length > 0) passInput.select();
  }
```
```javascript
  window.triggerCinematicLogin = function() {
    if (isNavigating) return;
    // ... verify credentials, then:
    clearLoginError();
    window.LuminosityAuth.grantSession();
    isNavigating = true;
    // 1. Tactile Button Confirmation (0ms)
    loginBtn.classList.add('authenticating');
    loginBtnText.textContent = 'ACCESS GRANTED';
    loginBtnArrow.innerHTML = '<polyline points="20 6 9 17 4 12"/>';
    // 2-6. Shutter reveal (140ms -> 1280ms) -> window.location.href = 'tracker.html';
  };
```
- **UI-SPEC alignment notes:** Add `#studioUserId` input (`autocomplete="username"`, `autocapitalize="none"`, `spellcheck="false"`) above `#passKey`, ensure `#togglePassBtn` has `min-width: 44px; min-height: 44px`, add `VERIFYING...` loading state while `POST /api/auth/login` is in flight, and include `Accounts are provisioned by your studio administrator.` caption (no self-registration link). Move inline `<script>` / `onsubmit` out only if CSP disallows `'unsafe-inline'`, or include CSP hash/script-src alignment in `vercel.json`.

---

### `admin.html` (view / page controller, CRUD)

**Analogs:**
1. **Unauthenticated Gate View:** `index.html` (`.portal-wrapper`, `.login-card`, `.brand-aperture-wrap`, `.portal-input`, `.toggle-pass-btn`, `.input-error`, `.portal-btn`, lines 72-278 & 426-467)
2. **Authenticated Console Layout, Table, Modals, & Toasts:** `tracker.html` + `assets/css/tracker.css` + `assets/js/tracker-modals.js` + `assets/js/tracker-state.js`

**Gate card & ambient backdrop pattern** (`index.html` lines 79-98, 426-462):
```css
  .login-card {
    background: rgba(28, 26, 23, 0.92);
    backdrop-filter: blur(28px);
    -webkit-backdrop-filter: blur(28px);
    border: 1px solid var(--border-highlight);
    border-radius: 24px;
    padding: 46px 42px 34px;
    width: 100%;
    max-width: 440px;
    ...
  }
```

**Sticky header, table wrapper, & breakdown card surface pattern** (`assets/css/tracker.css` lines 50-103, 273-287, 352, 390-421):
```css
  .header {
    background: rgba(20, 18, 16, 0.94);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border-bottom: 1px solid var(--border-subtle);
    position: sticky; top: 0; z-index: 40;
    padding: 14px 36px;
  }
  .header-inner {
    max-width: 1440px; margin: 0 auto;
    display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
  }
```
```css
  .table-wrapper { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); overflow-x: auto; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25); }
  .breakdown-card { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 22px; display: flex; flex-direction: column; gap: 16px; }
  .empty-state { text-align: center; padding: 60px 20px; background: var(--bg-surface); border: 1px dashed var(--border-subtle); border-radius: var(--radius-md); }
```

**Modal overlay, confirm dialog, & toast pattern** (`tracker.html` lines 634-644, `assets/css/tracker.css` lines 396-413, 739, 748):
```html
  <!-- CONFIRMATION MODAL -->
  <div class="modal-overlay" id="confirmModalOverlay">
    <div class="modal-container confirm-box" role="dialog">
      <div class="modal-head"><div class="modal-title" id="confirmTitle">Confirm</div></div>
      <div class="confirm-msg" id="confirmMessage"></div>
      <div class="modal-actions" id="confirmButtons"></div>
    </div>
  </div>

  <!-- TOAST CONTAINER -->
  <div class="toast-container" id="toastContainer"></div>
```
- **HTML escaping pattern** (`assets/js/tracker-state.js` lines 163-167 / `assets/js/invoices.js` lines 164-168): Always escape `user_id` and `display_name` with `escapeHTML(...)` before rendering table rows or confirmation prompts.

---

### `tracker.html` (view / workspace shell, CRUD)

**Analog:** `tracker.html` (modify in place for pinned SRI `<script>`, active user chip, and `LuminosityAuth.logout()` wiring)

**Head auth guard & external Supabase script pattern** (`tracker.html` lines 7-17):
```html
<script src="assets/js/auth.js"></script>
<script>
  if (window.LuminosityAuth) window.LuminosityAuth.requireSession();
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=Outfit:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&family=Urbanist:ital,wght@0,300..900;1,300..900&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/tracker.css">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="assets/js/db.js"></script>
```
- **Header Log Out & user chip target** (`tracker.html` lines 48-52):
```html
        <!-- Log Out Button -->
        <a href="index.html" class="btn btn-sm btn-ghost" title="Log Out of Luminosity" style="color:var(--text-muted);">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Log Out
        </a>
```
- **What to change:** Pin `@supabase/supabase-js@2.x.y` with `integrity="sha384-..." crossorigin="anonymous"`, add `#activeUserChip` beside Log Out, and wire Log Out click to `window.LuminosityAuth.logout()` (not bare `<a href="index.html">`).

---

### `invoices.html` (view / workspace shell, CRUD)

**Analog:** `invoices.html` (modify in place for pinned SRI `<script>` and `LuminosityAuth.logout()` wiring)

**Head auth guard, vendored PDF + fallback, & Supabase script pattern** (`invoices.html` lines 8-28):
```html
  <script src="assets/js/auth.js"></script>
  <script>
    if (window.LuminosityAuth) window.LuminosityAuth.requireSession();
  </script>
  ...
  <script src="assets/js/vendor/html2pdf.bundle.min.js"></script>
  <script>
    if (typeof html2pdf === 'undefined') {
      const s = document.createElement('script');
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      document.head.appendChild(s);
    }
  </script>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script src="assets/js/db.js"></script>
```
- **Sidebar Log Out target** (`invoices.html` lines 168-173):
```html
        <div style="display:flex;align-items:center;gap:6px;margin-left:auto;">
          <a href="index.html" class="btn btn-ghost" style="font-size:11px;padding:4px 9px;border:1px solid rgba(255,255,255,0.12);border-radius:6px;text-decoration:none;color:var(--sidebar-text-dim);display:inline-flex;align-items:center;gap:4px;" title="Log Out of Luminosity">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Log Out
          </a>
        </div>
```
- **What to change:** Pin `@supabase/supabase-js@2.x.y` with `integrity="sha384-..." crossorigin="anonymous"` (and add SRI if keeping `cdnjs` fallback, or rely on vendored `assets/js/vendor/html2pdf.bundle.min.js`), and wire Log Out to `LuminosityAuth.logout()`.

---

### `assets/js/auth.js` (service, request-response)

**Analog:** `assets/js/auth.js` (refactor in place, preserving IIFE + `window.LuminosityAuth` facade)

**IIFE & sessionStorage guard pattern** (`assets/js/auth.js` lines 8-83):
```javascript
(function (window) {
  'use strict';

  const STUDIO_PASSCODE = '1234';
  const SESSION_AUTH_KEY = 'luminosity:authenticated';

  function grantSession() {
    try {
      window.sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function clearSession() {
    try {
      window.sessionStorage.removeItem(SESSION_AUTH_KEY);
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  function isAuthenticated() {
    try {
      return window.sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
    } catch (_) {
      return false;
    }
  }

  function requireSession() {
    if (!isAuthenticated()) {
      window.location.replace('index.html');
      return false;
    }

    window.addEventListener('pageshow', function (event) {
      if (event.persisted && !isAuthenticated()) {
        window.location.replace('index.html');
      }
    });

    return true;
  }

  window.LuminosityAuth = { ... };
})(window);
```
- **What to change:** Remove `STUDIO_PASSCODE = '1234'` and client-side `verifyPasscode`; add `login(userId, password)` calling `POST /api/auth/login`, store Supabase Auth session tokens + `userId` / `studioUserId` safely in `sessionStorage` (and/or `localStorage` active-user marker), add `getSession()` / `getActiveUser()`, and implement `logout()` to revoke Supabase session, wipe user-scoped `localStorage` keys (`projects-data`, `shoots-data`, `projects-data-backup`, `luminosity_projects_dirty`, `luminosity_deleted_projects`, `luminosity_projects_clear_pending`, `luminosity:active_user_id`, and all `invoiceApp:*` keys), clear `sessionStorage`, and redirect to `index.html`.

---

### `assets/js/db.js` (repository, CRUD + streaming)

**Analog:** `assets/js/db.js` (refactor in place to remove hardcoded credentials, attach authenticated Supabase JWT session, scope caches per `user_id`, and send `user_id` on writes)

**Credential lookup & Supabase client init pattern** (`assets/js/db.js` lines 25-26, 291-370):
```javascript
      const savedUrl = (safeLSGet(LS_URL_KEY) || '').trim();
      const savedKey = (safeLSGet(LS_KEY_KEY) || '').trim();

      if (savedUrl && savedKey) {
        state.url = savedUrl;
        state.key = savedKey;
      } else {
        // 1. Try runtime environment config from Vercel /api/config
        try {
          const res = await fetch('/api/config');
          if (res.ok) {
            const cfg = await res.json();
            if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
              state.url = String(cfg.supabaseUrl).trim();
              state.key = String(cfg.supabaseAnonKey).trim();
            }
          }
        } catch (e) {
          // Direct file launch or API endpoint unavailable
        }
        // REMOVE lines 328-332 HARDCODED_SUPABASE_URL / HARDCODED_SUPABASE_KEY fallback
      }
```
```javascript
        const client = window.supabase.createClient(state.url, state.key, {
          auth: { persistSession: false }
        });
```
- **Auth & Isolation changes:**
  - Remove `HARDCODED_SUPABASE_URL` / `HARDCODED_SUPABASE_KEY` (lines 25-26, 329-332) and handle missing config with explicit `error` status.
  - Hydrate `client.auth.setSession({ access_token, refresh_token })` (or read session from `window.LuminosityAuth`) before `verifyCloudSchema(client)` and `setupRealtime()` so PostgREST & Realtime carry the user's JWT (`auth.uid()`).
  - Verify `user_id` against `luminosity:active_user_id` during `init()`; on mismatch, clear user-scoped `localStorage` keys before loading cloud data.
  - Include `user_id: activeUserId` in `mapProjectToDb` (lines 541-558), `buildInvoiceRow` (lines 951-964), and `studio_kv` upserts (lines 1038-1060, 1208), and ensure `storeDelete` / `clearAllProjectsInternal` scope by `user_id` (matching updated `supabase-schema.sql` RLS and composite PK).

---

### `assets/js/tracker-app.js` (controller, event-driven / CRUD)

**Analog:** `assets/js/tracker-app.js` (modify in place to wire `#activeUserChip`, Log Out button, and ensure optimistic cache hydration respects active user isolation)

**Event binding & boot lifecycle pattern** (`assets/js/tracker-app.js` lines 278-285, 410-436):
```javascript
  // Keep header connection status tooltip in sync
  window.addEventListener('studio:db-status', (e) => {
    const statusPill = $('#headerCloudStatus');
    if (statusPill && e.detail && e.detail.message) {
      statusPill.title = e.detail.message;
    }
  });
```
```javascript
  // Automatic Cloud Fetch & Instant Boot on Login / Page Load
  async function bootTracker() {
    // 1. Instant optimistic render from canonical cache if available so UI appears immediately
    try {
      if (typeof T.migrateLegacyLocalProjects === 'function') {
        T.migrateLegacyLocalProjects();
      }
      const cached = localStorage.getItem('projects-data');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.projects = parsed;
          renderAll();
        }
      }
    } catch (e) {}

    // 2. Automatically fetch fresh database from Supabase and re-render
    await loadProjects();
    renderAll();
  }
```
- **What to change:**
  - Before optimistic cache read in `bootTracker()` (line 417), verify `LuminosityAuth` user / clear mismatched user cache (or await user-cache validation) so User B never flashes User A's cached `projects-data`.
  - Populate `#activeUserChip` from `window.LuminosityAuth.getActiveUser()` and bind the header Log Out control to `window.LuminosityAuth.logout()`.

---

### `assets/js/invoices.js` (controller, CRUD / file-I/O)

**Analog:** `assets/js/invoices.js` (modify in place to wire Log Out button and ensure `init()` waits for user-mismatch cache check before reading `invoiceApp:*` from `localStorage`)

**Init, storage delegation, & `studio:*` listener pattern** (`assets/js/invoices.js` lines 23-66, 1062-1100):
```javascript
      async function storeGet(key) {
        if (window.StudioDB) {
          const val = await window.StudioDB.storeGet(key);
          if (val !== null && val !== undefined) return val;
        }
        if (hasLocalStorage) {
          return localStorage.getItem(STORAGE_PREFIX + key);
        }
        return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
      }
```
```javascript
      async function init() {
        const persistNote = document.getElementById('persistNote');
        ...
        window.addEventListener('studio:db-status', () => {
          if (window.StudioDB) window.StudioDB.updateDOMStatusIndicators();
        });
        window.addEventListener('studio:remote-kv-change', async () => { ... });

        const savedSettings = await storeGet('settings');
```
- **What to change:** Bind sidebar Log Out button (`invoices.html:169`) to `window.LuminosityAuth.logout()`, and ensure `StudioDB.ensureReady()` / user-isolation check runs before reading `invoiceApp:incoming_project` or `settings` so cached drafts from a previous user are wiped on user switch.

---

### `supabase-schema.sql` (migration, DDL / batch)

**Analog:** `supabase-schema.sql` (update in place with idempotent migration adding `user_id`, composite PK `(user_id, key)` on `studio_kv`, `studio_profiles` / handle mapping if needed, `auth.uid() = user_id` RLS policies, and `auth.uid()`-scoped RPCs)

**Idempotent DDL, RLS, & PL/pgSQL RPC pattern** (`supabase-schema.sql` lines 49-92, 125-153):
```sql
-- 3. STUDIO KEY-VALUE STORE
create table if not exists public.studio_kv (
    key text primary key,
    value text not null,
    updated_at timestamptz default now()
);
```
```sql
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
alter table public.projects enable row level security;
alter table public.invoices enable row level security;
alter table public.studio_kv enable row level security;

drop policy if exists "Allow all access" on public.projects;
drop policy if exists "Allow all access" on public.invoices;
drop policy if exists "Allow all access" on public.studio_kv;
```
```sql
create or replace function public.next_invoice_seq(p_seq_key text)
returns integer
language plpgsql
as $$
declare
    v_seq integer;
begin
    insert into public.studio_kv (key, value, updated_at)
    values (p_seq_key, '1', now())
    on conflict (key) do update set
        value = (
            coalesce(nullif(regexp_replace(public.studio_kv.value, '[^0-9]', '', 'g'), ''), '0')::integer + 1
        )::text,
        updated_at = now()
    returning value::integer into v_seq;

    return v_seq;
end;
$$;
```
- **What to change:**
  - Revoke `anon` privileges on `projects`, `invoices`, `studio_kv`, and all 6 RPCs (grant only to `authenticated, service_role` per `SEC-01` / `AUTH-05`).
  - Add `user_id uuid references auth.users(id) on delete cascade` to `projects`, `invoices`, `studio_kv`, backfill existing rows to bootstrap owner UUID, enforce `NOT NULL` + default `auth.uid()`.
  - Migrate `studio_kv` PK from `(key)` to `(user_id, key)`.
  - Replace `"Allow all access"` (`using (true)`) policies with strict `for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)`.
  - Update all 6 RPCs (`next_invoice_seq`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`) to scope deletes/upserts/conflicts by `user_id = auth.uid()` (using `SECURITY INVOKER` and explicit `if auth.uid() is null then raise exception ...`).

---

### `vercel.json` (config, edge routing & headers)

**Analog:** `vercel.json` (modify in place to add `/admin` rewrite and `Content-Security-Policy`, `Referrer-Policy`, `Strict-Transport-Security` headers)

**Rewrite & header rule pattern** (`vercel.json` lines 18-54):
```json
  "rewrites": [
    {
      "source": "/",
      "destination": "/index.html"
    },
    {
      "source": "/tracker",
      "destination": "/tracker.html"
    },
    {
      "source": "/invoices",
      "destination": "/invoices.html"
    },
...
  ],

  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "X-Content-Type-Options",
          "value": "nosniff"
        },
        {
          "key": "X-Frame-Options",
          "value": "SAMEORIGIN"
        }
      ]
    },
```
- **What to change:** Add `{ "source": "/admin", "destination": "/admin.html" }` under `"rewrites"`, and add `Content-Security-Policy`, `Referrer-Policy`, and `Strict-Transport-Security` headers under `"/(.*)"` (keeping `/special/` proxy rewrite untouched and ensuring CSP permits Supabase REST/Realtime `wss://`, Google Fonts, and `html2pdf` `data:`/`blob:` rendering).

---

## Shared Patterns

### 1. Zero-Build Browser IIFE & Global Namespace
**Source:** `assets/js/auth.js` (lines 8-83), `assets/js/db.js` (lines 9-1302), `assets/js/tracker-state.js` (lines 9-510)
**Apply to:** `assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-app.js`, `assets/js/invoices.js`, `admin.html`
```javascript
(function (window) {
  'use strict';
  // private module state & helpers
  window.ModuleName = { /* public API */ };
})(window);
```
- Never use ES module `import`/`export` in browser scripts; communicate cross-module events via `window.dispatchEvent(new CustomEvent('studio:...', { detail }))`.

### 2. Safe Storage & Defensive JSON Parsing
**Source:** `assets/js/db.js` (lines 51-59, 569-579)
**Apply to:** `assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-app.js`, `assets/js/invoices.js`
```javascript
  function safeLSGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLSSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }
  function safeLSRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }
```
- Every `localStorage`, `sessionStorage`, and `JSON.parse` access must be wrapped in `try/catch` with safe fallbacks.

### 3. HTML Escaping & Inline SVG Iconography
**Source:** `assets/js/tracker-state.js` (lines 24-26, 163-167), `assets/js/invoices.js` (lines 164-168)
**Apply to:** `admin.html`, `tracker.html`, `invoices.html`
```javascript
  function escapeHTML(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
```
- Escape all user-supplied strings (`userId`, `displayName`, error strings if reflected) before assigning `innerHTML`, or prefer `textContent`.

### 4. Confirmation Modal & Toast Feedback
**Source:** `assets/js/tracker-modals.js` (lines 661-672), `assets/css/tracker.css` (lines 396-413, 739, 748)
**Apply to:** `admin.html`
```javascript
    dom.confirmTitle.textContent = 'Delete Project';
    dom.confirmMessage.innerHTML = `<p>Are you sure you want to permanently delete <strong>"${escapeHTML(p.title)}"</strong>?</p>...`;
    dom.confirmButtons.innerHTML = `
      <button class="btn btn-ghost" onclick="window.closeAllModals()">Cancel</button>
      <button class="btn btn-danger" onclick="window.executeDelete('${id}')">Delete Forever</button>
    `;
    dom.confirmModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
```

### 5. Vercel CommonJS Serverless Handler
**Source:** `api/config.js` (lines 1-15)
**Apply to:** `api/config.js`, `api/auth/*.js`, `api/admin/*.js`
- Export `module.exports = async function handler(req, res)` using Node CommonJS (no TypeScript or ESM syntax).

---

## No Analog Found

Aspects of Phase 1 with no direct existing implementation in the codebase (planner should design these cleanly against `01-CONTEXT.md` and Supabase Auth/REST conventions):

| File / Capability | Role | Data Flow | Reason |
|-------------------|------|-----------|--------|
| `api/auth/*.js` (Supabase Auth REST/JWT verification & handle lookup) | controller | request-response | `api/config.js` is the only file in `api/` and performs no upstream HTTP calls or request body parsing |
| `api/admin/*.js` (Service-role user provisioning & `ADMIN_SECRET_KEY` verification) | controller | CRUD | No existing admin endpoint, `crypto.timingSafeEqual` guard, or Supabase Admin API wrapper exists in the repo |
| `vercel.json` (`Content-Security-Policy`, `Referrer-Policy`, `Strict-Transport-Security`) | config | config | `vercel.json` currently only sets `X-Content-Type-Options` and `X-Frame-Options`; CSP directives must be tailored to inline scripts/styles, Google Fonts, Supabase HTTPS/WSS, and `html2pdf` `data:`/`blob:` |

---

## Metadata

**Analog search scope:** Repository root (`api/`, `assets/js/`, `assets/css/`, `index.html`, `tracker.html`, `invoices.html`, `supabase-schema.sql`, `vercel.json`); verified all cited paths against `git ls-files`.
**Files scanned:** 14 source files
**Pattern extraction date:** 2026-12-16
