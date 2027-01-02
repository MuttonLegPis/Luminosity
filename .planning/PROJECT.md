# Luminosity

## What This Is

Luminosity is a static multi-page web application for creative/production studio management. The studio app lives under `luminosity/` (`luminavfilms.com/luminosity`): a login portal (`luminosity/index.html`), a project & financial ledger tracker (`luminosity/tracker.html`), an A4 PDF invoice generator (`luminosity/invoices.html`), domain-organized `luminosity/scripts/{core,push,tracker,invoices,admin,vendor}`, `luminosity/styles/`, `luminosity/images/`, and a subfolder-scoped push-only Service Worker (`luminosity/sw.js`) + Web App Manifest (`luminosity/manifest.webmanifest`). Root `index.html` is a Luminav Films "Coming Soon" landing page with a discreet Studio Portal link; the admin provisioning console (`admin.html`) stays at root `/admin`. Vercel Serverless Functions live at root `api/` (`admin`, `auth`, `push`, `_lib`), backed by browser `localStorage`, Supabase PostgreSQL (`database/schema.sql`, `api/*`), and VAPID-authenticated Web Push notifications. Accounts are admin-provisioned with per-user data isolation via Supabase Auth and PostgreSQL Row-Level Security.

## Core Value

Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

## Current Milestone: v0.1.5-alpha Quick Wins, UX Polish & Safety Net

**Goal:** Ship low-effort quick wins, UX loading polish, and a live browser E2E safety net in two phases (Phases 15–16) before the `v0.2.0-alpha` branding and UI overhaul.

**Target features:**
- Improve Invoice Studio autofill from Project Log (`Opal` → `Indigolite`)
- Admin Panel per-user password change/reset (Supabase Auth hashes passwords — reset/change only, no plaintext viewing)
- Skeleton loaders, progress bars, and loading animations across the app
- Live Playwright / browser E2E smoke tests covering `login → tracker → client → invoice → PDF export`

## Current State

- **Latest Shipped Milestone:** `v0.1.5-alpha Quick Wins, UX Polish & Safety Net` (2027-01-02) — Hardened Tracker → Invoice Studio autofill, Admin confirm-password reset UX, CSS-only `loading.css` across all 4 screens, and offline Playwright E2E safety net (`npm test` 394/394, `npm run test:e2e` 8/8, both phases `SECURED`).
- **Previous Shipped Milestone:** `v0.1.3 Hardening, Mobile Redesign & Debt Paydown` (2026-12-30) — History purge & 278-test safety net, module splits, invoicing fixes, `script-src 'self'` CSP + HttpOnly admin cookies + Supabase login lockout, and approved `<= 768px` app-like mobile layouts across all 4 screens.
- **Next Milestone:** `v0.2.0-alpha` (Branding & UI Overhaul — run `/gsd-new-milestone` to define fresh requirements).

## Last Milestone: v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish (shipped 2026-12-25)

**Goal:** Relocate the Luminosity studio app under `/luminosity` (`luminavfilms.com/luminosity`) with a cleaner, domain-organized folder and naming structure, keep `/admin` at root, launch a Luminav Films "Coming Soon" landing page at `/`, remove legacy `builds/`, close the 3 remaining v0.1.1 push/KV tech-debt items, and rewrite `README.md` to accurately document the full project.

**Target features:**
- Relocate Luminosity frontend (`index.html`, `tracker.html`, `invoices.html`, `manifest.webmanifest`, `sw.js`, styles, images, scripts) under `luminosity/` while keeping `admin.html` at `/admin` and Vercel Serverless Functions at root `api/` ✓ (Phase 8)
- Reorganize frontend scripts, styles, and supporting project folders into clear, domain-oriented directories and intuitive names ✓ (Phase 8)
- Update `vercel.json` routing/headers, PWA manifest/SW scope, and push deep-links (`/luminosity/tracker?project=<id>`), with redirects from legacy `/tracker` and `/invoices` to `/luminosity/tracker` and `/luminosity/invoices` ✓ (Phase 8)
- Replace root `index.html` (`luminavfilms.com/`) with a Luminav Films "Coming Soon" landing page styled with Luminosity's colors and fonts, featuring a subtle Studio Portal link to `/luminosity` ✓ (Phase 10)
- Fix the 3 v0.1.1 push/KV tech-debt items (`replace_invoice_kv` preserving `push:prefs`/`reminders:prefs`, passive `401` preserving `luminosity:pending_project_id`, and `sw.js` avoiding unnecessary Tracker tab reloads on warm `notificationclick`) ✓ (Phase 9)
- Remove obsolete `builds/` directory and rewrite `README.md` to comprehensively document the restructured project ✓ (Phases 8 & 10)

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
- ✓ Subfolder migration: Luminosity frontend under `luminosity/` with domain-organized `scripts/`, `styles/`, `images/` directories; `admin.html` at root; Vercel Functions at root `api/`; `database/schema.sql` relocated (`MIGR-01`, `MIGR-02`) — v0.1.2 (Phase 8)
- ✓ Edge routing & PWA scoping: `/luminosity/*` rewrites, 308 legacy redirects from `/tracker` & `/invoices` preserving `?project=` deep-links, subfolder-scoped manifest/`sw.js` with `Service-Worker-Allowed: /luminosity/`, four-layer Web Push alignment (`MIGR-03`–`MIGR-06`) — v0.1.2 (Phase 8)
- ✓ Removed obsolete `builds/` directory and aligned `.vercelignore` (`DOCS-01`) — v0.1.2 (Phase 8)
- ✓ Push & KV tech debt closed: `replace_invoice_kv` preserving `push:prefs`/`reminders:prefs` across SQL RPC, `localStorage`, and PostgREST layers; passive `401` preserving `luminosity:pending_project_id`; warm-tab `notificationclick` no-reload with `!messaged` navigate fallback; one-time legacy root `/sw.js` cleanup (`DEBT-01`–`DEBT-04`) — v0.1.2 (Phase 9)
- ✓ Root "Luminav Films — Coming Soon" landing page using Luminosity's obsidian/gold palette and fonts, CSS-only animations with reduced-motion support, discreet Studio Portal link to `/luminosity` (`LAND-01`, `LAND-02`) — v0.1.2 (Phase 10)
- ✓ `README.md` rewritten to match the restructured repo: verified env-var table, idempotent SQL re-run steps, and automated doc guards (`DOCS-02`) — v0.1.2 (Phase 10)
- ✓ Client-data purge: `backups/` and `Exported JSONs/` untracked, gitignored, deploy-excluded, and removed from every published branch and tag — hash-verified local copies kept, per-ref `--force-with-lease` push only after the user's verbatim confirmation (`SECR-01`) — v0.1.3 (Phase 11)
- ✓ Secret-file hygiene guard: automated test proves env/client-data files stay gitignored and excluded from deploys (`SECR-06`) — v0.1.3 (Phase 11)
- ✓ Characterization test safety net written before refactors: seven `npm test` suites pin `db.js` sync/pending-deletes/migration/RPC-errors, invoice money math/IDs/settings, tracker state/render/handoff, and the admin console + `api/admin/users.js` + `api/auth/*` contracts; current defects PINNED for Phases 12–14 (`TEST-01`–`TEST-04`) — v0.1.3 (Phase 11)
- ✓ Module splits with unchanged public surfaces: `db.js`, `invoices/app.js` and `push/client.js` split by responsibility behind facade/entry files; `admin.html` externalized to `luminosity/styles/admin.css` + `luminosity/scripts/admin/{state,users,app}.js` with zero inline content; push-only SW contract test-locked (`DEBT-05`–`DEBT-09`) — v0.1.3 (Phase 11)
- ✓ Pending-date invoicing: the day a project becomes Pending is recorded (`pendingDate`) and used as the Official Invoice date; persisted to `public.projects.pending_date` with a missing-column upsert retry and cached-prior preservation, so saves never break before `schema.sql` is re-run (`INV-01`) — v0.1.3 (Phase 12)
- ✓ `MONXYYX` invoice IDs with history-aware monthly numbering (cloud counter + history), collision-safe serialized saves that never overwrite, "Saved as #<id>" confirmations, and unchanged reprints that keep their id (`INV-03`, `INV-04`) — v0.1.3 (Phase 12)
- ✓ Non-silent handoff: a failed Tracker→Invoice staging keeps the user on the Tracker with an error toast, and corrupt staged copies are cleared and reported with a sticky dismissible notice; empty or unsafe logos render the literal "L" box across sheet, preview and PDF (`INV-05`, `INV-02`) — v0.1.3 (Phase 12)

### Active

None — `v0.1.5-alpha` is shipped and archived. Run `/gsd-new-milestone` to start `v0.2.0-alpha` with fresh requirements.

### Out of Scope

- Public self-service user registration / open sign-up — accounts remain strictly admin-created
- Cross-user shared workspaces or team collaboration on the same project records — each user owns isolated projects, clients, invoices, and push subscriptions
- Prompting for notification permission on page load — browsers quiet/block unsolicited prompts
- Auto-acknowledging reminders on notification click — inspecting a project must not silently dismiss reminders
- Exposing client PII or raw balances on lock screens by default — notifications stay privacy-safe

## Context

- **Shipped Architecture (v0.1.1):** Zero-build static HTML5/CSS3/ES6+ vanilla JS multi-page application (~27.7k LOC across HTML/CSS/JS/SQL/tests) deployed on Vercel (`vercel.json`) with Node.js serverless endpoints (`api/config.js`, `api/auth/*.js`, `api/admin/users.js`, `api/push/{subscriptions,preferences,test,dispatch}.js`), CommonJS `web-push@^3.6.7`, Supabase PostgreSQL + Auth + Realtime (`supabase-schema.sql`), root push-only Service Worker (`sw.js`), Web App Manifest (`manifest.webmanifest`), vendored `html2pdf.bundle.min.js` + SRI fallback, Web Audio UI synthesizer (`assets/js/audio.js`), and 102 automated Node tests (`npm run test:push`).
- **Hardening & Multi-User State:** Server-verified Studio User ID login, `admin.html` provisioning (`ADMIN_SECRET_KEY`), per-user `auth.uid() = user_id` RLS + transactional RPCs, per-user `localStorage` namespacing, zero inline `on*=` handlers, CSP/HSTS/SRI headers, SSRF/open-redirect-hardened Web Push endpoints and Service Worker, and timing-safe `CRON_SECRET` scheduled dispatch.
- **Tech Debt Status:** All 3 v0.1.1 push/KV tech-debt items closed in v0.1.2 Phase 9 (`DEBT-01`–`DEBT-04`); v0.1.3 Phase 11 closed `DEBT-05`–`DEBT-09` (module splits + admin extraction) behind a 278-test characterization net.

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
| Standalone root `index.html` + `/luminosity` portal | Keep the studio app cleanly scoped under `luminosity/` while leaving admin and API entry points at root | ✓ Good — `PORTAL_URL = '/luminosity/login'` in `scripts/core/auth.js`; storage/table names untouched (v0.1.2 Phase 8) |
| Query-string-preserving 308 legacy redirects | Preserve `?project=<id>` deep-links through `/tracker` and `/invoices` relocations without breaking existing bookmarks | ✓ Good — query strings never stripped; 103/103 contract tests pass (v0.1.2 Phase 8) |
| SW scope confined to `/luminosity/` + four-layer Web Push alignment | Ensure the push Service Worker cannot claim root scope after the subfolder migration | ✓ Good — strict manifest/SW scope, `Service-Worker-Allowed: /luminosity/` (v0.1.2 Phase 8) |
| Shared `tests/_paths.cjs` registry + `PROTECTED_KV_KEYS` | Centralize path lookups for contract tests and protect `push:prefs`/`reminders:prefs` across SQL RPC, localStorage, and PostgREST layers | ✓ Good — D-01…D-07 contract tests, passive-401-only `preservePendingProject` (v0.1.2 Phases 8–9) |
| One-time legacy root `/sw.js` cleanup + `!messaged` click guard | Remove the obsolete root Service Worker safely and avoid unnecessary Tracker reloads on warm-tab notification clicks | ✓ Good — strict `getRegistration('/luminosity/')` + one-time `cleanupLegacyRootServiceWorker`; `notificationclick` never reloads a live client (v0.1.2 Phase 9) |
| CSS-only landing page with a11y guards | Deliver the "Coming Soon" landing page without animation dependencies, respecting reduced-motion preferences | ✓ Good — obsidian/gold palette, discreet Studio Portal link, `tests/site/landing.test.cjs` + `tests/site/readme.test.cjs` guards (`npm run test:site`) (v0.1.2 Phase 10) |
| Gated history purge + per-ref `--force-with-lease` push | Client backup JSONs had to leave published git history without destroying local copies or clobbering remote refs | ✓ Good — scratch-repo `filter-branch` rewrite, hash-verified safety copies outside the repo, fresh-clone remote verification, push only after the verbatim user gate reply; GitHub-side residual cleanup handed to the user (`SECR-01`, v0.1.3 Phase 11) |
| Characterization tests before any split | Refactoring 2k-line files without behavior pins risks silent regressions | ✓ Good — seven-suite net pins behavior first; `PINNED:` markers register current defects for Phases 12–14 instead of fixing them inside the safety-net phase (`TEST-01`–`TEST-04`, v0.1.3 Phase 11) |
| Verbatim module splits behind unchanged window globals | Pay down file-size debt with zero behavior or API change | ✓ Good — code moved by exact line ranges with reference + line-preservation checks; namespace facades (`StudioDBInternal` / `InvoiceStudio` / `LuminosityPushInternal` / `LuminosityAdmin`); `admin.html` zero inline content (`DEBT-05`–`DEBT-09`, v0.1.3 Phase 11) |
| Offline-first pending-date persistence with missing-column retry | `pendingDate` must survive saves before the live database has re-run `schema.sql` | ✓ Good — `upsertProjectRows` retries once without the column on PGRST204/42703; `mapDbToProject(row, prior)` never erases the cached day on cloud pull or realtime (INV-01, v0.1.3 Phase 12) |
| MONXYYX ids with history-aware sequence + serialized collision-safe saves | Invoice ids must never overwrite history, and legacy ids must not skew the monthly sequence | ✓ Good — old-id regex bounded to 3 digits and month-scoped; page-level save chain captures the invoice at call time; unchanged reprints keep their id via a fixed-key-order content fingerprint (INV-03/INV-04, v0.1.3 Phase 12) |
| Non-silent handoff + literal-L logo fallback | A broken handoff must never fail silently, and the empty-logo box must not depend on the company name | ✓ Good — either-store-accepts staging blocks only on double failure (D-09); shape-gated corrupt copies are cleared and reported with a sticky notice (D-10); `span.mono` 'L' covers sheet, preview and PDF (INV-02/INV-05, v0.1.3 Phase 12) |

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
*Last updated: 2027-01-02 — Started milestone v0.1.5-alpha (Quick Wins, UX Polish & Safety Net)*
