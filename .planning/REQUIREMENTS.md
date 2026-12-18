# Requirements: Luminosity

**Defined:** 2026-12-16
**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Code Cleanup & Bug Fixes

- [x] **FIX-01**: Remove `DEFAULT_STUDIO_BACKUP` embedded client/project data and prune unused `StudioDB` methods (`configureCredentials`, `pullCloudToLocal`, `migrateLocalDataToCloud`, `syncStudioBackupToCloud`) in `assets/js/db.js`
- [x] **FIX-02**: Implement working CSV export for `#btnExportCsv` in Invoice Studio (`invoices.html`, `assets/js/invoices.js`)
- [x] **FIX-03**: Fix offline/failed project deletion resurrection by tracking tombstones/pending deletes before pulling remote rows on sync (`assets/js/db.js`)
- [x] **FIX-04**: Prevent historical PDF export from overwriting active `invoice:draft` via autosave suppression or isolated DOM rendering (`assets/js/invoices.js`)
- [x] **FIX-05**: Route full JSON backup exports through `StudioDB` (`listAllKeys`, `storeGet`, `loadProjects`) so cloud-only records are included (`tracker.html`, `assets/js/invoices.js`)
- [x] **FIX-06**: Fix `ensureReady()` so callers in `'syncing'` or `'error'` states wait or retry properly instead of resolving a stale `initPromise` (`assets/js/db.js`)
- [x] **FIX-07**: Make monthly invoice sequence generation atomic and collision-safe across concurrent sessions (`assets/js/invoices.js`, `supabase-schema.sql`)
- [x] **FIX-08**: Fix encoding artifact (`?`) in the analytics pie chart readout (`tracker.html`)
- [x] **FIX-09**: Consolidate triple-redundant `localStorage` project keys (`projects-data`, `shoots-data`, `projects-data-backup`) into a single canonical cache with one-time migration (`assets/js/db.js`, `tracker.html`)
- [x] **FIX-10**: Make destructive cloud replacements (`clearAllProjects`, `replaceAllProjects`, `replaceInvoiceKV`) and dual-store invoice writes transactional via PostgreSQL RPCs, and replace the blind 2.5s `SELF_ECHO_WINDOW_MS` with per-tab client ID / revision checks (`assets/js/db.js`, `supabase-schema.sql`)
- [x] **FIX-11**: Fix performance bottlenecks: single-row `saveProject()`, incremental realtime payload updates, active-view-only rendering with debounced search, `URL.revokeObjectURL()` cleanup, and conditional Database tab re-renders (`tracker.html`, `assets/js/db.js`, `assets/js/invoices.js`)

### Security Hardening

- [x] **SEC-01**: Eliminate DOM/stored XSS by validating `logoDataUrl` mime/base64 and assigning `.src` via DOM properties instead of `innerHTML` (`assets/js/invoices.js`)
- [x] **SEC-02**: Eliminate inline `onclick="...('${id}')"` interpolation XSS in `tracker.html` by switching to `data-*` attributes and delegated event listeners
- [x] **SEC-03**: Neutralize CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) on all CSV exports (`tracker.html`, `assets/js/invoices.js`)
- [x] **SEC-04**: Pin `@supabase/supabase-js` to an exact version with SRI `integrity` attributes, and add `Content-Security-Policy`, `Referrer-Policy`, and `Strict-Transport-Security` headers in `vercel.json`
- [x] **SEC-05**: Remove hardcoded Supabase fallback credentials from client JS (`assets/js/db.js`) and rely on `/api/config` (`api/config.js`) environment configuration

### Multi-User Authentication & Data Isolation

- [x] **AUTH-01**: Admin can create and manage studio user accounts with unique user IDs and securely hashed passwords stored in PostgreSQL (no open self-registration)
- [x] **AUTH-02**: User can log in with user ID and password verified server-side, receiving an authenticated session that protects `tracker.html` and `invoices.html` (replacing hardcoded `'1234'` and client-only `sessionStorage`)
- [x] **AUTH-03**: User can log out cleanly, clearing session credentials and local user cache so switching users never leaks prior data
- [x] **AUTH-04**: Each user's projects, invoices, settings (`studio_kv`), and clients are strictly scoped by `user_id` and enforced by Supabase Row-Level Security (RLS) so users can only view and mutate their own records

### Quality-of-Life & New Features

- [x] **QOL-01**: **Client Management** — User can create, edit, search, and delete client profiles (name, email, phone, company/billing details) and select/link clients when creating projects and invoices
- [x] **QOL-02**: **Shoot Reminders** — User sees upcoming and overdue shoot/delivery reminders with configurable reminder lead times and status dismissal/acknowledgment
- [x] **QOL-03**: **Mobile Layout** — Portal, Tracker, and Invoice Studio adapt cleanly to mobile screens with responsive navigation, forms, tables/cards, and touch-friendly controls
- [x] **QOL-04**: **UI Navigation Optimization** — Fast, reliable navigation across Portal, Tracker views, and Invoice Studio (including safe cross-page handoff without losing staged invoice drafts)
- [x] **QOL-05**: **UI Sounds** — Subtle synthesized audio feedback for key UI actions (login, save, delete, export, reminders) with a persistent mute/enable toggle

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Architecture & Scaling

- **ARCH-01**: Full extraction of `tracker.html` inline CSS/JS into `assets/css/tracker.css` and modular `assets/js/` files + automated test suite (`package.json`)
- **ARCH-02**: Move base64 `logoDataUrl` storage to Supabase Storage and replace 500-invoice `invoice-history` KV cap with paginated `invoices` table queries

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Removing `/special/` rewrite in `vercel.json` or repo `builds/`/`backups/` archives | External rewrite is intentional; keep existing repository artifacts untouched |
| Public self-service user registration | Accounts are strictly provisioned by an admin |
| Cross-user shared workspaces | Each user owns isolated projects, clients, and invoices |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| FIX-01 | Phase 1 | Complete |
| FIX-02 | Phase 2 | Complete |
| FIX-03 | Phase 2 | Complete |
| FIX-04 | Phase 2 | Complete |
| FIX-05 | Phase 2 | Complete |
| FIX-06 | Phase 2 | Complete |
| FIX-07 | Phase 2 | Complete |
| FIX-08 | Phase 2 | Complete |
| FIX-09 | Phase 2 | Complete |
| FIX-10 | Phase 2 | Complete |
| FIX-11 | Phase 2 | Complete |
| SEC-01 | Phase 2 | Complete |
| SEC-02 | Phase 2 | Complete |
| SEC-03 | Phase 2 | Complete |
| SEC-04 | Phase 1 | Complete |
| SEC-05 | Phase 1 | Complete |
| AUTH-01 | Phase 1 | Complete |
| AUTH-02 | Phase 1 | Complete |
| AUTH-03 | Phase 1 | Complete |
| AUTH-04 | Phase 1 | Complete |
| QOL-01 | Phase 3 | Complete |
| QOL-02 | Phase 3 | Complete |
| QOL-03 | Phase 4 | Complete |
| QOL-04 | Phase 4 | Complete |
| QOL-05 | Phase 4 | Complete |

**Coverage:**
- v1 requirements: 25 total
- Mapped to phases: 25
- Unmapped: 0

---
*Requirements defined: 2026-12-16*
*Last updated: 2026-12-16 after roadmap creation*
