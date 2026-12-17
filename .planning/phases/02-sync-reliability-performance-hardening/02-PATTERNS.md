# Phase 02: Sync Reliability, Performance & Hardening - Pattern Map

**Mapped:** 2026-12-17
**Files analyzed:** 11
**Analogs found:** 11 / 11 (delegated event pattern from `admin.html` for `SEC-02`; self/module analogs for `SEC-03` CSV hardening, CSS button resets, and `FIX-02`–`FIX-11` / `SEC-01` verification)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `tracker.html` | view (workspace shell) | event-driven / CRUD | `admin.html` (no-inline-`onclick` HTML + `aria-label` modal close) & `tracker.html` | exact |
| `assets/css/tracker.css` | stylesheet (workspace primitives) | styling / presentation | `admin.html` (`<style>` `.modal-close` 44px target & focus rings) & `assets/css/tracker.css` | exact |
| `assets/js/tracker-render.js` | view renderer (table/grid/stats) | transform / event-driven | `admin.html` (`renderUsersTable()` with `escapeHTML` + `data-*`) | exact |
| `assets/js/tracker-modals.js` | controller / modal renderer | CRUD / event-driven | `admin.html` (`renderUsersTable()` + modal action controls) | exact |
| `assets/js/tracker-io.js` | service / file-I/O (JSON & CSV) | file-I/O / batch | `assets/js/invoices.js` (`csvEscape()` + `URL.revokeObjectURL`) & `admin.html` (`data-action`) | exact |
| `assets/js/tracker-app.js` | controller (bootstrap & event delegation) | event-driven / CRUD | `admin.html` (`dom.usersTableBody.addEventListener('click', ...)` `closest('[data-action]')`) | exact |
| `invoices.html` | view (invoice studio shell) | event-driven / CRUD | `admin.html` (no-inline-`onclick` HTML) & `invoices.html` | exact |
| `assets/js/invoices.js` | controller (invoice engine, PDF & CSV) | file-I/O / CRUD | `assets/js/invoices.js` (self: `csvEscape`, `isSafeLogoDataUrl`, `exportInvoiceAsPDF`) | exact |
| `assets/js/tracker-state.js` | state & storage facade (verify-only) | CRUD / transform | `assets/js/tracker-state.js` (self) | exact |
| `assets/js/db.js` | repository (cloud sync & local cache, verify-only) | CRUD + streaming (Realtime) | `assets/js/db.js` (self) | exact |
| `supabase-schema.sql` | migration (DDL, RLS, transactional RPCs, verify-only) | batch / DDL | `supabase-schema.sql` (self) | exact |

---

## Pattern Assignments

### `tracker.html` (view, event-driven / CRUD)

**Analog:** `admin.html` (lines 465, 498, 590-592, 620-622, 625-628) + `tracker.html` (self)

**Zero inline `onclick` + accessible icon buttons pattern** (`admin.html` lines 590-592, 620-628):
```html
        <button type="button" class="modal-close" id="closeResetModalBtn" aria-label="Close dialog" title="Close dialog">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
```
```html
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="cancelDeleteUserBtn">Keep User</button>
        <button type="button" class="btn btn-danger" id="confirmDeleteUserBtn">Confirm Delete</button>
      </div>
```

**Exact `onclick` sites in `tracker.html` to refactor (`SEC-02`):**
- Line 65: `<a href="invoices.html" class="right-edge-strip" id="rightInvoiceStrip" onclick="window.slideTransitionToInvoice(event)" ...>` -> remove `onclick`, bind `#rightInvoiceStrip` click listener in `assets/js/tracker-app.js`.
- Lines 180, 221: `#tableCompletedToggleBtn`, `#gridCompletedToggleBtn` (`onclick="window.toggleCompletedProjects()"`) -> replace with `data-action="toggle-completed-projects"` (or direct ID listeners in `tracker-app.js`).
- Lines 339–345: 7 `<span class="preset-chip" onclick="window.addPresetExpense('...')">` -> convert to `<button type="button" class="preset-chip" data-action="add-preset-expense" data-preset="...">` inside `.expense-presets-bar`.
- Lines 381, 468: `#paymentLedgerModalOverlay` close buttons (`onclick="window.closePaymentLedger()"`) -> `data-action="close-payment-ledger"` + `aria-label="Close dialog"` on `.modal-close`.
- Line 494: `#paymentsModalOverlay` `.modal-close` (`onclick="window.closePaymentsModal()"`) -> add `type="button"`, `aria-label="Close dialog"`, `data-action="close-payments-modal"`.
- Lines 525, 573, 574, 579: `#invoiceModalOverlay` buttons (`closeInvoiceModal()`, `openCurrentInInvoiceGenerator()`, `window.print()`) -> `data-action="close-invoice-modal"`, `data-action="open-current-invoice-generator"`, `data-action="print-invoice-summary"`, plus `aria-label="Close dialog"` on `.modal-close`.
- Lines 591, 622: `#dataModalOverlay` and `#shortcutsModalOverlay` `.modal-close` (`onclick="window.closeAllModals()"`) -> `data-action="close-all-modals"` + `aria-label="Close dialog"`.
- Also add `aria-label="Close dialog"` on `#modalCloseBtn` (line 307) and `aria-label="Clear search"` on `#searchClearBtn` (line 151) per `02-UI-SPEC.md`.

---

### `assets/css/tracker.css` (stylesheet, presentation)

**Analog:** `admin.html` (lines 400-407) + `assets/css/tracker.css` (lines 210-215, 239-245, 294-298, 320-324, 412-413, 437-442)

**Accessible `.modal-close` sizing pattern** (`admin.html` lines 400-407):
```css
  .modal-close {
    min-width: 44px; min-height: 44px;
    background: transparent; border: none; color: var(--text-secondary);
    cursor: pointer; border-radius: var(--radius-sm);
    display: inline-flex; align-items: center; justify-content: center;
    transition: color 0.15s, background-color 0.15s;
  }
```

**Existing button/control styles in `assets/css/tracker.css` to update (lines 294-295, 320-321, 412-413, 437-442):**
```css
  /* Payment Progress Mini Bar (line 294) */
  .pay-progress-mini { display: flex; flex-direction: column; gap: 4px; min-width: 130px; cursor: pointer; padding: 4px 6px; border-radius: var(--radius-sm); transition: background 0.15s; }
  /* Expense accordion title (line 320) */
  .expense-breakdown-title { font-family: var(--font-mono); font-size: 10px; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.05em; display: flex; justify-content: space-between; align-items: center; cursor: pointer; user-select: none; }
  /* Preset chip (line 437) */
  .preset-chip {
    font-family: var(--font-mono); font-size: 10.5px; padding: 3px 8px; border-radius: var(--radius-full);
    background: rgba(255,255,255,0.04); border: 1px solid var(--border-subtle); color: var(--text-secondary);
    cursor: pointer; transition: all 0.15s; user-select: none;
  }
```
- **What to update (`02-UI-SPEC.md` Section 1):**
  - `.pay-progress-mini`: add `<button type="button">` reset (`background: transparent; border: none; text-align: left; width: 100%; font: inherit; color: inherit;`).
  - `.expense-breakdown-title`: add `<button type="button">` reset (`background: transparent; border: none; width: 100%; padding: 0; font: inherit; text-align: left;`).
  - `.preset-chip`: preserve pill styling when changed from `<span>` to `<button type="button">` (`font: inherit` override safety; keep `font-family: var(--font-mono); font-size: 10.5px;`).
  - Add `:focus-visible` `outline: 2px solid var(--accent); outline-offset: 2px;` on `.pay-progress-mini`, `.expense-breakdown-title`, `.preset-chip`, `.status-square-trigger`, `.status-nav-square`, `.modal-close`, `.btn-icon-del`.
  - Ensure standalone `.modal-close` meets `min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center;` (`02-UI-SPEC.md` Spacing Exceptions).

---

### `assets/js/tracker-render.js` (view renderer, transform / event-driven)

**Analog:** `admin.html` (lines 692-696, 811-837)

**Escaped `data-*` attribute template pattern** (`admin.html` lines 811-837):
```javascript
    dom.usersTableBody.innerHTML = state.users.map(function (u) {
      const safeId = escapeHTML(u.id);
      const safeHandle = escapeHTML(u.studioUserId);
      ...
      return (
        '<tr>' +
          ...
          '<td>' +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn-sm" data-action="reset-password" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '">Reset Password</button>' +
              '<button type="button" class="btn btn-sm" data-action="toggle-status" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '" data-is-active="' + (u.isActive ? 'true' : 'false') + '">' + toggleLabel + '</button>' +
              '<button type="button" class="btn btn-sm btn-danger" data-action="delete-user" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '">Delete User</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
```

**Exact `onclick` sites in `assets/js/tracker-render.js` to refactor (`SEC-02`):**
- Lines 37-47 (`renderStatusPickerHTML`):
  - Line 39: replace `onclick="window.toggleStatusNavbar(event,'${cid}')"` with `data-action="toggle-status-navbar" data-picker-id="${escapeHTML(cid)}" aria-label="Change project status"` (and escape `st.label` in `title`).
  - Lines 41-44: replace `onclick="window.updateProjectStatus('${p.id}','...')"` with `data-action="update-project-status" data-project-id="${safeId}" data-status="upcoming"` (and `ongoing`, `pending`, `completed`), plus `aria-label="Set status to ..."` and `id="statusNav_${escapeHTML(cid)}"`.
- Lines 71 & 135 (`pay-progress-mini`):
  - Convert `<div class="pay-progress-mini" onclick="window.openPaymentRecorder('${p.id}')" ...>` to `<button type="button" class="pay-progress-mini" data-action="open-payment-recorder" data-project-id="${safeId}" title="Click to view &amp; record payments">`.
- Lines 85-89 (table row actions) & Lines 157-161 (grid card actions):
  - Replace all 5 `onclick="window.*('${p.id}')"` with `type="button"` + `data-action="open-invoice-generator" | "open-payment-recorder" | "duplicate-project" | "edit-project" | "delete-project"` + `data-project-id="${safeId}"`, plus `aria-label="Duplicate project"` / `aria-label="Delete project"` on icon-only table row buttons (lines 87, 89).
- Line 123 (`.expense-breakdown-title`):
  - Convert `<div class="expense-breakdown-title" onclick="window.toggleExpenseAccordion(this)">` to `<button type="button" class="expense-breakdown-title" data-action="toggle-expense-accordion" aria-expanded="true">`.
- Lines 471-475 (`window.toggleExpenseAccordion`):
  - Update `aria-expanded` alongside `.collapsed` / `.hidden-exp`: `titleEl.setAttribute('aria-expanded', String(!isCollapsed));`.
- Also verify `FIX-08` on lines 271 & 315-318 (`\u2022` bullet readout & pie chart slice/legend hover handlers).

---

### `assets/js/tracker-modals.js` (controller / modal renderer, CRUD / event-driven)

**Analog:** `admin.html` (lines 811-837, 1078-1094) + `assets/js/tracker-modals.js` (lines 245-680)

**Dynamic modal row `data-*` pattern** (apply `admin.html` lines 812, 830-832):
- Line 279 (`openPaymentRecorder` history row):
  - Replace `onclick="window.deletePaymentRecord('${p.id}','${r.id}')"` with `data-action="delete-payment-record" data-project-id="${safeId}" data-payment-id="${safePayId}" aria-label="Delete payment record"`.
- Lines 451-532 (`renderPaymentsModal` receivables window):
  - Line 451: `data-pay-id="${safeId}"`.
  - Line 452: replace `onclick="window.togglePayProjectDetails('${p.id}')"` with `data-action="toggle-pay-project-details" data-project-id="${safeId}"`.
  - Line 504: replace `onclick="window.winDeletePay('${p.id}','${r.id}')"` with `data-action="win-delete-pay" data-project-id="${safeId}" data-payment-id="${safePayId}" aria-label="Delete payment record"`.
  - Lines 510-515: escape `p.id` in `id="winAmt_${safeId}"` etc. (and look up inputs via `card.querySelector(...)` or `document.getElementById('winAmt_' + id)` safely).
  - Line 516: replace `onclick="window.winAddPayment('${p.id}')"` with `data-action="win-add-payment" data-project-id="${safeId}"`.
  - Line 519: replace `onclick="window.quickSettleProject('${p.id}')"` with `data-action="quick-settle-project" data-project-id="${safeId}"`.
  - Line 523: replace `onclick="window.openInInvoiceGenerator('${p.id}')"` with `data-action="open-invoice-generator" data-project-id="${safeId}"`.
  - Line 526: replace `onclick="window.openInvoiceSummary('${p.id}')"` with `data-action="open-invoice-summary" data-project-id="${safeId}"`.
  - Line 529: replace `onclick="window.closePaymentsModal();window.openEditProject('${p.id}');"` with `data-action="edit-from-payments" data-project-id="${safeId}"`.
- Lines 671-674 (`confirmDeleteProject`):
  - Replace `onclick="window.closeAllModals()"` and `onclick="window.executeDelete('${id}')"` with `type="button"` + `data-action="close-all-modals"` and `data-action="execute-delete" data-project-id="${escapeHTML(id)}"`.
- Line 197 (`addExpenseItemRow`):
  - Add `aria-label="Remove expense item"` on `.btn-icon-del` alongside `title="Remove"`.
- Retain `window.*` functions (`window.openEditProject`, `window.confirmDeleteProject`, `window.openPaymentRecorder`, `window.deletePaymentRecord`, `window.togglePayProjectDetails`, `window.winDeletePay`, `window.winAddPayment`, `window.quickSettleProject`, `window.openInInvoiceGenerator`, `window.openInvoiceSummary`, `window.executeDelete`, `window.executeReset`, `window.closeAllModals`, `window.slideTransitionToInvoice`, etc.) on `window`.

---

### `assets/js/tracker-io.js` (service / file-I/O, batch)

**Analog:** `assets/js/invoices.js` (lines 867-941 `csvEscape` & `exportInvoicesCsv`) + `admin.html` (lines 830-832 `data-action`)

**Current CSV export pattern** (`assets/js/tracker-io.js` lines 208-245):
```javascript
    const rows = state.projects.slice().sort(compareProjectsByIdOrder).map(p => {
      ...
      return [
        `PROJECT-${seqMap.get(p.id) || '001'}`,
        `"${(p.title || '').replace(/"/g, '""')}"`,
        start || 'N/A',
        end || 'N/A',
        (STATUS[p.status] || STATUS.upcoming).label,
        quoted,
        paid,
        remaining,
        expenses,
        profit,
        `"${(p.deliverables || '').replace(/"/g, '""')}"`,
        `"${paySummary.replace(/"/g, '""')}"`
      ].join(',');
    });
```
**`SEC-03` CSV formula neutralization pattern to add:**
```javascript
  const CSV_FORMULA_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

  function csvSafeCell(val) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
    let str = String(val === undefined || val === null ? '' : val);
    if (CSV_FORMULA_RE.test(str)) {
      str = "'" + str;
    }
    return '"' + str.replace(/"/g, '""') + '"';
  }
```
- Apply `csvSafeCell(...)` to every cell in `headers` and `rows` (so finite numeric cells `quoted`, `paid`, `remaining`, `expenses`, `profit` remain unprefixed numeric literals while all string/date/summary cells are formula-neutralized and RFC-4180 quoted). Note: negative numbers (e.g., negative `profit`) stay numeric (`typeof val === 'number' && Number.isFinite(val)`), whereas formula strings like `"-1+1"`, `"=cmd|..."`, `"+1+1"`, `"@SUM(A1)"`, `" =1+1"`, `"\t=1"` get prefixed with `'`.
- **Line 275 (`handleBackupFileChange` confirmation buttons):**
  - Replace `onclick="window.closeAllModals()"` with `<button type="button" class="btn btn-ghost" data-action="close-all-modals">Cancel</button>`, and add `type="button"` on `#mergeBtn` / `#replaceBtn`.

---

### `assets/js/tracker-app.js` (controller, event-driven / CRUD)

**Analog:** `admin.html` (lines 1078-1094)

**Delegated click listener pattern** (`admin.html` lines 1078-1094):
```javascript
  dom.usersTableBody.addEventListener('click', function (event) {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const userId = btn.getAttribute('data-user-id') || '';
    const studioUserId = btn.getAttribute('data-studio-id') || '';
    if (!userId) return;

    if (action === 'reset-password') {
      openResetPasswordModal(userId, studioUserId);
    } else if (action === 'toggle-status') {
      const currentActive = btn.getAttribute('data-is-active') !== 'false';
      handleStatusToggle(btn, userId, studioUserId, currentActive);
    } else if (action === 'delete-user') {
      openDeleteUserModal(userId, studioUserId);
    }
  });
```
**Adaptation for `assets/js/tracker-app.js`:**
- **Container attachment points (`02-UI-SPEC.md` Section 1):**
  1. `#rightInvoiceStrip`: direct `'click'` listener calling `window.slideTransitionToInvoice(e)`.
  2. `#tableView` & `#gridView` (covers main rows/cards AND `#tableCompletedSection` / `#gridCompletedSection` toggle buttons & archived rows): delegated `'click'` listener matching `e.target.closest('[data-action]')` inside container, dispatching:
     - `toggle-completed-projects` -> `window.toggleCompletedProjects()`
     - `toggle-status-navbar` -> `window.toggleStatusNavbar(e, btn.dataset.pickerId)`
     - `update-project-status` -> `window.updateProjectStatus(btn.dataset.projectId, btn.dataset.status)`
     - `open-payment-recorder` -> `window.openPaymentRecorder(btn.dataset.projectId)`
     - `open-invoice-generator` -> `window.openInInvoiceGenerator(btn.dataset.projectId)`
     - `duplicate-project` -> `window.duplicateProject(btn.dataset.projectId)`
     - `edit-project` -> `window.openEditProject(btn.dataset.projectId)`
     - `delete-project` -> `window.confirmDeleteProject(btn.dataset.projectId)`
     - `toggle-expense-accordion` -> `window.toggleExpenseAccordion(btn)`
  3. `#dropletOverlay`: delegated `'click'` for `[data-action="add-preset-expense"]` -> `window.addPresetExpense(btn.dataset.preset)`.
  4. `#paymentLedgerModalOverlay`: delegated `'click'` for `close-payment-ledger` & `delete-payment-record` (`btn.dataset.projectId`, `btn.dataset.paymentId`).
  5. `#paymentsModalOverlay`: delegated `'click'` for `close-payments-modal`, `toggle-pay-project-details`, `win-delete-pay`, `win-add-payment`, `quick-settle-project`, `open-invoice-generator`, `open-invoice-summary`, `edit-from-payments`.
  6. `#invoiceModalOverlay`: delegated `'click'` for `close-invoice-modal`, `open-current-invoice-generator`, `print-invoice-summary` (`window.print()`).
  7. `#confirmModalOverlay`, `#dataModalOverlay`, `#shortcutsModalOverlay`: delegated `'click'` for `close-all-modals`, `execute-delete` (`btn.dataset.projectId`), `execute-reset` (`window.executeReset()`).
- **Lines 343-346 (`#resetBtn` confirm modal):**
  - Replace `onclick="window.closeAllModals()"` and `onclick="window.executeReset()"` with `type="button"` + `data-action="close-all-modals"` and `data-action="execute-reset"`.
- **Verification target (`FIX-05`):** Lines 218-237 (`searchDebounceTimer` 150ms debounce, `#searchClearBtn` synchronous toggle & immediate clear/focus).

---

### `invoices.html` (view, event-driven / CRUD)

**Analog:** `admin.html` (no-inline-`onclick` HTML) + `invoices.html` (self)

**Exact `onclick` site in `invoices.html` (line 37):**
```html
  <a href="tracker.html" class="left-edge-strip" id="leftTrackerStrip" onclick="window.slideTransitionToTracker(event)" title="Click to Slide into Project Tracker">
```
- **What to change (`SEC-02`):** Remove `onclick="window.slideTransitionToTracker(event)"` from `#leftTrackerStrip` and attach the `'click'` listener in `assets/js/invoices.js` (while retaining `window.slideTransitionToTracker`).

---

### `assets/js/invoices.js` (controller, file-I/O / CRUD)

**Analog:** `assets/js/invoices.js` (self)

**Current CSV export pattern** (`assets/js/invoices.js` lines 867-941):
```javascript
      function csvEscape(val) {
        const str = String(val === undefined || val === null ? '' : val);
        return '"' + str.replace(/"/g, '""') + '"';
      }
```
```javascript
          const row = [
            item.id,
            (inv && inv.date) || item.dateIso || item.dateDisplay || '',
            (inv && inv.billName) || item.billName || '',
            (inv && inv.billCompany) || '',
            (inv && inv.billPhone) || '',
            (inv && inv.billEmail) || '',
            (inv && inv.project) || item.project || '',
            subtotal,
            discount,
            advance,
            total,
            lineItemsSummary
          ];

          rows.push(row.map(csvEscape).join(','));
```
- **What to change (`SEC-03`):** Replace/upgrade `csvEscape(val)` with `csvSafeCell(val)`:
```javascript
      const CSV_FORMULA_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

      function csvSafeCell(val) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          return String(val);
        }
        let str = String(val === undefined || val === null ? '' : val);
        if (CSV_FORMULA_RE.test(str)) {
          str = "'" + str;
        }
        return '"' + str.replace(/"/g, '""') + '"';
      }
```
- **What to change (`SEC-02`):** In `bindToolbar()` (lines 1075-1086) or `init()`, bind `document.getElementById('leftTrackerStrip')?.addEventListener('click', window.slideTransitionToTracker);` while keeping `window.slideTransitionToTracker` defined on `window` (lines 1266-1275).
- **Verification targets (`SEC-01`, `FIX-02`, `FIX-04`, `FIX-06`, `FIX-07`, `FIX-10`):**
  - `SEC-01`: `isSafeLogoDataUrl()` (lines 195-198), `renderLogoImage()` (lines 200-213), `mergeSettingsFromJson()` (lines 215-225).
  - `FIX-02`: `exportInvoicesCsv()` (lines 872-941) `URL.revokeObjectURL(url)` on line 939.
  - `FIX-04`: `exportInvoiceAsPDF()` (lines 972-1042) `suppressDraftAutosave`, `renderPreview({ skipDraftSave: true })`, `finally` restoration.
  - `FIX-06`: `exportAllDataBackup()` (lines 603-644) using `window.StudioDB.loadProjects()` + `listAllKeys()`.
  - `FIX-07`: `generateInvoiceId()` (lines 138-168) using `window.StudioDB.nextInvoiceSeq()`.
  - `FIX-10`: `saveCurrentInvoiceToHistory()` (lines 713-745) returning `Boolean(histOk && invOk)`.

---

### `assets/js/tracker-state.js` (state & storage facade — verify-only)

**Analog:** `assets/js/tracker-state.js` (self)

**Key patterns to preserve & verify against Phase 1 user-scoping:**
- `escapeHTML()` (lines 166-174) — reused across `tracker-render.js`, `tracker-modals.js` for all `data-*` attribute values.
- `getScopedStorageKey()` & `migrateLegacyLocalProjects()` (lines 392-414) — user-namespaced `projects-data` / `shoots-data`.
- `saveProject(project)` & `saveProjects()` (lines 442-488) — return boolean and surface `'Saved locally, but cloud sync failed'` toast on failure (`FIX-10`).

---

### `assets/js/db.js` (repository — verify-only)

**Analog:** `assets/js/db.js` (self)

**Key patterns to verify under Phase 1 `user_id` RLS & user-namespaced cache:**
- `FIX-03` (Tombstone deletes): `readPendingDeletes()` / `addPendingDelete()` / `removePendingDelete()` (lines 138-199), `loadProjects()` tombstone flush before remote pull (lines 867-882 & 913-918), `deleteProject()` (lines 1076-1118).
- `FIX-06` (Unified backup): `listAllKeys()` (lines 1337-1365), `storeGet()` (lines 1172-1196).
- `FIX-07` (Atomic monthly invoice seq): `nextInvoiceSeq()` (lines 1303-1335).
- `FIX-09` (Init recovery & sync serialization): `ensureReady()` (lines 336-375) resetting `initPromise` on `state.status === 'error'` and awaiting `activeSyncPromise`.
- `FIX-11` (Transactional RPCs): `replaceAllProjects()` (lines 1015-1074) calling `replace_all_projects`, `replaceInvoiceKV()` (lines 1367-1461) calling `replace_invoice_kv`, `clearAllProjectsInternal()` calling `clear_all_projects`, `storeSet()` calling `upsert_invoice_kv`, `storeDelete()` calling `delete_invoice_kv`.

---

### `supabase-schema.sql` (migration / DDL — verify-only)

**Analog:** `supabase-schema.sql` (self)

**Key patterns to verify (`FIX-07`, `FIX-11`, Phase 1 multi-tenant RLS):**
- Strict `auth.uid() = user_id` RLS policies on `public.projects`, `public.invoices`, `public.studio_kv` (lines 263-280).
- `next_invoice_seq` (lines 314-338), `clear_all_projects` (lines 341-355), `replace_all_projects` (lines 358-431), `replace_invoice_kv` (lines 434-522), `upsert_invoice_kv` (lines 525-584), `delete_invoice_kv` (lines 587-607) with `v_uid uuid := auth.uid()` guards and `authenticated` execute grants (lines 616-621).

---

## Shared Patterns

### Delegated `data-action` Event Handling (`SEC-02`)
**Source:** `admin.html` (lines 692-696, 811-837, 1078-1094)
**Apply to:** `tracker.html`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`, `invoices.html`, `assets/js/invoices.js`
```javascript
  dom.usersTableBody.addEventListener('click', function (event) {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const userId = btn.getAttribute('data-user-id') || '';
    ...
  });
```
- Always escape every interpolated attribute value with `escapeHTML(...)` (`tracker-state.js` lines 166-174) before placing it into `data-project-id="..."`, `data-payment-id="..."`, `data-picker-id="..."`, or `id="..."`.
- Use `type="button"` on every non-submit `<button>` inside HTML and template strings to avoid unintended `<form>` submission.
- Keep `window.*` public helpers intact on `window` and dispatch to them from delegated listeners.

### Spreadsheet Formula-Safe CSV Cell Formatting (`SEC-03`)
**Source:** `assets/js/invoices.js` (lines 867-941) + `02-CONTEXT.md` decision
**Apply to:** `assets/js/tracker-io.js` (`exportProjectsCsv`), `assets/js/invoices.js` (`exportInvoicesCsv`)
```javascript
  const CSV_FORMULA_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

  function csvSafeCell(val) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
    let str = String(val === undefined || val === null ? '' : val);
    if (CSV_FORMULA_RE.test(str)) {
      str = "'" + str;
    }
    return '"' + str.replace(/"/g, '""') + '"';
  }
```
- Prefix `'` on any string cell matching `/^[\s\u0000-\u001f]*[=+\-@\t\r]/` before RFC-4180 double-quote escaping.
- Leave finite numeric values (`typeof val === 'number' && Number.isFinite(val)`) unprefixed so spreadsheets retain numeric types.
- Always pair CSV/JSON Blob downloads with `URL.revokeObjectURL(url)` immediately after `a.click(); a.remove();` (`FIX-02`).

### User-Scoped Storage & Cloud Sync Resilience (`FIX-03`–`FIX-11`, `SEC-01`)
**Source:** `assets/js/db.js` & `assets/js/tracker-state.js` & `assets/js/invoices.js`
**Apply to:** Phase 2 Node/VM regression verification harness
- `localStorage` keys are scoped per active user via `LuminosityAuth.getUserStorageKey()` / `userKey()`, and `StudioDB` queries scope via `.eq('user_id', state.userId)` and `auth.uid()` RPCs.
- Zero `unsafe-inline` CSP changes in `vercel.json` for Phase 2 (locked in `02-CONTEXT.md`).

## No Analog Found

None — all 11 files in Phase 2 have exact analogs in the tracked codebase (`admin.html` for `SEC-02`, and the existing Phase 1 / quick-task implementations for `SEC-03`, `SEC-01`, and `FIX-02`–`FIX-11`).

## Metadata

**Analog search scope:** `/workspaces/Luminosity/` (`admin.html`, `tracker.html`, `invoices.html`, `assets/css/tracker.css`, `assets/js/*.js`, `supabase-schema.sql`, `vercel.json`)
**Files scanned:** 12
**Pattern extraction date:** 2026-12-17
