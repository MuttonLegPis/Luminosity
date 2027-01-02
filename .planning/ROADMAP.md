# Roadmap: Luminosity

## Milestones

- ✅ **v1.0 MVP** — Phases 1–4 (shipped 2026-12-18)
- ✅ **v0.1.1 alpha 0.1.1** — Phases 5–7 (shipped 2026-12-24)
- ✅ **v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish** — Phases 8–10 (shipped 2026-12-25)
- ✅ **v0.1.3 Hardening, Mobile Redesign & Debt Paydown** — Phases 11–14 (shipped 2026-12-30)
- 🚧 **v0.1.5-alpha Quick Wins, UX Polish & Safety Net** — Phases 15–16 (in progress)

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

<details>
<summary>✅ v0.1.3 Hardening, Mobile Redesign & Debt Paydown (Phases 11–14) — SHIPPED 2026-12-30</summary>

- [x] **Phase 11: Backup Purge, Test Safety Net & Module Splits** (6/6 plans) — completed 2026-12-30
- [x] **Phase 12: Invoicing Fixes** (3/3 plans) — completed 2026-12-30
- [x] **Phase 13: Security Hardening** (3/3 plans) — completed 2026-12-30
- [x] **Phase 14: App-Like Mobile Redesign** (5/5 plans) — completed 2026-12-30

Archive: [v0.1.3-ROADMAP.md](milestones/v0.1.3-ROADMAP.md) · [v0.1.3-REQUIREMENTS.md](milestones/v0.1.3-REQUIREMENTS.md)

</details>

### 🚧 v0.1.5-alpha Quick Wins, UX Polish & Safety Net

- [x] **Phase 15: Quick Wins & UX Polish** (4/4 plans) — completed 2027-01-02
- [x] **Phase 16: Live Browser E2E Safety Net** (3/3 plans) — completed 2027-01-02

## Phase Details

### Phase 15: Quick Wins & UX Polish
**Goal**: Streamline invoice creation from Project Log, enable secure admin password resets, and add responsive, CSP-safe loading states across all four screens
**Depends on**: Nothing (builds on `v0.1.4` baseline)
**Requirements**: AUTO-01, AUTO-02, ADMN-01, ADMN-02, UXPL-01, UXPL-02
**Success Criteria** (what must be TRUE):
  1. Launching **Official Invoice** from a Project Log (`Opal`) row accurately autofills project, client, line-item, payment/advance, and pending-date fields in Invoice Studio (`Indigolite`), never overwriting studio defaults with blanks or `"undefined"`/`"null"`
  2. Admin can change/reset any provisioned user's password from `/admin` through an authenticated server endpoint (`api/admin/users.js`) backed by the Supabase Auth Admin API, with inline validation and no plaintext password storage or viewing
  3. Portal, Tracker, Invoice Studio, and Admin show CSS-only skeleton loaders, progress bars, or loading animations during hydration, sync/save, user fetch, and PDF export — honoring `prefers-reduced-motion`
  4. Every loading state clears cleanly on success, empty state, offline fallback, and API error, with zero inline scripts, `script-src 'self'` CSP intact, and `npm test` green
**UI hint**: yes
**Plans**: TBD

### Phase 16: Live Browser E2E Safety Net
**Goal**: Establish a repeatable Playwright / browser E2E smoke suite verifying the core studio workflow end-to-end before larger `v0.2.0-alpha` UI/branding changes
**Depends on**: Phase 15
**Requirements**: E2ET-01, E2ET-02
**Success Criteria** (what must be TRUE):
  1. Developer can run the Playwright E2E smoke suite via a documented `npm` script covering `login → tracker → client → invoice → PDF export`
  2. Tests assert zero unexpected console errors and zero CSP violations across every visited screen
  3. Tests run deterministically without mutating production data (using isolated fixtures/mocks or dedicated local test harness)
  4. Existing unit tests (`npm test`) and strict CSP (`script-src 'self'`) remain passing alongside the new E2E suite
**Plans**: 3 plans

Plans:
- [x] 16-01-PLAN.md — Playwright setup, config, repo hygiene, and offline harness (`server.cjs`, `mocks.cjs`, `fixtures.cjs`)
- [x] 16-02-PLAN.md — Desktop E2E full studio workflow (`login → tracker → client → invoice → PDF export`) and secondary screens (`smoke.spec.cjs`)
- [x] 16-03-PLAN.md — Mobile (`390×844`) responsive E2E smoke pass and `README.md` documentation (`mobile.spec.cjs`, `README.md`)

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
| 8. Subfolder Migration, Domain Restructure & Edge Routing | v0.1.2 | 3/3 | Complete | 2026-12-24 |
| 9. Push & KV Tech-Debt Fixes & Legacy SW Cleanup | v0.1.2 | 2/2 | Complete | 2026-12-24 |
| 10. Root Landing Page & Documentation Rewrite | v0.1.2 | 2/2 | Complete | 2026-12-30 |
| 11. Backup Purge, Test Safety Net & Module Splits | v0.1.3 | 6/6 | Complete | 2026-12-30 |
| 12. Invoicing Fixes | v0.1.3 | 3/3 | Complete | 2026-12-30 |
| 13. Security Hardening | v0.1.3 | 3/3 | Complete | 2026-12-30 |
| 14. App-Like Mobile Redesign | v0.1.3 | 5/5 | Complete | 2026-12-30 |
| 15. Quick Wins & UX Polish | v0.1.5-alpha | 4/4 | Complete | 2027-01-02 |
| 16. Live Browser E2E Safety Net | v0.1.5-alpha | 3/3 | Complete | 2027-01-02 |
