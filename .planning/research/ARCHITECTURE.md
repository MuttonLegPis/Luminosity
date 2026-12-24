# Architecture Research: v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish

**Domain:** Zero-build static multi-page studio PWA + Vercel Serverless Functions + Supabase PostgreSQL
**Researched:** 2026-12-24
**Confidence:** HIGH (verified directly against repository source files, `vercel.json`, `supabase-schema.sql`, `sw.js`, `api/*`, `assets/js/*`, and `tests/*.test.cjs`)

## Standard Architecture

### System Overview

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                    VERCEL EDGE ROUTING & HEADERS (vercel.json)              │
│                                                                             │
│  /                    ──► /index.html             (Luminav Coming Soon)     │
│  /admin               ──► /admin.html             (Admin Console)           │
│  /luminosity[/]       ──► /luminosity/index.html  (Studio Login Portal)     │
│  /luminosity/tracker  ──► /luminosity/tracker.html (Project Tracker)        │
│  /luminosity/invoices ──► /luminosity/invoices.html (Invoice Studio)        │
│  /tracker  (308)      ──► /luminosity/tracker     (preserves ?project=...)  │
│  /invoices (308)      ──► /luminosity/invoices                              │
│  /luminosity/sw.js    ──► Service-Worker-Allowed: /luminosity/, no-store    │
│  /luminosity/manifest ──► application/manifest+json; charset=utf-8          │
│  /api/*               ──► Vercel Serverless Functions (root api/ directory) │
└──────────────┬──────────────────────────────┬───────────────────────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐  ┌───────────────────────────────────────────┐
│  ROOT PUBLIC & ADMIN SHELLS  │  │  LUMINOSITY STUDIO APP (/luminosity/*)    │
│                              │  │                                           │
│  • /index.html (Coming Soon) │  │  • /luminosity/index.html   (Portal)      │
│    └─ link ► /luminosity     │  │  • /luminosity/tracker.html (Tracker)     │
│  • /admin.html (/admin)      │  │  • /luminosity/invoices.html (Invoices)   │
│    └─ link ► /luminosity     │  │  • /luminosity/sw.js (scope /luminosity/) │
│    └─ fetch ► /api/admin/*   │  │  • /luminosity/manifest.webmanifest       │
│  • Shared brand assets via   │  │  • /luminosity/scripts/{core,push,        │
│    /luminosity/images/*      │  │    tracker,invoices,vendor}/*             │
└──────────────┬───────────────┘  └───────────────────┬───────────────────────┘
               │                                      │
               └──────────────────┬───────────────────┘
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                VERCEL SERVERLESS API (root api/ — CommonJS)                 │
│                                                                             │
│  /api/config              /api/auth/{login,logout,session}                  │
│  /api/admin/users         /api/push/{subscriptions,preferences,test,dispatch}│
│  Shared libs: api/_lib/{auth,push,push-dispatch}.js                         │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│             SUPABASE POSTGRESQL + AUTH + REALTIME (database/schema.sql)     │
│  Tables: studio_profiles, clients, projects, invoices, studio_kv,           │
│          push_subscriptions, push_dispatch_log (RLS + transactional RPCs)   │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Target Location |
|-----------|----------------|-----------------|
| Coming Soon Landing Page | Public Luminav Films brand landing page at `/` with obsidian/gold palette and discreet Studio Portal link to `/luminosity` | `index.html` (NEW) |
| Admin Provisioning Console | Root-hosted admin gate and user CRUD UI (`/admin`), isolated from Luminosity SW/auth/manifest | `admin.html` (MODIFIED) |
| Luminosity Portal, Tracker & Invoices | Multi-page studio workspace, client ledger, reminders tray, and A4 invoice generator | `luminosity/{index,tracker,invoices}.html` (MOVED + MODIFIED) |
| Luminosity PWA Manifest & Push SW | App install metadata and push-only Service Worker scoped strictly to `/luminosity/` | `luminosity/manifest.webmanifest`, `luminosity/sw.js` (MOVED + MODIFIED) |
| Domain-Organized Client Scripts | Shared core (`auth`, `db`, `audio`), Web Push (`client`, `tray-state`), Tracker (`state`, `render`, `modals`, `clients`, `reminders`, `io`, `app`), Invoices (`app`), and vendored `html2pdf` | `luminosity/scripts/{core,push,tracker,invoices,vendor}/*` (MOVED + MODIFIED) |
| Styles & Brand Images | Tracker/Invoice stylesheets, shared dark logo, and PWA/notification icons | `luminosity/styles/*`, `luminosity/images/*` (MOVED) |
| Vercel Serverless API | Auth, admin provisioning, runtime config, push subscriptions/preferences/test/cron dispatch | `api/**` (stays at root; 3 push files MODIFIED) |
| Database Schema & Migrations | Multi-tenant tables, RLS, Realtime publication, and transactional RPCs | `database/schema.sql` (MOVED + MODIFIED from `supabase-schema.sql`) |
| Automated Test Suite | Node `node:test` suites verifying push pipeline, SW, deep-links, tray UI, and RPC contracts | `tests/push/*.test.cjs` (MOVED + MODIFIED) |

## Recommended Project Structure

```text
/ (Repository Root — Vercel outputDirectory: ".")
├── index.html                           # NEW: Luminav Films "Coming Soon" landing page (/)
├── admin.html                           # MODIFIED: Stays at root (/admin); links to /luminosity & /luminosity/images/logo-dark.png
├── vercel.json                          # MODIFIED: Subfolder rewrites, legacy /tracker & /invoices redirects, SW/manifest headers
├── .vercelignore                        # MODIFIED: Remove builds; ignore database/ & tests/
├── package.json                         # MODIFIED: Version 0.1.2, test script -> tests/push/*.test.cjs
├── package-lock.json                    # UNCHANGED
├── README.md                            # REWRITTEN: Full documentation of restructured project
├── LICENSE                              # UNCHANGED
│
├── api/                                 # MUST STAY AT ROOT (Vercel Serverless Functions convention)
│   ├── config.js                        # UNCHANGED
│   ├── _lib/
│   │   ├── auth.js                      # UNCHANGED
│   │   ├── push.js                      # MODIFIED: Default URL -> /luminosity/tracker, icon/badge -> /luminosity/images/icons/*, schema msg -> database/schema.sql
│   │   └── push-dispatch.js             # MODIFIED: Deep-link -> /luminosity/tracker?project=<id>
│   ├── admin/
│   │   └── users.js                     # UNCHANGED
│   ├── auth/
│   │   ├── login.js                     # UNCHANGED
│   │   ├── logout.js                    # UNCHANGED
│   │   └── session.js                   # UNCHANGED
│   └── push/
│       ├── dispatch.js                  # UNCHANGED
│       ├── preferences.js               # UNCHANGED
│       ├── subscriptions.js             # UNCHANGED
│       └── test.js                      # MODIFIED: Test notification url -> /luminosity/tracker
│
├── luminosity/                          # ALL Luminosity frontend assets & pages under /luminosity
│   ├── index.html                       # MOVED + MODIFIED from /index.html (Studio Login Portal)
│   ├── tracker.html                     # MOVED + MODIFIED from /tracker.html
│   ├── invoices.html                    # MOVED + MODIFIED from /invoices.html
│   ├── manifest.webmanifest             # MOVED + MODIFIED from /manifest.webmanifest
│   ├── sw.js                            # MOVED + MODIFIED from /sw.js
│   ├── styles/
│   │   ├── tracker.css                  # MOVED from assets/css/tracker.css
│   │   └── invoices.css                 # MOVED from assets/css/invoices.css
│   ├── images/
│   │   ├── logo-dark.png                # MOVED from assets/images/logo-dark.png (single source of truth)
│   │   └── icons/
│   │       ├── apple-touch-icon-180.png # MOVED from assets/images/icons/
│   │       ├── badge-72.png             # MOVED from assets/images/icons/
│   │       ├── icon-192.png             # MOVED from assets/images/icons/
│   │       └── icon-512.png             # MOVED from assets/images/icons/
│   └── scripts/
│       ├── core/
│       │   ├── auth.js                  # MOVED + MODIFIED from assets/js/auth.js
│       │   ├── db.js                    # MOVED + MODIFIED from assets/js/db.js
│       │   └── audio.js                 # MOVED from assets/js/audio.js
│       ├── push/
│       │   ├── client.js                # MOVED + MODIFIED from assets/js/push.js
│       │   └── tray-state.js            # MOVED from assets/js/push-tray-state.js
│       ├── tracker/
│       │   ├── state.js                 # MOVED from assets/js/tracker-state.js
│       │   ├── render.js                # MOVED from assets/js/tracker-render.js
│       │   ├── modals.js                # MOVED + MODIFIED from assets/js/tracker-modals.js
│       │   ├── clients.js               # MOVED from assets/js/tracker-clients.js
│       │   ├── reminders.js             # MOVED from assets/js/tracker-reminders.js
│       │   ├── io.js                    # MOVED from assets/js/tracker-io.js
│       │   └── app.js                   # MOVED + MODIFIED from assets/js/tracker-app.js
│       ├── invoices/
│       │   └── app.js                   # MOVED + MODIFIED from assets/js/invoices.js
│       └── vendor/
│           └── html2pdf.bundle.min.js   # MOVED from assets/js/vendor/html2pdf.bundle.min.js
│
├── database/
│   └── schema.sql                       # MOVED + MODIFIED from supabase-schema.sql
│
├── tests/
│   └── push/
│       ├── client.test.cjs              # MOVED + MODIFIED from tests/push-client.test.cjs
│       ├── deeplink.test.cjs            # MOVED + MODIFIED from tests/push-deeplink.test.cjs
│       ├── dispatch.test.cjs            # MOVED + MODIFIED from tests/push-dispatch.test.cjs
│       ├── pipeline.test.cjs            # MOVED + MODIFIED from tests/push-pipeline.test.cjs
│       ├── preferences.test.cjs         # MOVED + MODIFIED from tests/push-preferences.test.cjs
│       ├── sw.test.cjs                  # MOVED + MODIFIED from tests/push-sw.test.cjs
│       ├── test-endpoint.test.cjs       # MOVED + MODIFIED from tests/push-test-endpoint.test.cjs
│       ├── tray-prefs.test.cjs          # MOVED + MODIFIED from tests/push-tray-prefs.test.cjs
│       └── tray.test.cjs                # MOVED + MODIFIED from tests/push-tray.test.cjs
│
└── backups/                             # UNCHANGED (ignored by .vercelignore)
```

**Deleted Directories:**
- `builds/` (`builds/v1.0/*`, `builds/v1.1/*`) — legacy static snapshots removed completely.
- `assets/` — emptied and removed once all files move into `luminosity/{styles,images,scripts}/`.

### Structure Rationale

- **`luminosity/` as a self-contained app root:** Encapsulates all studio HTML, CSS, JS, images, PWA manifest, and Service Worker under one URL namespace (`/luminosity/*`), keeping root `/` clean for the Luminav Films landing page and `/admin` independent.
- **`luminosity/scripts/{core,push,tracker,invoices,vendor}/`:** Replaces the flat `assets/js/tracker-*.js` prefix convention with domain folders so file names are concise (`state.js`, `render.js`, `app.js`) and ownership boundaries are immediately clear without introducing a bundler.
- **`api/` kept at repository root:** Vercel Serverless Functions are discovered strictly from root `/api`. Zero API routes change URLs (`/api/config`, `/api/auth/*`, `/api/admin/users`, `/api/push/*`), avoiding unnecessary client/cron churn.
- **`database/schema.sql`:** Groups SQL schema/migrations in a dedicated folder excluded from Vercel deploys via `.vercelignore`, leaving root uncluttered.
- **`tests/push/*.test.cjs`:** Groups existing push tests by domain under `tests/push/` while keeping `node --test tests/push/*.test.cjs` 100% compatible with Node 18+ without requiring shell `globstar`.
- **Single-source shared brand assets:** Both root `index.html` (Coming Soon) and `admin.html` load `/luminosity/images/logo-dark.png` and `/luminosity/images/icons/icon-192.png` directly rather than duplicating binary assets at root.

## Architectural Patterns

### Pattern 1: Root-Absolute Paths Everywhere Inside `/luminosity/`

**What:** Every `<script src>`, `<link href>`, `<img src>`, `<a href>`, and `window.location` navigation inside `luminosity/` MUST use root-absolute `/luminosity/...` paths (e.g., `/luminosity/scripts/core/auth.js`, `/luminosity/tracker`, `/luminosity/invoices`, `/luminosity`), never bare relative paths like `scripts/core/auth.js` or `tracker.html`.

**When to use:** Always, for all subfolder-hosted clean-URL static pages on Vercel.

**Why it matters:** When Vercel rewrites `/luminosity` (no trailing slash) to `/luminosity/index.html`, the browser's document base URL is `/luminosity`, whose parent directory is `/` — NOT `/luminosity/`. A relative path `scripts/core/auth.js` resolves to `/scripts/core/auth.js` (404). Root-absolute `/luminosity/...` paths resolve identically whether the user lands on `/luminosity`, `/luminosity/`, `/luminosity/index.html`, or `/luminosity/tracker?project=prj_1`.

**Example:**
```html
<!-- luminosity/tracker.html -->
<link rel="manifest" href="/luminosity/manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/luminosity/images/icons/apple-touch-icon-180.png">
<link rel="icon" type="image/png" sizes="192x192" href="/luminosity/images/icons/icon-192.png">
<script src="/luminosity/scripts/core/auth.js"></script>
<script src="/luminosity/scripts/core/audio.js"></script>
<script src="/luminosity/scripts/push/client.js"></script>
<link rel="stylesheet" href="/luminosity/styles/tracker.css">
```

### Pattern 2: Scoped Service Worker & PWA Isolation Under `/luminosity/`

**What:** Move `sw.js` and `manifest.webmanifest` into `luminosity/`, set `SW_URL = '/luminosity/sw.js'` and `SW_SCOPE = '/luminosity/'`, set `Service-Worker-Allowed: /luminosity/` in `vercel.json`, and restrict `getExistingRegistration()` to `navigator.serviceWorker.getRegistration('/luminosity/')`.

**When to use:** When hosting a PWA in a subfolder alongside non-PWA root pages (`/` Coming Soon, `/admin`).

**Trade-offs:**
- **Pro:** Root `/` and `/admin` are never controlled by the Luminosity Service Worker and never prompt for PWA install.
- **Pro:** All authenticated pages (`/luminosity/tracker`, `/luminosity/invoices`) fall cleanly under `/luminosity/`.
- **Note on v0.1.1 → v0.1.2 migration:** Existing users with a legacy root `/sw.js` (scope `/`) will automatically register `/luminosity/sw.js` (scope `/luminosity/`) on their next visit to `/luminosity/tracker`. Because `/luminosity/` is more specific than `/`, the new SW takes control immediately, and the browser will auto-unregister the 404 legacy `/sw.js` on its next update cycle.

**Manifest & SW Configuration:**
```json
// luminosity/manifest.webmanifest
{
  "name": "Luminosity Studio",
  "short_name": "Luminosity",
  "description": "Project ledger, financials & invoice studio",
  "id": "/luminosity/tracker",
  "start_url": "/luminosity/tracker",
  "scope": "/luminosity/",
  "display": "standalone",
  "icons": [
    { "src": "/luminosity/images/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/luminosity/images/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/luminosity/images/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

### Pattern 3: Non-Destructive Tech-Debt Fixes Across SQL, Client Auth, and SW

**What:** Close all 3 v0.1.1 push/KV tech-debt items cleanly across their exact layers without altering unrelated sync or security invariants:

1. **Preserve `push:prefs` & `reminders:prefs` on full invoice KV replace (3-layer parity):**
   - `database/schema.sql` (`public.replace_invoice_kv`):
     ```sql
     if coalesce(p_replace_existing, false) then
         delete from public.studio_kv
         where user_id = v_uid
           and key not in ('push:prefs', 'reminders:prefs');
         delete from public.invoices where user_id = v_uid;
     end if;
     ```
   - `luminosity/scripts/core/db.js` (`replaceInvoiceKV`): Exclude `invoiceApp:push:prefs` and `invoiceApp:reminders:prefs` from both the `localStorage` wipe loop and the fallback `.from('studio_kv').delete()` path when the RPC is unavailable.

2. **Preserve `luminosity:pending_project_id` on passive `401` session expiry:**
   - `luminosity/scripts/core/auth.js`: Add `preservePendingProject?: boolean` to `logout(options)`.
     - Passive `401` in `refreshSession()` and `verifyServerSession()` calls `logout({ unsubscribePush: false, preservePendingProject: true })`.
     - When `preservePendingProject` is `true`, `logout()` captures/preserves the pending project ID via `capturePendingProjectFromUrl()` and redirects to `/luminosity?project=<id>` (or `/luminosity` if none).
     - Explicit Log Out and `403` disabled-account revocation leave `preservePendingProject` falsy, calling `clearPendingProject()` and redirecting to `/luminosity` (preserving shared-device privacy).

3. **Avoid reloading an already-open Tracker tab on warm `notificationclick`:**
   - `luminosity/sw.js`: When `trackerClient` is found and `trackerClient.postMessage({ type: 'luminosity:notification-click', ... })` succeeds (`messaged === true`), return immediately after `focus()` + `postMessage()` without calling `trackerClient.navigate(targetUrl)`. Only fall back to `trackerClient.navigate(targetUrl)` when `focused && !messaged`, or `clients.openWindow(targetUrl)` when neither succeeded.

## Data Flow

### Deep-Link & Session Expiry Flow (Updated for `/luminosity`)

```text
Push Notification (/luminosity/tracker?project=prj_123)
    │
    ├─► Warm Tracker Tab Open (/luminosity/tracker)
    │       └─► sw.js notificationclick: focus() + postMessage() ──► tracker/app.js opens modal in-place (NO reload)
    │
    └─► Cold Start / Expired Session
            └─► sw.js openWindow('/luminosity/tracker?project=prj_123')
                    ├─► Unauthenticated (requireSession):
                    │     capturePendingProjectFromUrl() ──► localStorage['luminosity:pending_project_id']
                    │     redirect ──► /luminosity?project=prj_123
                    ├─► Expired refresh token (passive 401):
                    │     logout({ unsubscribePush: false, preservePendingProject: true })
                    │     redirect ──► /luminosity?project=prj_123
                    └─► User signs in on /luminosity:
                          redirect ──► /luminosity/tracker?project=prj_123
                          bootTracker() consumes project ID, strips ?project= via history.replaceState, opens modal
```

### Legacy Bookmark / Old Notification Redirect Flow

```text
User opens /tracker?project=prj_123 (or /invoices)
    │
    ▼
vercel.json 308 permanent redirect (query string automatically preserved by Vercel)
    │
    ▼
/luminosity/tracker?project=prj_123 (or /luminosity/invoices)
```

## Integration Points

### Exact File-by-File Change Inventory (New vs Modified vs Moved vs Deleted)

#### New Files
| File | Purpose |
|------|---------|
| `index.html` | Root Luminav Films "Coming Soon" landing page (`/`) styled with `#12100e` / `#d9a463` palette & `Plus Jakarta Sans` / `JetBrains Mono`, referencing `/luminosity/images/logo-dark.png` and linking discreetly to `/luminosity` |

#### Deleted Files / Directories
| Path | Reason |
|------|--------|
| `builds/` (`builds/v1.0/*`, `builds/v1.1/*`) | Obsolete historical static snapshots |
| `assets/` (after moves) | Replaced by `luminosity/{styles,images,scripts}/` |

#### Modified Root & Config Files
| File | Exact Changes Required |
|------|------------------------|
| `vercel.json` | Add `redirects`: `/tracker` → `/luminosity/tracker`, `/tracker.html` → `/luminosity/tracker`, `/invoices` → `/luminosity/invoices`, `/invoices.html` → `/luminosity/invoices` (all `permanent: true`). Update `rewrites`: `/` → `/index.html`, `/admin` → `/admin.html`, `/luminosity` → `/luminosity/index.html`, `/luminosity/` → `/luminosity/index.html`, `/luminosity/tracker` → `/luminosity/tracker.html`, `/luminosity/invoices` → `/luminosity/invoices.html` (keep `/special/` rewrites intact). Update `headers`: `/sw.js` → `/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/`, `/manifest.webmanifest` → `/luminosity/manifest.webmanifest`. |
| `admin.html` | Update 2 logo `<img>` paths (`assets/images/logo-dark.png` → `/luminosity/images/logo-dark.png`) and 2 portal links (`index.html` → `/luminosity`). Keep `/api/admin/users` fetch unchanged. |
| `.vercelignore` | Remove `builds`; replace `supabase-schema.sql` with `database` (keeps `database/schema.sql` out of Vercel static deploy). |
| `package.json` | Bump version to `0.1.2`; update `"test:push": "node --test tests/push/*.test.cjs"`. |
| `README.md` | Full rewrite documenting root landing page, `/luminosity` studio suite, `/admin`, `/api/*`, `database/schema.sql`, env vars, and `npm run test:push`. |

#### Moved + Modified Luminosity Frontend Files
| Old Path | New Path | Exact Path / Logic Changes |
|----------|----------|----------------------------|
| `index.html` | `luminosity/index.html` | Manifest/icon links → `/luminosity/...`; scripts → `/luminosity/scripts/core/{auth,audio}.js`; logo → `/luminosity/images/logo-dark.png`; post-login redirect → `/luminosity/tracker` (or `/luminosity/tracker?project=...`). |
| `tracker.html` | `luminosity/tracker.html` | Manifest/icon links → `/luminosity/...`; stylesheet → `/luminosity/styles/tracker.css`; logos → `/luminosity/images/logo-dark.png`; invoice links (`#mobileInvoiceNavBtn`, `#rightInvoiceStrip`) → `/luminosity/invoices`; all 12 `<script>` tags → `/luminosity/scripts/{core,push,tracker}/*`. |
| `invoices.html` | `luminosity/invoices.html` | Manifest/icon links → `/luminosity/...`; stylesheet → `/luminosity/styles/invoices.css`; logos → `/luminosity/images/logo-dark.png`; tracker links (`#leftTrackerStrip`, `#mobileTrackerNavBtn`, `#sidebarTrackerNavBtn`) → `/luminosity/tracker`; scripts → `/luminosity/scripts/{core,push,vendor,invoices}/*`. |
| `manifest.webmanifest` | `luminosity/manifest.webmanifest` | `id: "/luminosity/tracker"`, `start_url: "/luminosity/tracker"`, `scope: "/luminosity/"`, icon `src` → `/luminosity/images/icons/icon-{192,512}.png`. |
| `sw.js` | `luminosity/sw.js` | `DEFAULT_ICON`, `DEFAULT_BADGE`, `DEFAULT_URL` → `/luminosity/...`; `sanitizeIconUrl` regex → `/^\/luminosity\/images\/icons\/...`; `isTrackerWindowClient` → `/luminosity/tracker` or `/luminosity/tracker.html`; **Tech-debt fix:** skip `navigate()` on warm `notificationclick` when `postMessage` succeeds. |
| `assets/js/auth.js` | `luminosity/scripts/core/auth.js` | All `window.location.replace('index.html'...)` → `'/luminosity'` (or `'/luminosity?project=...'`); **Tech-debt fix:** add `preservePendingProject` option to `logout()` and pass `preservePendingProject: true` on passive `401` in `refreshSession()` & `verifyServerSession()`. |
| `assets/js/db.js` | `luminosity/scripts/core/db.js` | Schema error text → `database/schema.sql`; **Tech-debt fix:** preserve `push:prefs` & `reminders:prefs` in `replaceInvoiceKV()` localStorage wipe and fallback REST delete. |
| `assets/js/push.js` | `luminosity/scripts/push/client.js` | `SW_URL = '/luminosity/sw.js'`, `SW_SCOPE = '/luminosity/'`; `getExistingRegistration()` uses `getRegistration(SW_SCOPE)` without falling back to an unrelated root registration. |
| `assets/js/tracker-modals.js` | `luminosity/scripts/tracker/modals.js` | Line 57: `window.location.href = 'invoices.html'` → `'/luminosity/invoices'`. |
| `assets/js/tracker-app.js` | `luminosity/scripts/tracker/app.js` | Line 811: fallback logout redirect `'index.html'` → `'/luminosity'`; line 851: fallback pathname `'/tracker'` → `'/luminosity/tracker'`. |
| `assets/js/invoices.js` | `luminosity/scripts/invoices/app.js` | Line 228: default logo `img.src` → `'/luminosity/images/logo-dark.png'`; line 1621: `'tracker.html'` → `'/luminosity/tracker'`; line 1639: `'index.html'` → `'/luminosity'`. |

#### Pure Moves (No Content Changes Required)
| Old Path | New Path |
|----------|----------|
| `assets/css/tracker.css` | `luminosity/styles/tracker.css` |
| `assets/css/invoices.css` | `luminosity/styles/invoices.css` |
| `assets/images/logo-dark.png` | `luminosity/images/logo-dark.png` |
| `assets/images/icons/*.png` | `luminosity/images/icons/*.png` |
| `assets/js/audio.js` | `luminosity/scripts/core/audio.js` |
| `assets/js/push-tray-state.js` | `luminosity/scripts/push/tray-state.js` |
| `assets/js/tracker-state.js` | `luminosity/scripts/tracker/state.js` |
| `assets/js/tracker-render.js` | `luminosity/scripts/tracker/render.js` |
| `assets/js/tracker-clients.js` | `luminosity/scripts/tracker/clients.js` |
| `assets/js/tracker-reminders.js` | `luminosity/scripts/tracker/reminders.js` |
| `assets/js/tracker-io.js` | `luminosity/scripts/tracker/io.js` |
| `assets/js/vendor/html2pdf.bundle.min.js` | `luminosity/scripts/vendor/html2pdf.bundle.min.js` |

#### Modified Backend API & Database Files
| File | Exact Changes Required |
|------|------------------------|
| `api/_lib/push.js` | `PUSH_SCHEMA_MISSING_MESSAGE` → `database/schema.sql`; `sanitizeRelativeUrl` fallback → `'/luminosity/tracker'`; `buildNotificationPayload` `icon` & `badge` → `'/luminosity/images/icons/icon-192.png'` & `'/luminosity/images/icons/badge-72.png'`. |
| `api/_lib/push-dispatch.js` | `buildAlertPayload`: `url` → `'/luminosity/tracker?project=<id>'` or `'/luminosity/tracker'`. |
| `api/push/test.js` | Test payload `url` → `'/luminosity/tracker'`. |
| `database/schema.sql` (moved from `supabase-schema.sql`) | **Tech-debt fix:** In `public.replace_invoice_kv`, add `and key not in ('push:prefs', 'reminders:prefs')` to the `delete from public.studio_kv` statement. |

#### Moved + Modified Test Files (`tests/push/*.test.cjs`)
All 9 test files move from `tests/push-*.test.cjs` to `tests/push/*.test.cjs` (note `ROOT` changes from `path.join(__dirname, '..')` to `path.join(__dirname, '..', '..')` and API `require('../api/...')` changes to `require('../../api/...')`):
- `tests/push/client.test.cjs`: Update script/HTML paths to `luminosity/...`, redirect assertions to `'/luminosity'`, `SW_URL` assertion to `'/luminosity/sw.js'`, and add passive-`401` pending project preservation test.
- `tests/push/deeplink.test.cjs`: Update `auth.js`, `luminosity/index.html`, `luminosity/scripts/tracker/app.js` paths; update redirect assertions to `'/luminosity?project=...'` / `'/luminosity'` and pathname to `'/luminosity/tracker'`.
- `tests/push/dispatch.test.cjs`: Update `database/schema.sql` path and deep-link URL assertion to `'/luminosity/tracker?project=prj_abc123'`.
- `tests/push/pipeline.test.cjs`: Update `database/schema.sql` path, `vercel.json` header assertions (`/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/`, `/luminosity/manifest.webmanifest`), `sanitizeRelativeUrl` fallback to `'/luminosity/tracker'`, schema error message check to `database/schema.sql`, and add `replace_invoice_kv` preservation check.
- `tests/push/preferences.test.cjs`: Update `luminosity/scripts/tracker/state.js` path and `require('../../api/push/preferences')`.
- `tests/push/sw.test.cjs`: Update `luminosity/sw.js`, `luminosity/manifest.webmanifest`, icon paths to `luminosity/images/icons/*`, Tracker URLs to `/luminosity/tracker`, and update warm-tab `notificationclick` assertions to verify zero `navigate()` calls when `postMessage` succeeds (+ fallback test when `postMessage` throws).
- `tests/push/test-endpoint.test.cjs`: Update `require('../../api/push/test')` and verify test payload URL is `'/luminosity/tracker'`.
- `tests/push/tray-prefs.test.cjs`: Update paths to `luminosity/scripts/...` and `luminosity/tracker.html`.
- `tests/push/tray.test.cjs`: Update paths to `luminosity/scripts/...` and `luminosity/tracker.html`.

## Anti-Patterns

### Anti-Pattern 1: Using Relative Paths Inside Subfolder Clean-URL Pages
**What people do:** Keep `<script src="scripts/core/auth.js">` or `window.location.replace('index.html')` inside `luminosity/index.html` and `luminosity/tracker.html`.
**Why it's wrong:** When accessed at `/luminosity` (without a trailing slash), relative paths resolve against `/`, breaking every script, stylesheet, image, and redirect with 404s.
**Do this instead:** Use root-absolute `/luminosity/...` paths consistently across HTML, JS, manifest, SW, and API payloads.

### Anti-Pattern 2: Fixing `replace_invoice_kv` Only in SQL
**What people do:** Add `and key not in ('push:prefs', 'reminders:prefs')` in `database/schema.sql` while forgetting `luminosity/scripts/core/db.js`.
**Why it's wrong:** `db.js` still wipes `localStorage` keys prefixed with `invoiceApp:` (including `invoiceApp:reminders:prefs`) and runs a fallback `.from('studio_kv').delete()` if the RPC is absent, causing local/cloud drift.
**Do this instead:** Exclude `push:prefs` and `reminders:prefs` in all three places: SQL RPC, `db.js` `localStorage` wipe, and `db.js` fallback REST delete.

### Anti-Pattern 3: Moving `api/` Under `luminosity/api/`
**What people do:** Relocate `api/` inside `luminosity/` to match the frontend folder.
**Why it's wrong:** Vercel only recognizes Serverless Functions inside the repository root `api/` directory; moving it breaks every `/api/*` endpoint and the `/api/push/dispatch` cron job.
**Do this instead:** Keep `api/` at root and only update the deep-link/icon/schema constants inside `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js`.

## Suggested Build Order

Dependencies dictate a clean 3-phase execution order:

1. **Phase 1 — Subfolder Migration, Folder Restructure & Edge Routing:**
   - Move frontend files into `luminosity/` (`{styles,images,scripts/{core,push,tracker,invoices,vendor}}`), move `supabase-schema.sql` → `database/schema.sql`, delete `builds/` and empty `assets/`.
   - Update all root-absolute `/luminosity/...` references across `luminosity/*.html`, `luminosity/scripts/**`, `luminosity/manifest.webmanifest`, `luminosity/sw.js`, `admin.html`, `api/_lib/{push,push-dispatch}.js`, `api/push/test.js`, `vercel.json`, and `.vercelignore`.
   - *Why first:* Every subsequent fix and test operates on the final canonical file paths and URLs.

2. **Phase 2 — v0.1.1 Push/KV Tech-Debt Fixes & Test Suite Restructure:**
   - Apply the 3 surgical fixes: `replace_invoice_kv` + `db.js` key preservation, `auth.js` passive `401` `preservePendingProject`, and `sw.js` warm-tab `notificationclick` no-reload.
   - Move `tests/push-*.test.cjs` → `tests/push/*.test.cjs`, update `package.json`, update all path/URL/routing assertions, and add regression tests for all 3 fixes.
   - *Why second:* Re-establishes a green automated test suite (`npm run test:push`) covering both the new folder structure and the 3 bug fixes before adding new UI/docs.

3. **Phase 3 — Root "Coming Soon" Landing Page & `README.md` Rewrite:**
   - Build root `index.html` (Luminav Films Coming Soon page with obsidian/gold palette, `/luminosity/images/logo-dark.png`, and discreet Studio Portal link to `/luminosity`).
   - Rewrite `README.md` to reflect the complete restructured layout, routes, schema path (`database/schema.sql`), env vars, and test commands.
   - Run final end-to-end verification (`npm run test:push` + static grep audit for any stale `assets/`, `supabase-schema.sql`, or bare `/tracker` references).

## Sources

- Direct repository inspection: `vercel.json`, `sw.js`, `manifest.webmanifest`, `admin.html`, `index.html`, `tracker.html`, `invoices.html`, `assets/js/*.js`, `api/_lib/{push,push-dispatch}.js`, `api/push/test.js`, `supabase-schema.sql`, `package.json`, `.vercelignore`, and `tests/push-*.test.cjs`.
- W3C Service Worker & Web App Manifest scoping semantics (`Service-Worker-Allowed` header and subfolder `scope` / `start_url` resolution).
- Vercel `vercel.json` clean URLs, `redirects` query-string preservation, `rewrites`, and root `/api` Serverless Function discovery conventions.

---
*Architecture research for: Luminosity v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish*
*Researched: 2026-12-24*
