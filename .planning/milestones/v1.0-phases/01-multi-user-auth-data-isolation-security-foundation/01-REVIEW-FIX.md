---
phase: 01-multi-user-auth-data-isolation-security-foundation
fixed_at: 2026-12-16T16:43:44Z
review_path: /workspaces/Luminosity/.planning/phases/01-multi-user-auth-data-isolation-security-foundation/01-REVIEW.md
iteration: 1
findings_in_scope: 9
fixed: 9
skipped: 0
status: all_fixed
---

# Phase 01: Code Review Fix Report

**Fixed at:** 2026-12-16T16:43:44Z
**Source review:** /workspaces/Luminosity/.planning/phases/01-multi-user-auth-data-isolation-security-foundation/01-REVIEW.md
**Iteration:** 1
**Verification environment:** Isolated git worktree (`gsd-reviewfix/01-38003`, fast-forwarded to `main` on completion)

**Summary:**
- Findings in scope: 9
- Fixed: 9
- Skipped: 0

## Fixed Issues

### CR-01: Cross-tenant Primary Key collision and RLS failure on `public.projects` and `public.invoices`

**Files modified:** `supabase-schema.sql`, `assets/js/db.js`
**Commit:** a85dbb9
**Applied fix:** Migrated `public.projects` and `public.invoices` to composite primary keys `(user_id, id)` in both initial DDL and the idempotent `pg_constraint` migration block; updated `replace_all_projects`, `replace_invoice_kv`, and `upsert_invoice_kv` conflict targets to `on conflict (user_id, id)`; updated all `projects` and `invoices` `.upsert(...)` calls in `assets/js/db.js` to `{ onConflict: 'user_id,id' }`.

### CR-02: `LuminosityAuth.verifyServerSession()` treats HTTP `403` (disabled account) as a valid session

**Files modified:** `assets/js/auth.js`
**Commit:** e75cbb0
**Applied fix:** Updated `verifyServerSession()` to explicitly detect HTTP `403` responses, invoke `await logout()` to revoke/clear session and local cache and redirect to `index.html`, and return `{ valid: false, user: null }`.

### CR-03: Stored XSS via unescaped `settings.logoDataUrl` in `innerHTML`

**Files modified:** `assets/js/invoices.js`
**Commit:** 0af2471
**Applied fix:** Added `isSafeLogoDataUrl()` (allowing only `data:image/(png|jpeg|jpg|webp);base64,...`), `renderLogoImage()` using DOM `document.createElement('img')` + `.src` assignment instead of `innerHTML`, and `mergeSettingsFromJson()` to strip unsafe `logoDataUrl` values on load and remote KV sync in both `renderPreview()` and `populateSettingsForm()`.

### WR-01: `StudioDB` disables `autoRefreshToken` and races with `verifyServerSession()`, causing stale/expired JWTs

**Files modified:** `assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-app.js`, `assets/js/invoices.js`
**Commit:** a3a4039
**Applied fix:** Added deduplicated `refreshSession()` and `isSessionNearExpiry()`, proactive refresh scheduling (`scheduleTokenRefresh()`), and `luminosity:session-updated` notifications in `assets/js/auth.js`; updated `requireSession()` to allow refreshable sessions with `refresh_token` instead of discarding them on skew expiry; added `StudioDB.syncSession()` and near-expiry refresh awaiting in `StudioDB.init()` / `ensureReady()`; coordinated `bootTracker()` and `invoices.js` `init()` to await verification when tokens are near/past expiry.

### WR-02: `PATCH /api/admin/users` drops `user_metadata.studio_user_id` on `displayName` updates and can desync `auth.users` from `studio_profiles`

**Files modified:** `api/admin/users.js`
**Commit:** 0aabd84
**Applied fix:** Added `UUID_RE` validation returning HTTP `400` on invalid `userId` in `handlePatch()` and `handleDelete()`; fetched current `auth.users` metadata and `studio_profiles` row prior to updates to preserve `user_metadata.studio_user_id` and existing metadata keys; verified `studio_profiles` row existence and update representation, rolling back `auth.users` (`ban_duration` / `user_metadata`) if `studio_profiles` fails or matches zero rows.

### WR-03: `admin.html` `bootstrapAdminSession()` strands the user in an empty console view on transient API errors

**Files modified:** `admin.html`
**Commit:** ab7a3cc
**Applied fix:** Deferred `showConsoleView()` until `apiRequest('GET')` succeeds; locked the console (clearing `sessionStorage`) only on HTTP `401`; kept the gate view visible, preserved `SESSION_ADMIN_SECRET_KEY` in `sessionStorage`, pre-filled the secret input, and displayed an explicit gate error banner on transient `5xx` or network failures; prevented `fetchUsersList()` from clearing existing `state.users` on transient refresh errors.

### WR-04: `clearAllProjectsInternal()` empties `localStorage` before recording deleted IDs for Realtime echo suppression

**Files modified:** `assets/js/db.js`
**Commit:** 4655e60
**Applied fix:** Read `existing = readLocalProjectsCache()` and `priorPendingDeletes = readPendingDeletes()` before calling `writeLocalProjectsCache([])`; recorded all deleted project IDs via `recordLocalProjectDelete(id)` for Realtime self-echo suppression; preserved deleted IDs in `LS_DELETED_PROJECTS_KEY` across offline/failed clears so `loadProjects()` flushes `flushedDeleteIds` cleanly upon reconnection.

### WR-05: Shared `localStorage` cache keys risk cross-user contamination across concurrent tabs

**Files modified:** `assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-app.js`, `assets/js/tracker-state.js`, `assets/js/tracker-io.js`, `assets/js/tracker-modals.js`, `assets/js/invoices.js`
**Commit:** f92e444
**Applied fix:** Added `LuminosityAuth.getUserStoragePrefix()` and `getUserStorageKey()` (`luminosity:u:<user_id>:<key>`), scoped `logout()` cache clearing to the logging-out user's namespace plus legacy keys, migrated legacy un-namespaced keys only on same-user match in `ensureUserCacheIsolation()`, and updated all `localStorage` reads/writes across `db.js`, `tracker-app.js`, `tracker-state.js`, `tracker-io.js`, `tracker-modals.js`, and `invoices.js` to use user-namespaced keys.

### WR-06: `saveCurrentInvoiceToHistory()` returns `undefined` when `invoice.id` is empty, misleadingly flashing `"Saved Locally"`

**Files modified:** `assets/js/invoices.js`
**Commit:** 0d02d26
**Applied fix:** Updated `saveCurrentInvoiceToHistory()` to trim `invoice.id` and return `false` when empty; updated `#btnSaveInvoice` click handler to flash `'ID Required'` and focus `#invoiceIdInput` when `!invoice.id`; hardened `invoice:draft` JSON recovery on init to ensure non-empty `items`, `date`, and `id`.

## Verification

- **Syntax checks (`node --check` & `vm.Script`):** Passed across `api/admin/users.js`, `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `assets/js/tracker-app.js`, `assets/js/tracker-state.js`, `assets/js/tracker-io.js`, `assets/js/tracker-modals.js`, and `admin.html` inline script in the isolated worktree (`gsd-reviewfix/01-38003`).
- **Node/VM functional tests:** Passed for all 9 findings in the isolated worktree (`CR-01` composite PKs & `onConflict: 'user_id,id'`, `CR-02` `403` logout & redirect, `CR-03` `logoDataUrl` XSS neutralization & DOM `img` creation, `WR-01` near-expiry `requireSession` + token refresh sync to `StudioDB`, `WR-02` UUID validation, metadata preservation & `auth.users` rollback, `WR-03` `admin.html` bootstrap `502` gate preservation, `WR-04` `clearAllProjects` Realtime echo suppression, `WR-05` concurrent multi-user tab `localStorage` isolation, `WR-06` empty invoice ID `'ID Required'` / `false` return).

---

_Fixed: 2026-12-16T16:43:44Z_
_Fixer: the agent (gsd-code-fixer)_
_Iteration: 1_
