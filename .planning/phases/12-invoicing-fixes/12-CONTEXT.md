# Phase 12: Invoicing Fixes - Context

**Gathered:** 2026-12-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix the five invoicing defects scoped to Phase 12 (`INV-01`–`INV-05`): stamp and use a project's Pending date when handing off to "Official Invoice" (without altering saved invoices), restore the `"L"` monogram box as the empty-logo fallback across preview/settings/PDF, adopt the `MONXYYX` (and `MONXXYYYX` from sequence 100) invoice ID format with cloud/history-aware numbering and save-time collision regeneration, and make Tracker→Invoice Studio handoff failures visible and non-silent on both pages.

Out of scope (locked by `REQUIREMENTS.md`): configurable invoice ID patterns, retroactively re-dating saved invoices on status change, and mobile layout redesign (Phase 14).

</domain>

<decisions>
## Implementation Decisions

### Invoice ID Display & Save Collision
- **D-01:** Keep `#` as a display-only prefix — store invoice IDs without `#` (e.g., `DEC4072`, `DEC481002`), and continue rendering `#` in the A4 sheet metadata (`#metaId`), Database table, and delete confirmation dialog so new invoices match existing invoices visually.
- **D-02:** Always regenerate the invoice ID on save if the current ID already exists in `invoice-history` — saving never overwrites an existing history entry (every save produces a distinct ID).
- **D-03:** When an ID is regenerated on save due to a history collision, update the invoice state, form input (`#invoiceIdInput`), and preview (`#metaId`, `#chipId`) to the new ID automatically and show the new ID in the save confirmation (e.g., `"Saved as #DEC4085"`).

- **D-11:** (refines D-02, decided during planning) "Print" and "Export PDF" do not create a new ID or history entry when the invoice is identical to its saved copy in history; they print under the same ID. If it was edited, it saves under a new ID as in D-02/D-03. The "Save" button follows D-02 unchanged.

### Pending-Day Recording
- **D-04:** Stamp today's date (`YYYY-MM-DD`) as the project's Pending date both when a brand-new project is created with status `pending` AND whenever an existing project's status transitions into `pending` (re-entering `pending` records the new day).
- **D-05:** Preserve the recorded Pending date when a project moves out of `pending` (e.g., to `completed`) so clicking "Official Invoice" on a completed project still dates the invoice to the day it last became Pending; projects without a recorded Pending date continue falling back to `startDate`.
- **D-06:** Keep the Pending date purely automatic in the background — do not add an input or metadata display for it in the Tracker project form (users can still edit the invoice date directly on Invoice Studio before saving/exporting).

### Empty Logo "L" Box
- **D-07:** Always render a literal `"L"` inside the fallback logo box when no logo is uploaded or after clicking "Remove logo", regardless of the configured Company Name (do not substitute `initials(companyName)`).
- **D-08:** Reuse the existing `.logo-box .mono` and `.logo-preview-box .mono` CSS styles in `luminosity/styles/invoices.css` (dark obsidian rounded box with bold gold `"L"`) across the A4 invoice preview, Defaults settings preview, and exported PDF.

### Handoff Error Reporting
- **D-09:** When staging a project for Invoice Studio fails on the Tracker (storage unavailable/full or project missing), stay on the Tracker without sliding to Invoice Studio and surface a clear error toast via Tracker's existing `showToast`.
- **D-10:** When Invoice Studio encounters a malformed staged `incoming_project` payload (invalid JSON or invalid object shape), display a dismissible error banner/notice, clear the corrupt staged payload from `localStorage` and `sessionStorage` so reloads do not repeat the error, and fall back to normal boot (saved draft or fresh invoice).

### the agent's Discretion
- **Legacy vs. new ID disambiguation (`INV-04`):** Choose the cleanest way to track the highest monthly sequence across cloud (`seq:YYYY-MM`) and `invoice-history` without misinterpreting legacy `MON + SEQ(2) + RAND(2)` IDs as new `MON + X + SEQ(2) + X` IDs (e.g., storing a `seq` / format marker on new history items or reconciling against `seq:YYYY-MM` and new-format records only).
- **Supabase persistence for `pendingDate` (`INV-01`):** Determine whether `pending_date` requires an idempotent `alter table public.projects add column if not exists pending_date text` in `database/schema.sql` plus `mapDbToProject`/`mapProjectToDb` updates, and ensure graceful fallback if the live column has not yet been added.
- **Exact copy and styling of the Invoice Studio dismissible error banner** (matching existing dark sidebar / notice styling in `luminosity/styles/invoices.css`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone & Phase Scope
- `.planning/PROJECT.md` — Core value, constraints, and multi-tenant architecture
- `.planning/REQUIREMENTS.md` — Phase 12 requirements (`INV-01`–`INV-05`) and Out of Scope guardrails
- `.planning/ROADMAP.md` — Phase 12 goal, success criteria, and legacy-vs-new ID disambiguation note

### Codebase Mapping & Pinned Tests
- `.planning/codebase/CONCERNS.md` — Original bug inventory for invoice date, logo fallback, ID format/collision, and handoff silence
- `.planning/codebase/TESTING.md` — `node --test` + `node:vm` harness conventions (`tests/_paths.cjs`)
- `tests/invoices/app.test.cjs` — Phase 11 characterization tests with `PINNED:` markers for current invoice ID collision and logo fallback defects
- `tests/tracker/handoff.test.cjs` — Phase 11 characterization tests pinning the 13-key `incoming_project` handoff payload

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `luminosity/styles/invoices.css` (`.logo-box .mono` at line 862, `.logo-preview-box .mono` at line 627) — Existing dark-box + gold-monogram CSS rules ready to reuse for the `"L"` fallback box.
- `luminosity/scripts/invoices/state.js` (`renderLogoImage`, `generateInvoiceId`, `isSafeLogoDataUrl`) — Central home for logo rendering and ID generation on `window.InvoiceStudio`.
- `luminosity/scripts/invoices/data.js` (`saveCurrentInvoiceToHistory`, `getHistoryIndex`, `renderDatabaseView`) — Central home for history persistence, save-time collision regeneration, and `#` display formatting.
- `luminosity/scripts/tracker/modals.js` (`openInInvoiceGenerator`) — Stages `invoiceApp:incoming_project` to `localStorage` and `sessionStorage` before calling `window.slideTransitionToInvoice()`.
- `luminosity/scripts/core/db/kv.js` (`nextInvoiceSeq`) and `luminosity/scripts/core/db/projects.js` (`mapDbToProject`, `mapProjectToDb`) — Cloud sequence RPC + local fallback and project row mapping.

### Established Patterns
- Zero-build static IIFE modules sharing `window.InvoiceStudio`, `window.TrackerApp`, and `window.StudioDBInternal` namespaces.
- Characterization test suites in `tests/invoices/app.test.cjs` and `tests/tracker/handoff.test.cjs` run via `npm test` (`tests/_paths.cjs` central loader); Phase 11 `PINNED:` defect tests should be updated to assert the fixed Phase 12 behavior.
- Tracker user notifications use `showToast`; Invoice Studio uses `#persistNote` / button flashes (`N.flashButton`) and can add a dismissible notice banner in `luminosity/invoices.html` + `luminosity/styles/invoices.css`.

### Integration Points
- `luminosity/scripts/tracker/app.js` and `luminosity/scripts/tracker/modals.js` — Project creation, modal save, and quick status-picker (`updateProjectStatus`) must all stamp `pendingDate` when creating as or entering `pending`.
- `luminosity/scripts/core/db/projects.js` and `database/schema.sql` — Persist `pendingDate` (`pending_date`) cleanly across local cache and Supabase `public.projects`.
- `luminosity/scripts/invoices/app.js` (lines 211–244) — Reads and validates `invoiceApp:incoming_project` on boot, currently swallowing `JSON.parse` errors silently.
- `luminosity/scripts/invoices/export.js` — Exports `#sheet` via `html2pdf`; rendering `<span class="mono">L</span>` directly in `#logoBox` avoids broken/missing image assets in PDF export.

</code_context>

<specifics>
## Specific Ideas

- Save-time collision regeneration should visibly show the new ID in the save confirmation (e.g., `"Saved as #DEC4085"`).
- Saving an invoice must never overwrite an existing entry in `invoice-history` — even if an existing invoice was loaded from the Database view, saving creates a new distinct ID.
- The empty-logo `"L"` box should always show a literal `"L"` styled with the existing `.logo-box .mono` / `.logo-preview-box .mono` dark-obsidian-and-gold rules.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 12-invoicing-fixes*
*Context gathered: 2026-12-30*
