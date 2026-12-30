# Roadmap: Luminosity

## Milestones

- ✅ **v1.0 MVP** — Phases 1–4 (shipped 2026-12-18)
- ✅ **v0.1.1 alpha 0.1.1** — Phases 5–7 (shipped 2026-12-24)
- ✅ **v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish** — Phases 8–10 (shipped 2026-12-25)
- ✅ **v0.1.3 Hardening, Mobile Redesign & Debt Paydown** — Phases 11–14 (shipped 2026-12-30)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–4) — SHIPPED 2026-12-18</summary>

- [x] **Phase 1: Multi-User Auth, Data Isolation & Security Foundation** (3/3 plans) — completed 2026-12-17
- [x] **Phase 2: Sync Reliability, Performance & Hardening** (2/2 plans) — completed 2026-12-17
- [x] **Phase 3: Client Directory & Shoot Reminders** (3/3 plans) — completed 2026-12-17
- [x] **Phase 4: Mobile Experience, Navigation Flow & Audio Feedback** (3/3 plans) — completed 2026-12-18

Archive: [v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) · [v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md) · [v1.0-MILESTONE-AUDIT.md](milestones/v1.0-MILESTONE-AUDIT.md)

</details>

<details>
<summary>✅ v0.1.1 alpha 0.1.1 (Phases 5–7) — SHIPPED 2026-12-24</summary>

- [x] **Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline** (6/6 plans) — completed 2026-12-24
- [x] **Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications** (5/5 plans) — completed 2026-12-24
- [x] **Phase 7: Daily Scheduled Dispatch & Notification Deep-Linking** (2/2 plans) — completed 2026-12-24

Archive: [v0.1.1-ROADMAP.md](milestones/v0.1.1-ROADMAP.md) · [v0.1.1-REQUIREMENTS.md](milestones/v0.1.1-REQUIREMENTS.md) · [v0.1.1-MILESTONE-AUDIT.md](milestones/v0.1.1-MILESTONE-AUDIT.md)

</details>

<details>
<summary>✅ v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish (Phases 8–10) — SHIPPED 2026-12-25</summary>

- [x] **Phase 8: Subfolder Migration, Domain Restructure & Edge Routing** (3/3 plans) — completed 2026-12-24
- [x] **Phase 9: Push & KV Tech-Debt Fixes & Legacy SW Cleanup** (2/2 plans) — completed 2026-12-24
- [x] **Phase 10: Root Landing Page & Documentation Rewrite** (2/2 plans) — completed 2026-12-25

Archive: [v0.1.2-ROADMAP.md](milestones/v0.1.2-ROADMAP.md) · [v0.1.2-REQUIREMENTS.md](milestones/v0.1.2-REQUIREMENTS.md) · [v0.1.2-MILESTONE-AUDIT.md](milestones/v0.1.2-MILESTONE-AUDIT.md)

</details>

- [x] **Phase 11: Backup Purge, Test Safety Net & Module Splits** - Client data leaves git history; tests are written, then the large files are split with no behaviour change (completed 2026-12-30)
- [x] **Phase 12: Invoicing Fixes** - Pending-day invoice date, "L" logo box, `MONXYYX` IDs, no silent handoff failure (completed 2026-12-30)
- [x] **Phase 13: Security Hardening** - Admin cookie session, login throttling, no inline or CDN scripts (completed 2026-12-30)
- [ ] **Phase 14: App-Like Mobile Redesign** - Approved design contract, then phone layouts for all four screens

## Phase Details

### Phase 11: Backup Purge, Test Safety Net & Module Splits
**Goal**: Client data is gone from the repository and its history, and the oversized files are split into smaller ones with the app behaving as before
**Depends on**: Nothing
**Requirements**: SECR-01, SECR-06, TEST-01, TEST-02, TEST-03, TEST-04, DEBT-05, DEBT-06, DEBT-07, DEBT-08, DEBT-09
**Success Criteria** (what must be TRUE):
  1. A fresh clone from GitHub has no backup JSON on any branch or tag, the local backup files are still there, and the force-push ran only after the user explicitly confirmed it
  2. `npm test` passes with new tests for `db.js` sync, pending deletes, migration and RPC errors, invoice math, IDs and settings, tracker state, render and handoff, and the admin console, `api/admin/users.js` and `api/auth/*`
  3. User can sign in, manage projects and clients, create and export an invoice, change push alerts and use `/admin` exactly as before, with no new console errors
  4. `db.js`, `invoices/app.js` and `push/client.js` are each split by responsibility, `admin.html` loads its CSS and JS from external files, and public globals such as `window.StudioDB` are unchanged
  5. A test fails if a secret or backup file stops being git-ignored or excluded from deploys, or if `sw.js` gains a fetch handler or cache
**Plan order**: (1) Purge first, as a standalone gated plan: copy `backups/` outside the repo, untrack, ignore, rewrite history, confirm, force-push. (2) Characterization tests, passing against the unsplit code and resolving source paths through `tests/_paths.cjs`. (3) Admin extraction and module splits, with no behaviour changes
**Plans**: 6/6 plans complete

Plans:
**Wave 1**
- [x] 11-01-PLAN.md — Gated purge of `backups/` and `Exported JSONs/` from all branches and tags (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 11-02-PLAN.md — Shared test loader, `db.js` characterization, secret hygiene and push-only worker guards (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 11-03-PLAN.md — Invoice and tracker characterization tests (wave 3)
- [x] 11-04-PLAN.md — Admin console, admin API and auth API characterization tests (wave 3)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 11-05-PLAN.md — Split `db.js` and the push client (wave 4)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 11-06-PLAN.md — Split `invoices/app.js`, extract admin CSS and JS, user check (wave 5)

### Phase 12: Invoicing Fixes
**Goal**: Invoices carry the right date, logo and ID, and a broken handoff is never silent
**Depends on**: Phase 11
**Requirements**: INV-01, INV-02, INV-03, INV-04, INV-05
**Success Criteria** (what must be TRUE):
  1. "Official Invoice" dates the invoice to the day the project last became Pending, or to the start date if no day was recorded, and saved invoices keep their dates
  2. With no uploaded logo, or after "Remove logo", the preview, settings preview and exported PDF show the "L" box
  3. The 7th invoice of December gets an ID shaped like `DEC4072` and the 100th like `DEC481002`; existing IDs are unchanged
  4. Numbering continues from the highest number found in cloud or history, and saving an ID already in history produces a new one
  5. If a project cannot be staged, the user stays on the Tracker with an error; a malformed payload is reported on the invoice page
**Notes**: Old IDs (`MON` + sequence + 2 random characters) can look identical to new ones, so the "highest number" logic must not read an old ID with the new digit positions. Current IDs start with `#` and the requirement examples do not: confirm which to keep when discussing the phase
**Plans**: 3/3 plans complete

Plans:
**Wave 1**
- [x] 12-01-PLAN.md — Pending-day invoice date, stored in Supabase with a missing-column fallback (wave 1)
- [x] 12-02-PLAN.md — `MONXYYX` IDs, history-aware numbering, save never overwrites (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 12-03-PLAN.md — Visible handoff errors and the "L" logo box (wave 2)
**UI hint**: yes

### Phase 13: Security Hardening
**Goal**: Password guessing is throttled, the admin secret is not kept in the browser, and pages run only script files served by the app
**Depends on**: Phase 11
**Requirements**: SECR-02, SECR-03, SECR-04, SECR-05
**Success Criteria** (what must be TRUE):
  1. Admin enters the secret once and stays signed in through reloads until the short-lived httpOnly, SameSite=Strict cookie expires; browser storage holds no secret
  2. After 5 failed logins or admin secret checks for the same ID + IP, further attempts are refused for 15 minutes
  3. Portal, Tracker, Invoice Studio and Admin work with `script-src` free of `'unsafe-inline'`, with no inline scripts and no CSP violations in the console
  4. All scripts, including supabase-js and the PDF library, load from the app's own domain; the CSP names no CDN script host and PDF export still works
**Notes**: Inline scripts remain in the Portal, Tracker and Invoice Studio pages as well as Admin; move them all out before tightening the CSP. The lockout table needs `database/schema.sql` re-run on the live Supabase project
**Plans**: 3/3 plans complete

Plans:
**Wave 1**
- [x] 13-01-PLAN.md — Brute-force login lockout table, shared lockout helper, and login endpoint throttling (wave 1)
- [x] 13-02-PLAN.md — Self-hosted supabase-js, inline-script externalization, CDN removal, and `script-src 'self'` CSP (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 13-03-PLAN.md — Signed HttpOnly admin session cookie, cookie-only admin API with lockout, and browser storage removal (wave 2)

### Phase 14: App-Like Mobile Redesign
**Goal**: On a phone, Portal, Tracker, Invoice Studio and Admin work like an app, and desktop looks as it does today
**Depends on**: Phase 12, Phase 13
**Requirements**: MOB-01, MOB-02, MOB-03, MOB-04, MOB-05
**Success Criteria** (what must be TRUE):
  1. User approves a UI design contract with mockups before any mobile code is written
  2. At 768px and below, Tracker has a bottom tab bar, card lists and full-screen forms
  3. At 768px and below, Invoice Studio, Admin and Portal have the app-like layout, with a tab bar only where there is more than one view
  4. Above 768px, every screen looks and behaves as it did before this phase
  5. Screens pass emulation at 360, 390 and 768px and the user's check on a real Android phone
**Notes**: Existing 860px and 900px rules also apply above 768px, so they must keep working between 769px and 900px
**Plans**: 5/5 plans executed

Plans:
**Wave 1**
- [x] 14-01-PLAN.md — Clickable mockups and the blocking user approval (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 14-02-PLAN.md — Tracker shell: tracer tab bar, top bar, sheets, FAB, full-screen forms (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 14-03-PLAN.md — Tracker project and client cards, KPI strip and chips (wave 3)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 14-04-PLAN.md — Invoice Studio tabs, action bar, saved cards, smart default tab (wave 4)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 14-05-PLAN.md — Admin and Portal layouts, regression sweep and real-device check (wave 5)

**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Multi-User Auth, Data Isolation & Security Foundation | v1.0 | 3/3 | Complete | 2026-12-17 |
| 2. Sync Reliability, Performance & Hardening | v1.0 | 2/2 | Complete | 2026-12-17 |
| 3. Client Directory & Shoot Reminders | v1.0 | 3/3 | Complete | 2026-12-17 |
| 4. Mobile Experience, Navigation Flow & Audio Feedback | v1.0 | 3/3 | Complete | 2026-12-18 |
| 5. Web Push Foundation, Schema & VAPID Delivery Pipeline | v0.1.1 | 6/6 | Complete | 2026-12-24 |
| 6. Reminders Tray Opt-In, Preferences & Test Notifications | v0.1.1 | 5/5 | Complete | 2026-12-24 |
| 7. Daily Scheduled Dispatch & Notification Deep-Linking | v0.1.1 | 2/2 | Complete | 2026-12-24 |
| 8. Subfolder Migration, Domain Restructure & Edge Routing | v0.1.2 | 3/3 | Complete    | 2026-12-24 |
| 9. Push & KV Tech-Debt Fixes & Legacy SW Cleanup | v0.1.2 | 2/2 | Complete    | 2026-12-24 |
| 10. Root Landing Page & Documentation Rewrite | v0.1.2 | 2/2 | Complete    | 2026-12-30 |
| 11. Backup Purge, Test Safety Net & Module Splits | v0.1.3 | 6/6 | Complete    | 2026-12-30 |
| 12. Invoicing Fixes | v0.1.3 | 3/3 | Complete    | 2026-12-30 |
| 13. Security Hardening | v0.1.3 | 3/3 | Complete | 2026-12-30 |
| 14. App-Like Mobile Redesign | v0.1.3 | 5/5 | Complete | 2026-12-30 |
