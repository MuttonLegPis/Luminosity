# Phase 4 — UI Review

**Audited:** 2026-12-18
**Baseline:** `04-UI-SPEC.md`
**Screenshots:** not captured (no dev server on localhost:3000, 5173, 8080 or 8000 — code-only audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Phase 4 empty/nav/fallback copy aligns with contract, but `#btnSaveInvoice` (`Save invoice to database`), Reset modal, and two error notices diverge from `04-UI-SPEC.md` |
| 2. Visuals | 3/4 | Clear focal hierarchy, 100% icon-only `aria-label` coverage, and proportional `--sheet-scale` A4 scaling, but missing `.btn-primary` CSS leaves primary Invoice Studio CTAs unstyled |
| 3. Color | 2/4 | Obsidian 60/30/10 tokens exist, but `.btn-primary` missing in `invoices.css` breaks `--accent` reservation on primary CTAs alongside 33–34 unique hardcoded hexes |
| 4. Typography | 2/4 | `Plus Jakarta Sans` + `JetBrains Mono` are loaded, but `tracker.css` (20 sizes, 5 weights) and `invoices.css` (14 sizes, 4 weights) exceed the 4-size / 2-weight contract |
| 5. Spacing | 3/4 | Phase 4 mobile layouts cleanly apply 4px-scale `8/16/24/32/48/64px` spacing and `44px` hit targets, with minor exceptions (`6px 10px` nav pills, `13px` swatch padding, legacy rules) |
| 6. Experience Design | 3/4 | Reload-safe draft staging, `flushPendingDraftSave()`, and cooldown-capped `LuminosityAudio` work well, but `AudioContext`/load-failure notices and non-blocking invoice confirms are missing |

**Overall: 16/24**

---

## Top 3 Priority Fixes

1. **BLOCKER: Define `.btn-primary` (or switch to `.btn-accent`) in Invoice Studio (`invoices.html:276,333,354` & `assets/css/invoices.css:531-569`)** — `#btnSaveInvoice` (`Save invoice to database`), `#btnSaveSettings` (`Save defaults`), and `#btnExportCsv` (`Export all to CSV`) reference `.btn-primary`, which is undefined in `assets/css/invoices.css` while `.btn` has no `background` or `color`, causing all primary sidebar CTAs to render as browser-default grey buttons against the `#1c1a17` dark sidebar. — Add `.btn-primary { background: var(--accent); color: var(--ink); font-weight: 700; }` and `.btn-primary:hover { filter: brightness(1.06); }` in `assets/css/invoices.css` (aliasing `.btn-accent`) so primary CTAs display warm gold `#d9a463`.
2. **Consolidate typography scale and font weights to match `04-UI-SPEC.md` (`assets/css/tracker.css`, `assets/css/invoices.css`)** — 20 font sizes / 5 weights in `tracker.css` and 14 sizes / 4 weights in `invoices.css` dilute visual hierarchy and violate the 4-size (`12px`, `14px`, `20px`, `30px`) / 2-weight (`400`, `700`) contract. — Normalize Phase 4 elements (`.sidebar-nav-pill` from `11.5px` to `12px`, `.fab-water-btn` from `14.5px`/`800` to `14px`/`700`, `.cloud-status-pill` from `11.5px`/`600` to `12px`/`700`) and map legacy `11px–15.5px` / `500–800` rules to the 4 declared sizes and 2 weights.
3. **Align Copywriting Contract strings and surface missing error/recovery notices (`invoices.html`, `assets/js/tracker-app.js`, `assets/js/audio.js`)** — Users encounter mismatched CTA/reset copy (`Save invoice to database`, `Wipe Studio Database?`) and receive no visible feedback when `AudioContext` permanently fails or `loadProjects()` fails with an empty cache. — Rename `#btnSaveInvoice` to `Save Invoice`, update the Reset dialog in `tracker-app.js:661-669` to `"Reset all projects, clients, and local cache? Export a JSON backup first—this action cannot be undone."`, emit `"Audio feedback unavailable in this browser. Visual controls continue working normally."` when `unavailable` is set on toggle interaction, and render `"Unable to load saved projects. Check your connection status and tap Refresh."` when initial project loading fails.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**Contract matches verified:**
- Cross-page navigation labels & `aria-label`s match `04-UI-SPEC.md`: `Invoice Studio` / `Open Invoice Studio` (`tracker.html:45-48`), `Tracker` / `Back to Project Tracker` (`invoices.html:69-72,188-191`), `Controls` / `Switch to invoice controls` and `A4 Preview` / `Switch to A4 invoice preview` (`invoices.html:74-75`), `View Saved Invoices` (`invoices.html:353`), `Mute UI sounds` / `Enable UI sounds` (`assets/js/audio.js:223`), `Keyboard shortcuts` / `Reset all studio data` (`tracker.html:83,95`), `Regenerate invoice number` (`invoices.html:253`), and `Remove line item` (`assets/js/invoices.js:265`).
- Empty states match contract verbatim: `No projects logged yet` + `Tap "+ New Project" below to log your first shoot or client project.` (`assets/js/tracker-render.js:216,241-244`), `No saved invoices yet` + `Use the Controls panel to create and save your first invoice for PDF export or CSV reporting.` (`assets/js/invoices.js:1041`), and `All caught up` + `No shoots or deliveries are overdue or due within the next ${leadDays} days.` (`assets/js/tracker-reminders.js:64-65`).
- Destructive invoice delete and PDF fallback match verbatim: `Delete invoice #${id}? It will be removed from your saved invoice register. This action cannot be undone.` (`assets/js/invoices.js:1104`) and `PDF export failed in mobile browser. Opening print dialog instead.` (`assets/js/invoices.js:1336`).

**Findings:**
- **WARNING (`invoices.html:276`):** Primary CTA `#btnSaveInvoice` reads `Save invoice to database` instead of `Save Invoice` per `04-UI-SPEC.md` Copywriting Contract (`Primary CTA`).
- **WARNING (`assets/js/tracker-app.js:661-669`):** Reset confirmation modal reads `Wipe Studio Database?` / `This will irrevocably erase all projects, expenses, and payment records from your browser.` / `Yes, Clear Everything` and generic `Cancel` (`tracker-app.js:667`, `tracker.html:433`) instead of the contract's `Reset all projects, clients, and local cache? Export a JSON backup first—this action cannot be undone.` (note also the copy omits mention of clients).
- **WARNING (`assets/js/audio.js:154-167`, `assets/js/tracker-app.js:885`):** Contract error strings `Audio feedback unavailable in this browser. Visual controls continue working normally.` and `Unable to load saved projects. Check your connection status and tap Refresh.` are not implemented anywhere in the codebase.
- **WARNING (`index.html:536,673`):** Portal CTA text is hardcoded uppercase `ENTER STUDIO PORTAL` rather than `Enter Studio Portal` styled via CSS `text-transform: uppercase`.

### Pillar 2: Visuals (3/4)

**Structural & accessibility checks verified:**
- Primary focal points align with `04-UI-SPEC.md`: centered `.login-card` with `.brand-aperture-wrap` and top-right `#soundToggleBtn` (`index.html:494-546`), wrapped Tracker `.header-actions` with `#mobileInvoiceNavBtn`, `#soundToggleBtn`, and `#remindersBtn` (`tracker.html:31-96`), and sticky `#mobileModeBar` segmented switcher in Invoice Studio (`invoices.html:68-80`).
- **100% `aria-label` coverage on icon-only controls:** `#soundToggleBtn`, `#mobileSoundToggleBtn`, `#togglePassBtn`, `#toggleAdminKeyBtn`, `#toggleCreatePassBtn`, `#toggleResetPassBtn`, `#remindersBtn`, `#remindersCloseBtn`, `#shortcutsBtn`, `#resetBtn`, `#btnRegenId`, `.remove-item`, `.modal-close`, `#searchClearBtn`, and `#clientSearchClearBtn` all carry explicit `aria-label` and `title` attributes.
- Hover-only desktop strips (`.right-edge-strip` in `assets/css/tracker.css:1181`, `.left-edge-strip` in `assets/css/invoices.css:1153`) are hidden on mobile (`<= 860px` / `<= 900px`), and `.sheet` retains its 900px A4 structure via `transform: scale(var(--sheet-scale, 1))` (`assets/css/invoices.css:1286-1292`) with `@media print` resetting `transform: none !important;` (`assets/css/invoices.css:1414`).

**Findings:**
- **BLOCKER (`invoices.html:276,333,354` & `assets/css/invoices.css:531-569`):** `invoices.html` uses `class="btn btn-primary btn-block"` on `#btnSaveInvoice`, `#btnSaveSettings`, and `#btnExportCsv`, but `.btn-primary` does not exist in `assets/css/invoices.css` (only `.btn-accent` is defined at `invoices.css:560`), and `.btn` omits `background` and `color`. Those 3 primary sidebar CTAs lose all dark-studio button styling and fall back to native browser button appearance.
- **WARNING (No live screenshots):** Because no local dev server was running, visual proportions, 375px `--sheet-scale` legibility, and `#remindersTray` scroll stacking could not be verified visually.
- **WARNING (`assets/css/tracker.css:844-849`):** `.preset-chip` quick expense buttons inside `#dropletOverlay` (`tracker.html:408-414`) stay at `padding: 3px 8px; font-size: 10.5px;` inside `@media (max-width: 860px)` rather than meeting the `44px` mobile hit-target guideline.

### Pillar 3: Color (2/4)

**Color distribution & hardcoded value counts:**
- `index.html`: 20 unique hex colors (`#12100e`, `#1c1a17`, `#252220`, `#d9a463`, `#b9803c`, `#e5b47a`, `#f5f2eb`, `#a39c8d`, `#7a7568`, `#4a453d`, `#68bb76`, `#141210`, `#ef4444`, `#f87171`, `#f7d29d`, `#86efac`, `#22c55e`, `#15803d`, `#0c2010`, `#ffffff`).
- `admin.html`: 20 unique hex colors.
- `assets/css/tracker.css`: 33 unique hex colors.
- `assets/css/invoices.css`: 34 unique hex colors.

**Findings:**
- **BLOCKER (`invoices.html:276,333,354` & `assets/css/invoices.css:531-569`):** `04-UI-SPEC.md` reserves `--accent` (`#d9a463`) for primary CTA buttons including `Save Invoice`, yet `#btnSaveInvoice`, `#btnSaveSettings`, and `#btnExportCsv` use `.btn-primary` which has zero CSS definition in `invoices.css`, stripping accent styling from the primary sidebar actions.
- **WARNING (`assets/css/invoices.css:14,1447,1473`, `invoices.html:308,316,335,343`):** Cloud error dot and error toast border use `#f5222d` instead of the declared `--danger` token (`#c0554a`), and `invoices.html` embeds inline hardcoded hexes (`#252220`, `#4a453d`, `#d9a463`, `#c0554a`) directly in HTML attributes instead of semantic utility classes.
- **WARNING (`assets/css/invoices.css:1225-1232,1076-1122`):** On `<= 900px`, `.stage` shifts from light `#eceae3` to dark `#12100e`, while `#stageDatabaseView` `.db-table` rows (`#faf8f2`, `#eee9dd`) retain light-paper contrast rules without a dark-card container background token.

### Pillar 4: Typography (2/4)

**Font size and weight inventory vs `04-UI-SPEC.md` (`12px`, `14px`, `20px`, `30px` and weights `400`, `700`):**
- `admin.html`: **4 sizes** (`12px, 13px, 14px, 20px`), **2 weights** (`400, 700`) — closest to contract.
- `index.html`: **5 sizes** (`11px, 12px, 14px, 15px, 30px`), **3 weights** (`400, 700, 800`).
- `assets/css/tracker.css`: **20 sizes** (`10px, 10.5px, 11px, 11.5px, 12px, 12.5px, 13px, 13.5px, 14px, 14.5px, 15px, 15.5px, 16px, 17px, 18px, 19px, 20px, 21px, 22px, 28px`), **5 weights** (`400, 500, 600, 700, 800`).
- `assets/css/invoices.css`: **14 sizes** (`11px, 11.5px, 12px, 12.5px, 12.8px, 13px, 13.5px, 14px, 15px, 16px, 18px, 20px, 32px, 34px`), **4 weights** (`500, 600, 700, 800`), plus `Inter`, `Outfit`, and `Urbanist` font-family declarations alongside `Plus Jakarta Sans` and `JetBrains Mono`.

**Findings:**
- **WARNING (`assets/css/tracker.css:888-889,1494-1495`, `assets/css/invoices.css:214,307,537-538`):** Even newly added Phase 4 rules introduce off-spec sizes/weights such as `.sidebar-nav-pill` (`11.5px`), `.cloud-status-pill` (`11.5px` / `600`), and `.fab-water-btn` (`14.5px` / `800`).
- **WARNING (`invoices.html:348,330` & `tracker.html:88,662`):** Inline `font-size:11.5px`, `12.5px`, and `13.5px` styles bypass the typography scale.

### Pillar 5: Spacing (3/4)

**Phase 4 scale adherence:**
- Mobile outer padding (`16px`), wrapped action gaps (`8px`), card/modal padding (`24px`), portal top padding (`32px`), empty-state vertical padding (`48px`), mobile FAB height (`48px`), and `#remindersTray` top offset (`64px`) across `index.html`, `admin.html`, `assets/css/tracker.css:1180-1301`, and `assets/css/invoices.css:1146-1343` follow the declared 4px spacing scale.
- `44px x 44px` minimum hit targets are applied to `#soundToggleBtn`, `#mobileSoundToggleBtn`, `#togglePassBtn`, `#toggleAdminKeyBtn`, `#mobileInvoiceNavBtn`, `#mobileTrackerNavBtn`, `#sidebarTrackerNavBtn`, `#mobileModeControlsBtn`, `#mobileModePreviewBtn`, `#remindersBtn`, `#shortcutsBtn`, `#resetBtn`, `#logoutBtn`, `#btnRegenId`, `.remove-item`, `.db-link`, `.action-btn`, and `.modal-close`.

**Findings:**
- **WARNING (`assets/css/invoices.css:208,230`):** `.sidebar-nav-pill, .mobile-nav-pill` uses `padding: 6px 10px;` instead of the `04-UI-SPEC.md` specified `8px 16px`, and `.sound-toggle-btn` uses `padding: 6px;` (non-4px-multiples).
- **WARNING (`assets/css/tracker.css:1182,1241`):** `.header` at `<= 860px` uses `padding: 12px 16px;` (vs `16px` in `admin.html:443`), and mobile `.status-square-trigger` uses `padding: 13px;` (non-4px-multiple) to expand its hit target to `44px`.
- **WARNING (Legacy rules):** Pre-existing stylesheets retain non-4px-multiple values such as `padding: 48px 42px 34px` (`index.html:94`), `padding: 14px 24px` (`admin.html:208`), `padding: 7px 15px` / `14px 36px` (`tracker.css:59,125`), and `padding: 18px 8px 18px 20px` / `22px 22px 18px` (`invoices.css:123,275`).

### Pillar 6: Experience Design (3/4)

**State coverage verified:**
- **Loading & hydration:** `#loginBtn` disables with `VERIFYING...` (`index.html:663-674`), `#unlockBtn` / `#createUserBtn` disable in `admin.html`, `setFormHydrating(true)` disables Invoice Studio controls during `incoming_project` hydration (`assets/js/invoices.js:1545-1553`), and Tracker boots optimistically from `localStorage` with `#headerCloudStatus` sync indicators (`assets/js/tracker-app.js:837-893`).
- **Navigation & reload safety:** `getPersistedTrackerView()` / `persistActiveView()` syncs `#table` / `#grid` / `#analytics` / `#clients` with `sessionStorage` and clears on `LuminosityAuth.clearSession()` (`assets/js/auth.js`); `flushPendingDraftSave()` flushes debounced invoice edits prior to navigating back to Tracker (`assets/js/invoices.js:1584-1620`).
- **Audio resilience:** `assets/js/audio.js` checks `AudioContext`/`webkitAudioContext`, unlocks lazily on `pointerdown`/`keydown`, caps voices at `6`, throttles per-cue calls (`>= 50ms` cooldown), caps gain (`<= 0.06`, `nav` `0.025`), and no-ops without throwing when unsupported.

**Findings:**
- **WARNING (`assets/js/invoices.js:1577-1580,1821-1828`):** `persistInvoiceDraft()` clears `invoiceApp:incoming_project` as soon as `ensureLocalStoreValue('invoice:draft', payload)` succeeds locally even when `storeSet('invoice:draft', ...)` returns `false` (`committedToCloud === false`). While local reload preserves `invoice:draft`, cross-device/cloud persistence is not guaranteed before staging cleanup, and the UI displays `"Cloud sync offline — staged invoice draft saved on this device."` rather than the exact contract string `"Could not save staged invoice draft to cloud. Your draft remains saved on this device."` unless local storage also fails.
- **WARNING (`assets/js/audio.js:154-167`, `assets/js/tracker-app.js:885`):** Permanent `AudioContext` unavailability sets `unavailable = true` silently without notifying the user when they tap `#soundToggleBtn`, and `bootTracker()` has no user-facing error/retry state if `loadProjects()` fails with an empty local cache.
- **WARNING (`assets/js/invoices.js:737,750,893,1104`):** Invoice Studio uses blocking native `window.confirm(...)` prompts for destructive invoice deletion, counter reset, and settings wipe rather than non-blocking obsidian modal dialogs.

---

## Files Audited

- `index.html`
- `admin.html`
- `tracker.html`
- `invoices.html`
- `assets/css/tracker.css`
- `assets/css/invoices.css`
- `assets/js/audio.js`
- `assets/js/auth.js`
- `assets/js/tracker-state.js`
- `assets/js/tracker-render.js`
- `assets/js/tracker-modals.js`
- `assets/js/tracker-clients.js`
- `assets/js/tracker-reminders.js`
- `assets/js/tracker-io.js`
- `assets/js/tracker-app.js`
- `assets/js/invoices.js`
