# Phase 15 Discussion Log

**Date:** 2027-01-02
**Phase:** 15 — Quick Wins & UX Polish (`AUTO-01`, `AUTO-02`, `ADMN-01`, `ADMN-02`, `UXPL-01`, `UXPL-02`)

## Round 1 — Core Decisions
1. **Invoice Autofill mapping (`AUTO-01/02`)**: Selected *Single line item (title — deliverables) + full sanitization of null/undefined/blank fields + clear warning notice if handoff is incomplete*.
2. **Invoice date precedence (`AUTO-01`)**: Selected *Use project pendingDate if set, else shoot start date, else today; never leave blank or overwrite valid studio defaults*.
3. **Admin Password Reset scope (`ADMN-01/02`)**: Noted existing `PATCH` endpoint & modal in `api/admin/users.js` + `luminosity/scripts/admin/users.js`. Selected *Keep existing PATCH flow & modal, add confirm-password field + password-reset unit tests (authorized, unauthorized, invalid input) + inline success/error feedback*.
4. **Loading States aesthetic (`UXPL-01/02`)**: Selected *Shared CSS-only loading utility (shimmer skeleton rows, slim top progress bar, button loading spinner) across Portal, Tracker, Invoice Studio & Admin with prefers-reduced-motion fallback*.

## Round 2 — Edge Cases & Confirmation
1. **Unlinked client fallback**: Selected *Exact case-insensitive name match fallback against savedClients when clientId is missing; otherwise leave company/phone/email blank without touching studio defaults*.
2. **Incomplete handoff feedback (`AUTO-02`)**: Selected *Show a non-blocking warning notice (using existing showInvoiceNotice) listing missing key fields (e.g., client name or fee) while still populating everything available*.
3. **Lock & Execute**: User approved locking `15-CONTEXT.md` and running the rest of Phase 15 autonomously with maximum parallelism.
