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
- ✓ Mobile layout optimization across Portal, Admin, Tracker, and Invoice Studio including `<= 900px` Controls/Preview switcher & scaled A4 `#sheet` (`QOL-03`) — Phase 4
- ✓ Safe reload-proof cross-page invoice handoff (`incoming_project` with `stagedAt`, preserved until save/clear) and persistent view hash navigation (`QOL-04`) — Phase 4
- ✓ Configurable synthesized Web Audio API UI feedback (`assets/js/audio.js`) enabled by default with persistent mute toggle across Portal, Tracker, and Invoice Studio (`QOL-05`) — Phase 4

### Active

*(All v1 active requirements validated across Phases 1–4.)*

### Out of Scope

- Public self-service user registration / open sign-up — accounts are strictly admin-created for now
- Cross-user shared workspaces or team collaboration on the same project records — each user owns isolated projects and invoices in this milestone

## Context

- **Shipped Architecture (v1.0):** Zero-build static HTML5/CSS3/ES6+ vanilla JS multi-page application (~17.6k LOC across HTML/CSS/JS/SQL) deployed on Vercel (`vercel.json`) with Node.js serverless endpoints (`api/config.js`, `api/auth/*.js`, `api/admin/users.js`), Supabase PostgreSQL + Auth + Realtime (`supabase-schema.sql`), vendored `html2pdf.bundle.min.js` + SRI fallback, and Web Audio UI synthesizer (`assets/js/audio.js`).
- **Hardening & Multi-User State:** Replaced hardcoded passcode `'1234'`, `DEFAULT_STUDIO_BACKUP`, client fallback keys, and open RLS with server-verified Studio User ID login, `admin.html` provisioning (`ADMIN_SECRET_KEY`), per-user `auth.uid() = user_id` RLS + transactional RPCs, per-user `localStorage` namespacing, zero inline `on*=` handlers, and CSP/HSTS/SRI headers.
- **Deferred Live Verification:** End-to-end live testing against Supabase (`supabase-schema.sql`), Vercel env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`), and browser mobile/audio/PDF UAT is queued for user env configuration.

## Constraints

- **Deployment Platform:** Must continue running cleanly on Vercel static hosting + Vercel Serverless Functions (`api/*.js`) with Supabase PostgreSQL.
- **Data Integrity:** Existing schema migrations and multi-tenant isolation (`user_id` scoping + RLS) must protect existing data and avoid breaking offline/online sync semantics.
- **No Unapproved Open Access:** User accounts must be provisioned exclusively by an admin; unauthenticated database access must be closed.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Per-user data isolation (multi-tenant) | Each user has separate projects, clients, and invoices rather than sharing one global studio dataset | ✓ Good — `user_id` + `auth.uid()` RLS, composite PKs (Phase 1 & 3) |
| Admin-only account creation | Prevent unauthorized signups; admin provisions user IDs and passwords | ✓ Good — `/admin` + `/api/admin/users` gated by SHA-256 `ADMIN_SECRET_KEY` (Phase 1) |
| Auth mechanism (Supabase Auth + Admin API) | Fits Vercel serverless + Supabase RLS with `<studioUserId>@users.luminosity.internal` handles | ✓ Good — JWT `sessionStorage` + `/api/auth/*` + `studio_profiles.is_active` (Phase 1) |
| Modularized Tracker & systemic bug triage | Eliminate monolithic `tracker.html` & resolve offline deletes, RPCs, XSS, CSV injection, performance | ✓ Good — Quick Tasks `261216-lkf`/`261216-lwt` & Phase 2 (`SEC-01`–`03`, `FIX-01`–`11`) |
| Relational `public.clients` + KV reminders prefs | Separate client directory from projects/invoices and sync lead-time/dismissal state per user | ✓ Good — `public.clients` PK/RLS + `reminders:prefs` `studio_kv` (Phase 3) |
| Zero-dependency Web Audio synthesizer & reload-safe handoff | Provide toggleable UI feedback without audio assets and protect staged drafts across reloads | ✓ Good — `LuminosityAudio` + `stagedAt`/commit-gated cleanup & `--sheet-scale` preview (Phase 4) |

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
*Last updated: 2026-12-18 after v1.0 milestone*
