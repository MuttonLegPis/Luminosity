---
phase: 01-multi-user-auth-data-isolation-security-foundation
reviewed: 2026-12-16T16:45:14Z
depth: standard
files_reviewed: 18
files_reviewed_list:
  - admin.html
  - api/admin/users.js
  - api/auth/login.js
  - api/auth/logout.js
  - api/auth/session.js
  - api/config.js
  - assets/js/auth.js
  - assets/js/db.js
  - assets/js/invoices.js
  - assets/js/tracker-app.js
  - assets/js/tracker-io.js
  - assets/js/tracker-modals.js
  - assets/js/tracker-state.js
  - index.html
  - invoices.html
  - supabase-schema.sql
  - tracker.html
  - vercel.json
findings:
  critical: 0
  warning: 0
  info: 3
  total: 3
  necessity: 0
status: clean
---

# Phase 01: Code Review Report

**Reviewed:** 2026-12-16T16:45:14Z
**Depth:** standard
**Files Reviewed:** 18
**Status:** clean

## Summary

Re-verified all fixes from commits `a85dbb9` through `0d02d26` (summarized in `01-REVIEW-FIX.md`) against the current repository sources (`supabase-schema.sql`, `assets/js/db.js`, `assets/js/auth.js`, `assets/js/invoices.js`, `assets/js/tracker-app.js`, `assets/js/tracker-state.js`, `assets/js/tracker-io.js`, `assets/js/tracker-modals.js`, `api/admin/users.js`, and `admin.html`). All 3 Critical and 6 Warning findings (`CR-01`..`CR-03`, `WR-01`..`WR-06`) are resolved with syntax checks (`node -c`) passing across all modified JS files and no remaining Critical or Warning issues. Three non-blocking `Info` items (`IN-01`..`IN-03`) remain for future cleanup.

## Resolved Findings (Verified)

- **CR-01 (`a85dbb9`):** Verified `supabase-schema.sql` defines and idempotently migrates `public.projects` and `public.invoices` to composite `primary key (user_id, id)` with `on conflict (user_id, id)` in all RPCs, and all `projects`/`invoices` `.upsert()` calls in `assets/js/db.js` use `{ onConflict: 'user_id,id' }`.
- **CR-02 (`e75cbb0`):** Verified `LuminosityAuth.verifyServerSession()` (`assets/js/auth.js:583-586`) handles HTTP `403` by calling `await logout()` and returning `{ valid: false, user: null }`.
- **CR-03 (`0af2471`):** Verified `assets/js/invoices.js` validates `settings.logoDataUrl` with `isSafeLogoDataUrl()`, strips unsafe URLs in `mergeSettingsFromJson()`, and renders logos via `renderLogoImage()` using DOM APIs (`createElement('img')` + `.src`).
- **WR-01 (`a3a4039`):** Verified `assets/js/auth.js` deduplicates `refreshSession()`/`verifyServerSession()`, schedules proactive refresh, and dispatches session updates to `StudioDB.syncSession()` (`assets/js/db.js:290-334`), while `StudioDB.init()`/`ensureReady()`, `bootTracker()`, and `invoices.js` `init()` await verification/refresh when tokens are near or past expiry.
- **WR-02 (`0aabd84`):** Verified `api/admin/users.js` enforces `UUID_RE` on `PATCH`/`DELETE`, preserves `user_metadata.studio_user_id` on `displayName` updates, checks `studio_profiles` existence, and rolls back `auth.users` (`ban_duration` / `user_metadata`) if `studio_profiles` fails.
- **WR-03 (`ab7a3cc`):** Verified `admin.html` `bootstrapAdminSession()` keeps `adminGateView` visible until `GET /api/admin/users` succeeds, clears `sessionStorage` only on `401`, and preserves `state.users` on transient `fetchUsersList()` errors.
- **WR-04 (`4655e60`):** Verified `clearAllProjectsInternal()` (`assets/js/db.js:750-799`) captures `existing` and `priorPendingDeletes` before clearing `localStorage` and records all deleted IDs for Realtime echo suppression and offline tombstone flushing.
- **WR-05 (`f92e444`):** Verified `LuminosityAuth.getUserStoragePrefix()` / `getUserStorageKey()` namespace all user-scoped `localStorage` keys (`luminosity:u:<user_id>:...`) across `auth.js`, `db.js`, `tracker-app.js`, `tracker-state.js`, `tracker-io.js`, `tracker-modals.js`, and `invoices.js`, with `logout()` scoped strictly to the logging-out user's namespace.
- **WR-06 (`0d02d26`):** Verified `saveCurrentInvoiceToHistory()` (`assets/js/invoices.js:713-716`) returns `false` when `invoice.id` is empty, `#btnSaveInvoice` flashes `'ID Required'` and focuses `#invoiceIdInput`, and `invoice:draft` recovery guarantees non-empty `items`, `date`, and `id`.

## Narrative Findings (AI reviewer)

## Info

### IN-01: `readJsonBody()` continues buffering stream chunks after exceeding the 64 KB limit

**File:** `api/auth/login.js:21-40` (and `api/auth/session.js:18-37`, `api/admin/users.js:47-66`)
**Issue:** When `raw.length > 65536`, `resolve(null)` is called without removing the `data` listener or destroying/pausing the stream, so chunks continue accumulating in `raw`. Also, `typeof req.body === 'object'` treats a `Buffer` body as a parsed object rather than JSON bytes.
**Fix:** Track a `settled` flag, stop listening / destroy the stream once the byte limit is exceeded, and check `!Buffer.isBuffer(req.body)` before returning `req.body`.

### IN-02: Duplicated serverless request/profile helpers across `api/` handlers

**File:** `api/auth/login.js`, `api/auth/logout.js`, `api/auth/session.js`, `api/admin/users.js`
**Issue:** `readJsonBody` is duplicated across three files, `getBearerToken` across two files, `STUDIO_ID_RE` and `INTERNAL_EMAIL_DOMAIN` across two files, and `studio_profiles` lookup logic across `login.js` and `session.js`.
**Fix:** Extract shared helpers into an internal non-routed module (e.g., `api/_lib/auth-utils.js`) so validation, size limits, and profile checks stay consistent.

### IN-03: Incomplete `pageshow` bfcache reset in `index.html` and missing `anon` target in `revoke all on schema public`

**File:** `index.html:650-655`, `supabase-schema.sql:172`
**Issue:**
1. `index.html:650-655` resets `isNavigating`, `setVerifyingState(false)`, and `authenticating` on `pageshow`, but leaves `loginCard` (`opacity: 0; filter: blur(14px)`), `shutterStage`, `bloomFlash`, and `particleSpeedMultiplier` in their post-login transition state if restored via browser back-forward cache.
2. `supabase-schema.sql:172` executes `revoke all on schema public from public;` without explicitly listing `anon` (unlike lines 175-186 which revoke from `anon, public`). Table/function revokes still block `anon`, but revoking schema usage from `anon, public` keeps the privilege posture consistent.
**Fix:** Reset the shutter/card DOM styles in `index.html`'s `pageshow` handler, and change line 172 of `supabase-schema.sql` to `revoke all on schema public from anon, public;`.

---

_Reviewed: 2026-12-16T16:45:14Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
