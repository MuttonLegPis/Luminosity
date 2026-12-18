# Phase 03: Client Directory & Shoot Reminders - Pattern Map

**Mapped:** 2026-12-17
**Files analyzed:** 13 (11 existing modified + 2 optional modular Tracker scripts)
**Analogs found:** 13 / 13 (all patterns anchored in tracked codebase analogs: `supabase-schema.sql`, `assets/js/db.js`, `tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`, `invoices.html`, `assets/js/invoices.js`, `assets/css/invoices.css`, and `admin.html`)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `supabase-schema.sql` | migration (DDL, RLS, Realtime, RPCs) | batch / DDL | `supabase-schema.sql` (self: `projects`, `invoices`, RLS, Realtime, `replace_all_projects`) | exact |
| `assets/js/db.js` | repository (Supabase CRUD + cache + Realtime) | CRUD + streaming (Realtime) | `assets/js/db.js` (self: Projects repository, tombstones, `studio_kv`, `setupRealtime`) | exact |
| `tracker.html` | view (workspace shell & modals) | event-driven / CRUD | `tracker.html` (self) & `admin.html` (modal form + `.input-error` + `44px` close) | exact |
| `assets/css/tracker.css` | stylesheet (workspace & tray primitives) | styling / presentation | `assets/css/tracker.css` (self) & `admin.html` (`.input-error`, `:disabled`) | exact |
| `assets/js/tracker-state.js` | state & storage facade | CRUD / transform | `assets/js/tracker-state.js` (self: `state`, `DOM_SELECTORS`, `loadProjects`, `saveProject`) | exact |
| `assets/js/tracker-render.js` | view renderer & view-switch sync | transform / event-driven | `assets/js/tracker-render.js` (self: `renderGrid`, `syncActiveViewUI`, `renderAll`) | exact |
| `assets/js/tracker-modals.js` | controller / modal renderer | CRUD / event-driven | `assets/js/tracker-modals.js` (self: `openNewProjectModal`, `openEditProject`, `confirmDeleteProject`) | exact |
| `assets/js/tracker-io.js` | service / file-I/O (JSON backup) | file-I/O / batch | `assets/js/tracker-io.js` (self: `exportStudioBackup`, `handleBackupFileChange`) | exact |
| `assets/js/tracker-app.js` | controller (bootstrap & event delegation) | event-driven / CRUD | `assets/js/tracker-app.js` (self: `#projectForm`, `bootTracker`, delegated `data-action`, `keydown`) | exact |
| `assets/js/tracker-clients.js` *(optional modular)* | controller / renderer (Client Directory + Client Modal) | CRUD / event-driven | `assets/js/tracker-render.js` + `assets/js/tracker-modals.js` + `admin.html` | exact |
| `assets/js/tracker-reminders.js` *(optional modular)* | service / renderer (Reminder classifier + Bell Tray) | transform / event-driven | `assets/js/tracker-render.js` (`updateHeaderBadge`) + `assets/js/tracker-app.js` (outside-click dropdown) | role-match |
| `invoices.html` | view (invoice studio sidebar & stage) | event-driven / CRUD | `invoices.html` (self: `#panel-invoice` `Bill to` `.field-group` controls) | exact |
| `assets/js/invoices.js` | controller (invoice engine & client picker) | CRUD / event-driven | `assets/js/invoices.js` (self: `bindInvoiceFields`, `applyInvoiceToForm`, `init`) | exact |

---

## Pattern Assignments

### `supabase-schema.sql` (migration, batch / DDL)

**Analog:** `supabase-schema.sql` (lines 20-44, 64, 217-307, 358-584, 609-621)

**Multi-tenant table + composite `(user_id, id)` PK + indexes pattern** (lines 21-44):
```sql
create table if not exists public.projects (
    id text not null,                                    -- e.g. 'prj_muefn48ntvpef'
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    title text not null,                                 -- Project / Shoot title
    ...
    created_at bigint default (extract(epoch from now()) * 1000)::bigint,
    updated_at bigint default (extract(epoch from now()) * 1000)::bigint,
    primary key (user_id, id)
);

alter table public.projects add column if not exists user_id uuid references auth.users(id) on delete cascade;

create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_projects_created_at on public.projects(created_at desc);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);
create index if not exists idx_projects_user_id on public.projects(user_id);
```
- **Apply to `public.clients`:** Define `id text not null`, `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, `name text not null`, `company text default ''`, `email text default ''`, `phone text default ''`, `notes text default ''`, `created_at bigint`, `updated_at bigint`, `primary key (user_id, id)`, plus `idx_clients_user_id`, `idx_clients_name`, `idx_clients_updated_at`.
- **Apply to `public.projects` and `public.invoices`:** Add idempotent nullable `client_id text default ''` (or `null`) via `alter table public.projects add column if not exists client_id text;` and `alter table public.invoices add column if not exists client_id text;` + `create index if not exists idx_projects_client_id on public.projects(user_id, client_id);` and `idx_invoices_client_id`.

**Grants, RLS & Realtime publication pattern** (lines 220-307):
```sql
revoke all on table public.projects from anon, public;
grant select, insert, update, delete on table public.projects to authenticated;
grant all privileges on table public.projects to service_role;

alter table public.projects enable row level security;
drop policy if exists "Users manage own projects" on public.projects;
create policy "Users manage own projects" on public.projects
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
```
```sql
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and tablename = 'projects'
    ) then
        alter publication supabase_realtime add table public.projects;
    end if;
```
- **Apply to `public.clients`:** Revoke `anon, public`; grant `authenticated` + `service_role`; enable RLS with `"Users manage own clients"` (`auth.uid() = user_id`); add `public.clients` to `supabase_realtime` inside the `do $$ ... end $$;` block.

**RPC update pattern (`replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`)** (lines 380-431, 473-521, 548-582):
- Include `client_id` in column lists, `jsonb_to_recordset(...) as r(..., client_id text)`, `on conflict (user_id, id) do update set ... client_id = excluded.client_id`, and `p_invoice->>'client_id'` in `upsert_invoice_kv`.
- Follow `clear_all_projects` / `replace_all_projects` (lines 341-431, 609-621) if adding `clear_all_clients()` / `replace_all_clients(p_clients jsonb)` (with `revoke all ... from anon, public;` and `grant execute ... to authenticated, service_role;`).

---

### `assets/js/db.js` (repository, CRUD + streaming Realtime)

**Analog:** `assets/js/db.js` (lines 12-114, 138-199, 249-268, 528-639, 679-1155, 1464-1484)

**Tombstone, dirty-flag, and Realtime echo-suppression pattern** (lines 12-47, 92-102, 138-199):
```javascript
  const STORAGE_PROJECTS_KEY = 'projects-data';
  const LS_PROJECTS_DIRTY_KEY = 'luminosity_projects_dirty';
  const LS_DELETED_PROJECTS_KEY = 'luminosity_deleted_projects';
  const LS_CLEAR_PENDING_KEY = 'luminosity_projects_clear_pending';

  const localProjectWrites = new Map(); // id -> updated_at
  const localProjectDeletes = new Set(); // id
```
- Mirror these exact helpers for Clients (`STORAGE_CLIENTS_KEY = 'clients-data'`, `LS_CLIENTS_DIRTY_KEY = 'luminosity_clients_dirty'`, `LS_DELETED_CLIENTS_KEY = 'luminosity_deleted_clients'`, `LS_CLIENTS_CLEAR_PENDING_KEY = 'luminosity_clients_clear_pending'`, `localClientWrites`, `localClientDeletes`), always scoped through `userKey(...)` (`luminosity:u:<uid>:<key>`).

**Schema verification pattern** (lines 249-268):
```javascript
    const checks = await Promise.all([
      client.from('projects').select('id').limit(1),
      client.from('studio_kv').select('key').limit(1),
      client.from('invoices').select('id').limit(1)
    ]);
```
- Add `client.from('clients').select('id').limit(1)` and `'clients'` in `labels` so missing `public.clients` surfaces the standard `'Schema missing: run supabase-schema.sql'` status.

**Realtime listener pattern** (lines 535-589):
```javascript
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
          const eventType = payload && payload.eventType ? payload.eventType : '';
          if (eventType === 'DELETE') {
            const oldUserId = payload.old && payload.old.user_id ? String(payload.old.user_id) : '';
            if (oldUserId && state.userId && oldUserId !== state.userId) return;
            const delId = payload.old && payload.old.id ? String(payload.old.id) : '';
            if (delId && localProjectDeletes.has(delId)) {
              localProjectDeletes.delete(delId);
              return;
            }
            ...
            window.dispatchEvent(new CustomEvent('studio:remote-project-change', {
              detail: { eventType: 'DELETE', id: delId, project: null, tabClientId: TAB_CLIENT_ID, payload }
            }));
            return;
          }
          ...
```
- Add `.on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, ...)` dispatching `studio:remote-client-change` (`{ eventType, id, client, tabClientId, payload }`) and updating the `clients-data` local cache.

**Domain mapper & CRUD pattern** (lines 684-727, 842-1154):
```javascript
  function mapDbToProject(row) {
    return {
      id: row.id,
      title: row.title || '',
      ...
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now()
    };
  }
```
- Add `clientId: row.client_id || ''` in `mapDbToProject`, `client_id: (p && p.clientId) ? String(p.clientId) : null` (or `''`) in `mapProjectToDb`, and `client_id: inv && inv.clientId ? String(inv.clientId) : null` in `buildInvoiceRow` (lines 1123-1154).
- Add `ensureClientId`, `mapDbToClient`, `mapClientToDb`, `loadClients`, `saveClient`, `saveClients`, `deleteClient`, `clearAllClients`, `replaceAllClients` mirroring `loadProjects` / `saveProject` / `saveProjects` / `deleteProject` / `clearAllProjects` / `replaceAllProjects`, and expose them on `window.StudioDB` (lines 1464-1484).

---

### `tracker.html` (view, event-driven / CRUD)

**Analog:** `tracker.html` (lines 30-154, 157-287, 302-369, 618-652) & `admin.html` (lines 536, 583-630)

**Header action button pattern** (lines 30-57):
```html
        <!-- Shortcuts Help Button -->
        <button class="btn btn-sm btn-ghost" id="shortcutsBtn" title="Keyboard Shortcuts (?)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">...</svg>
        </button>
```
- Insert `#remindersBtn` (wrapped with `#remindersTray` in a `position: relative` container or positioned directly in `.header-actions` before `#shortcutsBtn`) per `03-UI-SPEC.md`: `class="btn-icon-bell"`, `aria-label="Shoot and delivery reminders"`, `aria-expanded="false"`, `aria-controls="remindersTray"`, `aria-haspopup="dialog"`, containing 24x24 bell SVG + `<span class="reminders-badge" id="remindersBadge" hidden>0</span>`.
- Inside `#remindersTray`: header (`Shoot & Delivery Reminders` + `#remindersCloseBtn` `aria-label="Close reminders tray"`), `.segmented-group` `#reminderLeadTimeGroup` (`1d`, `3d`, `7d`, `14d` with `data-lead-days`), `#remindersList`, and `#resetDismissedRemindersBtn`.

**View switcher tab + view panel pattern** (lines 100-103, 241):
```html
        <button type="button" class="analytics-toggle-btn" id="analyticsBtn" data-view="stats" aria-pressed="false" title="Toggle Performance Analytics">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">...</svg>
          <span>Analytics</span>
        </button>
```
- Add `<button type="button" class="analytics-toggle-btn" id="viewClientsBtn" data-view="clients" aria-pressed="false" title="Client Directory (Press 4)">` next to `#analyticsBtn`.
- Add `<div id="clientsView" class="view-panel">` inside `<main class="main-content">` after `#statsView` (line 286), containing the directory header card (`Clients`, `#clientsCountBadge`, `#clientSearchInput`, `#clientSearchClearBtn`, `#addClientBtn`) and `#clientsGrid`.

**Project modal form field pattern** (lines 309-313):
```html
      <form id="projectForm">
        <div class="form-group">
          <label class="form-label" for="titleInput">Project Title / Client</label>
          <input type="text" class="form-control" id="titleInput" placeholder="e.g. Vogue — Autumn Editorial / Brand Promo Edit" required>
        </div>
```
- Prepend `<div class="form-group">` with `<label class="form-label" for="projectClientSelect">Saved Client (Optional)</label>`, `<select class="form-control" id="projectClientSelect">`, and `<div class="linked-client-hint" id="projectClientHint" hidden></div>` right above `#titleInput`.

**Client Add/Edit modal + inline validation error pattern** (`tracker.html` lines 374-383 + `admin.html` lines 536, 583-612):
```html
  <div class="modal-overlay" id="clientModalOverlay">
    <div class="modal-container" role="dialog" aria-modal="true" aria-labelledby="clientModalTitle">
      <div class="modal-head">
        <div class="modal-title" id="clientModalTitle">Add Client</div>
        <button type="button" class="modal-close" id="clientModalCloseBtn" aria-label="Close dialog">&times;</button>
      </div>
      <form id="clientForm" novalidate>
        ...
        <div class="input-error" id="clientFormError" role="alert" aria-live="polite"></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" id="clientModalCancelBtn">Discard Changes</button>
          <button type="submit" class="btn btn-primary" id="saveClientBtn">Save Client</button>
        </div>
      </form>
    </div>
  </div>
```
- Add `<div class="shortcut-row"><span>Client Directory</span><span class="kbd-key">4</span></div>` in `#shortcutsModalOverlay` (lines 624-631).
- Zero inline `onclick=` attributes anywhere in `tracker.html`.

---

### `assets/css/tracker.css` (stylesheet, presentation)

**Analog:** `assets/css/tracker.css` (lines 148-235, 301-337, 396-463, 773-796, 951-993) & `admin.html` (lines 190-200, 265, 288-305)

**Card grid & card primitives** (lines 301-318):
```css
  .projects-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 20px; }
  .project-card {
    background: var(--bg-surface); border: 1px solid var(--border-subtle);
    border-left: 4px solid var(--card-status-color, var(--border-subtle));
    border-radius: var(--radius-md); padding: 22px;
    display: flex; flex-direction: column; gap: 15px;
    transition: all 0.25s var(--ease-out); position: relative; overflow: visible;
    animation: cardAppear 0.35s var(--ease-out) both;
  }
```
- Mirror `.projects-grid` -> `.clients-grid` (`gap: 16px`) and `.project-card` -> `.client-card` (`padding: 24px; gap: 16px;`), `.client-notes` (`-webkit-line-clamp: 2; overflow-wrap: anywhere;`), `.client-card-actions` (`display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end;`), and `44px` minimum target on `.btn-icon-bell`, `#remindersCloseBtn`, `#clientSearchClearBtn`, and `[data-action="delete-client"]`.

**Dropdown/popover & segmented bar primitives** (lines 130-144, 190-196):
- Anchor `#remindersTray` (`position: absolute; top: calc(100% + 8px); right: 0; width: min(calc(100vw - 32px), 400px); max-height: 75vh; background: var(--bg-surface); border: 1px solid var(--border-highlight); border-radius: var(--radius-md); padding: 16px; z-index: 90;`) mirroring `.status-filter-menu` open animation.
- `.reminder-card` (`background: var(--bg-primary); border: 1px solid var(--border-subtle); border-left: 4px solid var(--accent); padding: 16px; border-radius: 8px;`) with `.reminder-card.is-overdue { border-left-color: var(--danger); }`.
- `.reminders-badge.is-overdue` subtle pulse animation wrapped in `@media (prefers-reduced-motion: reduce) { ... animation: none; }`.

**Inline error & disabled submit pattern** (`admin.html` lines 190-199, 265):
```css
  .input-error {
    min-height: 18px;
    margin-top: 8px;
    font-family: var(--font-mono);
    font-size: 12px; font-weight: 400; line-height: 1.45;
    color: #f87171;
    white-space: normal; word-break: break-word; overflow-wrap: anywhere;
    display: none;
  }
  .input-error.visible { display: block; }
  .btn:disabled { opacity: 0.65; cursor: not-allowed; pointer-events: none; }
```
- Add `.form-control.has-error { border-color: var(--danger); box-shadow: 0 0 0 3px rgba(192, 85, 74, 0.2); }` and `.linked-client-hint { font-family: var(--font-mono); font-size: 12px; color: var(--accent); margin-top: 6px; }`.

---

### `assets/js/tracker-state.js` (state & storage facade, CRUD / transform)

**Analog:** `assets/js/tracker-state.js` (lines 12-165, 277-310, 393-526)

**Constants, DOM selector cache, & `state` pattern** (lines 12-156):
```javascript
  const STORAGE_KEY = 'projects-data';
  const LEGACY_KEY = 'shoots-data';
  ...
  const DOM_SELECTORS = {
    projectsGrid: '#projectsGrid',
    ...
  };
  ...
  const state = {
    projects: [],
    currentView: initialView,
    ...
  };
```
- Add `CLIENTS_STORAGE_KEY = 'clients-data'`, `REMINDERS_PREFS_KEY = 'reminders:prefs'`, `DEFAULT_REMINDER_LEAD_DAYS = 3`, plus SVG icons in `ICONS` (`bell`, `user`, `mail`, `phone`, `trash`, `plus`).
- Add `state.clients = []`, `state.clientSearchQuery = ''`, `state.editingClientId = null`, `state.reminderPrefs = { leadDays: 3, dismissed: {} }`, `state.isRemindersTrayOpen = false`.
- Add new DOM IDs (`viewClientsBtn`, `clientsView`, `clientsGrid`, `clientsCountBadge`, `clientSearchInput`, `clientSearchClearBtn`, `addClientBtn`, `clientModalOverlay`, `clientForm`, `clientModalTitle`, `clientNameInput`, `clientCompanyInput`, `clientEmailInput`, `clientPhoneInput`, `clientNotesInput`, `clientFormError`, `saveClientBtn`, `projectClientSelect`, `projectClientHint`, `remindersBtn`, `remindersBadge`, `remindersTray`, `remindersList`, `reminderLeadTimeGroup`, `resetDismissedRemindersBtn`) to `DOM_SELECTORS`.

**Storage wrapper & pure filter/helper pattern** (lines 158-164, 417-489):
- Add `clientUid()` (`'cli_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)`), `getClientById(id)`, `getClientUsageCounts(clientId)` (count linked projects + cached invoices if available), `getFilteredClients()`, `loadClients(options)`, `saveClient(client)`, `saveClients()`, `loadReminderPrefs()`, `saveReminderPrefs(prefs)`, and `classifyProjectReminders(projects, prefs, todayIso)` (pure function returning `{ overdue, upcoming, activeCount, overdueCount, dismissedCount }` for `status !== 'completed'` with valid `startDate`/`endDate`).
- Expose all new constants/helpers on `window.TrackerApp`.

---

### `assets/js/tracker-render.js` (view renderer & view-switch sync, transform / event-driven)

**Analog:** `assets/js/tracker-render.js` (lines 427-472, 509-526)

**Context-aware view sync pattern** (lines 427-472):
```javascript
  function syncActiveViewUI() {
    const isStats = state.currentView === 'stats';
    const activeListMode = isStats ? state.lastListView : state.currentView;
    const toggleBtn = $('#viewToggleBtn');
    ...
    $$('.view-panel').forEach(p => p.classList.remove('active'));
    const ap = $('#' + state.currentView + 'View');
    if (ap) ap.classList.add('active');
  }
```
- Extend `syncActiveViewUI()` for `isClients = state.currentView === 'clients'`:
  - `activeListMode` stays `state.lastListView` when `isStats || isClients`.
  - Toggle `#viewClientsBtn` `.active` and `aria-pressed`.
  - Toggle `#statusFilterDropdown`, `.date-filter-group`, and project `.search-wrapper` hidden when `isClients` (`display: none` or `.hidden-for-clients`) so project filters never clutter the Clients view.
- In `renderAll()` (lines 455-472):
  - Branch `else if (state.currentView === 'clients' && T.clients)` -> `T.clients.renderClients()`.
  - Always call `T.reminders.renderReminders()` (alongside `updateHeaderBadge()`) so `#remindersBadge` and `#remindersTray` stay synchronized after any project mutation, import, or Realtime event.

---

### `assets/js/tracker-modals.js` (controller / modal renderer, CRUD / event-driven)

**Analog:** `assets/js/tracker-modals.js` (lines 58-89, 147-207, 693-754)

**Project modal open & client prefill pattern** (lines 147-207):
```javascript
  window.openNewProjectModal = function () {
    state.editingId = null;
    dom.modalTitle.textContent = 'New Project';
    dom.projectForm.reset();
    ...
  };
```
- Populate `#projectClientSelect` options (sorted alphabetically by `name`, formatted `{Name} — {Company}` or `{Name}`) whenever opening New/Edit/Duplicate Project modal.
- Track `lastAutoClientTitle` so changing `#projectClientSelect` auto-fills `#titleInput` only when `#titleInput.value.trim()` is empty or still equals `lastAutoClientTitle`, and updates `#projectClientHint` (`Linked to {Name} • Pre-fills Invoice Bill-To`).
- Add `window.openNewProjectForClient(clientId)` (called from `.client-card` `Create Project` button): opens New Project modal with `#projectClientSelect.value = clientId` pre-selected and `#titleInput` pre-populated if empty.

**Invoice handoff payload pattern** (lines 58-83):
```javascript
    const payload = {
      projectId: p.id,
      title: p.title,
      clientName: p.title,
      deliverables: p.deliverables || '',
      ...
    };
```
- Enrich `payload` with `clientId: p.clientId || ''` and, when `getClientById(p.clientId)` resolves a saved client, include `clientName: client.name || p.title`, `company: client.company || ''`, `phone: client.phone || ''`, `email: client.email || ''`.

**Confirmation modal & `closeAllModalsInternal` pattern** (lines 693-754):
- Add `dom.clientModalOverlay?.classList.remove('open');` and `state.editingClientId = null;` inside `closeAllModalsInternal()`.

---

### `assets/js/tracker-io.js` (service / file-I/O, batch)

**Analog:** `assets/js/tracker-io.js` (lines 136-184, 276-365)

**Unified backup export/import pattern** (lines 158-167, 282-358):
```javascript
    const exportPayload = {
      app: 'luminosity-studio-suite',
      version: 6,
      exportedAt: new Date().toISOString(),
      projects: projectsList,
      shoots: projectsList,
      clients: clientsList,
      invoicesData: invoiceData,
      data: invoiceData
    };
```
- Include `clients` in `exportStudioBackup()` (`version: 7` or backward-compatible addition alongside `projects` & `invoicesData`) and handle optional `data.clients` array during `handleBackupFileChange()` Merge / Replace All (`StudioDB.saveClients` / `StudioDB.replaceAllClients`).

---

### `assets/js/tracker-app.js` (controller, event-driven / CRUD)

**Analog:** `assets/js/tracker-app.js` (lines 69-125, 149-170, 279-372, 427-504, 555-620)

**Project form submit pattern** (lines 69-125):
```javascript
    const title = dom.titleInput.value.trim();
    if (!title) { showToast('Project title / client is required', 'error'); return; }
    const clientId = dom.projectClientSelect ? dom.projectClientSelect.value : '';
```
- Persist `clientId` on both `Object.assign(p, { ..., clientId })` and `newProject`.

**Delegated click, outside-click dismissal, & keyboard shortcut pattern** (lines 335-372, 427-466, 489-503):
```javascript
  document.addEventListener('click', e => {
    if (!e.target.closest('.status-picker-wrapper')) {
      $$('.status-navbar-popup').forEach(p => p.classList.remove('open'));
    }
    if (!e.target.closest('#statusFilterDropdown')) {
      closeStatusFilterDropdown();
    }
  });
```
- Bind `#viewClientsBtn` (`state.currentView = 'clients'; renderAll();`) and extend `1`/`2`/`3` keybinding (line 455) to include `'4'` -> `'clients'`.
- Bind `#remindersBtn` toggle + close `#remindersTray` on outside click (`!e.target.closest('#remindersWrapper')`) and `Escape` key.
- Delegate `#clientsView` (`new-project-for-client`, `edit-client`, `delete-client`), `#remindersTray` (`open-reminder-project`, `dismiss-reminder`, lead-time `[data-lead-days]`, `#resetDismissedRemindersBtn`), and `#confirmModalOverlay` (`execute-delete-client`).
- Update `bootTracker()` (lines 555-603), `focus` listener (lines 613-620), and add `studio:remote-client-change` + `studio:remote-kv-change` (`key === 'reminders:prefs'`) listeners to hydrate `clients` and `reminderPrefs` optimistically from cache, then sync from `StudioDB` and re-render.

---

### `assets/js/tracker-clients.js` & `assets/js/tracker-reminders.js` *(optional modular scripts)*

**Analog:** `assets/js/tracker-render.js` (lines 1-36, 509-527), `assets/js/tracker-modals.js` (lines 1-42, 693-723), `admin.html` (lines 805-838, 910-918)

If kept modular (loaded in `tracker.html` between `tracker-modals.js` and `tracker-app.js`), follow the exact IIFE contract:
```javascript
(function (window) {
  'use strict';
  const T = window.TrackerApp;
  if (!T) return;
  const { $, $$, dom, state, escapeHTML, showToast } = T;
  ...
  T.clients = { renderClients, openClientModal, closeClientModal, confirmDeleteClient, executeDeleteClient, populateProjectClientSelect };
})(window);
```
- **Client validation & busy-submit pattern** (per `03-UI-SPEC.md` & `admin.html` lines 960-995): validate non-empty `name` (`'Client name is required before saving.'`) and email regex if non-empty (`'Enter a valid email address or leave the email field blank.'`), show `#clientFormError`, disable `#saveClientBtn` with `'Saving...'` until `finally` restores button text/state.
- **Delete client confirmation** (`03-UI-SPEC.md`): `Keep Client` (`.btn-ghost`) and `Delete Client` (`.btn-danger` with `data-action="execute-delete-client" data-client-id="${safeId}"`).
- **Reminder classifier** (`03-UI-SPEC.md` & `03-CONTEXT.md`): pure function evaluating `state.projects` where `p.status !== 'completed'` and `startDate || endDate` is valid ISO `YYYY-MM-DD`; compares against local today ISO string; groups `overdue` (`targetDate < today`) before `upcoming` (`today <= targetDate <= today + leadDays`), excluding entries whose dismissal key in `reminderPrefs.dismissed` matches the project's current target date.

---

### `invoices.html` (view, event-driven / CRUD)

**Analog:** `invoices.html` (lines 187-208)

**Bill-To sidebar field group pattern** (lines 189-197):
```html
          <div class="section-title">Bill to</div>
          <div class="field-group">
            <label class="field-label" for="invoiceClientSelect">Saved client</label>
            <select id="invoiceClientSelect" class="sidebar-select"></select>
            <div class="sidebar-client-hint" id="invoiceClientHint" hidden></div>
          </div>
          <div class="field-group">
            <label class="field-label">Client name</label>
            <input type="text" id="billName" placeholder="Yash Shah">
          </div>
```
- Place `#invoiceClientSelect` directly below `<div class="section-title">Bill to</div>` inside `#panel-invoice`.
- Also style `.sidebar-select` and `.sidebar-client-hint` in `assets/css/invoices.css` matching lines 327-354 (`background: var(--field-bg); border: 1px solid var(--field-border); color: var(--sidebar-text); border-radius: 8px; padding: 9px 11px; font-size: 13.5px;`) with `:focus { border-color: var(--accent); }` and `color-scheme: dark`.

---

### `assets/js/invoices.js` (controller, CRUD / event-driven)

**Analog:** `assets/js/invoices.js` (lines 108-120, 409-456, 858-868, 1073-1092, 1152-1160, 1235-1315)

**Invoice state & form binding pattern** (lines 108-119, 409-423, 858-868):
```javascript
      let invoice = {
        id: '',
        date: todayISO(),
        clientId: '',
        billName: '',
        billCompany: '',
        billPhone: '',
        billEmail: '',
        project: '',
        items: [],
        discount: 0,
        advance: 0
      };
```
- Include `#panel-invoice select` in `setFormHydrating(hydrating)` (lines 1152-1160) so `#invoiceClientSelect` stays disabled until hydration completes.
- Populate `#invoiceClientSelect` from `StudioDB.loadClients()` (sorted alphabetically, default `— Select saved client —` with `value=""`).
- Bind `change` on `#invoiceClientSelect`: set `invoice.clientId = e.target.value`; if a client matches, populate `billName`, `billCompany`, `billPhone`, `billEmail` + DOM inputs + `#invoiceClientHint` (`Linked to ${client.name}`), then call `renderPreview()`. If cleared (`""`), clear `invoice.clientId` and hide `#invoiceClientHint` without wiping manually typed fields.
- In `init()` `incomingProject` branch (lines 1273-1288): apply `incomingProject.clientId`, `incomingProject.phone`, `incomingProject.email` alongside `clientName` / `company`, and sync `#invoiceClientSelect` + `#invoiceClientHint` after clients load.
- Listen to `window.addEventListener('studio:remote-client-change', ...)` alongside `studio:remote-kv-change` (line 1238) to refresh the client picker options without overwriting unsaved Bill-To edits.

---

## Shared Patterns

### User-Scoped Local Cache & Cloud Repository Isolation
**Source:** `assets/js/db.js` (lines 62-72) & `assets/js/auth.js` (lines 113-126)
**Apply to:** `assets/js/db.js`, `assets/js/tracker-state.js`, `assets/js/invoices.js`
```javascript
  function userKey(baseKey) {
    if (!baseKey) return null;
    const auth = window.LuminosityAuth;
    const activeUser = auth && typeof auth.getActiveUser === 'function' ? auth.getActiveUser() : null;
    const uid = state.userId || (activeUser && activeUser.id ? String(activeUser.id) : '');
    if (!uid) return null;
    if (auth && typeof auth.getUserStorageKey === 'function') {
      return auth.getUserStorageKey(baseKey, uid);
    }
    return 'luminosity:u:' + uid + ':' + baseKey;
  }
```

### Escaped HTML Rendering & Delegated `data-action` Events
**Source:** `assets/js/tracker-render.js` (lines 52-96) & `assets/js/tracker-app.js` (lines 335-372)
**Apply to:** `tracker.html`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-clients.js`, `assets/js/tracker-reminders.js`
```javascript
  function handleProjectListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const projectId = btn.dataset.projectId;
    ...
  }
```
All dynamic HTML strings escape user values via `escapeHTML(...)` (in Tracker) or `escapeHtml(...)` (in Invoice Studio); zero inline `onclick=` attributes.

### Optimistic Local Hydration + Background Cloud Sync
**Source:** `assets/js/tracker-app.js` (lines 555-603)
**Apply to:** `assets/js/tracker-app.js`, `assets/js/invoices.js`
Hydrate `state.projects`, `state.clients`, and `state.reminderPrefs` immediately from user-namespaced `localStorage`, render immediately, await session verification if near expiry, then fetch canonical cloud state via `StudioDB` and re-render.

### PostgreSQL Strict Multi-Tenant RLS & Authenticated-Only Grants
**Source:** `supabase-schema.sql` (lines 217-281)
**Apply to:** `supabase-schema.sql` (`public.clients` table and any new RPCs)
Every table uses `(user_id, id)` composite PK, `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, `for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)`, and explicit `revoke all ... from anon, public`.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `assets/js/tracker-reminders.js` *(reminder date-delta classifier)* | service / transform | pure calculation | No existing reminder/date-threshold badge logic exists; build as pure ISO `YYYY-MM-DD` date-math helper (`today` local date vs `startDate`/`endDate` + `leadDays`) modeled on `fmtDateSingle` (`assets/js/tracker-state.js` lines 186-195) |

---

## Metadata

**Analog search scope:** `supabase-schema.sql`, `assets/js/db.js`, `assets/js/auth.js`, `tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`, `invoices.html`, `assets/js/invoices.js`, `assets/css/invoices.css`, `admin.html`
**Files scanned:** 14
**Pattern extraction date:** 2026-12-17
