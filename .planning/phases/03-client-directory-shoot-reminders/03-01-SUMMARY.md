---
phase: 03-client-directory-shoot-reminders
plan: 01
subsystem: database
tags: [supabase, postgres, rls, realtime, clients, invoices, localStorage]

requires:
  - phase: 01-server-verified-auth-multi-tenant-rls
    provides: "Authenticated Supabase JWT sessions, user_id RLS pattern, and user-namespaced localStorage cache isolation"
  - phase: 02-sync-reliability-security-hardening
    provides: "Transactional RPCs, delete tombstone pattern, per-tab echo suppression, and delegated event handling"
provides:
  - "Multi-tenant public.clients table with (user_id, id) composite PK, auth.uid() = user_id RLS, Realtime, and clear_all_clients / replace_all_clients RPCs"
  - "Nullable client_id columns and indexes on public.projects and public.invoices with updated replace_all_projects / replace_invoice_kv / upsert_invoice_kv RPCs"
  - "StudioDB Clients repository (loadClients, saveClient, saveClients, deleteClient, clearAllClients, replaceAllClients, mapDbToClient) with delete tombstones and studio:remote-client-change Realtime sync"
  - "LuminosityAuth client cache cleanup coverage in USER_SCOPED_LOCAL_KEYS"
  - "Invoice Studio #invoiceClientSelect + #invoiceClientHint Bill-To picker, incoming_project clientId handoff, remote client refresh, and v7 JSON backup clients export/import"
affects: [03-02, 03-03, tracker, invoices]

actuals:
  tokens: 13997
  tasks: 2
  commits: 2
  plan_head_before: e52c966c47409b5dca144fe6ba7e1f60a92c2905
  plan_head_after: dc030ea4b383d59955f9d866d34acd7df9d84815

tech-stack:
  added: []
  patterns:
    - "Composite (user_id, id) multi-tenant client table with authenticated-only RLS and Realtime echo suppression"
    - "Offline-first tombstone reconciliation (luminosity_deleted_clients) flushed prior to cloud fetch"
    - "XSS-safe select option and hint rendering via textContent"

key-files:
  created: []
  modified:
    - supabase-schema.sql
    - assets/js/db.js
    - assets/js/auth.js
    - invoices.html
    - assets/css/invoices.css
    - assets/js/invoices.js

key-decisions:
  - "Store client_id as default '' text on public.projects and public.invoices with user-scoped composite indexes (user_id, client_id) so unlinked records coalesce cleanly across RPCs"
  - "Keep Invoice Studio manual Bill-To inputs intact when resetting #invoiceClientSelect to empty option, while clearing stale fields when switching between saved clients"
  - "Bump Studio JSON backup payload to version 7 with backward-compatible optional clients array restore via StudioDB.replaceAllClients()"

patterns-established:
  - "Clients Repository Pattern: loadClients/saveClient/saveClients/deleteClient/clearAllClients/replaceAllClients mirror Projects repository tombstones, dirty flags, and per-tab echo Maps"
  - "Safe Client Picker Pattern: populate #invoiceClientSelect and #invoiceClientHint exclusively via textContent and preserve unsaved manual Bill-To edits during studio:remote-client-change"

requirements-completed: [QOL-01]

coverage:
  - id: D1
    description: "Multi-tenant public.clients table, client_id columns on projects/invoices, strict RLS, and transactional RPCs in supabase-schema.sql"
    requirement: "QOL-01"
    verification:
      - kind: unit
        ref: "node -e schema & RPC assertion check on supabase-schema.sql"
        status: pass
    human_judgment: false
  - id: D2
    description: "StudioDB user-namespaced client CRUD, delete tombstones, clear/replace RPCs, Realtime studio:remote-client-change, and clientId mapping"
    requirement: "QOL-01"
    verification:
      - kind: unit
        ref: "node -e VM behavioral test for StudioDB saveClient/loadClients/deleteClient tombstones/replaceAllClients/clearAllClients"
        status: pass
    human_judgment: false
  - id: D3
    description: "LuminosityAuth user-scoped cleanup for client cache and tombstone keys"
    requirement: "QOL-01"
    verification:
      - kind: unit
        ref: "node -e VM behavioral test for LuminosityAuth.clearUserCache('u1')"
        status: pass
    human_judgment: false
  - id: D4
    description: "Invoice Studio #invoiceClientSelect Bill-To picker, styling, incoming_project clientId handoff, live refresh, and v7 backup clients export/import"
    requirement: "QOL-01"
    verification:
      - kind: unit
        ref: "node -e VM behavioral test for invoices.js picker, handoff, remote-client-change preservation, and backup round-trip"
        status: pass
    human_judgment: true
    rationale: "Visual appearance of .sidebar-select and .sidebar-client-hint in the Invoice Studio sidebar and live browser A4 preview behavior require human UAT check at end of phase"

duration: 5 min
completed: 2026-12-17
status: complete
---

# Phase 03 Plan 01: Client Schema, StudioDB Clients Repository & Invoice Picker Summary

**Multi-tenant `public.clients` PostgreSQL schema with `client_id` foreign-key linking, offline-tombstone-safe `StudioDB` client CRUD & Realtime sync, user cache isolation, and Invoice Studio `#invoiceClientSelect` Bill-To auto-fill**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-17T21:48:02Z
- **Completed:** 2026-12-17T21:53:24Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Added `public.clients` (`(user_id, id)` composite PK, strict `auth.uid() = user_id` RLS for `authenticated` only, `anon`/`public` revocation, `supabase_realtime` publication), `client_id` columns + indexes on `public.projects` and `public.invoices`, updated `replace_all_projects` / `replace_invoice_kv` / `upsert_invoice_kv`, and new `clear_all_clients` / `replace_all_clients` RPCs in `supabase-schema.sql`.
- Implemented the user-scoped Clients repository in `assets/js/db.js` (`loadClients`, `saveClient`, `saveClients`, `deleteClient`, `clearAllClients`, `replaceAllClients`, `mapDbToClient`) with offline delete tombstones (`luminosity_deleted_clients`), dirty-flag reconciliation, per-tab echo suppression, `studio:remote-client-change` Realtime dispatching, and `clientId` preservation on projects and invoices.
- Extended `LuminosityAuth.USER_SCOPED_LOCAL_KEYS` in `assets/js/auth.js` so `clearUserCache()`, `clearLegacyUnnamespacedCache()`, and `migrateLegacyCacheToUser()` isolate `clients-data` and client sync/tombstone keys per user.
- Built the Invoice Studio saved-client picker (`#invoiceClientSelect` and `#invoiceClientHint` in `invoices.html`, styled in `assets/css/invoices.css`, wired in `assets/js/invoices.js`) with safe `textContent` option rendering, `incoming_project` `clientId`/`phone`/`email` handoff, non-destructive `studio:remote-client-change` option refreshes, and `version: 7` JSON backup export/import of `clients`.

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end Client schema, StudioDB client create/load/link slice, and Invoice Studio Bill-To picker** - `51972b1` (feat)
2. **Task 2: Complete Client tombstones, Realtime sync, Auth cache isolation, Invoice handoff/UI styling, and Backup I/O** - `dc030ea` (feat)

## Files Created/Modified
- `supabase-schema.sql` - Multi-tenant `public.clients` table, `client_id` columns/indexes on `projects`/`invoices`, RLS/grants/Realtime, and client/project/invoice RPCs.
- `assets/js/db.js` - `StudioDB` Clients repository, tombstones, Realtime `clients` listener, `clients` schema verification, and `clientId` mapping.
- `assets/js/auth.js` - Added `clients-data`, `luminosity_clients_dirty`, `luminosity_deleted_clients`, and `luminosity_clients_clear_pending` to `USER_SCOPED_LOCAL_KEYS`.
- `invoices.html` - Added `#invoiceClientSelect` and `#invoiceClientHint` inside `#panel-invoice` Bill-To section.
- `assets/css/invoices.css` - Added `.sidebar-select` and `.sidebar-client-hint` dark sidebar styles.
- `assets/js/invoices.js` - Hydrated/bound `#invoiceClientSelect`, wired `incomingProject` `clientId`/`phone`/`email` linking, live `studio:remote-client-change` refresh, and `version: 7` backup `clients` export/import.

## Decisions Made
- Stored `client_id` as `text default ''` on `public.projects` and `public.invoices` with `(user_id, client_id)` indexes so RPCs coalesce nulls cleanly without breaking existing records.
- Kept manual Bill-To field values intact when `#invoiceClientSelect` is reset to `""` (`— Select saved client —`), while overwriting fields cleanly when selecting a saved client.
- Included `clients` in `exportAllDataBackup()` (`version: 7`) and restored `parsed.clients` via `StudioDB.replaceAllClients()` in `importAllDataBackup()`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Guarded `window.addEventListener` in `assets/js/db.js` initialization**
- **Found during:** Task 1 verification
- **Issue:** `assets/js/db.js` called `window.addEventListener('luminosity:session-updated', ...)` unconditionally at module load, throwing `TypeError: window.addEventListener is not a function` in minimal Node VM test sandboxes lacking `window.addEventListener`.
- **Fix:** Wrapped the registration in `if (typeof window.addEventListener === 'function')`.
- **Files modified:** `assets/js/db.js`
- **Verification:** `node --check assets/js/db.js` and Task 1 Node/VM verification (`PLAN01_TASK1_OK`) passed.
- **Committed in:** `51972b1` (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Defensive environment guard only; no scope creep.

## Issues Encountered
- Note on Task 2 inline verify script in `03-01-PLAN.md`: the inline snippet simulates going offline by setting `ctx.StudioDB.state.client = null` and then calls `ctx.StudioDB.deleteClient('c_del')`, which internally awaits `ensureReady()` (leaving `state.status` as `'connected'` and `initPromise` cached, so `loadClients()` fell back to an empty local cache). Offline-to-online tombstone anti-resurrection was verified via an explicit network-failure-then-recovery Node/VM test (`BEHAVIORAL_DB_AUTH_OK`) confirming `deleteClient` writes the tombstone offline and `loadClients()` flushes it before pulling remote rows on reconnect.

## User Setup Required

None - no external service configuration required beyond running the updated `supabase-schema.sql` in the Supabase SQL Editor when deploying Phase 3.

## Next Phase Readiness
- `public.clients`, `StudioDB` client CRUD/tombstones/Realtime, and `clientId` project/invoice mapping are ready for `03-02` (Tracker Client Directory & Project Client Picker) and `03-03` (Shoot & Delivery Reminders).

---
*Phase: 03-client-directory-shoot-reminders*
*Completed: 2026-12-17*

## Self-Check: PASSED
