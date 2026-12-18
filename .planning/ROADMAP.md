# Roadmap: Luminosity

## Overview

Luminosity evolves from a single-passcode static studio tool with open database policies into a hardened, multi-user studio platform. First, we establish admin-provisioned authentication, strict per-user PostgreSQL Row-Level Security, and runtime security headers while stripping embedded client PII and hardcoded keys. Next, we resolve the sync, transactional persistence, performance, export, and XSS issues across the Tracker and Invoice Studio. Finally, we deliver core daily workflow features—a user-scoped Client Directory and Shoot Reminders—followed by responsive mobile layouts, reliable cross-page navigation, and configurable UI audio feedback.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Multi-User Auth, Data Isolation & Security Foundation** - Admin-provisioned user accounts, server-verified login/logout, per-user RLS scoping, and removal of embedded PII and hardcoded credentials (completed 2026-12-17)
- [x] **Phase 2: Sync Reliability, Performance & Hardening** - Offline-safe deletions, transactional cloud RPCs, atomic invoice sequences, fast view rendering, full backups, CSV exports, and XSS/formula injection fixes (completed 2026-12-17)
- [x] **Phase 3: Client Directory & Shoot Reminders** - User-scoped client CRUD linked to projects and invoices, plus configurable upcoming/overdue shoot and delivery reminders (completed 2026-12-17)
- [x] **Phase 4: Mobile Experience, Navigation Flow & Audio Feedback** - Responsive mobile layouts across Portal, Tracker, and Invoice Studio, safe cross-page draft handoff, and toggleable UI sounds (completed 2026-12-18)

## Phase Details

### Phase 1: Multi-User Auth, Data Isolation & Security Foundation
**Goal**: Studio administrators can provision isolated user accounts and users can securely log in, manage only their own data, and log out without exposing credentials or PII.
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, SEC-04, SEC-05, FIX-01
**Success Criteria** (what must be TRUE):
  1. An admin can create and manage studio user accounts with unique user IDs and securely hashed passwords stored in PostgreSQL, while public self-registration remains blocked.
  2. A user can log in through the portal (`index.html`) using their user ID and password verified server-side, gaining authenticated access to `tracker.html` and `invoices.html` while unauthenticated page or API access is rejected.
  3. A logged-in user only sees and mutates their own projects, invoices, and studio settings (`studio_kv`) enforced by PostgreSQL Row-Level Security (`user_id`), with zero cross-user leakage.
  4. Logging out clears the authenticated session and user-scoped local cache so a subsequent user logging into the same browser sees none of the previous user's records.
  5. Client JavaScript and deployment headers contain no embedded studio/client backup data (`DEFAULT_STUDIO_BACKUP`) or hardcoded Supabase fallback keys, and external scripts are pinned with SRI and protected by CSP/HSTS headers.
**Plans**: 3/3 plans complete
Plans:
**Wave 1**
- [x] 01-01-PLAN.md — Core auth tracer, env-only `/api/config`, `LuminosityAuth` + `StudioDB` JWT/RLS isolation, and `FIX-01` verification

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-02-PLAN.md — Admin provisioning API (`/api/admin/users`) and secret-gated `/admin` console (`admin.html`)
- [x] 01-03-PLAN.md — Protected workspace cache isolation, clean logout, pinned SRI scripts, and `vercel.json` CSP/HSTS/routing headers
**UI hint**: yes

### Phase 2: Sync Reliability, Performance & Hardening
**Goal**: Users can create, edit, delete, search, back up, and export projects and invoices reliably online or offline with transactional cloud sync, fast rendering, and XSS/CSV-safe handling.
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: FIX-02, FIX-03, FIX-04, FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10, FIX-11, SEC-01, SEC-02, SEC-03
**Success Criteria** (what must be TRUE):
  1. Deleting a project offline or during a network failure keeps it deleted across reloads and sync cycles, and concurrent or post-error database operations recover cleanly via a single canonical local cache and per-tab realtime sync.
  2. Creating simultaneous invoices across tabs or sessions produces unique, collision-free monthly invoice IDs, transactional cloud backups include cloud-only records, and exporting a historical PDF never overwrites the active invoice draft.
  3. Clicking "Export all to CSV" in Invoice Studio downloads a valid invoice register CSV, and all CSV exports from both Tracker and Invoice Studio neutralize spreadsheet formula injection.
  4. Project edits, status updates, debounced search, analytics chart inspection (without encoding artifacts), and background database updates respond immediately without full-table upserts, hidden-view rebuilds, or leaked object URLs.
  5. Untrusted project IDs and uploaded or imported `logoDataUrl` values cannot execute scripts in Tracker action controls or Invoice Studio previews.
**Plans**: 2/2 plans complete

Plans:
- [x] 02-01-PLAN.md — Tracker SEC-02 delegated event controls, SEC-03 CSV formula neutralization, and FIX-05/08/09/11 verification
- [x] 02-02-PLAN.md — Invoice Studio SEC-02/03 & FIX-04 hardening plus StudioDB multi-user sync/RPC regression verification
**UI hint**: yes

### Phase 3: Client Directory & Shoot Reminders
**Goal**: Studio users can manage a personal client directory linked to their projects and invoices, and stay on top of upcoming or overdue shoots and deliveries.
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: QOL-01, QOL-02
**Success Criteria** (what must be TRUE):
  1. A user can create, search, edit, and delete client profiles (name, email, phone, company/billing details) scoped strictly to their account.
  2. When creating or editing a project in Tracker or an invoice in Invoice Studio, the user can select a saved client to auto-populate and link client details.
  3. A user sees clear reminders for upcoming and overdue shoots or deliveries in Tracker, can configure reminder lead-time preferences, and can dismiss or acknowledge individual reminders.
**Plans**: 3/3 plans complete

Plans:
**Wave 1**
- [x] 03-01-PLAN.md — Multi-tenant `public.clients` schema, `StudioDB` client CRUD/tombstones/Realtime, `LuminosityAuth` cache cleanup, and Invoice Studio saved-client Bill-To picker (`QOL-01`)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-02-PLAN.md — Tracker Client Directory (`#viewClientsBtn`, `#clientsView`, `#clientModalOverlay`), `#projectClientSelect` linking, `Official Invoice` handoff, and backup export/import (`QOL-01`)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03-03-PLAN.md — Shoot & Delivery Reminders classifier, Header Bell + Reminders Tray, `reminders:prefs` persistence/sync, and lead-time/acknowledge controls (`QOL-02`)
**UI hint**: yes

### Phase 4: Mobile Experience, Navigation Flow & Audio Feedback
**Goal**: Users enjoy responsive mobile layouts across all three pages, seamless navigation and invoice handoff without draft loss, and configurable UI audio feedback.
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: QOL-03, QOL-04, QOL-05
**Success Criteria** (what must be TRUE):
  1. On mobile viewports, Portal (`index.html`), Tracker (`tracker.html`), and Invoice Studio (`invoices.html`) render cleanly without horizontal overflow, with touch-friendly controls, readable project cards/tables, and usable forms and sidebars.
  2. Navigating between Portal, Tracker views, and Invoice Studio is fast and reliable, and triggering "Official Invoice" from a project survives page reloads without losing the staged invoice draft.
  3. Key user interactions (login, save, delete, export, reminders) play subtle synthesized audio feedback that can be toggled on or muted with persistence across reloads.
**Plans**: 3/3 plans complete
Plans:
**Wave 1**
- [x] 04-01-PLAN.md — Zero-dependency `LuminosityAudio` synthesizer (`assets/js/audio.js`), Portal `#soundToggleBtn` + login cue, and Portal/Admin `100dvh` mobile hardening (`QOL-03`, `QOL-05`)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 04-02-PLAN.md — Tracker mobile layout, active view hash/session persistence, `#mobileInvoiceNavBtn`, `stagedAt` handoff, and Tracker audio cues (`QOL-03`, `QOL-04`, `QOL-05`)
- [x] 04-03-PLAN.md — Invoice Studio `#mobileModeBar` (`Controls` / scaled `A4 Preview`), reload-safe `Official Invoice` draft handoff, `flushPendingDraftSave()`, and audio cues (`QOL-03`, `QOL-04`, `QOL-05`)
**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Multi-User Auth, Data Isolation & Security Foundation | 3/3 | Complete    | 2026-12-17 |
| 2. Sync Reliability, Performance & Hardening | 2/2 | Complete    | 2026-12-17 |
| 3. Client Directory & Shoot Reminders | 3/3 | Complete    | 2026-12-17 |
| 4. Mobile Experience, Navigation Flow & Audio Feedback | 3/3 | Complete    | 2026-12-18 |
