# Phase 15: Quick Wins & UX Polish - Context

**Gathered:** 2027-01-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Streamline invoice creation from Project Log (`Opal`) to Invoice Studio (`Indigolite`), harden/polish existing admin password reset flow with confirm-password validation and tests, and introduce shared CSS-only loading states across all four screens (Portal, Tracker, Invoice Studio, Admin).

**Requirements:** `AUTO-01`, `AUTO-02`, `ADMN-01`, `ADMN-02`, `UXPL-01`, `UXPL-02`

**Non-goals / Out of Scope:**
- Viewing existing plaintext user passwords (Supabase Auth hashes irreversibly).
- Public self-service sign-up (accounts remain admin-provisioned).
- Inline `<script>` blocks, `on*=` handlers, or CDN script hosts (`script-src 'self'` CSP remains locked).
- Backup/export ergonomics (removed from `v0.1.5-alpha`).

</domain>

<decisions>
## Implementation Decisions

### Invoice Autofill (`AUTO-01`, `AUTO-02`)
- **D-01 (Line-item mapping):** Keep single line item format (`title — deliverables`, falling back to `title`, `deliverables`, or `'Studio & Production Services'`) with `qty: 1` and `price: Number(payment) || 0`.
- **D-02 (Sanitization):** Strictly sanitize all handoff fields so `null`, `undefined`, `"null"`, `"undefined"`, `"NaN"`, and whitespace-only strings never appear in Invoice Studio inputs or overwrite valid studio defaults.
- **D-03 (Invoice date precedence):** Choose `pendingDate` if valid non-empty date string, else shoot `start` date, else `todayISO()`. Never leave invoice date blank.
- **D-04 (Client fallback matching):** If `clientId` is missing on the staged project payload, attempt an exact case-insensitive name match against `savedClients` (using `clientName` or `title`). If matched, populate `clientId` and any missing `company`/`phone`/`email` fields. If no match, leave `company`/`phone`/`email` blank without touching studio defaults.
- **D-05 (Incomplete handoff feedback):** When a handoff payload is valid enough to import (`object` with non-empty `title`) but missing key fields (e.g., client name or fee <= 0), still populate all available fields and show a non-blocking warning notice via the existing `showInvoiceNotice(..., 'warning')` listing the missing fields. Corrupt/unreadable payloads continue to be cleared and reported via sticky error notice.
- **D-06 (Zero regression on staging semantics):** Preserve dual `localStorage` + `sessionStorage` staging, `stagedAt` freshness selection, and clearing only after `invoice:draft` persists.

### Admin Password Reset (`ADMN-01`, `ADMN-02`)
- **D-07 (Build on existing implementation):** `api/admin/users.js` already supports `PATCH` with `password` (min 8 chars, Supabase Auth Admin API) and `admin.html` / `luminosity/scripts/admin/{users,app}.js` already have the Reset Password modal. Do not rebuild from scratch.
- **D-08 (Confirm-password & inline feedback):** Add a "Confirm New Password" field (with show/hide toggle matching the existing password field) to the Reset Password modal in `admin.html` and validate that both fields match before submitting. Surface clear inline validation and success/error feedback inside the modal and toast without clearing valid input unexpectedly on recoverable errors. Never display, log, or store plaintext passwords.
- **D-09 (Unit test coverage):** Add/expand unit tests in `tests/admin/` covering authorized password reset (200), unauthorized rejection (401), invalid input (<8 chars, non-string, malformed UUID, missing user 404), and client-side mismatch validation / modal behavior.

### CSS-Only Loading States (`UXPL-01`, `UXPL-02`)
- **D-10 (Shared CSS-only loading system):** Create a lightweight, reusable CSS-only loading utility (e.g., `luminosity/styles/loading.css` linked on all 4 screens, or shared rules with zero JS frameworks) providing:
  1. **Shimmer skeleton rows/blocks** (`.skeleton`, `.skeleton-row`, `.skeleton-line`, `.skeleton-card`) for initial hydration & table/card fetches (Tracker projects/clients, Invoice Studio history/preview, Admin users table).
  2. **Slim top progress bar** (`.loading-progress-bar` / `[aria-busy="true"]`) for async sync/save/fetch/PDF export operations.
  3. **Button loading spinner** (`.btn.is-loading` using CSS `::after` / border spinner) preserving button width/accessibility on Login, Unlock, Create/Reset/Delete User, Save, and Export PDF buttons.
- **D-11 (Reduced motion):** Honor `@media (prefers-reduced-motion: reduce)` by replacing shimmer/spin/progress animations with static subtle opacity/border indicators.
- **D-12 (Deterministic clearing):** Every loading indicator MUST clear in `finally` / error / empty / offline fallback paths so no screen or button can remain stuck loading. Respect `admin.html` hygiene (zero inline `style="..."` attributes, zero `<style>` tags) and strict `script-src 'self'` CSP across all HTML pages.

### the agent's Discretion
- Exact CSS class names, shimmer gradient colors, animation durations, and token reuse matching each screen's existing palette.
- Exact wording of inline validation messages and non-blocking autofill warning notice (keep concise and user-friendly).
- Whether to split unit tests into existing `tests/admin/*.test.cjs`, `tests/tracker/*.test.cjs`, `tests/invoices/*.test.cjs` or add focused new test files following the `<subject>.test.cjs` convention.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing:**
- `.planning/ROADMAP.md` — Phase 15 goal, requirements, and success criteria
- `.planning/REQUIREMENTS.md` — Full `AUTO-01/02`, `ADMN-01/02`, `UXPL-01/02` definitions
- `.planning/STATE.md` — Current project state and prior phase decisions (especially Phases 11–14)
- `api/admin/users.js` — Existing authenticated admin user management endpoint (supports `PATCH` password reset)
- `luminosity/scripts/admin/users.js` and `luminosity/scripts/admin/app.js` — Existing admin UI & reset password modal
- `luminosity/scripts/tracker/modals.js` — Existing `openInInvoiceGenerator` handoff staging
- `luminosity/scripts/invoices/app.js` — Existing `readStaged` & `incomingProject` hydration
- `tests/_paths.cjs` — Single source of truth for pinned browser script load order
- `tests/site/hygiene.test.cjs` and `tests/site/script-order.test.cjs` — Enforced CSP and hygiene invariants

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `showInvoiceNotice(msg, type, sticky)` in `luminosity/scripts/invoices/` — already supports `'warning'` and `'error'` notices.
- `wirePasswordToggle(btn, input, showLabel, hideLabel)` in `luminosity/scripts/admin/state.js` — reuse for Confirm New Password toggle.
- `N.showAlert` / `N.clearAlert` / `N.showToast` in `luminosity/scripts/admin/state.js` — reuse for inline modal validation feedback.
- `api/admin/users.js` `handlePatch` — already calls Supabase Auth Admin API `PUT /auth/v1/admin/users/{id}` with `password`.
- Existing CSS stylesheets: `luminosity/styles/tracker.css`, `invoices.css`, `admin.css`, `mobile.css` (and `luminosity/index.html` portal styles).

### Integration Points
- `luminosity/scripts/tracker/modals.js` (`openInInvoiceGenerator`) → stages `invoiceApp:incoming_project` to `localStorage` + `sessionStorage`.
- `luminosity/scripts/invoices/app.js` (`init`) → reads staged project, matches client, applies fields, calls `persistInvoiceDraft`, shows notice.
- `admin.html` + `luminosity/scripts/admin/{state,users,app}.js` → Reset Password modal (`#resetPasswordModalOverlay`, `#resetPasswordForm`).
- `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`, `admin.html` → link shared `loading.css` (zero inline scripts, zero inline event handlers).

</code_context>

<specifics>
## Specific Ideas

- Keep changes strictly minimal and well-scoped per existing project conventions (`'use strict';`, IIFE modules, zero build step, no new dependencies).
- Split plans so independent work streams (Invoice Autofill, Admin Password Reset polish+tests, Shared CSS Loading States) have disjoint file ownership and can execute in parallel waves.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed strictly within Phase 15 scope.

</deferred>

---
*Phase: 15-quick-wins-ux-polish*
*Context gathered: 2027-01-02*
