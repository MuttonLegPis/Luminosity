# Phase 14: App-Like Mobile Redesign - Pattern Map

**Mapped:** 2026-12-30
**Files analyzed:** 18 new/modified
**Analogs found:** 17 / 18

Paths are relative to the repo root. All analogs are tracked source. New file names for mobile JS are proposals; CONTEXT/UI-SPEC only require "external .js files".

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `.planning/phases/14-.../mockups/index.html` (gate, first) | mockup | static | none | none |
| `luminosity/styles/mobile.css` (new) | stylesheet | n/a | `styles/invoices.css` 1191-1352, `tracker.css` 1180-1263 | role |
| `luminosity/scripts/tracker/mobile.js` (new) | controller | event-driven | `scripts/tracker/app.js` | exact |
| `luminosity/scripts/invoices/mobile.js` (new, or extend `export.js`) | controller | event-driven | `scripts/invoices/export.js` 213-322 | exact |
| `luminosity/scripts/admin/mobile.js` (new) | controller | event-driven | `scripts/admin/app.js` 133-271 | exact |
| `luminosity/tracker.html` | view | request-response | own header / modal markup | exact |
| `luminosity/invoices.html` | view | request-response | `#mobileModeBar` 72-83 | exact |
| `admin.html` | view | request-response | own markup | exact |
| `luminosity/index.html` | view | request-response | own `@media` 472-483 | exact |
| `scripts/tracker/render.js` | component | transform | `renderProjectGridCard` 101-176 | exact |
| `scripts/tracker/clients.js` | component | CRUD | `renderClientCard` 55-94 | exact |
| `scripts/invoices/data.js` | component | CRUD | `renderDatabaseView` 335-383 | exact |
| `scripts/invoices/export.js` | utility | transform | `updateMobileSheetScale` 176-210 | exact |
| `scripts/invoices/app.js` | controller | event-driven | handoff block 217-335 | exact |
| `scripts/admin/users.js` | component | CRUD | `renderUsersTable` 27-69 | exact |
| `tests/_paths.cjs` | config | n/a | `INVOICES_SCRIPTS` / `ADMIN_SCRIPTS` lists | exact |
| `tests/invoices/app.test.cjs`, `tests/tracker/*`, `tests/admin/console.test.cjs` | test | n/a | existing fake-DOM + `vm` harnesses | exact |

`portal/app.js` probably needs no change (D-14 is CSS only; check the password toggle `aria-pressed`).

## Pattern Assignments

### `styles/mobile.css`

**Analog:** `styles/invoices.css` lines 1333-1352 (inside `@media (max-width: 900px)`):
```css
.sheet-wrap { width: 100%; flex: none; padding: 0; overflow: hidden;
  display: flex; justify-content: center; align-items: flex-start; }
.sheet { width: 900px; max-width: none; flex-shrink: 0;
  transform: scale(var(--sheet-scale, 1)); transform-origin: top center; }
```
**Tokens** (`tracker.css` 1-33): `--bg-primary`, `--bg-surface`, `--bg-surface-elevated`, `--accent`, `--accent-dim`, `--border-subtle`, `--border-highlight`, `--danger`, `--status-*`, `--font-body`, `--font-mono`, `--ease-out`, `--radius-md|lg|full`. Reuse these. Token names differ on invoices (`--sidebar-bg`, `--field-border`), and admin and portal have their own, so verify each page's `:root` before relying on a variable in the shared file.

**Glass bar** (`tracker.css` 53-59):
```css
.header { background: rgba(20, 18, 16, 0.94); backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px); border-bottom: 1px solid var(--border-subtle);
  position: sticky; top: 0; z-index: 40; }
```
Load `<link>` after each page's desktop CSS; on Portal, after the inline `</style>`. Wrap every rule in `@media (max-width: 768px)`. New chrome elements added to HTML also need a base `display: none` outside the query, otherwise they render on desktop. This is the one rule that must sit outside the media query.

### `scripts/tracker/mobile.js` and `tracker.html`

**IIFE header** (`tracker/app.js` 8-52):
```js
(function (window) {
  'use strict';
  const T = window.TrackerApp;
  if (!T) return;
  const { $, $$, dom, state, persistActiveView, showToast } = T;
  const { renderAll } = T.render;
```
Load after `app.js` (`tracker.html` 991-998), which calls `initDom()`.

**Tab switching** (`app.js` 210-225). Set state, persist, play cue, `renderAll()`. Do not toggle `.view-panel` by hand.
```js
state.hasManualViewSelection = true;
state.currentView = 'clients';
if (typeof persistActiveView === 'function') persistActiveView(state.currentView);
window.LuminosityAudio?.play('nav');
renderAll();
```
The existing `#analyticsBtn` and `#viewClientsBtn` handlers are toggles, so tabs should set the view absolutely, not `.click()` them. "Projects" must force `'grid'`. `handleOrientationChange` (246-261) and `getDefaultViewForOrientation` (`state.js` 185-192) can pick `'table'`; `hasManualViewSelection` blocks the former only. The hashchange handler (227-244) can also select `'table'`, so normalize table to grid under the media query.

**Overflow sheet actions:** proxy to the existing buttons (`$('#dataBtn').click()`, `#logoutBtn`, `#resetBtn`, `#soundToggleBtn`) so the logic in `app.js` 466, 663, 806-818 stays single-sourced. Keep those IDs in the DOM; hide with CSS. Invoices tab: reuse the `#mobileInvoiceNavBtn` link and its handler.

**Delegated actions** (`app.js` 530-566): cards use `data-action` + `data-project-id`, bound on `#tableView` and `#gridView`:
```js
const btn = e.target.closest('[data-action]');
if (!btn) return;
switch (btn.dataset.action) {
  case 'open-payment-recorder': window.openPaymentRecorder(btn.dataset.projectId); break;
  case 'open-invoice-generator': window.openInInvoiceGenerator(btn.dataset.projectId); break;
```
A card sheet rendered outside `#gridView` needs its own binding. Tap-card-body-to-edit needs a no-`[data-action]` fallback calling `window.openEditProject(id)`. New-project FAB calls `window.openNewProjectModal`; Add Client calls `T.clients.openClientModal(null)`.

**Existing overlays to restyle, not duplicate:** `.modal-overlay.open` (`tracker.css` 802-815, z 100) with `#paymentLedgerModalOverlay`, `#paymentsModalOverlay` (`.payments-modal-overlay`), `#invoiceModalOverlay` (Financial Summary), `#dataModalOverlay`, `#clientModalOverlay`, `#confirmModalOverlay`; project form is `.droplet-morph-overlay` (944-958). All close via `closeAllModalsInternal` (`modals.js` 839-857); add new sheets to Escape handling (`app.js` 694-706).

**FAB:** `#fabBtn` (`tracker.html` 590) is a text pill with an idle float/radius animation (`tracker.css` 879-922); override `animation` and `border-radius`. `openDropletModal`/`closeDropletModal` (`modals.js` 149-189) toggle `.hidden-state` and compute the splash from its rect.

**Reminders sheet** (`reminders.js` 450-479): `toggleRemindersTray` sets `tray.hidden`, `aria-expanded`, `body.reminders-open` (`tracker.css` 61 raises the header to z 95). Reuse it.

### `tracker/render.js`, `tracker/clients.js`

**Card** (`render.js` 101-176): template string, `escapeHTML` on every value, `fmtMoney`, `data-action` buttons. The footer today is Official Inv / Pay / Clone / Edit / Del, with Quotation / Expenses / Net Profit cells. D-05 wants Payments, Invoice, and `⋯` (Summary, Delete). Either branch on `matchMedia` in the renderer or emit classes and hide via CSS. The CSS route keeps desktop output intact; add only the `⋯` button, hidden on desktop. Clone is not in the mobile spec (decide explicitly).

**Completed drawer:** reuse `updateCompletedDrawerSection` (`render.js` 178-196) as is.

**Client card** (`clients.js` 64-93):
```js
const { projectCount, invoiceCount } = getClientUsageCounts(c.id);
...
<button type="button" class="btn btn-sm btn-ghost" data-action="edit-client" data-client-id="${safeId}">
```
Gaps against D-06: no billed total (compute from `state.projects` filtered by `clientId`), and email/phone are plain text (need `mailto:`/`tel:` anchors, escaped, omitted when empty).

### `invoices/mobile.js`, `export.js`, `app.js`, `invoices.html`

**Tab switch** (`export.js` 274-306): `N.switchTab(name, playNav)` toggles `.tab-btn`, `#panel-{name}`, `#stageInvoiceView`, `#stageDatabaseView`. `N.setMobileMode('controls'|'preview', playNav, {allowDatabaseStage})` (213-247) sets `body[data-mobile-mode]` and `aria-selected`. Map the four tabs onto these:
- Edit: `switchTab('invoice')` + `setMobileMode('controls')`
- Preview: `switchTab('invoice')` + `setMobileMode('preview')`
- Saved: `switchTab('database')` + `setMobileMode('preview', false, {allowDatabaseStage:true})`
- Defaults: `switchTab('settings')` + `setMobileMode('controls')`

`loadInvoiceById`/`duplicateInvoiceById` call `N.switchTab('invoice')` directly (`data.js` 385-415), so the bottom bar must be synced from `switchTab` (or those paths), not only from its own clicks.

**Sticky bar:** proxy to `#btnPrint`, `#btnExportPdf`, `#btnNewInvoiceTop|Main`; those handlers (`export.js` 268-287) carry the `isHydrated`/`isExportingPdf` guards and save-before-export. Locate the current Save button handler for Save. `setFormHydrating` must also cover new buttons.

**Scale** (`export.js` 176-195): the current mobile branch is `vw <= 900`, `scale = max(0.25, min(1, wrapWidth / 900))`, height `sheet.offsetHeight * scale`. It already satisfies the UI-SPEC formula when `.sheet-wrap` sits in a 16px-padded container. Do not add a second calculator. PDF export neutralizes `--sheet-scale` (31-125); keep the variable name.

**D-12 hook** (`app.js`): `init()` calls `N.setMobileMode('controls')` at line 133 before hydration. After line 343 (`N.renderPreview(...)`), where `incomingProject` is non-null only for a valid handoff:
```js
if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) { /* Preview if incomingProject else Edit */ }
```
The corrupt-handoff path already nulls it and shows a sticky notice (253-262). `mobile.js` must load before `app.js`, which calls `init()` immediately (line 357).

**Saved cards** (`data.js` 348-378): rows are bound by `[data-load] [data-dup] [data-export] [data-del]` inside `#dbTableBody`, and tests use those selectors. Restyle the `<tr>` as a card with CSS (add per-`<td>` classes) instead of writing a second renderer. Duplicate and Export PDF are absent from D-11 (decide whether to hide). Sorting via `#dbTable th[data-sort]` is lost if the header is hidden. Delete uses native `confirm()` (418); the spec asks for a sheet with different copy.

### `admin/mobile.js`, `users.js`, `admin.html`

**Rows** (`users.js` 39-68): `data-action="reset-password|toggle-status|delete-user"` with `data-user-id`, `data-studio-id`, `data-is-active`; delegation is on `#usersTableBody` (`admin/app.js` 145-161). Keep the table and reflow to cards with CSS. Labels are currently `Disable`/`Enable` and `Active`/`Disabled`; the spec says Suspend/Activate and Active/Suspended. Changing them affects desktop.

**View state:** toggle `.hidden` on `#adminGateView`/`#adminConsoleView` (`users.js` `showConsoleView`/`lockConsole`). Put the bottom bar inside `#adminConsoleView` so it hides with the lock screen at no cost. Reset the tab to Users on unlock.

**Modals** (`admin/app.js` 247-271): backdrop click and Escape already wired to `N.closeAllModals`; bottom-sheet them in CSS only.

**Mobile ergonomics** (`admin.css` 431-448): existing 680px block already sets 44px targets; the 768px rules must win over it (later file, equal or higher specificity).

## Shared Patterns

**Breakpoint guard** (apply to all mobile JS). Analog: `tracker/app.js` 246-259.
```js
const mql = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;
if (mql && mql.addEventListener) mql.addEventListener('change', apply);
```
The test harnesses define no `matchMedia` (and `innerWidth: 1440`), so an unguarded call breaks `npm test`. On change to desktop, close sheets and clear body classes/inline styles.

**Script and CSP rules** (`tests/site/script-order.test.cjs`): root-absolute plain `<script src>` (no `defer`/`async`/module), no `on*=`. A new file under `invoices/` or `admin/` must be added to `INVOICES_SCRIPTS` / `ADMIN_SCRIPTS` in `tests/_paths.cjs`, in load order, or the test fails. `admin.html` also forbids `style=` attributes and `<style>`. `tracker/` is not list-pinned.

**Sound:** `LuminosityAudio.bindToggleButton(selector)`; invoices already binds `'[data-sound-toggle], #soundToggleBtn'` (`invoices/app.js` 140), tracker binds `'#soundToggleBtn'` only (`tracker/app.js` 61). Cues: `LuminosityAudio?.play('nav'|'delete'|'reminder')`.

**Toasts:** `T.showToast(msg, type)` (`tracker/state.js` 539-553), `N.showToast` (admin), `N.showInvoiceNotice(msg, type, sticky)` (invoices). Only reposition them in CSS.

**Cloud dot:** `#headerCloudDot` updated by `StudioDB.updateDOMStatusIndicators()`; `studio:db-status` sets the tooltip (`tracker/app.js` 376-381).

**Scroll lock:** `body.modal-open { overflow: hidden; }` (`tracker.css` 50).

## Pitfalls for the Planner

1. `backdrop-filter` on `.header` creates a containing block: `position: fixed` descendants (reminders tray, any sheet placed in the header) anchor to the header, not the viewport. Place new sheets at body level; for the tray, disable the header filter while `reminders-open` or move the tray under the media query and restore on resize.
2. The outside-click handler (`app.js` 679-691) closes the tray for any click outside `#remindersWrapper`, including a new backdrop or bottom bar. Fine for dismissal, but a proxy opener outside the wrapper would open and immediately close it.
3. Existing `860px`, `900px`, `520px`, `420px`, `680px` rules still apply at `<= 768px`; override them, never edit them.
4. `slideTransitionToTracker` sets `body.style.transform`, which shifts fixed bars during the animation.
5. Add `viewport-fit=cover` to line 5/6 of all four HTML files.

## No Analog Found

| File | Role | Reason |
|---|---|---|
| Mockup HTML (`MOB-01`) | mockup | No prior mockups; follow UI-SPEC. It blocks all production changes. |

Also no existing analog for the individual widgets: bottom tab bar, bottom sheet with grab handle/drag, FAB tab context. Use UI-SPEC sections 2, 3, 5.

## Metadata

**Search scope:** `luminosity/` (HTML, styles, scripts), `admin.html`, `tests/`, `vercel.json`
**Not inspected:** `portal/app.js`, `tracker/io.js` internals, admin and invoices `:root` tokens, service worker beyond its header. Line numbers are from the current `v0.1.3-alpha` working tree.
