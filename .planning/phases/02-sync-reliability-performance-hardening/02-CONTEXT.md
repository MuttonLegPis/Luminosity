# Phase 2: Sync Reliability, Performance & Hardening - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Ensure users can create, edit, delete, search, back up, and export projects and invoices reliably online or offline with transactional cloud sync, fast active-view rendering, and XSS/CSV-safe handling (`FIX-02`–`FIX-11`, `SEC-01`–`SEC-03`). Note that `FIX-02`–`FIX-11` were previously implemented in quick task `261216-lwt` and `SEC-01` (`logoDataUrl` allowlist + DOM `img` rendering) was implemented in Phase 1 review fix `CR-03`; Phase 2 delivers `SEC-02` (eliminating inline `onclick` interpolation XSS via `data-*` attributes and delegated listeners) and `SEC-03` (CSV formula injection neutralization across Tracker and Invoice Studio), while regression-testing `FIX-02`–`FIX-11` and `SEC-01` under Phase 1's multi-user `user_id` RLS and user-namespaced `localStorage` architecture.

</domain>

<decisions>
## Implementation Decisions

### Decided autonomously
- [Prior Implementations] Q: "How should already-shipped FIX-02..FIX-11 and SEC-01 be handled in Phase 2?" → Selected: "Verify and test all FIX-02..FIX-11 and SEC-01 behaviors end-to-end against Phase 1 user_id RLS and user-namespaced cache architecture, fixing any regressions found" — verification and regression tests only
- [Event Delegation (SEC-02)] Q: "How should inline onclick interpolation XSS be eliminated?" → Selected: "Replace dynamic and static onclick attributes in tracker.html, assets/js/tracker-{render,modals,io,app}.js, and invoices.html with escapeHTML-escaped data-action / data-project-id / data-payment-id / data-status attributes and delegated click listeners, while retaining window.* helpers" — pure internal DOM event-binding refactor
- [CSV Formula Safety (SEC-03)] Q: "How should CSV formula injection be neutralized across Tracker and Invoice Studio?" → Selected: "Prefix leading single quote on any string CSV cell matching /^[\\s\\u0000-\\u001f]*[=+\\-@\\t\\r]/ in csvSafeCell() across assets/js/tracker-io.js and assets/js/invoices.js while leaving finite numeric cells intact" — single pure cell-formatting helper per CSV exporter
- [CSP Inline Scripts] Q: "Should vercel.json drop unsafe-inline in Phase 2?" → Selected: "Keep vercel.json CSP as configured in Phase 1 until inline script blocks in index.html, admin.html, and head guards are externalized, while SEC-02 removes all inline onclick interpolation vectors" — declarative header config in vercel.json

### the agent's Discretion
Exact `data-*` attribute naming, delegated listener container attachment points, keyboard accessibility on clickable `<div>` progress/accordion elements (converting or ensuring button semantics), and Node/VM verification harness layout.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `assets/js/tracker-state.js` — `escapeHTML()`, `TrackerApp.dom`, `TrackerApp.state`, `saveProject()`
- `assets/js/tracker-render.js` — Table/Grid row templates containing `onclick="...('${p.id}')"` handlers
- `assets/js/tracker-modals.js` — Payment ledger, receivables window, and delete confirmation templates containing `onclick="...('${p.id}','${r.id}')"`
- `assets/js/tracker-io.js` — `exportProjectsCsv()` and JSON backup import modal (`onclick="window.closeAllModals()"`)
- `assets/js/tracker-app.js` — `bindEvents()`, overlay click handlers, and reset confirmation modal
- `assets/js/invoices.js` — `exportInvoicesCsv()`, `isSafeLogoDataUrl()`, `renderLogoImage()`, `saveCurrentInvoiceToHistory()`, `generateInvoiceId()`

### Established Patterns
- Zero-build `'use strict'` IIFEs sharing `window.TrackerApp` and `window.StudioDB`
- Delegated `data-*` + `escapeHTML()` pattern already proven in `admin.html` (`usersTableBody` delegated listener)

### Integration Points
- `tracker.html` & `assets/js/tracker-*.js` — All static and dynamic `onclick=` attributes
- `invoices.html` & `assets/js/invoices.js` — `#leftTrackerStrip` `onclick`, `exportInvoicesCsv()` CSV escaping, and `SEC-01` / `FIX-02`..`FIX-11` verification
- `assets/js/db.js` & `supabase-schema.sql` — Multi-user `user_id` RLS + `FIX-03`/`FIX-06`/`FIX-07`/`FIX-09`/`FIX-10`/`FIX-11` compatibility

</code_context>

<specifics>
## Specific Ideas

No specific requirements — follow `admin.html` delegated `data-*` event pattern and OWASP CSV formula injection neutralization.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>
