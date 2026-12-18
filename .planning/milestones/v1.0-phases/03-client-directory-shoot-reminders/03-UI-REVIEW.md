# Phase 03 — UI Review

**Audited:** 2026-12-17
**Baseline:** `03-UI-SPEC.md`
**Screenshots:** not captured (no dev server on localhost:3000, 5173 or 8080 — code-only audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Contract CTA, empty, validation, and destructive copy match `03-UI-SPEC.md`, with minor `1 days` pluralization and `"on this PC"` import prompt gaps |
| 2. Visuals | 3/4 | Clear focal points, `44px` icon targets, and `aria-label` coverage; minor `20x20` bell icon size mismatch, empty boxed notes well, and unstyled native `<select>` |
| 3. Color | 2/4 | Card-level `Create Project` and `Open Project` buttons overuse solid `--accent` `.btn-primary` fill across every card, and `.input-error` uses hardcoded `#f87171` |
| 4. Typography | 2/4 | Phase 3 styles breach the strict `12/14/20/30px` and `400/700` contract with `10.5px–19px` sizes, weight `600`, and `'Inter'` in `.sidebar-select` |
| 5. Spacing | 2/4 | Core containers follow `8/16/24/48px`, but 12 Phase 3 rules use non-4px-multiple values (`2/3/5/6/7/9/10/11/26px`) and mismatched action heights |
| 6. Experience Design | 3/4 | Optimistic boot, busy button, disabled hydrating select, `75vh` cap, and reduced-motion rules are solid; dialog focus restoration, `aria-invalid`, empty-cache boot render, and cascade toast collision need fixes |

**Overall: 15/24**

---

## Top 3 Priority Fixes

1. **Remove repeated `.btn-primary` accent fills from card-level actions and fix `.input-error` color token** (`assets/js/tracker-clients.js:89`, `assets/js/tracker-reminders.js:49`, `assets/css/tracker.css:461, 518, 533`) — Every `.client-card` (`Create Project`) and `.reminder-card` (`Open Project`) renders a solid `#d9a463` `.btn-primary` button, flooding the 10% accent budget and diluting `+ Add Client` / `New Project`, while `.input-error` uses hardcoded `#f87171` instead of `#fca5a5` / `var(--danger)`. Change card-level `Create Project` and `Open Project` buttons to `.btn-ghost` (or a neutral bordered secondary button), update `.input-error` to `#fca5a5`, and replace `#141210`/`#f5f2eb` on `.reminders-badge` with `var(--bg-primary)`/`var(--text-primary)`.
2. **Enforce the 4-size (`12/14/20/30px`) / 2-weight (`400/700`) typography scale and font pairing** (`assets/css/tracker.css:105, 520, 662, 692, 734, 739, 780`, `assets/css/invoices.css:363-364, 382`) — Off-scale sizes (`10.5px`, `11px`, `11.5px`, `13px`, `13.5px`, `16px`, `19px`), weight `600`, and `'Inter'` weaken visual hierarchy and diverge from `03-UI-SPEC.md`. Align `#clientsCountBadge`, `.client-usage-chip`, `.reminders-badge`, `.reminder-delta-badge`, `.reminder-status-pill`, `.form-label`, and `.sidebar-client-hint` to `12px` `JetBrains Mono` `700`; set `.reminders-empty-title` to `20px` `700` (or `14px` `700`), `.reminders-empty-desc` and `.sidebar-select` to `14px` `Plus Jakarta Sans` `400`; and standardize `.btn` / `.segment-btn` / `.analytics-toggle-btn` weights to `400` or `700`.
3. **Replace non-4px-multiple spacing values and align modal/card spacing with `03-UI-SPEC.md`** (`assets/css/tracker.css:406, 423, 456, 468, 515, 569, 601, 606, 664, 690, 698-699, 770`, `assets/css/invoices.css:362, 384`) — Multiple Phase 3 rules break the multiples-of-4 scale (`2px`, `3px`, `5px`, `6px`, `7px`, `9px`, `10px`, `11px`, `26px`) and misalign `.client-card-actions` button heights (`28px` vs `44px`). Snap `.modal-container` padding to `24px`, `.sidebar-select` padding to `8px 16px`, `.reminders-list` gap to `8px`, `.reminder-delta-badge` padding to `4px 8px`, `.client-card-head` gap to `16px`, `.linked-client-hint`/`.sidebar-client-hint` `margin-top` to `8px`, `.reminders-badge` padding to `0 4px`, `.reminders-tray-head` `padding-bottom` to `8px`, `#clientSearchClearBtn` `right` to `4px`, `.reminder-status-pill` `gap` to `8px` (`8px` indicator dot), and `#reminderLeadTimeGroup .segment-btn` padding to `8px 12px`.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

- **Contract Matches:**
  - Primary CTAs match `03-UI-SPEC.md`: `+ Add Client` (`tracker.html:332`), `Save Client` / `Update Client` (`tracker.html:726`, `assets/js/tracker-clients.js:147, 202`), `Open Project` / `Acknowledge Reminder` (`assets/js/tracker-reminders.js:49-50`), `Create Project` / `Edit Client` (`assets/js/tracker-clients.js:89-90`).
  - Modal secondary and ARIA close labels match: `Discard Changes` (`tracker.html:725`), `Keep Client` (`assets/js/tracker-clients.js:271`), `Close dialog` (`tracker.html:698`), `Close reminders tray` (`tracker.html:52`).
  - Empty states match word-for-word: `No clients saved yet` / `Click "+ Add Client" above to save your first client profile for one-click linking across projects and invoices.` (`assets/js/tracker-clients.js:113-115`), `No matching clients` / `Try clearing your search query or add a new client profile.` (`assets/js/tracker-clients.js:113, 116`), `All caught up` (`assets/js/tracker-reminders.js:100`).
  - Validation, sync fallback, and destructive confirmation messages match word-for-word: `Client name is required before saving.` (`assets/js/tracker-clients.js:192`), `Enter a valid email address or leave the email field blank.` (`assets/js/tracker-clients.js:197`), `Saved client locally, but cloud sync failed. Check your connection status in the header.` (`assets/js/tracker-state.js:622, 628, 647`), `Deleted client locally, but cloud sync failed.` (`assets/js/tracker-clients.js:324`), `Could not save reminder preferences to cloud. Changes remain active on this device.` (`assets/js/tracker-reminders.js:30`), and `Delete Client` confirmation (`assets/js/tracker-clients.js:268-269`).
- **WARNING — Pluralization bug on `1d` lead-time empty state:** `assets/js/tracker-reminders.js:101` interpolates `...within the next ${result.leadDays} days.`, producing `"within the next 1 days."` when `1d` is active. Use `${result.leadDays === 1 ? '1 day' : `${result.leadDays} days`}`.
- **WARNING — Platform-specific backup prompt copy:** `assets/js/invoices.js:815` confirms `'Import this backup? This will restore your saved invoices, clients, and project records on this PC.'` (`"on this PC"` is inaccurate for Mac/mobile/cloud-synced users; prefer `"in this studio account"` or `"on this device"`).
- **WARNING — Inconsistent delete toast phrasing:** `assets/js/tracker-clients.js:322` shows generic `'Client deleted'` whereas create/update toasts at `256` use `'Client added to directory'` and `'Client profile updated'`.

### Pillar 2: Visuals (3/4)

- **Focal Points & Structure:**
  - `#clientsView` (`tracker.html:320-336`) establishes a clear toolbar anchor (`Clients` heading + `#clientsCountBadge`, `#clientSearchInput`, `#addClientBtn`) above `#clientsGrid` (`repeat(auto-fill, minmax(min(100%, 330px), 1fr))` in `assets/css/tracker.css:411`).
  - `#projectClientSelect` (`tracker.html:360-366`) and `#invoiceClientSelect` (`invoices.html:190-194`) anchor the top of `#projectForm` and `Bill to` with mono confirmation readouts beneath them.
  - `#remindersBtn` (`tracker.html:44-48`) and `#remindersTray` (`tracker.html:49-67`) clearly separate `Notify before` lead-time controls from `Overdue` (top) and `Upcoming` (bottom) sections.
  - Icon-only buttons (`#remindersBtn`, `#remindersCloseBtn`, `#clientSearchClearBtn`, `#clientModalCloseBtn`, `[data-action="delete-client"]`) all include explicit `aria-label` attributes.
- **WARNING — Bell SVG size mismatch:** `tracker.html:46` renders the `#remindersBtn` SVG at `width="20" height="20"`, whereas `03-UI-SPEC.md:24, 134` specifies a `24x24` bell icon.
- **WARNING — Missing `aria-hidden="true"` on decorative button SVGs:** `assets/js/tracker-state.js:30` (`svgIcon`) and `tracker.html:132` (`#viewClientsBtn` SVG) omit `aria-hidden="true"` on icons paired with text labels.
- **WARNING — Hollow bordered notes box on sparse client cards:** `assets/js/tracker-clients.js:87` + `assets/css/tracker.css:442-448` render `<div class="client-notes is-empty">—</div>` inside a bordered `min-height: 44px` dark well even when `notes` is blank, creating unnecessary visual box chrome. Omit or render as plain muted text when empty.
- **WARNING — Unstyled native `<select>` controls:** `#invoiceClientSelect` (`assets/css/invoices.css:356-369`) and `#projectClientSelect` (`assets/css/tracker.css:781-792`) use native browser `<select>` arrows without custom chevron alignment, causing inconsistent indicator spacing across OS/browsers.

### Pillar 3: Color (2/4)

- **Color Inventory & Usage:**
  - Obsidian palette (`--bg-primary: #141210`, `--bg-surface: #1c1a17`, `--bg-surface-elevated: #252220`, `--accent: #d9a463`, `--danger: #c0554a`, `#fca5a5`) is defined in `assets/css/tracker.css:3-22` and matches `03-UI-SPEC.md`.
  - Phase 3 CSS (`assets/css/tracker.css:389-753` and `assets/css/invoices.css:356-385`) contains 5 hardcoded hex declarations (`#f87171` at `tracker.css:461`, `#141210` at `518`, `#f5f2eb` at `533`, `#fca5a5` at `629, 674`).
- **WARNING — Accent overuse on repeated card actions (`03-UI-SPEC.md:77-81` deviation):**
  - `assets/js/tracker-clients.js:89` applies `.btn-primary` (solid `#d9a463` accent fill) to `Create Project` inside **every** `.client-card`.
  - `assets/js/tracker-reminders.js:49` applies `.btn-primary` (solid `#d9a463` accent fill) to `Open Project` inside **every** `.reminder-card`.
  - `03-UI-SPEC.md:78` reserves solid accent CTAs for `#addClientBtn`, `#saveClientBtn`, and `#fabBtn`. Repeating solid gold fills across 10+ client/reminder cards breaks the 60/30/10 split and visually competes with primary view CTAs. Switch card-level buttons to `.btn-ghost` or a subtle surface-elevated bordered button.
- **WARNING — Off-contract validation error color:** `assets/css/tracker.css:461` hardcodes `.input-error { color: #f87171; }` instead of `#fca5a5` or `var(--danger)` (`#c0554a`) declared in `03-UI-SPEC.md:70`.
- **WARNING — Raw hex instead of CSS variables on `.reminders-badge`:** `assets/css/tracker.css:518, 533` uses `#141210` and `#f5f2eb` directly instead of `var(--bg-primary)` and `var(--text-primary)`.

### Pillar 4: Typography (2/4)

- **Declared Contract (`03-UI-SPEC.md:48-59`):** Strictly 4 sizes (`12px`, `14px`, `20px`, `30px`), strictly 2 weights (`400`, `700`), paired as `Plus Jakarta Sans` (UI/Display) + `JetBrains Mono` (Labels/counts/dates/lead-time chips).
- **Size & Weight Distribution in Phase 3 CSS:**
  - `assets/css/tracker.css:389-780` uses `10.5px` (`.badge-chip`, line 105), `11px` (`.reminders-badge`, line 520; `.reminder-delta-badge`, line 662; `.reminder-status-pill`, line 692; `.form-label`, line 780), `12px` (`.client-company`, `.linked-client-hint`, `.input-error`, `.reminders-lead-label`, `#reminderLeadTimeGroup .segment-btn`, `.reminders-section-label`, `.reminder-card-meta`), `13px` (`.btn`, line 85; `.reminders-empty-desc`, line 739), `13.5px` (`.form-control`, line 783), `14px` (`.client-name`, `.client-contact-row`, `.client-notes`, `.reminder-project-title`), `16px` (`.reminders-empty-title`, line 734), `19px` (`.empty-title`, line 757), `20px` (`.clients-heading`, line 397; `.reminders-tray-title`, line 574), and `21px` (`.modal-title`, line 776).
  - Weights observed: `400`, `600` (`.btn` line 85, `.segment-btn` line 135, `.analytics-toggle-btn` line 149, `.empty-title` line 757), `700`.
- **WARNING — Off-scale sizes on contract-specified elements:**
  - `#clientsCountBadge` / `.client-usage-chip` use `.badge-chip` (`10.5px`, `tracker.css:105`), diverging from `12px` mono (`03-UI-SPEC.md:96`).
  - `#remindersBadge` (`11px`, `tracker.css:520`) and `.reminder-delta-badge` (`11px`, `tracker.css:662`) diverge from `12px` mono (`03-UI-SPEC.md:59, 134, 148`).
  - `.reminders-empty-title` (`16px`, `tracker.css:734`) and `.reminders-empty-desc` (`13px`, `tracker.css:739`) introduce intermediate sizes outside `12/14/20/30px`.
  - `.form-label` (`11px` without `font-weight: 700`, `tracker.css:780`) diverges from `12px` `700` (`03-UI-SPEC.md:53, 58`).
- **WARNING — Wrong font family and sizes in Invoice Studio picker (`assets/css/invoices.css:356-385`):**
  - `.sidebar-select` sets `font-family: 'Inter', sans-serif; font-size: 13.5px;` (`363-364`) instead of `'Plus Jakarta Sans', sans-serif` at `14px` (`03-UI-SPEC.md:25, 126`).
  - `.sidebar-client-hint` sets `font-size: 11.5px` (`382`) instead of `12px` (`03-UI-SPEC.md:127`).
- **WARNING — Off-contract `600` weight:** `.btn` (`tracker.css:85`), `.segment-btn` (`135`), `.analytics-toggle-btn` (`149`), and `.empty-title` (`757`) use `font-weight: 600` instead of the declared `400` / `700` two-weight system.

### Pillar 5: Spacing (2/4)

- **Compliant Scale Usage:**
  - `16px`: `#clientsGrid` gap (`tracker.css:412`), `.client-card` gap (`416`), `#remindersTray` padding & gap (`554, 557`), `.reminder-card` padding (`636`), `.form-group` margin-bottom (`779`).
  - `24px`: `.clients-toolbar` padding (`392`), `.client-card` padding (`416`), `.reminders-empty` vertical padding (`713`).
  - `48px`: `.client-empty-state` vertical padding (`454`).
  - `8px`: `.client-contact-list` gap (`435`), `.client-card-actions` gap (`452`), `.reminder-card` gap (`639`), `.reminder-card-actions` gap (`707`).
  - `44px` hit-target exception: `#clientSearchClearBtn` (`406`), `[data-action="delete-client"]` (`468`), `.btn-icon-bell` (`488-489`), `#remindersCloseBtn` (`580-581`), `.modal-close` (`777`).
- **WARNING — Twelve non-4px-multiple spacing values in Phase 3 CSS:**
  - `assets/css/tracker.css:406`: `#clientSearchClearBtn { right: 2px; }` (`2px`)
  - `assets/css/tracker.css:456`: `.linked-client-hint { margin-top: 6px; }` (`6px`)
  - `assets/css/tracker.css:468`: `[data-action="delete-client"] { padding: 0 10px; }` (`10px`)
  - `assets/css/tracker.css:515`: `.reminders-badge { padding: 0 5px; }` (`5px`)
  - `assets/css/tracker.css:569`: `.reminders-tray-head { padding-bottom: 10px; }` (`10px`)
  - `assets/css/tracker.css:601`: `#reminderLeadTimeGroup .segment-btn { padding: 6px 10px; }` (`6px`, `10px`)
  - `assets/css/tracker.css:664`: `.reminder-delta-badge { padding: 3px 8px; }` (`3px`; `03-UI-SPEC.md:35` specifies `4px 8px`)
  - `assets/css/tracker.css:690, 698-699`: `.reminder-status-pill { gap: 6px; }` and `::before { width: 7px; height: 7px; }` (`6px`, `7px`)
  - `assets/css/tracker.css:770`: `.modal-container { padding: 26px; }` (`26px`; `03-UI-SPEC.md:38, 106` specifies `24px`)
  - `assets/css/invoices.css:362`: `.sidebar-select { padding: 9px 11px; }` (`9px`, `11px`; `03-UI-SPEC.md:126` specifies `8px 16px`)
  - `assets/css/invoices.css:384`: `.sidebar-client-hint { margin-top: 6px; }` (`6px`)
- **WARNING — Off-scale `12px` gaps & mismatched button heights:**
  - `.client-card-head` (`tracker.css:423`) uses `gap: 12px` instead of `16px` (`03-UI-SPEC.md:37`), and `.reminders-list` (`tracker.css:606`) uses `gap: 12px` instead of `8px` (`03-UI-SPEC.md:143`).
  - Inside `.client-card-actions` (`tracker.css:450-453`), `[data-action="delete-client"]` is `min-height: 44px` beside `.btn-sm` (`padding: 5px 10px`, `~28px` height), creating uneven vertical alignment across action buttons.

### Pillar 6: Experience Design (3/4)

- **State & Interaction Coverage:**
  - **Loading / Hydrating:** `setFormHydrating(true)` (`assets/js/invoices.js:1322-1330, 1373, 1516`) disables `#invoiceClientSelect` until async hydration finishes. `#saveClientBtn` disables and switches to `'Saving...'` inside `try/finally` (`assets/js/tracker-clients.js:236-249`).
  - **Empty / Partial / Overflow / Zero-One-Many / Long Text:** Empty directories, empty search results, and 0-reminder states render explicit empty states (`tracker-clients.js:112-123`, `tracker-reminders.js:97-104`). `#remindersBadge` caps at `'99+'` (`tracker-reminders.js:65`), `.client-notes` clamps to 2 lines with `overflow-wrap: anywhere` (`tracker.css:444-445`), `#remindersTray` caps at `75vh` with `overflow-y: auto` (`tracker.css:550, 607`), and `@media (prefers-reduced-motion: reduce)` disables the overdue badge pulse (`tracker.css:540-544`).
  - **Dismissal & Sync:** `#remindersTray` dismisses on outside click and `Escape` (`tracker-app.js:632-636, 645-647`), `studio:remote-client-change` and `studio:remote-kv-change` update state incrementally without clobbering unsaved Bill-To edits (`invoices.js:1424-1434`, `tracker-app.js:360-412`).
- **WARNING — Missing keyboard focus restoration & modal focus trap:**
  - Opening `#clientModalOverlay` focuses `#clientNameInput` (`assets/js/tracker-clients.js:157`), and `#remindersTray` has `role="dialog"` (`tracker.html:49`), but closing either `#clientModalOverlay` (`tracker-clients.js:161-179`) or `#remindersTray` (`tracker-reminders.js:136-143`) does not return focus to the invoking trigger (`#addClientBtn`, `Edit Client`, or `#remindersBtn`), and `#clientModalOverlay` does not trap `Tab` focus. `#confirmModalOverlay` (`tracker.html:734`) also lacks `aria-modal="true"` and `aria-labelledby="confirmTitle"`.
- **WARNING — Missing `aria-invalid` / `aria-describedby` on validation error:** `showClientFormError()` (`assets/js/tracker-clients.js:44-53`) adds `.has-error` visually and focuses the invalid field, but does not set `aria-invalid="true"` or `aria-describedby="clientFormError"`.
- **WARNING — Blank `#clientsGrid` during initial fetch on empty local cache:** `bootTracker()` (`assets/js/tracker-app.js:816-818`) only calls `renderAll()` before `Promise.all(...)` when `hasOptimisticData` is true, leaving `#clientsGrid` blank (neither a loading indicator nor empty state) if a new-device user opens the `Clients` tab while `StudioDB.loadClients()` is still in flight.
- **WARNING — Duplicate/contradictory toasts on `executeDeleteClient()` cascade:** `assets/js/tracker-clients.js:310-325` calls `await saveProjects()` (which independently toasts `'Saved locally, but cloud sync failed'` on error) and then unconditionally fires `'Client deleted'` or `'Deleted client locally, but cloud sync failed.'` afterward, causing double or contradictory toasts if `saveProjects()` fails.

---

## Files Audited

- `tracker.html`
- `invoices.html`
- `assets/css/tracker.css`
- `assets/css/invoices.css`
- `assets/js/tracker-state.js`
- `assets/js/tracker-clients.js`
- `assets/js/tracker-reminders.js`
- `assets/js/tracker-render.js`
- `assets/js/tracker-modals.js`
- `assets/js/tracker-io.js`
- `assets/js/tracker-app.js`
- `assets/js/invoices.js`
