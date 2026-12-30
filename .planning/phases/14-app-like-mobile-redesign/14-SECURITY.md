---
phase: "14"
slug: "app-like-mobile-redesign"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-30"
---

# Phase 14 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| planning files to git remote | mockup content is committed and pushed with the repository | invented sample data |
| agent to production code | the approval gate controls when production files may change | production UI files |
| stored data to DOM | project titles, studio handle, client/invoice/admin data rendered into mobile surfaces | cloud-synced free text |
| tap to destructive action | more sheet and mobile cards proxy Sign Out, Reset All Data, Delete, Suspend | destructive user actions |
| client contact data to URL schemes | phone and email become `tel:` and `mailto:` links | contact identifiers |
| on-screen invoice to exported PDF | the file sent to a client is rendered from the live DOM | invoice HTML/PDF |
| anonymous visitor to admin console | lock screen and console share one page | admin session/console UI |
| local verification to credentials | emulation may seed a fake session | non-real local session |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-14-01 | Information Disclosure | mockups/index.html sample data | high | mitigate | Invented data only; all emails in `mockups/index.html` use `.example.com` addresses | closed |
| T-14-02 | Tampering | production code changed without approval | medium | mitigate | `mockups/APPROVAL.md` recorded before production edits | closed |
| T-14-03 | Tampering | confirm copy and more sheet markup in `modals.js` and `mobile.js` | high | mitigate | `escapeHTML` imported/used for project titles; `textContent` used for studio handle, toasts, and sheet titles | closed |
| T-14-04 | Denial of Service | Reset All Data in the more sheet | medium | mitigate | Proxies existing `#resetBtn` so its confirm dialog is always shown | closed |
| T-14-05 | Elevation of Privilege | new mobile scripts and markup | medium | mitigate | Self-hosted external files only, no inline scripts or `on*=`; verified by `tests/site/script-order.test.cjs` (16/16 pass with `mobile.test.cjs`) | closed |
| T-14-06 | Tampering | `renderProjectMobileCard` and `renderClientMobileCard` | high | mitigate | `escapeHTML` used in tracker card renderers and mobile sheet | closed |
| T-14-07 | Spoofing | `mailto:` and `tel:` href construction | medium | mitigate | Fixed scheme prefix, encoded address, digits-only phone | closed |
| T-14-08 | Denial of Service | delete actions on cards | medium | mitigate | Existing confirm modal retained for both deletes | closed |
| T-14-09 | Tampering | `renderDatabaseView` rows and confirm sheet | high | mitigate | `textContent` used in `luminosity/scripts/invoices/mobile.js` confirm/action sheet titles | closed |
| T-14-10 | Information Disclosure | PDF export and print | medium | mitigate | Screen-only media rules; `tests/site/mobile.test.cjs` confirms `mobile.css` `page-invoices` rules never target inside `#sheet` | closed |
| T-14-11 | Denial of Service | invoice deletion | medium | mitigate | Confirm sheet resolves false on every dismissal path | closed |
| T-14-12 | Information Disclosure | account cards or tab bar visible after lock | high | mitigate | `luminosity/scripts/admin/mobile.js` scopes to `#adminConsoleView` and does not touch `localStorage`/`sessionStorage` | closed |
| T-14-13 | Tampering | user cards and delete sheet | high | mitigate | `N.escapeHTML` retained in template and `textContent` in sheet | closed |
| T-14-14 | Denial of Service | Delete User and Suspend on cards | medium | mitigate | Delete retains confirm sheet; suspend is reversible by Activate | closed |
| T-14-15 | Spoofing | seeded session during emulation | low | accept | Client-side only, local server, no real credentials; server still rejects it | closed |
| T-14-SC | Tampering | npm/pip/cargo installs | high | mitigate | No new dependencies added during Phase 14 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-14-01 | T-14-15 | Seeded session during local emulation is client-side only with no real credentials; backend still rejects unauthenticated requests. | Plan 14-05 | 2026-12-30 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 16 | 16 | 0 | gsd-secure-phase (L1 ASVS) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30
