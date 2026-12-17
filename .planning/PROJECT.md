# Luminosity

## What This Is

Luminosity is a static multi-page web application for creative/production studio management, combining a studio login portal (`index.html`), a project & financial ledger tracker (`tracker.html`), and an A4 PDF invoice generator (`invoices.html`) backed by browser `localStorage` and Supabase PostgreSQL (`assets/js/db.js`, `api/config.js`, `supabase-schema.sql`). This milestone hardens and debugs the existing brownfield codebase, replaces the single hardcoded passcode with an admin-provisioned multi-user authentication system with per-user data isolation, and adds key quality-of-life features for daily studio operations.

## Core Value

Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## Requirements

### Validated

- ✓ Studio login portal with shutter transition and tab-scoped session guard (`index.html`, `assets/js/auth.js`) — existing
- ✓ Project CRUD with multi-installment payment ledger, itemized expenses, search/filter/sort, and Table/Grid/Analytics views (`tracker.html`) — existing
- ✓ Official Invoice handoff from Tracker to Invoice Studio with live A4 preview and PDF export via `html2pdf.js` (`invoices.html`, `assets/js/invoices.js`) — existing
- ✓ Offline-first `localStorage` caching paired with Supabase PostgreSQL persistence (`projects`, `invoices`, `studio_kv`) and Realtime sync (`assets/js/db.js`, `supabase-schema.sql`) — existing
- ✓ JSON studio backup import/export and project financial CSV export (`tracker.html`, `assets/js/invoices.js`) — existing
- ✓ Vercel static hosting with clean URL rewrites and `/api/config` serverless runtime configuration (`vercel.json`, `api/config.js`) — existing
- ✓ Removed `DEFAULT_STUDIO_BACKUP` embedded client/project data and pruned unused `StudioDB` management methods (`assets/js/db.js`) — Quick Task `261216-lwt` & Phase 1
- ✓ Admin-provisioned multi-user authentication (`/admin`, `/api/admin/users`, `/api/auth/*`, `index.html`) with server-verified Studio User ID + Password — Phase 1
- ✓ Per-user PostgreSQL Row-Level Security (`user_id` + `auth.uid()`), composite `(user_id, id)` / `(user_id, key)` PKs, and per-user `localStorage` cache isolation — Phase 1
- ✓ Pinned CDN SRI hashes, CSP/HSTS/Referrer-Policy headers (`vercel.json`), and env-only `/api/config` (`SEC-04`, `SEC-05`) — Phase 1
- ✓ Sync reliability, transactional RPCs, atomic invoice sequences, active-view rendering, `SEC-01` logo sanitization, `SEC-02` delegated `data-action` event handling, and `SEC-03` CSV formula neutralization (`FIX-02`–`FIX-11`, `SEC-01`–`SEC-03`) — Quick Task `261216-lwt` & Phase 2
- ✓ Personal Client Directory CRUD (`public.clients` + RLS/Realtime + Tracker `Clients` tab + Project/Invoice linking) and Shoot & Delivery Reminders Tray (`QOL-01`, `QOL-02`) — Phase 3

### Active

- [ ] Optimize mobile layout across Portal, Tracker, and Invoice Studio (`QOL-03`)
- [ ] Optimize UI navigation flow and safe cross-page invoice handoff (`QOL-04`)
- [ ] Add configurable synthesized UI audio feedback (`QOL-05`)
- [ ] Add Client Management (client directory CRUD linked to projects and invoices)
- [ ] Add Shoot Reminders (upcoming/overdue shoot & delivery alerts/notifications)
- [ ] Optimize mobile layout across Portal, Tracker, and Invoice Studio
- [ ] Optimize UI navigation flow and add configurable UI audio feedback (UI sounds)

### Out of Scope

- Public self-service user registration / open sign-up — accounts are strictly admin-created for now
- Cross-user shared workspaces or team collaboration on the same project records — each user owns isolated projects and invoices in this milestone

## Context

- **Brownfield Codebase:** Mapped in `.planning/codebase/` (`STACK.md`, `ARCHITECTURE.md`, `STRUCTURE.md`, `CONVENTIONS.md`, `TESTING.md`, `INTEGRATIONS.md`, `CONCERNS.md`).
- **Tech Stack:** Zero-build static HTML5/CSS3/ES6+ JavaScript MPA deployed on Vercel (`vercel.json`) with Node.js serverless function (`api/config.js`), `@supabase/supabase-js@2` via CDN, `html2pdf.bundle.min.js`, and Supabase PostgreSQL (`supabase-schema.sql`). No `package.json` or test runner currently exists.
- **Current Security & Data Gaps (`.planning/codebase/CONCERNS.md`):**
  - Hardcoded client passcode (`'1234'` in `assets/js/auth.js`) and permissive `anon` RLS policies (`using (true)`) expose all studio data.
  - `DEFAULT_STUDIO_BACKUP` (`assets/js/db.js:24-180`) embeds real client/project data directly in client-side JS, alongside unused `StudioDB` methods (`configureCredentials`, `pullCloudToLocal`, `migrateLocalDataToCloud`, `syncStudioBackupToCloud`).
  - Multiple sync, export, and XSS bugs require systematic one-by-one triage and verification.

## Constraints

- **Deployment Platform:** Must continue running cleanly on Vercel static hosting + Vercel Serverless Functions (`api/*.js`) with Supabase PostgreSQL.
- **Data Integrity:** Existing schema migrations and multi-tenant isolation (`user_id` scoping + RLS) must protect existing data and avoid breaking offline/online sync semantics.
- **No Unapproved Open Access:** User accounts must be provisioned exclusively by an admin; unauthenticated database access must be closed.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Per-user data isolation (multi-tenant) | Each user has separate projects and invoices rather than sharing one global studio dataset | ✓ Validated in Phase 1 (`user_id` + `auth.uid()` RLS, composite PKs) |
| Admin-only account creation | Prevent unauthorized signups; admin provisions user IDs and passwords | ✓ Validated in Phase 1 (`/admin` + `/api/admin/users` gated by `ADMIN_SECRET_KEY`) |
| Auth mechanism (Supabase Auth + Admin API vs custom DB + Vercel JWT) | Needs research against Vercel + Supabase stack and per-user RLS requirements | ✓ Selected Supabase Auth + Vercel Admin Serverless API (Phase 1) |
| Systematic triage of `CONCERNS.md` bugs & tech debt | Fix known data-loss, sync, security, and maintainability issues alongside `DEFAULT_STUDIO_BACKUP` removal | ✓ Completed in Quick Tasks `261216-lkf`/`261216-lwt` & Phase 2 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-17 after Phase 3*
