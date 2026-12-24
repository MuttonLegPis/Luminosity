# Luminosity

## What This Is

Luminosity is a static multi-page web application for creative/production studio management, combining a studio login portal (`index.html`), a project & financial ledger tracker (`tracker.html`), an A4 PDF invoice generator (`invoices.html`), an admin provisioning console (`admin.html`), and a root push-only Service Worker (`sw.js`) + Web App Manifest (`manifest.webmanifest`) backed by browser `localStorage`, Supabase PostgreSQL (`assets/js/db.js`, `api/*`, `supabase-schema.sql`), and VAPID-authenticated Web Push notifications. Accounts are admin-provisioned with per-user data isolation via Supabase Auth and PostgreSQL Row-Level Security.

## Core Value

Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## Current State

- **Latest Shipped Milestone:** `v0.1.1 alpha 0.1.1` (2026-12-24) — Real device Web Push notifications for Shoot & Delivery Reminders and Payment / Invoice Due alerts across desktop, mobile, and iOS Home Screen PWAs.

## Current Milestone: v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish

**Goal:** Relocate the Luminosity studio app under `/luminosity` (`luminavfilms.com/luminosity`) with a cleaner, domain-organized folder and naming structure, keep `/admin` at root, launch a Luminav Films "Coming Soon" landing page at `/`, remove legacy `builds/`, close the 3 remaining v0.1.1 push/KV tech-debt items, and rewrite `README.md` to accurately document the full project.

**Target features:**
- Relocate Luminosity frontend (`index.html`, `tracker.html`, `invoices.html`, `manifest.webmanifest`, `sw.js`, styles, images, scripts) under `luminosity/` while keeping `admin.html` at `/admin` and Vercel Serverless Functions at root `api/`
- Reorganize frontend scripts, styles, and supporting project folders into clear, domain-oriented directories and intuitive names
- Update `vercel.json` routing/headers, PWA manifest/SW scope, and push deep-links (`/luminosity/tracker?project=<id>`), with redirects from legacy `/tracker` and `/invoices` to `/luminosity/tracker` and `/luminosity/invoices`
- Replace root `index.html` (`luminavfilms.com/`) with a Luminav Films "Coming Soon" landing page styled with Luminosity's colors and fonts, featuring a subtle Studio Portal link to `/luminosity`
- Fix the 3 v0.1.1 push/KV tech-debt items (`replace_invoice_kv` preserving `push:prefs`/`reminders:prefs`, passive `401` preserving `luminosity:pending_project_id`, and `sw.js` avoiding unnecessary Tracker tab reloads on warm `notificationclick`)
- Remove obsolete `builds/` directory and rewrite `README.md` to comprehensively document the restructured project

## Requirements

### Validated

- ✓ Studio login portal with shutter transition and tab-scoped session guard (`index.html`, `assets/js/auth.js`) — existing
- ✓ Project CRUD with multi-installment payment ledger, itemized expenses, search/filter/sort, and Table/Grid/Analytics views (`tracker.html`) — existing
- ✓ Official Invoice handoff from Tracker to Invoice Studio with live A4 preview and PDF export via `html2pdf.js` (`invoices.html`, `assets/js/invoices.js`) — existing
- ✓ Offline-first `localStorage` caching paired with Supabase PostgreSQL persistence (`projects`, `invoices`, `studio_kv`) and Realtime sync (`assets/js/db.js`, `supabase-schema.sql`) — existing
- ✓ JSON studio backup import/export and project financial CSV export (`tracker.html`, `assets/js/invoices.js`) — existing
- ✓ Vercel static hosting with clean URL rewrites and `/api/config` serverless runtime configuration (`vercel.json`, `api/config.js`) — existing
- ✓ Removed `DEFAULT_STUDIO_BACKUP` embedded client/project data and pruned unused `StudioDB` management methods (`assets/js/db.js`) — v1.0 (Phase 1)
- ✓ Admin-provisioned multi-user authentication (`/admin`, `/api/admin/users`, `/api/auth/*`, `index.html`) with server-verified Studio User ID + Password — v1.0 (Phase 1)
- ✓ Per-user PostgreSQL Row-Level Security (`user_id` + `auth.uid()`), composite `(user_id, id)` / `(user_id, key)` PKs, and per-user `localStorage` cache isolation — v1.0 (Phase 1)
- ✓ Pinned CDN SRI hashes, CSP/HSTS/Referrer-Policy headers (`vercel.json`), and env-only `/api/config` (`SEC-04`, `SEC-05`) — v1.0 (Phase 1)
- ✓ Sync reliability, transactional RPCs, atomic invoice sequences, active-view rendering, `SEC-01` logo sanitization, `SEC-02` delegated `data-action` event handling, and `SEC-03` CSV formula neutralization (`FIX-02`–`FIX-11`, `SEC-01`–`SEC-03`) — v1.0 (Phase 2)
- ✓ Personal Client Directory CRUD (`public.clients` + RLS/Realtime + Tracker `Clients` tab + Project/Invoice linking) and Shoot & Delivery Reminders Tray (`QOL-01`, `QOL-02`) — v1.0 (Phase 3)
- ✓ Mobile layout optimization across Portal, Admin, Tracker, and Invoice Studio including `<= 900px` Controls/Preview switcher & scaled A4 `#sheet` (`QOL-03`) — v1.0 (Phase 4)
- ✓ Safe reload-proof cross-page invoice handoff (`incoming_project` with `stagedAt`, preserved until save/clear) and persistent view hash navigation (`QOL-04`) — v1.0 (Phase 4)
- ✓ Configurable synthesized Web Audio API UI feedback (`assets/js/audio.js`) enabled by default with persistent mute toggle across Portal, Tracker, and Invoice Studio (`QOL-05`) — v1.0 (Phase 4)
- ✓ Root push-only Service Worker (`sw.js`), Web App Manifest (`manifest.webmanifest`) + dark-theme "L" monogram icons, RLS-protected `public.push_subscriptions` schema, VAPID fan-out with `404`/`410` pruning, SSRF/open-redirect hardening, and safe logout/shared-device cleanup (`PUSH-01`–`PUSH-04`) — v0.1.1 (Phase 5)
- ✓ Reminders bell/tray device opt-in state machine (`assets/js/push-tray-state.js`), persisted per-type alert toggles (`push:prefs` in `studio_kv`) + IANA timezone sync, actionable Brave/schema diagnostics, and real **Send Test Notification** workflow (`/api/push/test`) (`PREF-01`–`PREF-04`) — v0.1.1 (Phase 6)
- ✓ Daily Vercel Cron scheduled dispatcher (`/api/push/dispatch`, `0 8 * * *`, timing-safe `CRON_SECRET` auth) with Shoot & Delivery parity, Payment / Invoice Due overdue evaluation, per-user IANA timezone rollover, and `public.push_dispatch_log` idempotency (`DISP-01`–`DISP-03`) — v0.1.1 (Phase 7)
- ✓ Warm-tab and cold-start Web Push notification deep-linking (`/tracker?project=<id>` + `localStorage` iOS Home Screen fallback across login, deleted-project toast fallback, zero auto-acknowledgement) (`NAV-01`, `NAV-02`) — v0.1.1 (Phase 7)

### Active

- [ ] Relocate Luminosity frontend under `/luminosity` (`luminavfilms.com/luminosity`) while keeping `/admin` at root and `/api/*` in root `api/`, with legacy `/tracker` & `/invoices` redirects
- [ ] Restructure folder hierarchy and file naming across frontend scripts, styles, and supporting directories for clarity and maintainability
- [ ] Replace root `index.html` with a "Luminav Films — Coming Soon" landing page using Luminosity's obsidian/gold palette and fonts, plus a discreet Studio Portal link to `/luminosity`
- [ ] Close the 3 v0.1.1 push/KV tech-debt items (`replace_invoice_kv` key preservation, passive `401` pending deep-link preservation, warm-tab `sw.js` `notificationclick` no-reload)
- [ ] Remove obsolete `builds/` directory and update `README.md` to accurately document the entire restructured project

### Out of Scope

- Public self-service user registration / open sign-up — accounts remain strictly admin-created
- Cross-user shared workspaces or team collaboration on the same project records — each user owns isolated projects, clients, invoices, and push subscriptions
- Prompting for notification permission on page load — browsers quiet/block unsolicited prompts
- Auto-acknowledging reminders on notification click — inspecting a project must not silently dismiss reminders
- Exposing client PII or raw balances on lock screens by default — notifications stay privacy-safe

## Context

- **Shipped Architecture (v0.1.1):** Zero-build static HTML5/CSS3/ES6+ vanilla JS multi-page application (~27.7k LOC across HTML/CSS/JS/SQL/tests) deployed on Vercel (`vercel.json`) with Node.js serverless endpoints (`api/config.js`, `api/auth/*.js`, `api/admin/users.js`, `api/push/{subscriptions,preferences,test,dispatch}.js`), CommonJS `web-push@^3.6.7`, Supabase PostgreSQL + Auth + Realtime (`supabase-schema.sql`), root push-only Service Worker (`sw.js`), Web App Manifest (`manifest.webmanifest`), vendored `html2pdf.bundle.min.js` + SRI fallback, Web Audio UI synthesizer (`assets/js/audio.js`), and 102 automated Node tests (`npm run test:push`).
- **Hardening & Multi-User State:** Server-verified Studio User ID login, `admin.html` provisioning (`ADMIN_SECRET_KEY`), per-user `auth.uid() = user_id` RLS + transactional RPCs, per-user `localStorage` namespacing, zero inline `on*=` handlers, CSP/HSTS/SRI headers, SSRF/open-redirect-hardened Web Push endpoints and Service Worker, and timing-safe `CRON_SECRET` scheduled dispatch.
- **Known Tech Debt / Follow-Up Candidates:**
  - `replace_invoice_kv(..., p_replace_existing => true)` in `supabase-schema.sql` deletes all user `studio_kv` rows without excluding `push:prefs` / `reminders:prefs`.
  - Passive `401` refresh-token expiry in `assets/js/auth.js` calls `logout({ unsubscribePush: false })`, which clears `luminosity:pending_project_id` instead of preserving `?project=<id>` across re-login.
  - `sw.js` `notificationclick` calls `trackerClient.navigate(targetUrl)` after `postMessage` when query strings differ, reloading an already-open Tracker tab.

## Constraints

- **Deployment Platform:** Must continue running cleanly on Vercel static hosting + Vercel Serverless Functions (`api/*.js`) with Supabase PostgreSQL.
- **Data Integrity:** Existing schema migrations and multi-tenant isolation (`user_id` scoping + RLS) must protect existing data and avoid breaking offline/online sync semantics.
- **No Unapproved Open Access:** User accounts must be provisioned exclusively by an admin; unauthenticated database access must be closed.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Per-user data isolation (multi-tenant) | Each user has separate projects, clients, and invoices rather than sharing one global studio dataset | ✓ Good — `user_id` + `auth.uid()` RLS, composite PKs (v1.0 Phase 1 & 3) |
| Admin-only account creation | Prevent unauthorized signups; admin provisions user IDs and passwords | ✓ Good — `/admin` + `/api/admin/users` gated by SHA-256 `ADMIN_SECRET_KEY` (v1.0 Phase 1) |
| Auth mechanism (Supabase Auth + Admin API) | Fits Vercel serverless + Supabase RLS with `<studioUserId>@users.luminosity.internal` handles | ✓ Good — JWT `sessionStorage` + `/api/auth/*` + `studio_profiles.is_active` (v1.0 Phase 1) |
| Modularized Tracker & systemic bug triage | Eliminate monolithic `tracker.html` & resolve offline deletes, RPCs, XSS, CSV injection, performance | ✓ Good — v1.0 Phase 2 (`SEC-01`–`03`, `FIX-01`–`11`) |
| Relational `public.clients` + KV reminders prefs | Separate client directory from projects/invoices and sync lead-time/dismissal state per user | ✓ Good — `public.clients` PK/RLS + `reminders:prefs` `studio_kv` (v1.0 Phase 3) |
| Zero-dependency Web Audio synthesizer & reload-safe handoff | Provide toggleable UI feedback without audio assets and protect staged drafts across reloads | ✓ Good — `LuminosityAudio` + `stagedAt`/commit-gated cleanup & `--sheet-scale` preview (v1.0 Phase 4) |
| CommonJS `web-push@^3.6.7` + per-call VAPID details | Keep Vercel serverless functions CommonJS-compatible and avoid global state mutation across invocations | ✓ Good — 3850B plaintext ceiling, SSRF/URL hardening, `404`/`410` auto-prune (v0.1.1 Phase 5) |
| Push-only root `sw.js` with zero `fetch`/Cache/IndexedDB | Prevent offline cache staleness and keep auth tokens out of Service Worker storage | ✓ Good — strict relative URL sanitization, `postMessage` rotation & click channels (v0.1.1 Phase 5) |
| Isolated `push:prefs` `studio_kv` key + 7-state tray UI | Prevent `saveReminderPrefs()` from clobbering push alert toggles and surface honest iOS/Brave/schema guidance | ✓ Good — optimistic per-key toggles, IANA timezone sync, `/api/push/test` (v0.1.1 Phase 6) |
| Service-role `public.push_dispatch_log` + `CRON_SECRET` | Deduplicate daily alerts per `(user_id, project_id, alert_type, local_date)` with transient-only slot release | ✓ Good — exact Shoot/Delivery parity + overdue Payment alerts at `0 8 * * *` (v0.1.1 Phase 7) |
| `localStorage['luminosity:pending_project_id']` + `?project=` | Survive login redirects and iOS Home Screen cold starts without mutating reminder dismissal state | ✓ Good — cleared on consume or explicit logout, missing-project toast (v0.1.1 Phase 7) |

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
*Last updated: 2026-12-24 after v0.1.2 milestone start*
