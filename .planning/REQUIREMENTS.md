# Requirements: Luminosity

**Defined:** 2027-01-02
**Milestone:** v0.1.5-alpha — Quick Wins, UX Polish & Safety Net
**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## v0.1.5-alpha Requirements

Requirements for this milestone. Each maps to exactly one roadmap phase (Phases 15–16).

### Invoice Autofill (`AUTO`)

- [ ] **AUTO-01**: User launching **Official Invoice** from a Project Log (`Opal`) row sees complete, accurate project, client, line-item, payment/advance, and pending-date fields auto-populated in Invoice Studio (`Indigolite`) without manual re-entry of existing project data.
- [ ] **AUTO-02**: User sees graceful handling of missing optional fields during autofill (no blank overwrites of studio defaults, no `"undefined"`/`"null"` strings) and clear feedback if handoff data is incomplete.

### Admin Password Reset (`ADMN`)

- [ ] **ADMN-01**: Admin can change/reset the password for any provisioned user account from `/admin` via an authenticated server endpoint (`api/admin/users.js`) using the Supabase Auth Admin API, with no plaintext password storage or viewing.
- [ ] **ADMN-02**: Admin receives clear inline validation and success/error feedback for password resets, backed by unit tests covering authorized reset, unauthorized rejection, and invalid input.

### Loading & UX Polish (`UXPL`)

- [ ] **UXPL-01**: User sees CSS-only skeleton loaders, progress bars, or loading animations during initial data hydration, sync/save operations, admin user fetches, and PDF export across Portal, Tracker, Invoice Studio, and Admin (respecting `prefers-reduced-motion`).
- [ ] **UXPL-02**: Loading states clear deterministically on success, empty state, offline fallback, and API error — with zero inline JS, strict `script-src 'self'` CSP compliance, and all existing `npm test` suites green.

### Live Browser E2E Safety Net (`E2ET`)

- [x] **E2ET-01**: Developer can run a Playwright / browser E2E smoke suite via an `npm` script covering `login → tracker → client → invoice → PDF export`.
- [x] **E2ET-02**: E2E smoke tests assert zero unexpected console errors or CSP violations and run deterministically without touching production data.

## Future Requirements

Deferred to future milestones. Not in `v0.1.5-alpha` scope.

- **Backup/export ergonomics** — Removed from `v0.1.5-alpha`; revisit later if needed.
- **Branding & UI Overhaul** (`v0.2.0-alpha`) — New Luminosity logo, brand-aligned UI overhaul, morphing status icon, multiple invoice templates, analytics, and full Luminav Films public site.
- **Architecture & Permissions** (`v0.3.0-alpha`) — Standalone module architecture, `Malachite` extraction, per-account module permissions, admin 2FA, dedicated backend layout, and whole-DB backup adapter.
- **Cloudflare & R2 Migration** (`v1.0.0-beta`) — Migrate hosting and backups to Cloudflare/R2, unlocking `Sapphire`, `Citrine`, and `Amethyst`.

## Out of Scope

Explicitly excluded from `v0.1.5-alpha`.

| Feature | Reason |
|---------|--------|
| Viewing existing plaintext user passwords | Supabase Auth hashes passwords irreversibly; only reset/change is supported |
| Public self-service sign-up | Accounts remain strictly admin-provisioned |
| Inline `<script>` blocks, `on*=` handlers, or CDN script hosts | Strict `script-src 'self'` CSP remains locked |
| Backup/export ergonomics | Explicitly removed from `v0.1.5-alpha` scope by user |

## Traceability

Which phases cover which requirements.

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTO-01 | Phase 15 | Pending |
| AUTO-02 | Phase 15 | Pending |
| ADMN-01 | Phase 15 | Pending |
| ADMN-02 | Phase 15 | Pending |
| UXPL-01 | Phase 15 | Pending |
| UXPL-02 | Phase 15 | Pending |
| E2ET-01 | Phase 16 | Complete |
| E2ET-02 | Phase 16 | Complete |

**Coverage:**
- `v0.1.5-alpha` requirements: 8 total
- Mapped to phases: 8
- Unmapped: 0 ✓

---
*Requirements defined: 2027-01-02*
*Last updated: 2027-01-02 after initial v0.1.5-alpha definition*
