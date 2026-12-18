---
phase: 03-client-directory-shoot-reminders
plan: 03
subsystem: ui
tags: [reminders, tracker, studio_kv, localStorage, realtime, notifications, vanilla-js]

requires:
  - phase: 03-client-directory-shoot-reminders
    provides: "Modular Tracker architecture (tracker-state.js, tracker-render.js, tracker-app.js) and StudioDB per-user studio_kv persistence"
provides:
  - "Header Bell (#remindersBtn, #remindersBadge) and #remindersTray popover in tracker.html and assets/css/tracker.css"
  - "Pure ISO date-delta classifier classifyProjectReminders(projects, prefs, todayIso) and per-user reminders:prefs helpers in assets/js/tracker-state.js"
  - "Zero-build assets/js/tracker-reminders.js controller handling badge states, prioritized Overdue/Upcoming cards, lead-time switching (1d/3d/7d/14d), acknowledgment, restore, and Open Project"
  - "Live synchronization across renderAll(), bootTracker(), window focus, and studio:remote-kv-change for reminders:prefs"
affects: [phase-04, tracker]

actuals:
  tokens: 8352
  tasks: 2
  commits: 2
  plan_head_before: 9309aaa5447acce60f1e0b54d276770d6423d2f3
  plan_head_after: de04afddb8071222f95c6e6073a0a977a50883ca

tech-stack:
  added: []
  patterns:
    - "Pure UTC-normalized ISO YYYY-MM-DD date-delta classification (classifyProjectReminders) runnable headlessly in Node VM without document"
    - "Per-user studio_kv ('reminders:prefs') persistence mirrored to user-scoped localStorage (luminosity:u:<uid>:invoiceApp:reminders:prefs) with optimistic boot hydration and non-blocking cloud-failure toast"
    - "Delegated #remindersTray actions (data-lead-days, #resetDismissedRemindersBtn, open-reminder-project, dismiss-reminder) with escapeHTML() rendering and zero inline onclick handlers"

key-files:
  created:
    - assets/js/tracker-reminders.js
  modified:
    - tracker.html
    - assets/css/tracker.css
    - assets/js/tracker-state.js
    - assets/js/tracker-render.js
    - assets/js/tracker-app.js

key-decisions:
  - "Store targetDate alongside each dismissed projectId in reminders:prefs.dismissed so acknowledgments automatically clear if a project's shoot/delivery date is rescheduled"
  - "Select targetDate as startDate when both startDate and endDate exist and startDate >= today, otherwise endDate, handling single-date, end-only, ongoing multi-day, and past-due shoots uniformly"
  - "Toggle hidden on .reminders-tray-footer alongside #resetDismissedRemindersBtn when dismissedCount === 0 so empty tray footers do not add extra vertical flex gap"

patterns-established:
  - "Header Popover Tray Pattern: #remindersWrapper relative anchor with outside-click (!e.target.closest('#remindersWrapper')) and Escape dismissal, 75vh max-height cap, and 44px hit targets"
  - "KV Live Sync Pattern: studio:remote-kv-change filtered by key === 'reminders:prefs' reloading state.reminderPrefs and invoking T.reminders.renderReminders()"

requirements-completed: [QOL-02]

coverage:
  - id: D1
    description: "Header Bell (#remindersBtn), live #remindersBadge (hidden at 0, 99+ cap, --accent vs --danger pulse), #remindersTray, and pure classifyProjectReminders() date-delta classifier"
    requirement: "QOL-02"
    verification:
      - kind: unit
        ref: "node -e Plan 03-03 Task 1 headless VM & script-order test (PLAN03_TASK1_OK)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Lead-time switching (1d/3d/7d/14d), Acknowledge Reminder, Restore Acknowledged ({N}), Open Project, cloud-failure fallback toast, per-user studio_kv persistence, and studio:remote-kv-change live sync"
    requirement: "QOL-02"
    verification:
      - kind: unit
        ref: "node -e Plan 03-03 Task 2 behavioral VM test (PLAN03_TASK2_OK)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Obsidian Studio #remindersTray 75vh scroll cap, 44px hit targets, overdue badge pulse with prefers-reduced-motion: reduce, and interactive browser UX"
    requirement: "QOL-02"
    verification:
      - kind: automated_ui
        ref: "CSS selector & Copywriting Contract assertions on assets/css/tracker.css and assets/js/tracker-reminders.js"
        status: pass
    human_judgment: true
    rationale: "Visual tray positioning across desktop/mobile viewports, badge pulse animation, and interactive browser UX require human UAT at end of phase"

duration: 2 min
completed: 2026-12-17
status: complete
---

# Phase 03 Plan 03: Shoot & Delivery Reminders Summary

**Header bell (`#remindersBtn`) with live overdue/upcoming `#remindersBadge`, pure `classifyProjectReminders()` date-delta classifier, `#remindersTray` with `1d`/`3d`/`7d`/`14d` lead-time controls and `Acknowledge Reminder`/`Restore Acknowledged` workflows, and per-user `studio_kv` (`reminders:prefs`) Realtime sync**

## Performance

- **Duration:** 2 min
- **Started:** 2026-12-17T21:59:52Z
- **Completed:** 2026-12-17T22:02:39Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Added `#remindersWrapper`, `#remindersBtn` (44px accessible hit target), `#remindersBadge`, `#remindersTray` (`#reminderLeadTimeGroup`, `#remindersList`, `#resetDismissedRemindersBtn`), and ordered `<script src="assets/js/tracker-reminders.js">` in `tracker.html` with zero inline `onclick=` attributes.
- Implemented `REMINDERS_PREFS_KEY`, `DEFAULT_REMINDER_LEAD_DAYS`, `getLocalTodayISO()`, `parseISODateUTC()`, `normalizeReminderPrefs()`, `classifyProjectReminders()`, `hydrateReminderPrefsFromCache()`, `loadReminderPrefs()`, and `saveReminderPrefs()` in `assets/js/tracker-state.js` (headlessly runnable in Node VM without `document`).
- Created `assets/js/tracker-reminders.js` rendering `#remindersBadge` (`hidden` at `0`, `1–99` or `'99+'`, `.is-overdue` when overdue), prioritized `Overdue` / `Upcoming` reminder cards, `'All caught up'` empty state, lead-time switching (`1d`/`3d`/`7d`/`14d`), `Acknowledge Reminder`, `Restore Acknowledged ({N})`, `Open Project`, and cloud-failure fallback toast messaging.
- Wired `T.reminders.renderReminders()` into `renderAll()` (`assets/js/tracker-render.js`), bell toggle / outside-click / `Escape` / delegated `#remindersTray` actions / `bootTracker()` optimistic hydration / `focus` sync / `studio:remote-kv-change` live updates (`assets/js/tracker-app.js`), and Obsidian Studio tray/badge CSS with `prefers-reduced-motion: reduce` and `75vh` cap (`assets/css/tracker.css`).

## Task Commits

Each task was committed atomically:

1. **Task 1: End-to-end Shoot Reminders classifier, Header Bell badge, Tray rendering, and toggle slice** - `780dc53` (feat)
2. **Task 2: Lead-time preferences, Acknowledge/Restore workflow, KV Realtime sync, and Obsidian Tray styling** - `de04afd` (feat)

## Files Created/Modified
- `tracker.html` - Added `#remindersWrapper`, `#remindersBtn`, `#remindersBadge`, `#remindersTray`, and ordered `tracker-reminders.js` script tag.
- `assets/css/tracker.css` - Added `.reminders-wrapper`, `.btn-icon-bell`, `.reminders-badge`, `.reminders-badge.is-overdue` (with `prefers-reduced-motion: reduce`), `.reminders-tray` (`max-height: 75vh`), `.reminder-card`, and responsive mobile tray positioning.
- `assets/js/tracker-state.js` - Added reminder constants, DOM selectors, pure `classifyProjectReminders()` classifier, and `loadReminderPrefs()` / `saveReminderPrefs()` per-user persistence helpers.
- `assets/js/tracker-reminders.js` - Created Reminders controller rendering `#remindersBadge` and `#remindersTray` and handling lead-time, acknowledge, restore, and open-project actions.
- `assets/js/tracker-render.js` - Invoked `T.reminders.renderReminders()` inside `renderAll()` alongside `updateHeaderBadge()`.
- `assets/js/tracker-app.js` - Wired `#remindersBtn` / `#remindersCloseBtn`, outside-click and `Escape` tray dismissal, delegated `#remindersTray` clicks, `bootTracker()` optimistic hydration + async prefs load, `focus` refresh, and `studio:remote-kv-change` listener for `reminders:prefs`.

## Decisions Made
- Stored the project's active `targetDate` as the value in `reminders:prefs.dismissed[projectId]` so an acknowledged reminder automatically re-surfaces if the shoot/delivery date is later rescheduled.
- Selected `targetDate` as `startDate` when both `startDate` and `endDate` are valid and `startDate >= today`, falling back to `endDate` when `startDate < today` or when only one date is valid, covering single-date, end-only, ongoing multi-day, and past-due shoots cleanly.
- Synchronized `hidden` on `.reminders-tray-footer` with `#resetDismissedRemindersBtn` so the tray footer collapses completely without adding flex gap when `dismissedCount === 0`.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Phase 3 (`QOL-01` Client Directory & `QOL-02` Shoot & Delivery Reminders) implementation is complete across all 3 plans (`03-01`, `03-02`, `03-03`); ready for Phase 3 verification / Phase 4 (Mobile Layout, Navigation Flow & UI Audio).

---
*Phase: 03-client-directory-shoot-reminders*
*Completed: 2026-12-17*

## Self-Check: PASSED
