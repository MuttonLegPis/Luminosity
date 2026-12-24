# Stack Research

**Domain:** Subfolder PWA & Static Multi-Page App Migration on Vercel (`luminavfilms.com/luminosity` with root `/` landing page, `/admin`, and `/api/*`)
**Researched:** 2026-12-24
**Confidence:** MEDIUM (external platform rules cross-checked via websearch against Vercel, MDN, and W3C docs; existing repo config verified directly on disk)

> **Scope Note:** This is a subsequent milestone (`v0.1.2`). The existing validated stack — zero-build vanilla HTML5/CSS3/ES6+ frontend, Vercel static hosting + CommonJS Node.js Serverless Functions in `api/`, Supabase PostgreSQL + Auth + RLS, `web-push@^3.6.7`, push-only Service Worker, and Node built-in test runner (`node --test`) — is unchanged and not re-researched. This document covers ONLY the platform, routing, PWA, CSP, and test-runner configuration changes required to relocate Luminosity under `/luminosity`.

## Recommended Stack

### Core Platform & Configuration Changes

No new runtime libraries, bundlers, or frameworks are needed. All `v0.1.2` requirements are satisfied by native platform configuration across `vercel.json`, `/luminosity/manifest.webmanifest`, `/luminosity/sw.js`, and `package.json`.

| Technology / Surface | Version / Spec | Purpose | Why Recommended |
|----------------------|----------------|---------|-----------------|
| Vercel `vercel.json` (`cleanUrls`, `redirects`, `rewrites`, `headers`, `crons`) | Vercel Schema (`openapi.vercel.sh/vercel.json`) | Subfolder routing (`/luminosity`, `/luminosity/tracker`, `/luminosity/invoices`), root `/` landing page, root `/admin`, legacy 308 redirects, and per-path headers | Evaluates `redirects` before `rewrites`, preserves query strings (`?project=<id>`) automatically across redirects, and keeps `api/*` serverless functions untouched at root without a build step. |
| W3C Service Worker Scope + `Service-Worker-Allowed` | Service Workers Level 1 / Push API | Scope `/luminosity/sw.js` strictly to `/luminosity/` so `/` and `/admin` remain uncontrolled | Literal prefix matching guarantees directory isolation (`/luminosity/` never captures `/luminosity-*`, `/`, or `/admin`) and satisfies iOS 16.4+ Home Screen Web Push scope rules. |
| W3C Web App Manifest (`/luminosity/manifest.webmanifest`) | Web App Manifest | Subdirectory PWA identity (`id`), launch target (`start_url`), navigation boundary (`scope`), and icons | Keeps installed desktop/Android/iOS Home Screen PWAs confined to `/luminosity/` while allowing root `/` and `/admin` to open in standard browser chrome. |
| Content-Security-Policy & Security Headers (`vercel.json`) | CSP Level 3 / HSTS | Unified security posture across `/`, `/admin`, and `/luminosity/*` | Existing global `/(.*)` CSP already covers root landing page, `/admin`, and `/luminosity/*` with zero external additions; only SW and manifest header `source` paths must move under `/luminosity/`. |
| Node.js Built-in Test Runner (`node --test`) | Node `>=18` (existing) | Automated verification of push pipeline, SW click/deep-link rules, KV preservation, and subfolder routing config | Zero devDependencies; adding `"test": "node --test tests/*.test.cjs"` alongside existing `"test:push"` covers new migration/config tests cleanly. |

### Supporting Configuration Rules (Concrete Target Specs)

#### 1. `vercel.json` Routing & `cleanUrls` Interaction

Keep `"cleanUrls": true` and **omit `"trailingSlash"`** (do not set `"trailingSlash": true`).

- **How `cleanUrls: true` interacts with `luminosity/index.html`:**
  - Requests to `/luminosity` serve `luminosity/index.html` with `200 OK` (no trailing slash in the address bar).
  - Requests to `/luminosity/index.html` automatically 308-redirect to `/luminosity`.
  - **Consequence for HTML assets:** Because the browser URL is `/luminosity` (no trailing slash), any relative path like `js/auth.js` or `./styles/portal.css` resolves against `/` (`/js/auth.js`), causing 404s. **Every HTML asset, manifest link, icon, and navigation link inside `luminosity/*.html` MUST use root-absolute `/luminosity/...` paths.**
- **Legacy Redirects (preserve query strings automatically):**
  - Vercel evaluates `redirects` **before** `rewrites` and preserves incoming query parameters by default (so `/tracker?project=prj_123` → `308 Permanent Redirect` → `/luminosity/tracker?project=prj_123`).
  - Add permanent redirects for both clean and `.html` legacy URLs:
    ```json
    "redirects": [
      { "source": "/special", "destination": "/special/", "permanent": true },
      { "source": "/tracker", "destination": "/luminosity/tracker", "permanent": true },
      { "source": "/tracker.html", "destination": "/luminosity/tracker", "permanent": true },
      { "source": "/invoices", "destination": "/luminosity/invoices", "permanent": true },
      { "source": "/invoices.html", "destination": "/luminosity/invoices", "permanent": true }
    ]
    ```
  - Remove the old `/tracker` and `/invoices` entries from `rewrites` so they cannot shadow or conflict with the redirects.
- **Rewrites (subfolder + root landing + root admin + PWA in-scope login alias):**
  ```json
  "rewrites": [
    { "source": "/", "destination": "/index.html" },
    { "source": "/admin", "destination": "/admin.html" },
    { "source": "/luminosity", "destination": "/luminosity/index.html" },
    { "source": "/luminosity/", "destination": "/luminosity/index.html" },
    { "source": "/luminosity/login", "destination": "/luminosity/index.html" },
    { "source": "/luminosity/tracker", "destination": "/luminosity/tracker.html" },
    { "source": "/luminosity/invoices", "destination": "/luminosity/invoices.html" },
    { "source": "/special/", "destination": "https://MuttonLegPis.github.io/Birthday-assignment/" },
    { "source": "/special/:path*", "destination": "https://MuttonLegPis.github.io/Birthday-assignment/:path*" }
  ]
  ```
  - **Why include `/luminosity/login` → `/luminosity/index.html`:** See PWA Manifest & SW Scope section below — it guarantees that auth redirects from `/luminosity/tracker` stay strictly inside `scope: "/luminosity/"` on iOS/Chrome standalone PWAs without fighting Vercel's `cleanUrls` normalization on `/luminosity`.
  - **Root `/api/*`:** Vercel routes `api/*.js` automatically before static rewrites; zero rewrite changes are needed for `/api/config`, `/api/auth/*`, `/api/admin/users`, or `/api/push/*`, and `crons` (`/api/push/dispatch`) stays unchanged.

#### 2. Service Worker Scope, `Service-Worker-Allowed` Header & Upgrade Cleanup

- **Relocate script:** Move `/sw.js` → `/luminosity/sw.js`.
- **Header rule in `vercel.json`:** Replace the `/sw.js` header block with:
  ```json
  {
    "source": "/luminosity/sw.js",
    "headers": [
      { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" },
      { "key": "Service-Worker-Allowed", "value": "/luminosity/" }
    ]
  }
  ```
- **Why trailing slash `/luminosity/` (NOT `/luminosity`):**
  - Per W3C Service Worker spec, scope validation is a **literal string prefix check**.
  - A script at `/luminosity/sw.js` has default max scope `/luminosity/`. Registering `{ scope: '/luminosity/' }` covers `/luminosity/`, `/luminosity/login`, `/luminosity/tracker`, and `/luminosity/invoices`, while cleanly excluding `/` (Luminav Films landing page), `/admin`, and any future sibling path like `/luminosity-docs`.
  - Omitting the trailing slash (`Service-Worker-Allowed: /luminosity` + `{ scope: '/luminosity' }`) would broaden the prefix to match unrelated paths starting with `/luminosity*` and is explicitly discouraged by W3C/MDN.
  - Note: `navigator.serviceWorker.getRegistration('/luminosity/')` and `register('/luminosity/sw.js', { scope: '/luminosity/' })` still work from `/luminosity` (without trailing slash) because they are same-origin calls; the login portal itself does not need SW control because push subscription/reconciliation runs on `/luminosity/tracker` and `/luminosity/invoices`.
- **Legacy Root `/sw.js` Unregistration (Critical Migration Step):**
  - Existing v0.1.1 users have `/sw.js` registered at scope `/` in their browsers. Deleting root `/sw.js` without unregistering it leaves a zombie root registration (404 on update checks) alongside the new `/luminosity/sw.js`.
  - On client boot in `push.js`, call `navigator.serviceWorker.getRegistrations()` and `unregister()` any same-origin registration whose `scope === window.location.origin + '/'` (legacy root worker) before/alongside registering `/luminosity/sw.js` with `{ scope: '/luminosity/' }`.
- **Inside `luminosity/sw.js`:** Update `DEFAULT_URL` to `/luminosity/tracker`, `DEFAULT_ICON`/`DEFAULT_BADGE` and `sanitizeIconUrl()` regex to match the new icon directory under `/luminosity/...`, and `isTrackerWindowClient()` to match `/luminosity/tracker` and `/luminosity/tracker.html` (and restrict `sanitizeRelativeUrl()` to `/luminosity/...` or relative paths).

#### 3. Web App Manifest (`/luminosity/manifest.webmanifest`)

- **Relocate manifest:** Move `/manifest.webmanifest` → `/luminosity/manifest.webmanifest` and update `<link rel="manifest" href="/luminosity/manifest.webmanifest">` on `luminosity/*.html` (do **not** link the manifest on root `index.html` or `admin.html`).
- **Header rule in `vercel.json`:** Replace the `/manifest.webmanifest` header block with:
  ```json
  {
    "source": "/luminosity/manifest.webmanifest",
    "headers": [
      { "key": "Content-Type", "value": "application/manifest+json; charset=utf-8" },
      { "key": "Cache-Control", "value": "public, max-age=3600" }
    ]
  }
  ```
- **Target manifest fields:**
  ```json
  {
    "name": "Luminosity Studio",
    "short_name": "Luminosity",
    "description": "Project ledger, financials & invoice studio",
    "id": "/luminosity/tracker",
    "start_url": "/luminosity/tracker",
    "scope": "/luminosity/",
    "display": "standalone",
    "orientation": "any",
    "background_color": "#12100e",
    "theme_color": "#12100e",
    "icons": [
      { "src": "/luminosity/<icons-dir>/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
      { "src": "/luminosity/<icons-dir>/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
      { "src": "/luminosity/<icons-dir>/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
    ]
  }
  ```
- **Cross-browser rules (Chrome, Firefox, iOS Safari 16.4+):**
  - `display: "standalone"` is mandatory on iOS Safari 16.4+ to unlock the Push API and Home Screen PWA mode.
  - `scope: "/luminosity/"` uses trailing-slash path-prefix matching across Chrome, Firefox, and WebKit.
  - **Avoid PWA standalone breakout on login redirect:** Because `/luminosity` (no trailing slash) does **not** start with `/luminosity/`, redirecting an unauthenticated PWA user from `/luminosity/tracker` to `/luminosity` causes Chrome and iOS Safari to treat the login page as out-of-scope (dropping into an in-app browser toolbar). Redirecting from `auth.js` to `/luminosity/login` (rewritten to `/luminosity/index.html`) keeps the entire unauthenticated → login → tracker → invoices lifecycle inside `scope: "/luminosity/"`.
  - Root-absolute icon `src` paths (`/luminosity/.../icon-192.png`) prevent resolution ambiguity across Safari and Chrome.

#### 4. CSP & Security Headers (`vercel.json`)

- The existing global `/(.*)` header block (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Content-Security-Policy`) already works unchanged for:
  - Root `/` ("Luminav Films — Coming Soon" using Google Fonts + inline/local CSS, zero external scripts)
  - Root `/admin`
  - Subfolder `/luminosity/*` (`script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:`)
- No new CSP directives are needed; `'self'` covers `/luminosity/sw.js` under `worker-src 'self' blob:` and `/api/*` under `connect-src 'self'`.
- Keep `/special/(.*)` no-cache headers untouched.

#### 5. Development & Testing Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `node --test` (built-in) | Unit & contract tests in `tests/*.test.cjs` | Add `"test": "node --test tests/*.test.cjs"` to `package.json` while keeping `"test:push": "node --test tests/push-*.test.cjs"` intact. |
| `.vercelignore` | Exclude non-production files from Vercel deployments | Keep `tests`, `.planning`, `backups`, `README.md`, `LICENSE`, `supabase-schema.sql` ignored; remove `builds` entry once `builds/` is deleted (or leave as harmless guard). |
| Local dev server (`vercel dev` or `npx serve .` / `python3 -m http.server`) | Verify clean URLs, redirects, and SW scope | Use `vercel dev` (or Vercel Preview Deployment) to verify `vercel.json` `redirects`, `rewrites`, and `Service-Worker-Allowed` headers, since `python3 -m http.server` does not honor `vercel.json`. |

## Installation

No new packages to install. Existing `package.json` dependency (`web-push@^3.6.7`) remains the sole runtime dependency.

```bash
# Existing runtime dependency (unchanged)
npm ci

# Run existing push test suite
npm run test:push

# Run full test suite after adding "test": "node --test tests/*.test.cjs"
npm test
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Keep `cleanUrls: true`, omit `trailingSlash`, and add `/luminosity/login` rewrite for in-scope PWA auth redirects | Set `trailingSlash: true` globally in `vercel.json` | Only if every single route on the site (including `/admin/` and static pages) should force trailing slashes; risky for `/api/*` POST endpoints and breaks clean `/luminosity/tracker` URLs. |
| Move `sw.js` to `/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/` | Keep `sw.js` at root `/sw.js` with `{ scope: '/luminosity/' }` | Only if multiple sibling apps on the same domain need to share one root worker; violates self-contained `/luminosity/` folder organization and can trigger WebKit/Safari subdirectory warnings. |
| Unregister legacy root `/sw.js` via `navigator.serviceWorker.getRegistrations()` in client `push.js` | Keep a self-destructing stub `/sw.js` at repo root | Only if users might never revisit `/luminosity/tracker` and you want an immediate self-unregistering worker at `/` on next browser background check; unnecessary if root `/` has no push features and adds root clutter. |
| Explicit `redirects` + `rewrites` in `vercel.json` | Low-level `routes` array in `vercel.json` | Never alongside `cleanUrls`/`headers`/`redirects`/`rewrites` (Vercel forbids mixing `routes` with modern routing properties). |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `"trailingSlash": true` in `vercel.json` | Forces 308 redirects on `/luminosity/tracker` → `/luminosity/tracker/`, `/admin` → `/admin/`, and can interfere with clean URLs and POST clients | Keep `"cleanUrls": true` with `trailingSlash` omitted, and use root-absolute `/luminosity/...` asset paths plus `/luminosity/login` rewrite. |
| `"routes": [...]` in `vercel.json` | Incompatible with `cleanUrls`, `redirects`, `rewrites`, and `headers` in Vercel schema (causes deployment config errors) | Use modern `redirects`, `rewrites`, and `headers` arrays. |
| `Service-Worker-Allowed: /luminosity` or manifest `"scope": "/luminosity"` (no trailing slash) | W3C prefix matching treats `/luminosity` as a string prefix, accidentally capturing unrelated paths like `/luminosity-foo`, and causes Safari PWA boundary quirks | Always use trailing slash `"/luminosity/"` for both `Service-Worker-Allowed` and manifest `scope`. |
| Relative asset paths (`assets/js/...`, `./tracker.html`) in `luminosity/index.html` | When Vercel serves `luminosity/index.html` at `/luminosity` (no trailing slash), browsers resolve relative paths against `/` instead of `/luminosity/`, breaking scripts/CSS/images | Use root-absolute `/luminosity/...` paths everywhere inside `luminosity/*.html`. |
| Bundlers, frameworks, or new npm deps (Vite, Next.js, Workbox) | Unnecessary complexity for a zero-build static site; Workbox adds caching semantics that conflict with Luminosity's intentionally push-only SW | Stay zero-build vanilla HTML/CSS/JS + Node built-in `node --test`. |

## Stack Patterns by Variant

**If a user accesses Luminosity via a legacy bookmark or old push notification (`/tracker?project=prj_123`):**
- Vercel's `redirects` rule (`308 Permanent Redirect`) rewrites the path to `/luminosity/tracker?project=prj_123` while automatically preserving the `project` query string.
- Client deep-link logic consumes `?project=prj_123` normally.

**If an existing v0.1.1 user opens `/luminosity/tracker` with a legacy root `/sw.js` still registered:**
- `push.js` detects and unregisters the old `scope === origin + '/'` worker, then registers `/luminosity/sw.js` with `{ scope: '/luminosity/' }`.
- Because push subscriptions are tied to the SW registration, `reconcilePushState()` detects the new registration and lets the user re-sync cleanly without duplicate notifications.

**If an installed iOS Home Screen PWA launches while logged out:**
- Manifest `start_url: "/luminosity/tracker"` loads inside `scope: "/luminosity/"`.
- `auth.js` saves any pending `?project=` deep-link and redirects to `/luminosity/login` (which rewrites to `/luminosity/index.html`), staying strictly inside `scope: "/luminosity/"` so iOS Safari never drops out of standalone mode.

## Version Compatibility

| Component A | Compatible With | Notes |
|-------------|-----------------|-------|
| `vercel.json` (`cleanUrls: true`, `redirects`, `rewrites`, `headers`, `crons`) | Vercel Static + Node.js Serverless (`api/*.js`) | Do not add `routes[]`; `redirects` always execute before `rewrites`, and `api/*` functions take precedence over static rewrites. |
| `/luminosity/sw.js` (`Service-Worker-Allowed: /luminosity/`) | Chrome, Firefox, Edge, Safari / iOS 16.4+ Home Screen PWA | Both SW `scope` and manifest `scope` must be `"/luminosity/"` for iOS 16.4+ Web Push. |
| `web-push@^3.6.7` (CommonJS) | Node.js `>=18` on Vercel Serverless | Unchanged; update default deep-link URLs emitted by `api/push/dispatch.js` and `api/push/test.js` from `/tracker` to `/luminosity/tracker`. |
| `node --test` | Node.js `>=18` | Supports `tests/*.test.cjs` glob in npm scripts without external test runners. |

## Sources

- Vercel Documentation (`vercel.com`) — `vercel.json` `cleanUrls`, `trailingSlash`, `redirects` query-string preservation, `rewrites` evaluation order, and `routes` incompatibility (verified via websearch — MEDIUM confidence)
- MDN Web Docs (`developer.mozilla.org`) — `Service-Worker-Allowed` HTTP header, default directory scope, and Web App Manifest `id`, `start_url`, `scope` subdirectory rules (verified via websearch — MEDIUM confidence)
- W3C Service Workers & Web App Manifest Specifications — literal string prefix matching for `/app/` vs `/app` scope boundaries across Blink and WebKit/iOS Safari 16.4+ Web Push (verified via websearch — MEDIUM confidence)
- Repository files inspected directly: `vercel.json`, `manifest.webmanifest`, `package.json`, `.vercelignore`, `sw.js`, `assets/js/push.js`, `.planning/PROJECT.md` (HIGH confidence)

---
*Stack research for: Luminosity v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish*
*Researched: 2026-12-24*
