# Pitfalls Research

**Domain:** Subfolder migration (`/luminosity`), folder/naming restructure, root landing page, and Web Push / Service Worker / Vercel routing hardening for a zero-build static multi-page PWA
**Researched:** 2026-12-24
**Confidence:** HIGH (codebase-verified across `vercel.json`, `sw.js`, `manifest.webmanifest`, `assets/js/auth.js`, `assets/js/push.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `supabase-schema.sql`, and `tests/push-*.test.cjs`; Vercel & PWA spec behaviors cross-checked at MEDIUM-HIGH)

## Critical Pitfalls

### Pitfall 1: Orphaned Root Service Worker (`/sw.js`) & Trailing-Slash Scope Mismatch (`/luminosity` vs `/luminosity/`)

**What goes wrong:**
1. Existing users already have `/sw.js` registered at scope `/` with an active `PushManager` subscription bound to that registration. Registering a new Service Worker at `/luminosity/sw.js` with `{ scope: '/luminosity/' }` creates a **second, separate** registration — it does NOT replace or unregister `/sw.js`. While the old `/` registration remains alive, incoming pushes for the old subscription still execute the old SW (which only matches `pathname === '/tracker'` and falls back to `DEFAULT_URL = '/tracker'`).
2. `assets/js/push.js` (`getExistingRegistration()`) falls back to `navigator.serviceWorker.getRegistration()` without arguments when the scoped lookup returns `null` — which silently grabs the legacy `/` registration instead of `/luminosity/`.
3. **Trailing-slash scope trap:** Under RFC 3986 and the Service Worker spec, a SW registered at `/luminosity/sw.js` has a default maximum scope of `/luminosity/`. A page loaded at `/luminosity` (no trailing slash) is **outside** scope `/luminosity/` — only `/luminosity/` and `/luminosity/*` (`/luminosity/tracker`, `/luminosity/invoices`) are controlled.
4. Moving `sw.js` without updating `vercel.json`'s `headers` rule (`/sw.js` → `/luminosity/sw.js`) strips `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed`, causing browsers/CDNs to cache stale SW code or throw `SecurityError` on scope registration.

**Why it happens:**
Developers assume moving `sw.js` and updating `SW_URL` automatically upgrades existing browser registrations, and forget that Service Worker registrations are keyed by **scope URL**, not origin.

**How to avoid:**
- Set `SW_URL = '/luminosity/sw.js'` and `SW_SCOPE = '/luminosity/'` in `push.js` (authenticated pages `/luminosity/tracker` and `/luminosity/invoices` live under `/luminosity/`).
- In `push.js`, update `getExistingRegistration()` to query `getRegistration(SW_SCOPE)` strictly (do not fall back to an unscoped `getRegistration()` that could return `/`).
- Add a one-time legacy cleanup helper in `push.js` during boot/reconcile that checks `navigator.serviceWorker.getRegistrations()` for an old root scope registration (`/` serving `/sw.js`), unsubscribes its stale `PushManager` subscription (if owned by the current user, deleting its endpoint via `DELETE /api/push/subscriptions` or letting `404`/`410` prune it), and unregisters the legacy root SW so no dual-SW state persists.
- Update `vercel.json` `headers` to target `/luminosity/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /luminosity/`.

**Warning signs:**
- DevTools → Application → Service Workers shows *two* active workers (`/` and `/luminosity/`).
- `navigator.serviceWorker.controller` is `null` on `/luminosity/tracker`, or `push.js` reports `reconnect-error` after migration.
- Browser console logs `SecurityError: The path of the provided scope ('...') is not under the max scope allowed ('/luminosity/')`.

**Phase to address:**
Subfolder Migration & Routing / PWA Scope phase (must happen atomically with moving `sw.js` and updating `vercel.json`).

---

### Pitfall 2: Bare Relative Path Collapse Under Clean URLs + Subfolder (`/luminosity` vs `/luminosity/` vs `/admin`)

**What goes wrong:**
Currently, the codebase relies heavily on **bare relative paths** without a leading slash:
- HTML pages: `<script src="assets/js/auth.js">`, `<img src="assets/images/logo-dark.png">`, `<a href="invoices.html">`, `<a href="tracker.html">`
- Auth & Tracker redirects: `window.location.replace('index.html')` in `auth.js` (lines 410, 706, 713, 728) and `tracker-app.js` (line 811), and `'tracker.html?project='` in `index.html` (lines 826–827).
- Root `admin.html` (which stays at `/admin`): `<img src="assets/images/logo-dark.png">` (lines 476, 510) and `<a href="index.html">Back to Studio Portal</a>` (lines 499, 520).

When served via Vercel with `"cleanUrls": true` (no trailing slash enforced):
- Loading `/luminosity` (no trailing slash, rewritten to `/luminosity/index.html`) resolves every bare relative URL against **`/`**, NOT `/luminosity/`! `<script src="assets/js/auth.js">` requests `/assets/js/auth.js` → **404**, and `window.location.replace('tracker.html')` redirects to `/tracker.html` instead of `/luminosity/tracker`.
- On `/admin`, `<a href="index.html">` sends admins to the new **Coming Soon** landing page at `/` instead of the Studio Portal at `/luminosity`, and `assets/images/logo-dark.png` 404s once assets move under `/luminosity/`.

**Why it happens:**
At root (`/`), bare relative paths (`assets/...`, `tracker.html`) happen to match root-relative paths (`/assets/...`, `/tracker.html`). The moment the app moves into a clean-URL subfolder (`/luminosity`), URL resolution breaks wherever a trailing slash is absent or where a root page (`admin.html`) links into the subfolder.

**How to avoid:**
- Convert **every** asset `<script>`, `<link>`, `<img>`, `<a href>`, and JS `window.location` navigation across `luminosity/*` and `admin.html` to **explicit root-relative paths** (e.g., `/luminosity/...`, `/luminosity/tracker`, `/luminosity/invoices`, `/luminosity` or `/luminosity/`).
- In `auth.js`, define a single constant `PORTAL_URL = '/luminosity/'` (or `'/luminosity'`) and use it in every `logout()`, `requireSession()`, and `pageshow` redirect.
- Explicitly audit `admin.html` so its logo, favicon, and "Studio Portal" links point to valid root-relative paths under `/luminosity/...` (or shared root assets if any remain at root).

**Warning signs:**
- Visiting `https://<preview>/luminosity` (without trailing slash) renders an unstyled page or console `404` errors for JS/CSS/logo files.
- Clicking "Back to Studio Portal" in `/admin` lands on the Coming Soon page instead of the login screen.
- Logging out from `/luminosity/tracker` lands on `/` (Coming Soon) instead of `/luminosity`.

**Phase to address:**
Folder Restructure & Subfolder Migration phase (every HTML/JS path rewrite).

---

### Pitfall 3: Four-Way Deep-Link & Icon Path Drift Across Server Push Builders and Service Worker

**What goes wrong:**
Push notification URLs and icon paths are hardcoded independently in **four** separate runtime files that cannot share imports (Vercel CommonJS serverless functions vs browser Service Worker IIFE):
1. `sw.js`: `DEFAULT_URL = '/tracker'`, `DEFAULT_ICON = '/assets/images/icons/icon-192.png'`, `DEFAULT_BADGE = '/assets/images/icons/badge-72.png'`, `sanitizeIconUrl()` regex `/^\/assets\/images\/icons\/[A-Za-z0-9._-]+\.(png|svg|webp)$/i`, and `isTrackerWindowClient()` checking `parsed.pathname === '/tracker' || parsed.pathname === '/tracker.html'`.
2. `api/_lib/push.js`: `sanitizeRelativeUrl()` default `'/tracker'`, and `buildNotificationPayload()` hardcoded `icon` and `badge` paths.
3. `api/_lib/push-dispatch.js`: `buildAlertPayload()` (lines 221–222) constructing `` `/tracker?project=${encodeURIComponent(projectId)}` `` and `'/tracker'`.
4. `api/push/test.js`: line 73 hardcoding `url: '/tracker'`.

If even one of these four files is missed:
- Moving icons to `/luminosity/...` without updating `sanitizeIconUrl()` in `sw.js` causes `sw.js` to **silently reject** the valid new icon URL and fall back to a dead `DEFAULT_ICON`!
- Missing `isTrackerWindowClient()` in `sw.js` means clicking a notification never matches an open `/luminosity/tracker` tab and always opens a duplicate browser tab.
- Missing `api/_lib/push-dispatch.js` or `api/push/test.js` sends users to legacy `/tracker` (triggering an extra redirect hop on every tap).

**Why it happens:**
Because `sw.js` and `api/_lib/*` are separate environments with no shared build step, developers update the obvious file (`sw.js` or `manifest.webmanifest`) and overlook the regex allowlist or server payload builders.

**How to avoid:**
- Update all four files (`sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`) plus `manifest.webmanifest` in a single atomic commit/task.
- Update `isTrackerWindowClient()` in `sw.js` to match `/luminosity/tracker` and `/luminosity/tracker.html`.
- Update `sanitizeIconUrl()` regex in `sw.js` to match the exact new icons directory path (e.g., `/luminosity/assets/icons/...` or whatever final path is chosen).
- Run `npm run test:push` after updating assertions to verify all 4 layers emit identical paths.

**Warning signs:**
- Push notifications show a blank/generic browser bell icon instead of the Luminosity monogram.
- Clicking a push notification while Tracker is already open spawns a second Tracker tab.
- Test notifications open `/tracker` and bounce through a redirect before reaching `/luminosity/tracker`.

**Phase to address:**
Subfolder Migration & Push/SW Update phase.

---

### Pitfall 4: Vercel Routing Pipeline Collisions (`cleanUrls`, Redirects, Rewrites, Query Params, and Root `api/`)

**What goes wrong:**
1. **Stale rewrites + redirects conflict:** Leaving old `{"source": "/tracker", "destination": "/tracker.html"}` in `rewrites` alongside new redirects, or writing overly broad rewrites like `/:path*`, causes redirect loops or shadows `/api/*`, `/admin`, and `/special/*`.
2. **Legacy `/tracker.html` / `/invoices.html` bookmarks & lock-screen notifications:** Users with old bookmarks or unclicked push notifications (`/tracker?project=prj_123`) will hit `/tracker` or `/tracker.html`. If only `/tracker` is redirected and `/tracker.html` isn't, or if a redirect accidentally appends a static query string, `?project=prj_123` is lost.
3. **Manifest & SW headers orphaned:** `vercel.json` currently sets `Content-Type: application/manifest+json; charset=utf-8` on `/manifest.webmanifest` and `Cache-Control: no-cache, no-store, must-revalidate` + `Service-Worker-Allowed` on `/sw.js`. Moving those files under `/luminosity/` without updating `headers[].source` silently drops both headers.
4. **Accidental `api/` relocation:** Vercel only deploys Serverless Functions from the repository root `api/` directory. Moving `api/` into `luminosity/api/` breaks every `/api/*` endpoint and the `0 8 * * *` Vercel Cron job (`/api/push/dispatch`).

**Why it happens:**
Vercel evaluates `cleanUrls` / static files, `redirects`, `rewrites`, and `headers` in a strict pipeline; missing a single source path in `headers` or `redirects` doesn't fail the build — it fails silently at runtime.

**How to avoid:**
- Keep `api/` strictly at repository root; keep `crons` pointing to `/api/push/dispatch`.
- In `vercel.json` `redirects`: map `/tracker` → `/luminosity/tracker`, `/tracker.html` → `/luminosity/tracker`, `/invoices` → `/luminosity/invoices`, `/invoices.html` → `/luminosity/invoices` (with no query string in `destination` so Vercel automatically preserves `?project=<id>`).
- In `vercel.json` `rewrites`: remove `/tracker` and `/invoices`; add `/luminosity` → `/luminosity/index.html`, `/luminosity/` → `/luminosity/index.html`, `/luminosity/tracker` → `/luminosity/tracker.html`, `/luminosity/invoices` → `/luminosity/invoices.html`; preserve `/` → `/index.html`, `/admin` → `/admin.html`, and `/special/*`.
- Update `headers` sources to `/luminosity/sw.js` and `/luminosity/manifest.webmanifest`.

**Warning signs:**
- `curl -I https://<deploy>/tracker?project=prj_1` does not return `301`/`308` with `Location: /luminosity/tracker?project=prj_1`.
- `curl -I https://<deploy>/luminosity/sw.js` lacks `Cache-Control: no-cache, no-store, must-revalidate`.
- `curl -I https://<deploy>/luminosity/manifest.webmanifest` returns `text/plain` or `application/octet-stream` instead of `application/manifest+json`.

**Phase to address:**
Subfolder Migration & Vercel Routing phase.

---

### Pitfall 5: PWA Manifest Identity & Scope Breakage on Existing Installed Home Screen Apps (Especially iOS)

**What goes wrong:**
`manifest.webmanifest` currently declares `"id": "/tracker"`, `"start_url": "/tracker"`, `"scope": "/"`.
- Moving the manifest to `/luminosity/manifest.webmanifest` with `"id": "/luminosity/tracker"`, `"start_url": "/luminosity/tracker"`, `"scope": "/luminosity/"` means:
  - Existing **Android/Chrome** installs remain tied to old `id: "/tracker"` (a fresh install from `/luminosity` creates a separate icon unless users remove the old one), and launching the old icon hits `/tracker` — which **breaks with 404** unless the `/tracker` → `/luminosity/tracker` redirect is live.
  - Existing **iOS Home Screen PWAs** freeze `start_url` and `scope` at install time. When launched, they open `/tracker`; the server redirect to `/luminosity/tracker` keeps them in standalone mode (same origin), **provided** the redirect preserves query params and doesn't bounce to an out-of-scope URL.
  - **Out-of-scope banner trap:** If `"scope"` is `"/luminosity/"` (with trailing slash) and an internal logout or portal link navigates to `"/luminosity"` (without trailing slash), iOS/Android standalone mode treats `"/luminosity"` as **outside** `"/luminosity/"` and displays an in-app browser URL bar!

**Why it happens:**
Manifest `scope` is a strict prefix match (`url.startsWith(scope)`). `"/luminosity".startsWith("/luminosity/")` is `false`.

**How to avoid:**
- Set `"id": "/luminosity/tracker"`, `"start_url": "/luminosity/tracker"`, `"scope": "/luminosity/"`, and update all `icons[].src` to the new `/luminosity/...` paths.
- Use `"/luminosity/"` (with trailing slash) for internal redirects from Tracker/Invoices back to the Portal (`auth.js` `PORTAL_URL`), OR redirect `/luminosity` → `/luminosity/` cleanly so installed PWAs stay strictly inside `"scope": "/luminosity/"`.
- Keep the `/tracker` → `/luminosity/tracker` redirect in `vercel.json` permanently so existing Home Screen icons continue working without reinstalling.

**Warning signs:**
- Launching the installed PWA and logging out causes Safari/Chrome's URL bar ("Done" / address bar) to slide in over the Portal login screen.
- Existing Home Screen shortcut opens a 404 page instead of redirecting to `/luminosity/tracker`.

**Phase to address:**
Subfolder Migration & PWA Scope phase.

---

### Pitfall 6: Subtle Regression Traps in the 3 v0.1.1 Push/KV Tech-Debt Fixes

**What goes wrong:**
Each of the 3 known v0.1.1 tech-debt fixes has a specific edge case that can introduce a worse bug if implemented naively:

1. **`replace_invoice_kv` (`supabase-schema.sql`):**
   - *Trap:* Updating `delete from public.studio_kv where user_id = v_uid;` to `delete from public.studio_kv where user_id = v_uid and key not in ('push:prefs', 'reminders:prefs');` protects preferences when restoring an invoice backup, **but** (a) `supabase-schema.sql` must be re-executed in the Supabase SQL Editor for live databases to get the fix, and (b) if a caller passes `push:prefs` or `reminders:prefs` inside `p_kv_rows` from an old backup JSON, the subsequent `insert ... on conflict do update` will still overwrite them.
   - *Prevention:* Add `and key not in ('push:prefs', 'reminders:prefs')` to the `DELETE` in `replace_invoice_kv` AND filter/exclude non-invoice preference keys in `StudioDB.replaceInvoiceKV` (or only allow explicit restore if intended), plus add a regression test inspecting `supabase-schema.sql` for the exclusion clause.

2. **Passive `401` refresh-token expiry (`assets/js/auth.js`):**
   - *Trap:* `logout()` currently unconditionally calls `clearPendingProject()` (line 380) and redirects to `'index.html'` without `?project=`. If you stop clearing `luminosity:pending_project_id` inside `logout()` globally, you create a **shared-device leak**: User A clicks explicit Log Out (or gets `403` disabled) and User B inherits User A's pending project ID!
   - *Prevention:* Add an explicit option `preservePendingProject: true` passed **only** on passive `401` expiry (`verifyServerSession` / `refreshSession` `401` paths), never on explicit `logout({ unsubscribePush: true })` or `403` disabled account. When `preservePendingProject` is true, call `capturePendingProjectFromUrl()` before clearing session, skip `clearPendingProject()`, and redirect to `pendingId ? (PORTAL_URL + '?project=' + encodeURIComponent(pendingId)) : PORTAL_URL`.

3. **Warm-tab `sw.js` `notificationclick` avoiding unnecessary reload:**
   - *Trap:* Removing `trackerClient.navigate(targetUrl)` unconditionally breaks the fallback case where `trackerClient.focus()` succeeded (`focused === true`) but `trackerClient.postMessage()` threw (`messaged === false`), or when `targetUrl` has a project ID and `postMessage` couldn't be delivered. Also, `tests/push-sw.test.cjs` lines 322 and 430 currently assert `assert.deepEqual(navigatedUrls, ['/tracker?project=prj_1'])` and will fail until updated.
   - *Prevention:* Only skip `trackerClient.navigate(targetUrl)` when `messaged === true` (meaning the live Tracker tab received `luminosity:notification-click` and will open the project modal in-place without reloading). Keep `navigate(targetUrl)` only as a fallback when `focused && !messaged && hasDifferentQuery(...)`, and update `tests/push-sw.test.cjs` to assert `navigatedUrls` is `[]` on warm `postMessage` delivery.

**Why it happens:**
Tech-debt fixes look like 2-line patches, so security boundaries (shared-device isolation) and fallback branches (`!messaged`) get overlooked.

**How to avoid:**
Write targeted unit tests in `tests/push-deeplink.test.cjs`, `tests/push-sw.test.cjs`, `tests/push-client.test.cjs`, and `tests/push-pipeline.test.cjs` covering both the fixed happy path AND the shared-device / fallback negative cases.

**Warning signs:**
- Shared-device test fails because `luminosity:pending_project_id` survives explicit logout or `403`.
- Clicking a push notification while Tracker is open causes a visible white flash / full page reload.
- Restoring an invoice backup resets the user's push toggle preferences back to defaults.

**Phase to address:**
Tech-Debt & Hardening phase (or paired with the SW/Auth migration phase before final verification).

---

### Pitfall 7: 102 Node VM Tests (`tests/push-*.test.cjs`) Hardcoded to Root File Paths and Legacy URLs

**What goes wrong:**
All 9 test files in `tests/` read browser scripts and HTML files directly from disk via `fs.readFileSync(path.join(ROOT, 'assets/js/...'))`, `tracker.html`, `index.html`, `sw.js`, `manifest.webmanifest`, and `assets/images/icons/*.png` — and assert exact strings like `'/tracker'`, `'index.html?project='`, `'/assets/images/icons/'`, and `tracker.html?project=`.
Renaming folders or moving files to `luminosity/` immediately breaks `npm run test:push` with `ENOENT` errors before any logic is even tested.

**Why it happens:**
Zero-build vanilla JS tests rely on raw filesystem reads + `node:vm` execution rather than a bundler's module resolver.

**How to avoid:**
- Update test file paths and URL assertions **in the same phase** as the folder/subfolder restructure (never defer test fixes to a final phase).
- Extract a tiny shared `tests/_paths.cjs` module exporting the canonical paths (`LUMINOSITY_DIR`, `SW_PATH`, `MANIFEST_PATH`, `AUTH_JS_PATH`, `PUSH_JS_PATH`, `TRACKER_HTML_PATH`, `PORTAL_HTML_PATH`, `ICONS_DIR`, etc.) so any subsequent rename is a one-line change.
- Run `npm run test:push` as a mandatory gate at the end of every phase.

**Warning signs:**
- `npm run test:push` fails with `ENOENT: no such file or directory, open '.../tracker.html'` or `.../assets/js/auth.js`.
- Tests pass only because they are still reading leftover duplicate files at root instead of the moved files under `luminosity/`.

**Phase to address:**
Folder Restructure & Subfolder Migration phase (lockstep with file moves).

---

### Pitfall 8: Accidental Storage Key Renaming During File/Folder Restructure

**What goes wrong:**
While cleaning up folder and file names (e.g., reorganizing `assets/js/` into domain folders), developers are tempted to "clean up" `localStorage`, `sessionStorage`, or `studio_kv` key names (`luminosity:auth_session`, `luminosity:u:<uid>:*`, `luminosity:push_owner_user_id`, `luminosity:pending_project_id`, `invoiceApp:*`, `push:prefs`, `reminders:prefs`).
Renaming any of these keys silently logs out active tabs, orphans unsynced offline edits in `localStorage`, breaks shared-device push isolation (`PUSH_OWNER_USER_KEY`), or disconnects users from their Supabase `studio_kv` settings/history.

**Why it happens:**
File naming cleanup creates momentum to "tidy everything," conflating static file paths (safe to move) with persistent client/database state keys (breaking schema changes).

**How to avoid:**
- Enforce an explicit rule: **zero changes to `localStorage`, `sessionStorage`, `studio_kv`, or PostgreSQL column/key names** during the v0.1.2 restructure.
- Keep `invoiceApp:*` and `luminosity:*` storage keys untouched; only change URLs, file paths, and folder structure.

**Warning signs:**
- Existing logged-in browser tab loses offline projects or invoice drafts after deploying the restructure.
- `push.js` treats an already-subscribed user as a stale owner and unsubscribes their device on first load.

**Phase to address:**
Folder Restructure phase.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keeping duplicate copies of `sw.js`, `assets/`, or `tracker.html` at both root and `/luminosity/` | Avoids breaking old paths temporarily | Tests silently read stale root files; bug fixes diverge between copies; security headers drift | **Never** — use Vercel `redirects` for `/tracker` & `/invoices` instead of duplicate files |
| Using bare relative paths (`../js/auth.js`, `tracker.html`) inside `/luminosity/` | Works on local `file://` or simple directory URLs | Breaks on clean URLs without trailing slash (`/luminosity`), breaks cross-directory links from `/admin` | **Never** — always use root-relative `/luminosity/...` paths |
| Leaving `tests/push-*.test.cjs` broken until the last phase | Faster initial file moving | Hides regressions in SW sanitization, auth deep-links, and push payloads during migration | **Never** — update tests in lockstep with moves |
| Using `"permanent": true` (`308`) on new redirects before preview verification | Saves one config edit later | Browsers aggressively cache `308` redirects; a typo in a redirect target is painful to unstick on test devices | Only after verifying redirects on a Vercel Preview deployment (or test carefully with `curl -I`) |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| **Vercel Static + Clean URLs** | Assuming `/luminosity` automatically resolves relative `assets/...` inside `/luminosity/index.html` | Use root-relative `/luminosity/...` paths everywhere; explicitly rewrite `/luminosity` and `/luminosity/` to `/luminosity/index.html` |
| **Vercel Serverless Functions** | Moving `api/` into `luminosity/api/` to match the frontend folder | Keep `api/` at repository root; Vercel only builds serverless functions from root `/api` |
| **Vercel Cron (`/api/push/dispatch`)** | Updating frontend routes to `/luminosity/tracker` while `api/_lib/push-dispatch.js` still emits `/tracker?project=...` | Update `buildAlertPayload()` in `api/_lib/push-dispatch.js` and `api/push/test.js` to emit `/luminosity/tracker?project=...` |
| **Vercel Global CSP (`/(.*)`)** | Building the root Coming Soon `index.html` with external CDN images/scripts/fonts not in `vercel.json` CSP | Use only self-hosted assets + already-permitted `https://fonts.googleapis.com` / `https://fonts.gstatic.com`, with zero inline `on*=` handlers |
| **Supabase Manual SQL (`supabase-schema.sql`)** | Updating `replace_invoice_kv` in `supabase-schema.sql` and assuming production Supabase auto-migrates | Document clearly in `README.md` / release notes that `supabase-schema.sql` must be re-run in the Supabase SQL Editor (the script is idempotent) |
| **`.vercelignore` + `package.json`** | Accidentally ignoring `package.json` or leaving deleted `builds` while deploying `tests/` | Remove `builds` from `.vercelignore`, keep `package.json` deployed (required for `web-push` in `api/`), and optionally add `tests` to `.vercelignore` |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Double redirect hops on every push notification tap (`/tracker?project=X` → `/luminosity/tracker?project=X`) | Noticeable cold-start delay on mobile/iOS PWA launch | Emit `/luminosity/tracker?project=X` directly from `api/_lib/push-dispatch.js`, `api/push/test.js`, and `sw.js` | Immediately on every push notification click |
| Unnecessary full-page reload on warm-tab `notificationclick` (`trackerClient.navigate(targetUrl)` after `postMessage`) | White flash, re-fetching Supabase projects/clients, resetting scroll/filter state | Skip `navigate()` when `postMessage` succeeds; let `tracker-app.js` open the project modal in-place | Immediately on every push tap when Tracker is already open |
| Uncached or overly-cached Service Worker (`Cache-Control` missing on `/luminosity/sw.js`) | Browsers delay SW updates up to 24h, leaving users stuck on old `/tracker` notification handlers | Set `Cache-Control: no-cache, no-store, must-revalidate` specifically on `/luminosity/sw.js` in `vercel.json` | Immediately after any SW deployment |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| **Preserving `luminosity:pending_project_id` on explicit logout or `403` disabled account** (while fixing passive `401`) | Shared-device cross-user metadata leak: User B sees/attempts to open User A's project ID after logging in | Only preserve `pending_project_id` on passive `401` expiry (`preservePendingProject: true`); always clear on explicit Log Out and `403` |
| **Relaxing `sw.js` `sanitizeRelativeUrl` or `sanitizeIconUrl`** during subfolder migration | Open-redirect or external tracking pixel injection via crafted push payloads | Keep strict single-leading-slash same-origin check in `sanitizeRelativeUrl` (defaulting to `/luminosity/tracker`) and strict anchored regex on the new icons directory in `sanitizeIconUrl` |
| **Loading `auth.js` or `manifest.webmanifest` on the public root Coming Soon page (`/`)** | Leaks studio session cleanup side effects (`clearSession()`) when a logged-in user opens `luminavfilms.com/` in another tab, or exposes studio PWA install prompts on the public marketing page | Keep root `index.html` 100% standalone with zero Luminosity JS/manifest includes; link only to `/luminosity` |
| **Exposing `/admin` link on the public Coming Soon page** | Unnecessary discoverability of the admin provisioning console | Link ONLY to `/luminosity` (discreet Studio Portal link) on the Coming Soon page; keep `/admin` unlisted |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Redirecting `/luminosity` without trailing slash causing standalone PWA browser chrome to appear | Installed PWA users see an awkward Safari/Chrome URL bar when logging out to the Portal | Use `/luminosity/` consistently inside `scope: "/luminosity/"` and in `auth.js` `PORTAL_URL` |
| Broken logo/favicon on `/admin` or Coming Soon page after moving `assets/` | Broken image icon on admin console or public landing page | Audit `admin.html` and root `index.html` asset paths explicitly in browser DevTools (zero 404s in Network tab) |
| Legacy bookmarks to `/tracker` or `/invoices` returning 404 | Studio users with pinned browser tabs or Home Screen icons think the app is down | Keep `/tracker`, `/tracker.html`, `/invoices`, `/invoices.html` redirects in `vercel.json` forwarding cleanly to `/luminosity/tracker` and `/luminosity/invoices` with query strings intact |
| Coming Soon page visually clashing with Luminosity | Jarring brand transition when clicking "Studio Portal" | Reuse Luminosity's obsidian (`#12100e`) + warm gold palette and Google Fonts (`Plus Jakarta Sans` / `Outfit` / `Inter`) |

## "Looks Done But Isn't" Checklist

- [ ] **Clean URL without trailing slash:** Visiting `/luminosity` (no trailing slash) loads all CSS, JS, logo, and logs in cleanly to `/luminosity/tracker` with zero 404s.
- [ ] **Legacy redirects preserve query params:** `/tracker?project=prj_test1` redirects to `/luminosity/tracker?project=prj_test1` (and `/tracker.html`, `/invoices`, `/invoices.html` all redirect cleanly).
- [ ] **Root `/admin` still works end-to-end:** `/admin` loads its logo/favicon with zero 404s, authenticates against `/api/admin/users`, and its "Studio Portal" link navigates to `/luminosity` (not `/`).
- [ ] **Root `/` Coming Soon page is isolated:** `/` renders cleanly under global CSP with zero console errors, zero references to `auth.js`/`manifest.webmanifest`, and a discreet link to `/luminosity`.
- [ ] **Service Worker scope & headers verified:** `/luminosity/sw.js` returns `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /luminosity/`, controls `/luminosity/tracker` and `/luminosity/invoices`, and cleans up any legacy root `/sw.js` registration.
- [ ] **Manifest verified:** `/luminosity/manifest.webmanifest` returns `Content-Type: application/manifest+json; charset=utf-8`, every `icons[].src` returns `200 OK`, and `start_url`/`scope`/`id` are under `/luminosity/`.
- [ ] **All 4 push payload layers updated:** `sw.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, and `api/push/test.js` all emit `/luminosity/tracker` and the new icon paths.
- [ ] **All 3 v0.1.1 tech-debt items verified by tests:** `replace_invoice_kv` preserves `push:prefs` & `reminders:prefs`; passive `401` preserves `luminosity:pending_project_id` while explicit logout/`403` clears it; warm-tab `notificationclick` skips `navigate()` when `postMessage` succeeds.
- [ ] **Zero stale root files & `builds/` gone:** No leftover root `tracker.html`, `invoices.html`, `sw.js`, `manifest.webmanifest`, or `builds/` directory; `npm run test:push` passes 100% reading exclusively from the new paths.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Orphaned root `/sw.js` still intercepting pushes for existing users | LOW | Add/verify `getRegistrations()` cleanup in `push.js` to unregister root `/` SW on next authenticated page load; `404`/`410` auto-prune cleans dead endpoints server-side |
| Broken `308` permanent redirect cached by browsers | MEDIUM | Avoid `permanent: true` until verified on Preview; if already cached, clear browser site data or serve a temporary client-side redirect on the misrouted path |
| `npm run test:push` broken after folder restructure | LOW | Centralize paths in `tests/_paths.cjs`, update `readFileSync` targets and expected `/luminosity/...` URLs, re-run full suite |
| `replace_invoice_kv` still wiping `push:prefs` in production | LOW | Re-run updated idempotent `supabase-schema.sql` in Supabase SQL Editor — `create or replace function` updates the RPC in-place with zero downtime |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Pitfall 1: Orphaned root SW & trailing-slash scope mismatch | Subfolder Migration & PWA/SW Update | DevTools Application tab shows single `/luminosity/` SW; `curl -I /luminosity/sw.js` shows `no-cache` + `Service-Worker-Allowed`; `tests/push-client.test.cjs` & `tests/push-sw.test.cjs` pass |
| Pitfall 2: Bare relative path collapse (`/luminosity`, `/admin`) | Folder Restructure & Subfolder Migration | Load `/luminosity`, `/luminosity/`, `/luminosity/tracker`, `/luminosity/invoices`, `/admin` — zero 404s; logout lands on `/luminosity/` |
| Pitfall 3: 4-way push URL & icon path drift | Subfolder Migration & Push/SW Update | `grep` confirms zero stale `/tracker` or `/assets/images/icons/` defaults in `sw.js` and `api/`; `npm run test:push` passes |
| Pitfall 4: Vercel routing & header pipeline collisions | Subfolder Migration & Vercel Routing | Verify `vercel.json` redirects, rewrites, headers, and root `api/` + cron via `curl -I` / preview deployment and `tests/push-pipeline.test.cjs` |
| Pitfall 5: PWA manifest `id`/`start_url`/`scope` breakage | Subfolder Migration & PWA/SW Update | `tests/push-sw.test.cjs` manifest + icon checks pass; `/tracker` redirects cleanly to `/luminosity/tracker` |
| Pitfall 6: 3 v0.1.1 tech-debt regression traps | Tech-Debt & Hardening | Dedicated unit tests in `tests/push-deeplink.test.cjs`, `tests/push-sw.test.cjs`, `tests/push-client.test.cjs`, and `tests/push-pipeline.test.cjs` |
| Pitfall 7: 102 Node VM tests coupled to old paths | Folder Restructure & Subfolder Migration | `npm run test:push` green (100%+ pass rate) immediately after file moves |
| Pitfall 8: Storage key renaming breaking existing sessions/data | Folder Restructure | Diff confirms zero changes to `luminosity:*` / `invoiceApp:*` / `push:prefs` / `reminders:prefs` keys |
| Root Coming Soon CSP / auth leakage & `builds/`/`README.md` cleanup | Landing Page & Cleanup/Docs | `/` loads with zero CSP/console errors and no Luminosity JS/manifest; `builds/` deleted; `README.md` matches actual tree & routes |

## Sources

- Direct codebase audit: `vercel.json`, `sw.js`, `manifest.webmanifest`, `assets/js/auth.js`, `assets/js/push.js`, `api/_lib/push.js`, `api/_lib/push-dispatch.js`, `api/push/test.js`, `supabase-schema.sql`, `admin.html`, `index.html`, `tracker.html`, `invoices.html`, and `tests/push-*.test.cjs` (HIGH confidence)
- Vercel configuration documentation on `cleanUrls`, `trailingSlash`, `redirects`, `rewrites`, and `headers` evaluation order (MEDIUM-HIGH confidence, verified via web search)
- W3C Web App Manifest (`id`, `scope`, `start_url`) & Service Worker scope / `Service-Worker-Allowed` migration specifications (MEDIUM-HIGH confidence, verified via web search)

---
*Pitfalls research for: Luminosity v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish*
*Researched: 2026-12-24*
