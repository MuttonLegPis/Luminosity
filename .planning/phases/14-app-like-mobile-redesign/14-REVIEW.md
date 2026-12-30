---
phase: 14-app-like-mobile-redesign
reviewed: 2026-12-30T15:35:00Z
depth: standard
files_reviewed: 27
files_reviewed_list:
  - admin.html
  - luminosity/index.html
  - luminosity/invoices.html
  - luminosity/scripts/admin/mobile.js
  - luminosity/scripts/admin/state.js
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/core/audio.js
  - luminosity/scripts/core/mobile-sheet.js
  - luminosity/scripts/invoices/app.js
  - luminosity/scripts/invoices/data.js
  - luminosity/scripts/invoices/export.js
  - luminosity/scripts/invoices/mobile.js
  - luminosity/scripts/invoices/state.js
  - luminosity/scripts/portal/app.js
  - luminosity/scripts/tracker/app.js
  - luminosity/scripts/tracker/clients.js
  - luminosity/scripts/tracker/mobile.js
  - luminosity/scripts/tracker/modals.js
  - luminosity/scripts/tracker/render.js
  - luminosity/scripts/tracker/state.js
  - luminosity/styles/mobile.css
  - luminosity/tracker.html
  - tests/_paths.cjs
  - tests/admin/console.test.cjs
  - tests/invoices/app.test.cjs
  - tests/site/mobile.test.cjs
  - tests/tracker/mobile.test.cjs
findings:
  critical: 2
  warning: 6
  info: 4
  total: 12
  necessity: 0
status: issues_found
---

# Phase 14: Code Review Report

**Reviewed:** 2026-12-30T15:35:00Z
**Depth:** standard
**Files Reviewed:** 27
**Status:** issues_found

## Summary

Reviewed all 27 Phase 14 files covering the `<= 768px` mobile app-chrome redesign across Project Tracker, Invoice Studio, Admin Console, Studio Portal, the shared bottom-sheet controller (`mobile-sheet.js`), shared responsive stylesheet (`mobile.css`), audio accessibility updates, and accompanying test suites. HTML escaping and URI sanitization (`escapeHTML`, `escapeHtml`, `encodeURIComponent` for `mailto:`, digit stripping for `tel:`) are handled well, and desktop-preservation contracts (`mobile.css` media-query scoping, `#sheet` isolation for PDF/print) hold in static checks.

However, the review uncovered **2 Critical (BLOCKER)** layout/stacking defects that break core controls on mobile viewports (Reminders bottom sheet trapped behind its own backdrop at `521px–768px`, and Admin Console top bar overflowing `360px–390px` viewports and clipping `#lockConsoleBtn` off-screen), plus **6 Warnings** (stale one-transition-behind cloud `aria-label` on Invoice Studio, invisible dark-on-dark empty-state title in Saved Invoices, mobile project status dropdown clipped behind subsequent cards by `cardAppear` stacking context, unclosed sheets on Invoice Studio breakpoint exit, desktop CSV toast leak, and sheet metadata overwrite on double-open) and **4 Info** items. Necessity was assessed per `necessity-review.md` (`0` provable necessity findings; fallback branches such as `invoices/mobile.js`'s sheet fallback and `admin/mobile.js`'s `matchMedia` guard are active test seams).

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: Reminders bottom sheet trapped behind its own backdrop and tab bar at 521px–768px

**Classification:** BLOCKER
**File:** `luminosity/styles/mobile.css:385-417` (and `luminosity/styles/mobile.css:79-89`)
**Issue:** `#remindersTray` is a DOM descendant of `<header class="header">` (`luminosity/tracker.html:202, 271`). In `mobile.css:79-83`, `body.page-tracker .header` sets `position: sticky; top: 0; z-index: 40;`, establishing a stacking context at `z-index: 40`. When the reminders tray opens (`body.page-tracker.reminders-open`), `mobile.css:385-389` clears `backdrop-filter` on `.header` but does **not** raise its `z-index`. Meanwhile, `body.page-tracker.reminders-open::after` renders the full-screen dimmed backdrop at `z-index: 90` (`mobile.css:391-399`) and `.m-tabbar` renders at `z-index: 60` (`mobile.css:187`). Because `tracker.css:1265` only lifts `body.reminders-open .header { z-index: 95; }` inside `@media (max-width: 520px)`, at viewport widths `521px–768px` (landscape phones, foldables, small tablets) `#remindersTray`'s `z-index: 110` is trapped inside `.header`'s `z-index: 40` stacking context. The backdrop (`z-index: 90`) and tab bar (`z-index: 60`) paint on top of `#remindersTray`, blocking all interaction — tapping anywhere on the reminders sheet hits `body::after` (outside `#remindersWrapper`) and immediately closes the tray via `tracker/app.js:735`.
**Fix:** Raise `.header`'s `z-index` when reminders are open inside `luminosity/styles/mobile.css`:
```css
  body.page-tracker.reminders-open .header {
    z-index: 110;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: #141210;
  }
```

### CR-02: Admin Console mobile top bar overflows 360px–390px screens and clips `#lockConsoleBtn` off-screen

**Classification:** BLOCKER
**File:** `luminosity/styles/mobile.css:1804-1826` (with `admin.html:57-83`)
**Issue:** In `admin.html:57-65`, `.brand-title` (`STUDIO ADMIN`) is wrapped inside an intermediate `<div>` direct child of `.brand` (`display: flex`). `mobile.css:1804-1808` sets `min-width: 0` on `.brand`, and `mobile.css:1818-1825` sets `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` on `.brand-title`, but no rule sets `min-width: 0` on the intermediate `body.page-admin .brand > div`. Under CSS Flexbox, that flex item defaults to `min-width: auto`, resolving to the unwrapped min-content width of `"STUDIO ADMIN"` (~138px), preventing `.brand-title` from ever truncating and locking `.brand` to `>= 170px`. Together with `.header-actions` (`#adminUserCountPill` ~68px + three `44px` icon buttons + `12px` gaps ≈ `212px`), `.header-inner` (`flex-wrap: nowrap; gap: 8px`) demands `~390px` plus `32px` horizontal header padding (`~422px` total). Because `mobile.css:12` sets `overflow-x: clip` on `html, body`, on `360px–390px` phones `#lockConsoleBtn` (the rightmost button) is pushed off the right edge and clipped out of reach, preventing admins from locking/revoking their session.
**Fix:** Allow the intermediate wrapper inside `.brand` to shrink so `.brand-title` truncates cleanly:
```css
  body.page-admin .brand > div {
    min-width: 0;
    overflow: hidden;
  }
```

## Warnings

### WR-01: Invoice Studio mobile cloud status `aria-label` is permanently one transition behind actual sync state

**Classification:** WARNING
**File:** `luminosity/scripts/invoices/mobile.js:151-171` (and `338-340`, interacting with `luminosity/scripts/core/db/state.js:312-320` and `luminosity/invoices.html:464-465`)
**Issue:** `StudioDB.setStatus()` (`db/state.js:316-320`) dispatches `CustomEvent('studio:db-status', { detail: { status, message, isOnline } })` **before** calling `updateDOMStatusIndicators()`. Because `invoices/mobile.js` loads before `invoices/app.js` (`invoices.html:464-465`), its `studio:db-status` listener (`updateCloudAccessibility`) runs before `#mobileCloudDot.className` has been updated. `updateCloudAccessibility()` ignores `e.detail.status` and reads the stale `#mobileCloudDot.classList`, and unlike `tracker/mobile.js:533-539`, `invoices/mobile.js` does not attach a `MutationObserver` to `#mobileCloudDot`. As a result, after `connecting` → `connected`, `#mobileCloudBtn` remains labeled `"Cloud sync status: Syncing"`, and after `connected` → `offline`, it remains labeled `"Cloud sync status: Connected"`. Additionally, `updatePersistNoteStatus()` (`form.js:390-416`, invoked by `invoices/app.js:152, 156, 325`) only updates `#invoiceCloudDot` inside `#persistNote`, leaving `#mobileCloudDot` out of sync on local/offline fallbacks.
**Fix:** Read `e.detail.status` in `updateCloudAccessibility(e)` and attach a `MutationObserver` on `#mobileCloudDot`:
```js
  function updateCloudAccessibility(e) {
    const btn = document.getElementById('mobileCloudBtn');
    const dot = document.getElementById('mobileCloudDot') || document.getElementById('invoiceCloudDot');
    if (!dot) return;

    const eventStatus = e && e.detail && typeof e.detail.status === 'string' ? e.detail.status : '';
    const cls = dot.classList;
    let statusLabel = 'Offline';
    if (eventStatus === 'connected' || (!eventStatus && cls && cls.contains('connected'))) {
      statusLabel = 'Connected';
    } else if (
      eventStatus === 'syncing' || eventStatus === 'connecting' ||
      (!eventStatus && cls && (cls.contains('syncing') || cls.contains('connecting')))
    ) {
      statusLabel = 'Syncing';
    }

    const fullLabel = `Cloud sync status: ${statusLabel}`;
    if (typeof dot.setAttribute === 'function') dot.setAttribute('aria-label', fullLabel);
    if (btn && typeof btn.setAttribute === 'function') btn.setAttribute('aria-label', fullLabel);
  }
```
Also mirror status class updates onto `#mobileCloudDot` in `updatePersistNoteStatus()` (`luminosity/scripts/invoices/form.js:390-416`).

### WR-02: Mobile Saved Invoices empty-state title renders invisible dark-on-dark (`#221f1c` on `#1c1a17`)

**Classification:** WARNING
**File:** `luminosity/styles/mobile.css:1563-1583` (interacting with `luminosity/styles/invoices.css:2, 1185-1199`)
**Issue:** On mobile (`<= 768px`), `mobile.css:1573` styles `#dbTable tbody tr` with dark card surface `background: var(--m-surface)` (`#1c1a17`), but never overrides `.db-empty-title` or `.db-empty-body` text colors. Consequently, `.db-empty-title` ("No saved invoices yet", rendered by `invoices/data.js:409`) inherits `color: var(--ink)` (`#221f1c`, from `invoices.css:1189`) on `#1c1a17` (~1.05:1 contrast, unreadable), and `.db-empty-body` inherits `color: var(--muted)` (`#7a7568`, ~3.8:1 contrast, below WCAG AA 4.5:1).
**Fix:** Add dark-surface text colors inside `luminosity/styles/mobile.css` right after `body.page-invoices #dbTable tbody td.db-empty`:
```css
  body.page-invoices #dbTable tbody td.db-empty {
    grid-column: 1 / -1;
    text-align: center;
    padding: 32px 16px;
    color: var(--m-text-2);
  }

  body.page-invoices #dbTable tbody td.db-empty .db-empty-title {
    color: var(--m-text);
  }

  body.page-invoices #dbTable tbody td.db-empty .db-empty-body {
    color: var(--m-text-2);
  }
```

### WR-03: Mobile project card status picker dropdown is painted behind subsequent cards

**Classification:** WARNING
**File:** `luminosity/styles/mobile.css:863-872` & `958-975` (interacting with `luminosity/styles/tracker.css:349-351`)
**Issue:** `.project-card` inherits `animation: cardAppear 0.35s var(--ease-out) both;` from `tracker.css:349`. Because `cardAppear` animates `transform` with `fill-mode: both`, the animation's end `transform` overrides the non-animated `transform: none;` at `mobile.css:870` and locks every `.project-card.m-card` into its own stacking context. On mobile, `.m-card .status-navbar-popup` (`mobile.css:958-975`) is a vertical 4-option dropdown (~200px tall) opening downward (`top: calc(100% + 4px)`) past the bottom edge of the card. Subsequent cards in DOM order paint on top of the previous card's stacking context, obscuring the lower status options (`Payment Pending`, `Completed`) and making them untappable.
**Fix:** Disable the inherited `cardAppear` animation on mobile project cards (and elevate any card with an open status menu):
```css
  body.page-tracker .project-card.m-card {
    animation: none;
    transform: none;
    ...
  }

  body.page-tracker .project-card.m-card:has(.status-navbar-popup.open) {
    z-index: 20;
  }
```

### WR-04: Invoice Studio leaves mobile bottom sheets open when resizing across the 768px breakpoint

**Classification:** WARNING
**File:** `luminosity/scripts/invoices/mobile.js:342-360`
**Issue:** Unlike `tracker/mobile.js:265-268` (which calls `LuminosityMobileSheet.closeAll()` in `restoreDesktopState()` when exiting `<= 768px`), `invoices/mobile.js`'s `matchMedia('(max-width: 768px)')` `onChange` listener never closes open sheets (`#mobileSavedSheet`, `#mobileRowSheet`, `#mobileConfirmSheet`). Because `.m-sheet` does not carry `.m-only` (`invoices.html:385, 399, 412`) and all `.m-sheet` rules live inside `@media screen and (max-width: 768px)` (`mobile.css:358`), rotating a tablet or resizing above `768px` while a sheet is open leaves it unhidden with unstyled markup, leaves `body.mobile-sheet-open` set, and (if `#mobileConfirmSheet` was open) leaves `confirmDelete()`'s Promise unsettled.
**Fix:** Close all open sheets when leaving the mobile breakpoint in `luminosity/scripts/invoices/mobile.js`:
```js
      const onChange = (ev) => {
        const matches = ev ? Boolean(ev.matches) : Boolean(mql.matches);
        if (!matches) {
          if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.closeAll === 'function') {
            window.LuminosityMobileSheet.closeAll();
          } else {
            ['mobileSavedSheet', 'mobileRowSheet', 'mobileConfirmSheet'].forEach((id) => {
              closeSheet(document.getElementById(id));
            });
          }
        }
        syncMobileTabs();
        updateCloudAccessibility();
        ...
      };
```

### WR-05: Invoice Studio CSV `MutationObserver` fires mobile toast notices on desktop viewports

**Classification:** WARNING
**File:** `luminosity/scripts/invoices/mobile.js:258-270`
**Issue:** `bindMobileChrome()` attaches a `MutationObserver` to `#btnExportCsv` unconditionally (not gated by `N.isMobile()`), which calls `N.showInvoiceNotice(next, ...)` whenever `#btnExportCsv.textContent` flashes (`"Exported"` or `"No invoices"`). Because `#invoiceStatusNotice` is visible on desktop (`invoices.css:1519`), desktop users clicking "Export all to CSV" now receive a redundant floating toast in addition to the button label flash, leaking mobile-only UI feedback onto desktop (`> 768px`).
**Fix:** Gate the observer callback on `N.isMobile()`:
```js
        const csvObserver = new window.MutationObserver(() => {
          if (typeof N.isMobile !== 'function' || !N.isMobile()) return;
          const next = String(csvBtn.textContent || '').trim();
          if (next && next !== origCsvLabel && typeof N.showInvoiceNotice === 'function') {
            N.showInvoiceNotice(next, next === 'No invoices' ? 'warning' : 'info');
          }
        });
```

### WR-06: `LuminosityMobileSheet.open()` overwrites sheet metadata without settling prior `onClose` or `opener` state

**Classification:** WARNING
**File:** `luminosity/scripts/core/mobile-sheet.js:12-20`
**Issue:** Calling `open(sheetEl, opts)` while `activeSheets.has(sheetEl)` immediately overwrites `sheetMeta.get(sheetEl)` without invoking the prior `onClose` callback or resetting the prior `opener`'s `aria-expanded="false"`. If `confirmDelete()` (`invoices/mobile.js:43-71`) is triggered while `#mobileConfirmSheet` is already open, the earlier Promise hangs forever and its button click listeners leak.
**Fix:** Close the sheet first if it is already tracked as open:
```js
  function open(sheetEl, options) {
    if (!sheetEl) return;
    if (activeSheets.has(sheetEl)) {
      close(sheetEl);
    }
    const opts = options || {};
    ...
```

## Info

### IN-01: Unused destructured variable `escapeHTML` in `tracker/mobile.js`

**Classification:** INFO
**File:** `luminosity/scripts/tracker/mobile.js:16`
**Issue:** `escapeHTML` is destructured from `T` on line 16 and never referenced in `tracker/mobile.js`.
**Fix:** Remove `escapeHTML` from the destructuring block.

### IN-02: Tapping "New Draft" on mobile Invoice Preview stays on Preview tab instead of switching to Edit

**Classification:** INFO
**File:** `luminosity/scripts/invoices/mobile.js:244` (and `luminosity/scripts/invoices/export.js:158-184`)
**Issue:** `#mobileNewBtn` proxies directly to `#btnNewInvoiceTop` (`startNewInvoice()`), which resets the invoice while leaving `data-mobile-mode="preview"`. Mobile users who tap "New Draft" stay on a blank read-only A4 preview instead of landing in the Edit form.
**Fix:** After starting a new draft from `#mobileNewBtn`, call `showMobileTab('edit', false)` so users can immediately enter the new invoice details.

### IN-03: `tel:` chip rendered when phone contains only `+` characters and no digits

**Classification:** INFO
**File:** `luminosity/scripts/tracker/clients.js:76-78`
**Issue:** `phoneText.replace(/[^0-9+]/g, '')` is truthy for input like `"+"`, emitting a broken `href="tel:+"` link.
**Fix:** Require at least one digit (`/\d/.test(telDigits)`) before rendering `telChip`.

### IN-04: `mobile-sheet.js` is not loaded in any automated test suite

**Classification:** INFO
**File:** `tests/_paths.cjs:59`
**Issue:** `luminosity/scripts/core/mobile-sheet.js` is loaded in both `tracker.html` and `invoices.html`, yet `INVOICES_SCRIPTS` omits it (so `tests/invoices/app.test.cjs` tests `invoices/mobile.js`'s fallback shim instead of `LuminosityMobileSheet`) and no unit test executes `mobile-sheet.js`.
**Fix:** Export `MOBILE_SHEET_JS` from `tests/_paths.cjs` and add unit tests covering `open`, `close`, `closeAll`, backdrop click, `[data-sheet-close]`, Escape key, focus restoration, and `aria-expanded` state.

---

_Reviewed: 2026-12-30T15:35:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
