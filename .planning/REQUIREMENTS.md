# Requirements: Luminosity v0.1.3

**Defined:** 2026-12-30
**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.
**Source:** `.planning/codebase/CONCERNS.md`, scoped in discussion on 2026-12-30.

## v0.1.3 Requirements

### Test Safety Net

Written before the code they cover is refactored. `node --test`, `.test.cjs`, stubbed Supabase/DOM, no new dependencies, no coverage target.

- [x] **TEST-01**: Sync, pending-delete, legacy-migration and RPC-error behaviour of `db.js` is covered by characterization tests
- [x] **TEST-02**: Invoice money math, ID generation and settings persistence are covered
- [x] **TEST-03**: Tracker state, render and invoice handoff are covered
- [x] **TEST-04**: Admin console, `api/admin/users.js` and `api/auth/*` are covered

### Invoicing

- [x] **INV-01**: The day a project becomes Pending is recorded (re-entering Pending records the new day), and "Official Invoice" uses it as the invoice date. Saved invoices are never rewritten. Projects without a recorded day keep using the start date
- [x] **INV-02**: With no uploaded logo, or after "Remove logo", the preview, settings preview and PDF show the "L" box
- [x] **INV-03**: New invoice IDs are month (3 letters) + 1 random digit + 2-digit monthly sequence + 1 random digit (`DEC4072`); from sequence 100 there are 2 leading random digits (`DEC481002`). Existing IDs are unchanged
- [x] **INV-04**: Monthly sequence continues from the highest number in cloud and history, and an ID already in history is regenerated on save
- [x] **INV-05**: If a project cannot be staged for the invoice page, the user stays on the Tracker with an error; a malformed payload is reported on the invoice page

### Security

- [x] **SECR-01**: `backups/` is untracked, ignored, and purged from all branches and tags; local files are kept. Force-push only after explicit confirmation
- [ ] **SECR-02**: Admin signs in once and gets a short-lived, signed, httpOnly, SameSite=Strict cookie; the secret is no longer kept in browser storage
- [ ] **SECR-03**: Login and admin secret checks lock an ID + IP for 15 minutes after 5 failures, backed by a Supabase table
- [ ] **SECR-04**: All pages run with no inline scripts and `script-src` without `'unsafe-inline'`
- [ ] **SECR-05**: `supabase-js` is served from the app's own domain, and CDN script hosts (including the html2pdf fallback) are removed from the pages and CSP
- [x] **SECR-06**: A test confirms secret files stay gitignored and excluded from deploys

### Refactoring

No build step; public globals such as `window.StudioDB` keep the same surface.

- [x] **DEBT-05**: `db.js` is split by responsibility
- [x] **DEBT-06**: `invoices/app.js` is split by responsibility
- [x] **DEBT-07**: `push/client.js` is split by responsibility
- [x] **DEBT-08**: `admin.html` CSS and JS live in external files under `luminosity/scripts/admin/` and a stylesheet
- [x] **DEBT-09**: The push-only service worker contract (no fetch handler, no cache) is unchanged and locked by a test

### Mobile (<= 768px, desktop unchanged)

- [x] **MOB-01**: A UI design contract with mockups is approved by the user before mobile code is written
- [x] **MOB-02**: Tracker has app-like mobile layouts: bottom tab bar, card lists, full-screen forms
- [x] **MOB-03**: Invoice Studio has the app-like mobile layout
- [x] **MOB-04**: Admin and Portal have the app-like mobile layout (tab bar only where there is more than one view)
- [x] **MOB-05**: Verified by emulation at 360/390/768px and by the user on a real Android phone

## Out of Scope

| Feature | Reason |
|---------|--------|
| Configurable invoice ID pattern | A fixed format was chosen |
| Re-dating saved invoices on status change | Handoff-only was chosen |
| Offline app-shell caching | Service worker stays push-only |
| Removing `style-src 'unsafe-inline'` | Pages rely heavily on inline styles |
| Browser E2E tests | Would add a dependency |
| Real-device iOS testing | Not available; iOS is emulated only |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| TEST-01 | Phase 11 | Complete |
| TEST-02 | Phase 11 | Complete |
| TEST-03 | Phase 11 | Complete |
| TEST-04 | Phase 11 | Complete |
| INV-01 | Phase 12 | Complete |
| INV-02 | Phase 12 | Complete |
| INV-03 | Phase 12 | Complete |
| INV-04 | Phase 12 | Complete |
| INV-05 | Phase 12 | Complete |
| SECR-01 | Phase 11 | Complete |
| SECR-02 | Phase 13 | Pending |
| SECR-03 | Phase 13 | Pending |
| SECR-04 | Phase 13 | Pending |
| SECR-05 | Phase 13 | Pending |
| SECR-06 | Phase 11 | Complete |
| DEBT-05 | Phase 11 | Complete |
| DEBT-06 | Phase 11 | Complete |
| DEBT-07 | Phase 11 | Complete |
| DEBT-08 | Phase 11 | Complete |
| DEBT-09 | Phase 11 | Complete |
| MOB-01 | Phase 14 | Complete |
| MOB-02 | Phase 14 | Complete |
| MOB-03 | Phase 14 | Complete |
| MOB-04 | Phase 14 | Complete |
| MOB-05 | Phase 14 | Complete |

Coverage: 25/25 requirements mapped, none unmapped or duplicated.

---
*Requirements defined: 2026-12-30*
