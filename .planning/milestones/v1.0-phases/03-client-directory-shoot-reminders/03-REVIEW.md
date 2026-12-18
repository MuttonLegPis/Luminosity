---
phase: 03-client-directory-shoot-reminders
reviewed: 2026-12-17T22:13:00Z
depth: standard
files_reviewed: 15
files_reviewed_list:
  - assets/css/invoices.css
  - assets/css/tracker.css
  - assets/js/auth.js
  - assets/js/db.js
  - assets/js/invoices.js
  - assets/js/tracker-app.js
  - assets/js/tracker-clients.js
  - assets/js/tracker-io.js
  - assets/js/tracker-modals.js
  - assets/js/tracker-reminders.js
  - assets/js/tracker-render.js
  - assets/js/tracker-state.js
  - invoices.html
  - supabase-schema.sql
  - tracker.html
findings:
  critical: 0
  warning: 0
  info: 4
  total: 4
  necessity: 0
status: clean
---

# Phase 03: Code Review Report

**Reviewed:** 2026-12-17T22:13:00Z
**Depth:** standard
**Files Reviewed:** 15
**Status:** clean

## Summary

Re-verified Phase 03 (`QOL-01` Client Directory & Project/Invoice Linking, `QOL-02` Shoot & Delivery Reminders) after iteration-1 fixes (`0973a2f` through `30a31d7`, `03-REVIEW-FIX.md`). All 5 Warning findings (`WR-01`..`WR-05`) across `assets/js/tracker-app.js`, `assets/js/invoices.js`, and `assets/js/db.js` are confirmed fixed with `node --check` passing and no regressions introduced:

- **WR-01 (Verified Fixed — `0973a2f`):** `dom.remindersTray` click handler (`assets/js/tracker-app.js:436-437`) calls `e.stopPropagation()`, preventing detached-DOM bubbling from closing the tray on reminder acknowledgment while preserving `#remindersCloseBtn`, `open-reminder-project`, and outside-click dismissal.
- **WR-02 (Verified Fixed — `e78822e`):** `importAllDataBackup` (`assets/js/invoices.js:767-862`) filters and normalizes `projectsList` and `clientsList` before passing them to `StudioDB.replaceAllProjects` / `StudioDB.replaceAllClients` or `localStorage`.
- **WR-03 (Verified Fixed — `8773ff2`):** `studio:remote-client-change` (`assets/js/invoices.js:1424-1434`) clears stale `invoice.clientId` and updates the draft preview when the linked client is deleted remotely.
- **WR-04 (Verified Fixed — `5d117a5`):** `replaceAllProjects` (`assets/js/db.js:1165-1189`) and `replaceAllClients` (`assets/js/db.js:1602-1626`) record removed cached/pending IDs via `recordLocalProjectDelete` / `recordLocalClientDelete` prior to RPC invocation.
- **WR-05 (Verified Fixed — `30a31d7`):** `keydown` handler (`assets/js/tracker-app.js:640-677`) guards `activeEl?.closest?.(...)` and gates the `n`/`N` shortcut on `!document.body.classList.contains('modal-open')`.

No Critical or Warning issues remain (`critical: 0`, `warning: 0`, `necessity: 0`); 4 non-blocking Info observations remain below for optional future polish.

## Narrative Findings (AI reviewer)

## Info

### IN-01: `bootTracker()` and `focus` sync do not refresh `#projectClientSelect` when Project modal is open

**File:** `assets/js/tracker-app.js:829-836`, `assets/js/tracker-app.js:851-857`
**Issue:** `studio:remote-client-change` refreshes `#projectClientSelect` if `#dropletOverlay` is open (`assets/js/tracker-app.js:370-372`, `386-388`, `395-397`), but `bootTracker()` and the `window` `focus` sync handler only call `renderAll()` after `loadClients()`. If the user opens the Project modal before initial cloud client hydration finishes or after returning to a background tab, the select options stay stale until reopened.
**Fix:** After `await Promise.all([loadProjects(), loadClients(), ...])`, if `dom.dropletOverlay?.classList.contains('open')` and `T.clients?.populateProjectClientSelect`, re-populate `dom.projectClientSelect` preserving its current `.value`.

### IN-02: Merge backup reports total input client count and invokes `saveClients()` even when zero new clients are merged

**File:** `assets/js/tracker-io.js:376-395`
**Issue:** In `#mergeBtn.onclick`, `normalizeImportedClients(clientsList, clientIds, 'merge')` skips duplicate IDs, yet `saveClients()` is still called even when `preparedClients.length === 0`, and the toast at line 394 displays `clientsList.length` instead of `preparedClients.length`.
**Fix:** Track `mergedClientCount = preparedClients.length`, only call `saveClients()` when `mergedClientCount > 0`, and report `mergedClientCount` in `mergedParts`.

### IN-03: `executeDeleteClient` clears `p.clientId` without updating `p.updatedAt`

**File:** `assets/js/tracker-clients.js:287-294`, `assets/js/tracker-clients.js:310-312`
**Issue:** When a deleted client is unlinked from projects in `state.projects`, `p.clientId = ''` is set and `saveProjects()` is called, but `p.updatedAt` is not bumped to `Date.now()`.
**Fix:** Set `p.updatedAt = Date.now();` alongside `p.clientId = '';` inside `executeDeleteClient`.

### IN-04: `getClientUsageCounts` falls back to unnamespaced `localStorage` prefix when active user prefix is unavailable

**File:** `assets/js/tracker-state.js:442-448`
**Issue:** `getClientUsageCounts` coerces `window.LuminosityAuth.getUserStoragePrefix()` with `userPrefix || ''`, which scans unnamespaced `invoiceApp:invoice:` keys if `getActiveUser()` is null rather than returning `invoiceCount: 0` (unlike `getScopedStoragePrefix` in `assets/js/tracker-io.js:49-55`).
**Fix:** When `window.LuminosityAuth && typeof window.LuminosityAuth.getUserStoragePrefix === 'function'`, return `{ projectCount, invoiceCount: 0 }` if `getUserStoragePrefix()` returns `null`.

---

_Reviewed: 2026-12-17T22:13:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
