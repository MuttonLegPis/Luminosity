# Phase 4: Mobile Experience, Navigation Flow & Audio Feedback - Pattern Map

**Mapped:** 2026-12-17
**Files analyzed:** 14
**Analogs found:** 13 / 14 (1 new module `assets/js/audio.js` uses IIFE/CustomEvent analogs for structure while Web Audio synthesis has no existing analog)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `assets/js/audio.js` | utility | event-driven | `assets/js/auth.js` (IIFE singleton) & `assets/js/db.js` (CustomEvent dispatch) | partial (no Web Audio analog) |
| `assets/js/auth.js` | utility | storage-isolation | `assets/js/auth.js` (self) | exact |
| `index.html` | entry-point | request-response | `admin.html` (`100dvh` scroll) & `index.html` (self) | exact |
| `admin.html` | entry-point | CRUD | `admin.html` (self) | exact |
| `tracker.html` | entry-point | UI-shell | `tracker.html` (self) & `assets/css/tracker.css` | exact |
| `assets/css/tracker.css` | stylesheet | responsive-layout | `assets/css/tracker.css` (self) | exact |
| `assets/js/tracker-state.js` | store | client-state | `assets/js/tracker-state.js` (self) | exact |
| `assets/js/tracker-modals.js` | controller | CRUD + cross-page-handoff | `assets/js/tracker-modals.js` (self) | exact |
| `assets/js/tracker-io.js` | utility | file-I/O | `assets/js/tracker-io.js` (self) | exact |
| `assets/js/tracker-reminders.js` | controller | event-driven | `assets/js/tracker-reminders.js` (self) | exact |
| `assets/js/tracker-app.js` | controller | event-driven | `assets/js/tracker-app.js` (self) & `assets/js/tracker-render.js` | exact |
| `invoices.html` | entry-point | UI-shell | `invoices.html` (self) & `tracker.html` | exact |
| `assets/css/invoices.css` | stylesheet | responsive-layout | `assets/css/invoices.css` (self) & `assets/css/tracker.css` | exact |
| `assets/js/invoices.js` | controller | CRUD + file-I/O | `assets/js/invoices.js` (self) | exact |

---

## Pattern Assignments

### `assets/js/audio.js` (utility, event-driven)

**Analogs:** `assets/js/auth.js` (IIFE singleton, safe `localStorage` access, `window.*` export) and `assets/js/db.js` (`CustomEvent` broadcast on `window`)

**IIFE & Safe Storage Wrapper Pattern** (`assets/js/auth.js`, lines 8-44 & 668-684):
```javascript
(function (window) {
  'use strict';

  const SESSION_STORAGE_KEY = 'luminosity:auth_session';
  // ...
  function safeSessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }
  // ...
  window.LuminosityAuth = {
    login: login,
    // ...
  };
})(window);
```
Copy this zero-dependency `(function (window) { 'use strict'; ... })(window);` pattern for `window.LuminosityAudio`, wrapping `localStorage` reads/writes of `'luminosity:sound_enabled'` in `try/catch` so strict privacy modes never throw.

**CustomEvent Broadcast Pattern** (`assets/js/db.js`, lines 302-304):
```javascript
    window.dispatchEvent(new CustomEvent('studio:db-status', {
      detail: { status, message, isOnline: status === 'connected' || status === 'syncing' }
    }));
```
Dispatch `window.dispatchEvent(new CustomEvent('studio:audio-change', { detail: { enabled } }))` whenever mute/enable state changes so `#soundToggleBtn` instances stay synchronized.

**Phase 4 Target Contract (from `04-UI-SPEC.md` & `04-CONTEXT.md`):**
- Expose `window.LuminosityAudio` with `isEnabled()`, `setEnabled(enabled)`, `toggle()`, `play(cue)`, `unlock()`, and `bindToggleButton(btnOrSelector)`.
- Persist preference in `localStorage` under `'luminosity:sound_enabled'` (default `true` when unset).
- Synthesize low-gain (`<= 0.06`, `45ms-150ms`) cues for `'login'`, `'save'`, `'delete'`, `'export'`, `'reminder'`, and `'nav'` (`<= 0.03`) via `window.AudioContext || window.webkitAudioContext`, lazily unlocked on first gesture and safely no-oping if unavailable.

---

### `assets/js/auth.js` (utility, storage-isolation)

**Analog:** `assets/js/auth.js` (self)

**User-Scoped Keys & Cache Cleanup Pattern** (`assets/js/auth.js`, lines 23-36 & 132-223):
```javascript
  const USER_SCOPED_LOCAL_KEYS = [
    'projects-data',
    'shoots-data',
    'projects-data-backup',
    'luminosity_projects_dirty',
    'luminosity_deleted_projects',
    'luminosity_projects_clear_pending',
    'clients-data',
    'luminosity_clients_dirty',
    'luminosity_deleted_clients',
    'luminosity_clients_clear_pending',
    'invoiceApp:incoming_project',
    ACTIVE_USER_LS_KEY
  ];
```
```javascript
  function clearUserCache(userId) {
    clearLegacyUnnamespacedCache();
    const activeUser = getActiveUser();
    const targetUserId = userId ? String(userId).trim() : (activeUser && activeUser.id ? String(activeUser.id).trim() : '');
    const targetPrefix = targetUserId ? (USER_STORAGE_PREFIX + targetUserId + ':') : USER_STORAGE_PREFIX;

    if (!targetUserId || safeLocalGet(ACTIVE_USER_LS_KEY) === targetUserId) {
      safeLocalRemove(ACTIVE_USER_LS_KEY);
    }
    // ... removes keys matching targetPrefix
  }
```
Note: `luminosity:sound_enabled` is a device/browser-level preference (not prefixed with `luminosity:u:` or `invoiceApp:`), so `clearUserCache` leaves it intact across logins/logouts, while `invoiceApp:incoming_project` stays in `USER_SCOPED_LOCAL_KEYS` and is cleaned up on logout/user switch. Also ensure any new Tracker session view key (`luminosity:tracker:view`) in `sessionStorage` is cleared on `clearSession()` (`assets/js/auth.js`, lines 341-342) or scoped cleanly so user switches don't leak stale view state.

---

### `index.html` (entry-point, request-response)

**Analogs:** `admin.html` (scrollable `min-height: 100vh` / `overflow-x: hidden`) & `index.html` (self)

**Current Viewport Clipping vs Scrollable Analog:**
- `index.html` lines 40-47 & 72-77 currently clip short screens:
```css
  html, body {
    width: 100%; height: 100%;
    overflow: hidden;
    background-color: var(--bg-primary);
    color: var(--text-primary);
    font-family: var(--font-title);
    user-select: none;
  }
  /* ... */
  .portal-wrapper {
    position: relative; z-index: 10;
    width: 100vw; height: 100vh;
    display: flex; align-items: center; justify-content: center;
    padding: 24px;
  }
```
- Copy scrollable pattern from `admin.html` lines 42-52 & 71-76 (upgraded to `100dvh` per `04-UI-SPEC.md`):
```css
  html, body {
    min-height: 100%;
    /* ... */
    overflow-x: hidden;
  }
  .portal-wrapper {
    position: relative; z-index: 10;
    width: 100%; min-height: 100vh;
    display: flex; align-items: center; justify-content: center;
    padding: 24px;
  }
```

**44px Utility Icon Button Pattern** (`index.html`, lines 215-227):
```css
  .toggle-pass-btn {
    position: absolute; top: 50%; right: 4px;
    transform: translateY(-50%);
    min-width: 44px; min-height: 44px;
    background: transparent; border: none;
    color: var(--text-muted); cursor: pointer;
    padding: 4px; border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
    transition: color 0.2s ease, background-color 0.2s ease;
  }
```
Copy this `min-width: 44px; min-height: 44px;` hit-target pattern for `#soundToggleBtn` docked top-right inside `.login-card` (`top: 16px; right: 16px;`).

**Script Load & Login Cue Hook** (`index.html`, lines 7-10 & 701-705):
```html
<script src="assets/js/auth.js"></script>
```
Load `assets/js/audio.js` alongside `auth.js`, bind `#soundToggleBtn`, and invoke `window.LuminosityAudio?.play('login')` at tactile login confirmation (`index.html` line 701).

---

### `admin.html` (entry-point, CRUD)

**Analog:** `admin.html` (self)

**Responsive Breakpoint & Table Overflow Pattern** (`admin.html`, lines 307-325 & 418-439):
```css
  .create-user-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    align-items: start;
  }
  /* ... */
  .table-wrapper {
    background: var(--bg-primary);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    overflow-x: auto;
    width: 100%;
  }
  /* ... */
  .toast-container {
    position: fixed; bottom: 24px; right: 24px; z-index: 200;
    display: flex; flex-direction: column; gap: 8px; pointer-events: none;
  }
  /* ... */
  @media (max-width: 680px) {
    .login-card { padding: 36px 24px 28px; }
    .header { padding: 14px 16px; }
    .main-content { padding: 0 16px; margin: 24px auto 48px; gap: 24px; }
    .breakdown-card { padding: 16px; }
  }
```
Extend `@media (max-width: 680px)` in `admin.html` to collapse `.create-user-grid` to `1fr`, enforce `min-height: 44px` on `.header-actions` buttons and `.btn-sm` table action buttons, keep `-webkit-overflow-scrolling: touch` on `#usersTableWrapper`, anchor `.toast-container` (`left: 16px; right: 16px; bottom: 16px;`), and use `min-height: 100dvh` on `.portal-wrapper` & `.admin-console`.

---

### `tracker.html` (entry-point, UI-shell)

**Analog:** `tracker.html` (self)

**Header Actions & Accessible Control Pattern** (`tracker.html`, lines 30-84):
```html
      <div class="header-actions">
        <!-- Connection Status -->
        <div class="cloud-status-pill" id="headerCloudStatus" title="Connection Status" aria-live="polite">
          <span class="cloud-status-dot unconfigured" id="headerCloudDot"></span>
          <span class="cloud-status-text">Checking...</span>
        </div>

        <!-- Unified Import/Export / CSV Button -->
        <button class="btn btn-sm" id="dataBtn" title="Backup, Export CSV &amp; Restore Data">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          Data &amp; CSV
        </button>

        <!-- Shoot & Delivery Reminders Bell & Tray -->
        <div class="reminders-wrapper" id="remindersWrapper">
          <button type="button" class="btn-icon-bell" id="remindersBtn" aria-label="Shoot and delivery reminders" aria-expanded="false" aria-controls="remindersTray" aria-haspopup="dialog" title="Shoot &amp; Delivery Reminders">
            <!-- ... -->
          </button>
          <!-- ... -->
        </div>

        <!-- Shortcuts Help Button -->
        <button class="btn btn-sm btn-ghost" id="shortcutsBtn" title="Keyboard Shortcuts (?)">
```
Follow this markup pattern in `.header-actions` to add:
1. `<a href="invoices.html" class="btn btn-sm header-nav-pill" id="mobileInvoiceNavBtn" aria-label="Open Invoice Studio">` (`Invoice Studio`)
2. `<button type="button" class="btn-icon-bell sound-toggle-btn" id="soundToggleBtn" aria-pressed="true" aria-label="Mute UI sounds" title="UI Sounds: On">` before `#remindersWrapper`
3. Explicit `aria-label` attributes on `#shortcutsBtn` (`aria-label="Keyboard shortcuts"`) and `#resetBtn` (`aria-label="Reset all studio data"`).

**Ordered Script Loading Pattern** (`tracker.html`, lines 744-750):
```html
  <script src="assets/js/tracker-state.js"></script>
  <script src="assets/js/tracker-render.js"></script>
  <script src="assets/js/tracker-modals.js"></script>
  <script src="assets/js/tracker-clients.js"></script>
  <script src="assets/js/tracker-reminders.js"></script>
  <script src="assets/js/tracker-io.js"></script>
  <script src="assets/js/tracker-app.js"></script>
```
Load `<script src="assets/js/audio.js"></script>` in `<head>` (or immediately before `tracker-state.js`) so all `tracker-*.js` modules can invoke `window.LuminosityAudio` safely.

---

### `assets/css/tracker.css` (stylesheet, responsive-layout)

**Analog:** `assets/css/tracker.css` (self)

**Responsive Media Query & Mobile Reminders Pattern** (`assets/css/tracker.css`, lines 1138-1170):
```css
  @media (max-width: 860px) {
    .header { padding: 12px 20px; }
    .controls-bar { padding: 0 20px; }
    .main-content { padding: 0 20px; }
    /* ... */
    .controls-card { flex-direction: column; align-items: stretch; }
    .view-controls-group { width: 100%; }
    .view-toggle-btn, .analytics-toggle-btn { flex: 1; }
    /* ... */
  }
  @media (max-width: 520px) {
    .header-inner { position: relative; }
    .reminders-wrapper { position: static; }
    .reminders-tray { left: 0; right: 0; width: 100%; }
  }
```
**44px Header Icon Button Pattern** (`assets/css/tracker.css`, lines 487-500 & 777):
```css
  .btn-icon-bell {
    min-width: 44px;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    position: relative;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-subtle);
    background: var(--bg-surface);
    color: var(--text-primary);
    cursor: pointer;
    transition: all 0.2s var(--ease-out);
  }
```
Update `@media (max-width: 860px)` and `@media (max-width: 520px)` per `04-UI-SPEC.md`:
- Hide `.right-edge-strip` at `<= 860px` (`display: none`).
- Normalize `.header`, `.controls-bar`, and `.main-content` horizontal padding to `16px`.
- Enforce `min-width: 44px; min-height: 44px;` on header controls (`#remindersBtn`, `#soundToggleBtn`, `#shortcutsBtn`, `#resetBtn`, `#logoutBtn`, `#mobileInvoiceNavBtn`) and mobile action buttons (`.row-actions .btn`, `.card-actions .btn`, `.client-card-actions .btn`, `.modal-close`).
- Style `.table-wrapper` with `overflow-x: auto; -webkit-overflow-scrolling: touch; max-width: 100%;`.
- Anchor `#remindersTray` on `<= 520px` as `position: fixed; top: 64px; left: 16px; right: 16px; width: auto; max-height: calc(100dvh - 64px - 16px); z-index: 95;`, `.fab-dock` / `.fab-water-btn` bottom-right (`bottom: 16px; right: 16px; left: auto; transform: none; min-height: 48px; padding: 0 16px;`), and `.toast-container` (`left: 16px; right: 16px; bottom: 64px;`).

---

### `assets/js/tracker-state.js` (store, client-state)

**Analog:** `assets/js/tracker-state.js` (self)

**View Initialization & `window.TrackerApp` Export Pattern** (`assets/js/tracker-state.js`, lines 164-186 & 833-851):
```javascript
  function getDefaultViewForOrientation() {
    // ...
    return isPortrait ? 'grid' : 'table';
  }

  const initialView = getDefaultViewForOrientation();

  const state = {
    projects: [],
    clients: [],
    currentView: initialView,
    lastListView: initialView,
    hasManualViewSelection: false,
    // ...
  };
```
Add `TRACKER_VIEW_SESSION_KEY` (`'luminosity:tracker:view'`), `VALID_TRACKER_VIEWS` (`['table', 'grid', 'stats', 'clients']`), and hash-to-view mapping (`#analytics` <-> `'stats'`, `#table` <-> `'table'`, `#grid` <-> `'grid'`, `#clients` <-> `'clients'`) alongside `getPersistedView()` / `persistActiveView(view)` helpers, and expose them on `window.TrackerApp`. Also add `soundToggleBtn: '#soundToggleBtn'` and `mobileInvoiceNavBtn: '#mobileInvoiceNavBtn'` to `DOM_SELECTORS`.

---

### `assets/js/tracker-modals.js` (controller, CRUD + cross-page-handoff)

**Analog:** `assets/js/tracker-modals.js` (self)

**Cross-Page Invoice Handoff Pattern** (`assets/js/tracker-modals.js`, lines 46-90):
```javascript
  window.slideTransitionToInvoice = function (e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const curtain = document.getElementById('slideCurtain');
    if (curtain) curtain.classList.add('active');
    setTimeout(() => {
      window.location.href = 'invoices.html';
    }, 360);
  };

  window.openInInvoiceGenerator = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    // ... builds payload ...
    try {
      const incomingLsKey = (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function')
        ? window.LuminosityAuth.getUserStorageKey('invoiceApp:incoming_project')
        : 'invoiceApp:incoming_project';
      if (incomingLsKey) {
        localStorage.setItem(incomingLsKey, JSON.stringify(payload));
      }
      sessionStorage.setItem('invoiceApp:incoming_project', JSON.stringify(payload));
    } catch (e) {}
    window.slideTransitionToInvoice();
  };
```
Update `payload` to include `stagedAt: Date.now()` (`QOL-04`), and play `window.LuminosityAudio?.play('nav')` in `slideTransitionToInvoice` (and `'save'` / `'delete'` on payment save/delete in lines 444, 455, 658, 673, 684 and project delete/reset in lines 772, 788).

---

### `assets/js/tracker-io.js` (utility, file-I/O)

**Analog:** `assets/js/tracker-io.js` (self)

**Export Success Pattern** (`assets/js/tracker-io.js`, lines 182-199 & 262-274):
```javascript
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    // ... triggers download ...
    showToast(`Exported backup with ${summaryParts.join(' & ')}`, 'success');
    closeAllModalsInternal();
```
Trigger `window.LuminosityAudio?.play('export')` after successful `exportStudioBackup()` and `exportProjectsCsv()`, and `'save'` after successful merge/replace backup import (`#mergeBtn.onclick` / `#replaceBtn.onclick`, lines 396-436).

---

### `assets/js/tracker-reminders.js` (controller, event-driven)

**Analog:** `assets/js/tracker-reminders.js` (self)

**Tray Open & Acknowledge Pattern** (`assets/js/tracker-reminders.js`, lines 122-134 & 163-182):
```javascript
  function toggleRemindersTray(forceOpen) {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !state.isRemindersTrayOpen;
    state.isRemindersTrayOpen = next;
    if (dom.remindersTray) {
      dom.remindersTray.hidden = !next;
    }
    if (dom.remindersBtn) {
      dom.remindersBtn.setAttribute('aria-expanded', String(next));
    }
    if (next) {
      renderReminders();
    }
  }
```
Play `window.LuminosityAudio?.play('reminder')` when opening the tray (`next === true`) and on `acknowledgeReminder(...)` (`lines 174-181`).

---

### `assets/js/tracker-app.js` (controller, event-driven)

**Analog:** `assets/js/tracker-app.js` (self) & `assets/js/tracker-render.js` (`syncActiveViewUI`)

**View Switch, Navigation & Boot Pattern** (`assets/js/tracker-app.js`, lines 158-210, 472-474, 666-672, 842-843):
```javascript
  // View & Filter Toggles
  $('#viewToggleBtn')?.addEventListener('click', () => {
    state.hasManualViewSelection = true;
    if (state.currentView === 'stats' || state.currentView === 'clients') {
      state.currentView = state.lastListView;
    } else {
      state.currentView = state.currentView === 'table' ? 'grid' : 'table';
      state.lastListView = state.currentView;
    }
    renderAll();
  });
```
```javascript
  $('#rightInvoiceStrip')?.addEventListener('click', e => {
    if (window.slideTransitionToInvoice) window.slideTransitionToInvoice(e);
  });
```
```javascript
  syncActiveViewUI();
  bootTracker();
```
Wire `#mobileInvoiceNavBtn` to `window.slideTransitionToInvoice`, bind `#soundToggleBtn` via `window.LuminosityAudio?.bindToggleButton(...)`, sync `state.currentView` with `window.location.hash` + `sessionStorage` (`hashchange` listener + view toggle + number keys `1`-`4`), and emit `'save'` on `dom.projectForm` submit (`lines 125-131`) and `'nav'` on view switches.

---

### `invoices.html` (entry-point, UI-shell)

**Analogs:** `invoices.html` (self) & `tracker.html` (header controls)

**Brand & Utility Bar Pattern** (`invoices.html`, lines 63-66 & 160-176):
```html
  <div class="shell">
    <!-- ================= STAGE (INVOICE PREVIEW / SHEET ON LEFT) ================= -->
    <main class="stage">
```
```html
      <div class="brand">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="brand-mark">
            <img src="assets/images/logo-dark.png" alt="Luminosity Logo" class="brand-logo-img">
          </div>
          <div>
            <div class="brand-name">LUMINOSITY</div>
            <div class="brand-sub">Invoice Generator</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-left:auto;">
          <button type="button" id="logoutBtn" class="btn btn-ghost" ...>
```
Per `04-UI-SPEC.md`:
- Load `<script src="assets/js/audio.js"></script>` in `<head>`.
- Insert sticky `#mobileModeBar` inside `.shell` before `.stage` containing `#mobileTrackerNavBtn` (`<a href="tracker.html">`), segmented `role="tablist"` (`#mobileModeControlsBtn`, `#mobileModePreviewBtn`), and a mirrored `[data-sound-toggle]` speaker button.
- Add `#sidebarTrackerNavBtn` (`Tracker`) and `#soundToggleBtn` in `.sidebar .brand` actions, add `aria-label`s to `#btnRegenId` (`"Regenerate invoice number"`), and add a `View Saved Invoices` button in `#panel-database` (`#btnViewSavedInvoices`) for mobile `Controls` -> `A4 Preview`/`Database` switching.

---

### `assets/css/invoices.css` (stylesheet, responsive-layout)

**Analogs:** `assets/css/invoices.css` (self) & `assets/css/tracker.css` (`44px` touch controls & dark obsidian tokens)

**Responsive Layout & Sheet Scaling Pattern** (`assets/css/invoices.css`, lines 673-686, 963-974, 1068-1102):
```css
    .sheet-wrap {
      width: 100%;
      display: flex;
      justify-content: center;
    }

    .sheet {
      width: 900px;
      max-width: 100%;
      background: var(--paper);
      box-shadow: 0 20px 50px rgba(30, 25, 15, 0.18), 0 2px 8px rgba(30, 25, 15, 0.06);
      color: #232323;
      font-family: 'Urbanist', sans-serif;
    }
```
```css
    .db-table-wrap {
      background: var(--paper);
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(30, 25, 15, 0.1);
    }
```
```css
    @media (max-width:980px) {
      .shell {
        grid-template-columns: 1fr;
      }
      .sidebar {
        position: relative;
        height: auto;
        max-height: 60vh;
      }
      .stage {
        height: auto;
      }
    }
```
Replace the `@media (max-width:980px)` / `@media (max-width:640px)` rules with the Phase 4 `<= 900px` contract from `04-UI-SPEC.md`:
- Hide `#mobileModeBar` above `900px`; at `<= 900px`, hide `.left-edge-strip`, set `.shell` to `grid-template-columns: 1fr; min-height: 100dvh; background: #12100e;`, show `#mobileModeBar` (`position: sticky; top: 0; z-index: 50;`), and toggle `.sidebar` vs `.stage` cleanly via `body[data-mobile-mode="controls" | "preview"]` (or `.shell.mobile-mode-preview` / `.shell.mobile-mode-controls`).
- Scale `#sheet` proportionally (`width: 900px; max-width: none; transform: scale(var(--sheet-scale, 1)); transform-origin: top center;`) inside `.sheet-wrap` (`overflow: hidden`) so A4 print proportions stay exact with zero horizontal overflow, while keeping `@media print` resetting `transform: none !important;` and hiding `#mobileModeBar`.
- Enable `.db-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }` and enforce `min-width: 44px; min-height: 44px;` on `.tab-btn`, `#btnRegenId`, `.remove-item`, `.db-link`, `#mobileModeControlsBtn`, `#mobileModePreviewBtn`, `#mobileTrackerNavBtn`, and `#soundToggleBtn`.

---

### `assets/js/invoices.js` (controller, CRUD + file-I/O)

**Analog:** `assets/js/invoices.js` (self)

**Reload-Safe `incoming_project` Hydration Pattern** (`assets/js/invoices.js`, lines 1332-1341 & 1442-1518):
```javascript
      window.slideTransitionToTracker = function(e) {
        if (e) e.preventDefault();
        document.body.style.transform = 'translateX(100vw)';
        // ...
        setTimeout(() => {
          window.location.href = 'tracker.html';
        }, 380);
      };
```
```javascript
          // Check for incoming project from Project Tracker
          let incomingProject = null;
          try {
            const incomingLsKey = getScopedStorageKey('invoiceApp:incoming_project');
            const incomingRaw = sessionStorage.getItem('invoiceApp:incoming_project') ||
              (incomingLsKey ? localStorage.getItem(incomingLsKey) : null);
            if (incomingRaw) {
              incomingProject = JSON.parse(incomingRaw);
              if (incomingLsKey) localStorage.removeItem(incomingLsKey);
              sessionStorage.removeItem('invoiceApp:incoming_project');
            }
          } catch(e) {}
```
**Crucial `QOL-04` fix in `init()`:**
1. Read `invoiceApp:incoming_project` (preferring user-scoped `localStorage` `stagedAt` payload or `sessionStorage` mirror) **without** removing it before persistence.
2. After hydrating `invoice` and matching `savedClients`, call `const draftCommitted = await storeSet('invoice:draft', JSON.stringify(invoice));`.
3. Only after `draftCommitted` resolves (`true` — or local `localStorage` write succeeds if offline), remove `invoiceApp:incoming_project` from `localStorage` and `sessionStorage`. If cloud sync fails, show the `04-UI-SPEC.md` notice without dropping the draft.
4. Add `flushPendingDraftSave()` before `slideTransitionToTracker()` so navigating back to `tracker.html` via `#leftTrackerStrip`, `#sidebarTrackerNavBtn`, or `#mobileTrackerNavBtn` never loses an unsaved debounced edit.
5. Add `setMobileMode('controls' | 'preview')` + `updateMobileSheetScale()` (updating `--sheet-scale` and `.sheet-wrap` height on `resize` and preview activation), plus `LuminosityAudio?.play(...)` cues on `saveCurrentInvoiceToHistory()`, `deleteInvoiceById()`, `exportInvoiceAsPDF()`, `exportAllToCsv()`, `exportDatabaseBackup()`, `switchTab()`, and `slideTransitionToTracker()`.

---

## Shared Patterns

### Audio Synthesizer & Synchronized Mute Toggle
**Source:** `assets/js/audio.js` (`window.LuminosityAudio`) + `assets/js/db.js` lines 302-304 (`CustomEvent` pattern)
**Apply to:** `index.html`, `tracker.html`, `assets/js/tracker-app.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-reminders.js`, `invoices.html`, `assets/js/invoices.js`
- Single shared module `assets/js/audio.js` exposes `window.LuminosityAudio` (`isEnabled`, `setEnabled`, `toggle`, `play`, `unlock`, `bindToggleButton`).
- Every page calls `window.LuminosityAudio?.bindToggleButton(...)` on `[data-sound-toggle], #soundToggleBtn` and listens to `'studio:audio-change'` so `aria-pressed`, `aria-label`, `title`, and active gold styling stay synced.

### 44px Accessible Interactive Touch Targets
**Source:** `index.html` lines 215-227 (`.toggle-pass-btn`) and `assets/css/tracker.css` lines 487-500 (`.btn-icon-bell`)
**Apply to:** `index.html`, `admin.html`, `tracker.html`, `assets/css/tracker.css`, `invoices.html`, `assets/css/invoices.css`
- Every standalone icon control (`#soundToggleBtn`, `#togglePassBtn`, `#remindersBtn`, `#remindersCloseBtn`, `#shortcutsBtn`, `#resetBtn`, `#btnRegenId`, `.remove-item`, `.modal-close`) and mobile navigation/row control (`#mobileInvoiceNavBtn`, `#mobileTrackerNavBtn`, `#sidebarTrackerNavBtn`, `#mobileModeControlsBtn`, `#mobileModePreviewBtn`, `.row-actions .btn`, `.card-actions .btn`, `.db-link`) enforces `min-width: 44px; min-height: 44px;` on mobile (`<= 900px` / `<= 860px` / `<= 680px`) and carries an explicit `aria-label`.

### Cross-Page Slide Transition & Navigation Pills
**Source:** `assets/js/tracker-modals.js` lines 46-56 & `assets/js/invoices.js` lines 1332-1341
**Apply to:** `tracker.html`, `assets/js/tracker-app.js`, `assets/js/tracker-modals.js`, `invoices.html`, `assets/js/invoices.js`
- Keep desktop edge strips (`#rightInvoiceStrip`, `#leftTrackerStrip`) on desktop and hide them on mobile (`<= 860px` in Tracker, `<= 900px` in Invoice Studio), pairing them with always-visible header/bar links (`#mobileInvoiceNavBtn` in `tracker.html`, `#mobileTrackerNavBtn` & `#sidebarTrackerNavBtn` in `invoices.html`) wired to the exact same `slideTransitionToInvoice` / `slideTransitionToTracker` handlers.

---

## No Analog Found

Files or subsystems with no close codebase analog (planner should follow `04-CONTEXT.md` and `04-UI-SPEC.md` directly):

| File / Subsystem | Role | Data Flow | Reason |
|------------------|------|-----------|--------|
| `assets/js/audio.js` (Web Audio oscillator/gain envelope synthesis) | utility | event-driven | No Web Audio API / `AudioContext` code exists anywhere in the repository yet (structural IIFE and `CustomEvent` patterns come from `assets/js/auth.js` and `assets/js/db.js`). |

---

## Metadata

**Analog search scope:** Root HTML entry points (`index.html`, `admin.html`, `tracker.html`, `invoices.html`), stylesheets (`assets/css/tracker.css`, `assets/css/invoices.css`), and tracked client scripts (`assets/js/auth.js`, `assets/js/db.js`, `assets/js/tracker-*.js`, `assets/js/invoices.js`) via `git ls-files`.
**Files scanned:** 15
**Pattern extraction date:** 2026-12-17
