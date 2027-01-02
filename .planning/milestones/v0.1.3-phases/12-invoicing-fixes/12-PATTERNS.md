# Phase 12: Invoicing Fixes - Pattern Map

**Mapped:** 2026-12-30
**Files analyzed:** 14 (12 to modify, 2 conditional; no new files)
**Analogs found:** 14 / 14 (all in-place edits; the analog is usually a sibling block in the same file)

All paths are git-tracked. `L` numbers refer to the current working tree.

## File Classification

| File | Role | Data Flow | Closest Analog | Match |
|------|------|-----------|----------------|-------|
| `luminosity/scripts/tracker/app.js` | controller | CRUD | own submit handler L85-137 | exact |
| `luminosity/scripts/tracker/render.js` | controller | CRUD | `updateProjectStatus` L522-534 | exact |
| `luminosity/scripts/tracker/modals.js` | controller | event-driven | `openInInvoiceGenerator`; payment auto-complete L435-445 | exact |
| `luminosity/scripts/core/db/projects.js` | model | transform | `mapDbToProject`/`mapProjectToDb` L53-95 | exact |
| `database/schema.sql` | migration | batch | `add column if not exists` L59-60 | exact |
| `luminosity/scripts/invoices/state.js` | utility | transform / file-I/O | `generateInvoiceId` L165-195, `renderLogoImage` L228-241 | exact |
| `luminosity/scripts/invoices/data.js` | service | CRUD | `saveCurrentInvoiceToHistory` L200-245 | exact |
| `luminosity/scripts/invoices/form.js` | component | event-driven | `btnRegenId`/`btnSaveInvoice` L308-330, `showInvoiceNotice` L384-400 | exact |
| `luminosity/scripts/invoices/app.js` | controller | event-driven | staged-read block L218-242, `clearIncomingProjectStaging` | exact |
| `luminosity/invoices.html` | component | request-response | `#invoiceStatusNotice` L80 | role-match |
| `luminosity/styles/invoices.css` | config (style) | - | `.invoice-toast` L1518-1545, `.logo-box .mono` | exact |
| `tests/invoices/app.test.cjs` | test | - | existing PINNED tests | exact |
| `tests/tracker/handoff.test.cjs` | test | - | existing PINNED tests | exact |
| `tests/core/db.test.cjs` (conditional) | test | - | `mapDbToProject` test near L347 | exact |

`luminosity/scripts/invoices/export.js` needs no edit unless the planner changes the save-on-print/export behavior (see Pitfall 1).

## Pattern Assignments

### Pending date (INV-01): `render.js`, `app.js`, `modals.js`

**Status transition** (`render.js` L522-528):
```javascript
window.updateProjectStatus = async function (id, st) {
  const p = state.projects.find(x => x.id === id);
  if (p && p.status !== st) {
    p.status = st;
    p.updatedAt = Date.now();
    await saveProject(p);
```
The `p.status !== st` guard already gives "on transition only".

**Form save** (`app.js` L101-134): edit path uses `Object.assign(p, {..., status, updatedAt: Date.now()})`; new path builds a `newProject` literal then `state.projects.push`. For the edit path, compare `p.status` with `status` BEFORE the `Object.assign`. Re-saving an already-pending project must not re-stamp.

Other writers of `status`: `modals.js` L441-443 only sets `completed` (D-05: leave `pendingDate` alone); duplicate (L250-272) sets `upcoming` and builds from form fields, so no date is copied; `io.js` import keeps the project object as is.

**Local date:** store local `YYYY-MM-DD`, built like `todayISO()` in `invoices/state.js` L150-155. Do not copy `new Date().toISOString().slice(0, 10)` from `modals.js`; it is the UTC day.

**Consumption** (`modals.js`, payload): `date: start || new Date().toISOString().slice(0, 10),` becomes `p.pendingDate || start || ...`. Keep the 13 payload keys unchanged (pinned by `handoff.test.cjs`).

### Persisting `pendingDate`: `projects.js`, `schema.sql`

**Mapping** (`projects.js`): `startDate: row.start_date || '',` and `start_date: String((p && p.startDate) || ''),`.

**Migration** (`schema.sql` L59-60; add to the `create table` block too):
```sql
alter table public.projects add column if not exists client_id text default '';
```

**Graceful-fallback analog** (`kv.js` L228-236): `else if (isMissingRpcError(error)) { ...fall back... }`. No missing-column fallback exists in the codebase. `saveProject` (`projects.js` ~L355) does `.upsert(row, ...)` and on error marks the cache dirty; `saveProjectsInternal` and `replaceAllProjects` upsert arrays.

### Invoice ID (INV-03/04): `state.js`, `data.js`, `form.js`

**Current generator** (`state.js` L165-195):
```javascript
const monKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const seqStorageKey = `seq:${monKey}`;
if (window.StudioDB && typeof window.StudioDB.nextInvoiceSeq === 'function') {
  seq = await window.StudioDB.nextInvoiceSeq(seqStorageKey);
} else { /* storeGet + 1 + storeSet */ }
const mon = MONTHS[d.getMonth()];
const seqStr = String(seq).padStart(2, '0');
// existingIds from N.getHistoryIndex() inside try/catch
for (let attempt = 0; attempt < 5; attempt++) {
  const rand = String(Math.floor(Math.random() * 100)).padStart(2, '0');
  candidate = `${mon}${seqStr}${rand}`;
  if (!existingIds.has(candidate)) break;
}
```
New shape: `MON + d + SEQ(2) + d`; from seq 100, `MON + dd + SEQ(3) + d`.

**History reconciliation:** the history summary (`data.js` L209-217) is a flat object `{ id, dateIso, dateDisplay, billName, project, total, savedAt }`. The smallest way to disambiguate legacy IDs is to add a `seq` field here and take the max of `seq` over items in the same month. Legacy items have no `seq` and are ignored; the `seq:YYYY-MM` counter covers them. The `seq` must travel from generator to save (for example on `N.invoice`), and a hand-typed ID must not carry a stale one.

**Raising the counter:** `nextInvoiceSeq` (`kv.js` L217-258) only increments, via RPC `next_invoice_seq` (`schema.sql` L434). If history is ahead of the counter, write the higher value back with `storeSet(seqKey, String(n))`, or the next call returns a lower number again.

**Save path** (`data.js` L200-245):
```javascript
let index = await getHistoryIndex();
index = index.filter(x => x.id !== N.invoice.id);   // overwrites; D-02 forbids
index.unshift(summary);
...
const savedLocally = savedOk || (N.ensureLocalStoreValue('invoice-history', histStr) && ...);
```
Regenerate before `summary` is built. Keep the boolean return and the local fallback.

**Updating the UI after a new ID** (`form.js` `btnRegenId`, L308-313):
```javascript
N.invoice.id = await N.generateInvoiceId(N.invoice.date);
const inp = document.getElementById('invoiceIdInput');
if (inp) inp.value = N.invoice.id;
renderPreview();
```
`renderPreview` sets `#metaId` (`'#' + id`) and `#chipId`. Putting this in `saveCurrentInvoiceToHistory` covers all three save callers (`form.js` L323, `export.js` L269 and L274).

**Confirmation** (`form.js` L329): `flashButton('btnSaveInvoice', ok ? 'Saved' : 'Saved Locally');`. D-03 asks for the new ID here, e.g. `Saved as #DEC4085`.

**`#` display (D-01)** is already correct in `data.js` (`<td class="db-id">#...`, delete `confirm`) and `form.js` L86. No change.

### Logo "L" (INV-02): `state.js`

**Current** (L228-241): the `else` branch builds an `img` with `/luminosity/images/logo-dark.png`. Replace that branch with a `span.mono` whose `textContent` is `'L'` (D-07; not `N.initials`). Follow the existing `document.createElement` + `appendChild` style; no `innerHTML`.

One function serves both `#logoBox` (`form.js` L83) and `#settingsLogoPreview` (`form.js` L347), and the PDF captures `#sheet`, so this single edit covers all three. Static markup at `invoices.html` L122 already is `<div class="logo-box" id="logoBox"><span class="mono">L</span></div>`.

`#settingsLogoPreview` (`invoices.html` L323) has class `logo-box`, not `logo-preview-box`, sized 48x48 inline. It will pick up `.logo-box .mono` (34px, plus the box's `padding: 8px`); check it visually.

### Handoff errors (INV-05)

**Tracker** (`modals.js`): current code is `try { localStorage.setItem(...); sessionStorage.setItem(...); } catch (e) {}` followed by `window.slideTransitionToInvoice();`, and `if (!p) return;` for a missing project. In both failure cases call `showToast(msg, 'error')` and return before the transition. `showToast` is already destructured from `T` at the top of the file (L36); analog `app.js` L88:
```javascript
if (!title) { showToast('Project title / client is required', 'error'); return; }
```
Planner decides whether one of the two stores succeeding counts as staged. The invoice page reads either.

The `officialInvoice` path at `modals.js` L401 and `app.js` L545/L643 all go through `openInInvoiceGenerator`; fix it once there.

**Invoice Studio read** (`invoices/app.js` L218-242): parse errors are swallowed by `try { lsParsed = JSON.parse(lsRaw); } catch (e) {}` for each of the two copies. Flag malformed (parse failure, non-object, array), clear with the existing helper:
```javascript
function clearIncomingProjectStaging(incomingLsKey) { /* removes scoped LS key and SS key */ }
```
The existing `else` branch (draft or fresh invoice) is the required fallback. If one copy is valid and the other corrupt, use the valid one; do not clear it before the draft commits.

**Notice:** `invoiceStatusNotice` exists (`invoices.html` L80) with `showInvoiceNotice(message, variant)` (`form.js` L384-400), but it auto-hides after 5500 ms and has no close button. D-10 requires dismissible. Either extend it with an optional persistent/close variant or add a sibling element using the same classes:
```css
.invoice-toast { position: fixed; right: 20px; bottom: 20px; z-index: 120; ... border-left: 3px solid var(--accent); }
.invoice-toast.is-error { border-left-color: #f5222d; }
.invoice-toast[hidden] { display: none; }
```
Note `showInvoiceNotice` sets `textContent`, which would wipe a child close button. Keep the `.invoice-toast` class so print CSS (L1435) and PDF `ignoreElements` (`export.js` ~L82-86) exclude it. The close button needs an `aria-label`.

## Tests

Harnesses: `createInvoiceHarness` (`random`, `seedStudio`, `seedLocalStorage`, `setStoreSetInterceptor`, `waitForHydration`, `drain`) and `createTrackerHarness` (`throwingLocal`, `noAuth`; `h.toasts`, `h.saveCalls`, `h.timers`). Paths come from `tests/_paths.cjs`.

PINNED tests to flip:

| File | Test | New assertion |
|------|------|---------------|
| `tests/invoices/app.test.cjs` ~L540 | id collides after 5 retries | new ID on save, history length 2 |
| `tests/invoices/app.test.cjs` ~L700 | brand logo fallback | `span.mono` with `L` |
| `tests/invoices/app.test.cjs` ~L815 | unparseable staging ignored silently | notice shown, both keys cleared |
| `tests/tracker/handoff.test.cjs` ~L173 | no pending date recorded | `pendingDate` is today; survives `completed` |
| `tests/tracker/handoff.test.cjs` ~L318 | throwing storage still navigates | error toast, no navigation timer |

Also review: ID regexes `/^DEC01\d{2}$/` and `/^[A-Z]{3}\d{4}$/` (new format is `DEC\d01\d`), and the hard-coded `random` sequences, since the number of `Math.random` calls per ID changes. The cloud-refusing test (~L800) is also labelled PINNED (INV-05) but stays as is.

## Shared Patterns

- **Modules:** zero-build IIFEs sharing `window.InvoiceStudio` (`N`), `window.TrackerApp` (`T`), `window.StudioDBInternal`. Export with `N.name = name;` at the file end.
- **Scoped keys:** `N.getScopedStorageKey(...)` / `LuminosityAuth.getUserStorageKey(...)` for localStorage; the sessionStorage staging key is unscoped.
- **User messages:** Tracker `showToast(msg, type)` (`tracker/state.js` L539-554); Invoices `N.showInvoiceNotice`, `N.updatePersistNoteStatus`, `flashButton`.
- **Escaping:** `textContent`, or `N.escapeHtml` in templates.

## Pitfalls for the Planner

1. **Print and Export PDF save first** (`export.js` L267-275). With D-02, every Print or Export of an already-saved invoice creates a new ID and a new history entry, which raises totals in the database view and CSV. This follows the letter of D-02 ("every save"), but confirm it is intended before planning.
2. **Missing `pending_date` column:** adding it to `mapProjectToDb` makes upserts fail on a live database that has not run the migration, for all projects. Retry without the column, or require the migration first.
3. **Cloud pull overwrites the local cache** with `data.map(mapDbToProject)` (`projects.js` ~L283; realtime `db.js` ~L254). Without the column, `pendingDate` is lost on the next load; a fallback has to preserve the local value.
4. **Database view Duplicate and New invoice** call `generateInvoiceId`, so abandoned drafts consume sequence numbers. This is existing behavior.

## No Analog Found

| Item | Reason |
|------|--------|
| Missing-column upsert fallback | only the missing-RPC fallback exists (`kv.js`) |
| Dismissible (close button) notice | existing toast only auto-hides |

## Metadata

**Search scope:** `luminosity/scripts/{invoices,tracker,core}`, `luminosity/styles/invoices.css`, `luminosity/invoices.html`, `database/schema.sql`, `tests/`
**Extraction date:** 2026-12-30
