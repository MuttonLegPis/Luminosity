# Milestones

## v0.1.5-alpha Quick Wins, UX Polish & Safety Net (Shipped: 2027-01-02)

**Phases completed:** 2 phases (15–16), 7 plans
**Audit:** `passed` ([v0.1.5-alpha-MILESTONE-AUDIT.md](milestones/v0.1.5-alpha-MILESTONE-AUDIT.md)) — 8/8 requirements satisfied, both phases `SECURED` (0 open threats), `npm test` **394/394**, `npm run test:e2e` **8/8**

**Key accomplishments:**
- Hardened Tracker → Invoice Studio autofill (`AUTO-01`, `AUTO-02`): 13-key sanitized handoff, `pendingDate -> start -> todayISO()`, deliverables-only line-item description, case-insensitive `savedClients` fallback, untouched studio defaults, and non-blocking warning/sticky corrupt notices.
- Completed Admin password reset UX (`ADMN-01`, `ADMN-02`): cookie-gated `PATCH /api/admin/users` via Supabase Auth Admin API, `#resetConfirmPassword` + visibility toggle, `#f87171` inline mismatch validation, `closeAllModals()` reset, and 67/67 admin tests.
- Shipped CSS-only loading polish (`UXPL-01`, `UXPL-02`): shared `luminosity/styles/loading.css` across all 4 screens with skeletons, top progress bars, button spinners, `prefers-reduced-motion` static fallbacks, deterministic `try/finally` clearing, and `html2canvas` PDF exclusion.
- Built repeatable offline Playwright E2E safety net (`E2ET-01`, `E2ET-02`): exact-pinned `@playwright/test@1.66.1`, CSP-mirroring local server (`tests/e2e/server.cjs`), offline mocked Supabase/API/WSS harness (`tests/e2e/mocks.cjs`), strict `console.error`/`pageerror`/`securitypolicyviolation` gate (`tests/e2e/fixtures.cjs`), desktop full workflow (`smoke.spec.cjs`), and `390×844` mobile overflow pass (`mobile.spec.cjs`).

---

## v0.1.3 Hardening, Mobile Redesign & Debt Paydown (Shipped: 2026-12-30)

**Phases completed:** 4 phases (11–14), 17 plans

**Key accomplishments:**
- Purged `backups/` and `Exported JSONs/` from git history (preserving hash-verified local copies), added 278 characterization tests across 7 `npm test` suites, split `db.js`, `invoices/app.js`, and `push/client.js`, extracted `admin.html` CSS/JS, and locked secret hygiene and the push-only SW contract.
- Fixed invoicing: `pendingDate` Official Invoice dating with missing-column retry, `MONXYYX` IDs with history-aware numbering and collision-safe serialized saves, non-silent handoff errors, and the literal "L" logo box across sheet, preview, and PDF.
- Hardened security: Supabase-backed 5-failure / 15-minute lockout (`public.auth_lockouts` + `public.record_auth_failure`), self-hosted `@supabase/supabase-js@2.120.1` and removed CDN script hosts, zero inline scripts with `script-src 'self'` CSP, and HKDF + HMAC-SHA256 signed `HttpOnly; SameSite=Strict` admin session cookies. Verified 15/15 threats closed and 4/4 UAT passed.
- Shipped approved `<= 768px` app-like mobile layouts for Tracker, Invoice Studio, Admin, and Portal with desktop unchanged and 17/17 UAT passed (including real Android check).

---

## v0.1.2 Subfolder Migration, Restructure, Landing Page & Polish (Shipped: 2026-12-25)

**Phases completed:** 3 phases (8–10), 7 plans

**Key accomplishments:**
- Relocated Luminosity frontend under `luminosity/` with domain-oriented directories (`styles/`, `images/`, `scripts/{core,push,tracker,invoices,vendor}/`), kept `/admin` and `/api/*` at root, moved `database/schema.sql`, removed `builds/`, and updated `.vercelignore`.
- Aligned `vercel.json` rewrites/308 legacy redirects/headers, scoped PWA manifest and `sw.js` strictly to `/luminosity/`, and updated all four Web Push payload layers.
- Reorganized automated tests into `tests/push/*.test.cjs` and `tests/site/*.test.cjs` with `npm test` passing 133/133 (`118` push + `15` site).
- Closed all v0.1.1 push/KV tech-debt items: `replace_invoice_kv` preserves `push:prefs` & `reminders:prefs`, passive `401` preserves `luminosity:pending_project_id`, warm-tab `sw.js` `notificationclick` avoids reloading when `postMessage` succeeds, and push client enforces strict `getRegistration('/luminosity/')` with one-time legacy root `/sw.js` cleanup.
- Shipped the standalone Luminav Films "Coming Soon" landing page at `/` with a discreet Studio Portal link to `/luminosity` and zero `/admin` exposure, verified by 4/4 passed human UAT checks.
- Rewrote `README.md` for v0.1.2 with automated accuracy tests.

---

## v0.1.1 alpha 0.1.1 (Shipped: 2026-12-24)

**Phases completed:** 3 phases, 13 plans, 22 tasks

**Key accomplishments:**
- RLS-protected `public.push_subscriptions` schema, authenticated `/api/push/subscriptions` CRUD with cross-user stale-endpoint cleanup, VAPID multi-device fan-out (`web-push@^3.6.7`, TTL 86400s, `404`/`410` auto-pruning, `< 4 KB` privacy-safe payloads), graceful `/api/config` VAPID exposure, and 16 passing Node unit tests
- Standalone dark-theme PWA manifest, dedicated "L" monogram PNG icon/badge set, and root push-only `sw.js` with strict URL sanitization and automated Node VM test coverage.
- Client Web Push manager (`window.LuminosityPush`), ordered logout/`403` subscription cleanup with `401` preservation, shared-device browser isolation, deduplicated boot/tray reconciliation, PWA manifest/Apple Home Screen HTML wiring, and 36/36 passing Phase 5 automated tests
- Fail-closed `studio_profiles` authorization (502), disabled-account `DELETE` cleanup, SSRF/DB-layer endpoint hardening with 20-device cap, WHATWG same-origin URL sanitization, 3850-byte RFC 8291 plaintext ceiling, and accurate `404`/`410` prune failure accounting
- WHATWG same-origin `sw.js` URL sanitizer blocking control-character/backslash open redirects, resilient `notificationclick` focus/openWindow fallback, strict unowned shared-device `PushSubscription` isolation, active-SW wait before `subscribe()`, non-blocking `bootTracker()` hydration, offline `/api/config` `reconnect-error` recovery, and fallback rotation `previousEndpoint` server cleanup
- Closed the CR-01 WHATWG dot-segment open-redirect bypass across `sw.js` and `api/_lib/push.js`, aligned JS/SQL Web Push endpoint validation rules (`WR-01`/`WR-02`), and moved missing `SUPABASE_SERVICE_ROLE_KEY` fail-closed handling to `authenticateRequest()` (`IN-01`) with 54 passing automated tests.
- Pure seven-state push tray mapper, optimistic master device toggle with inline error/retry, and unobtrusive bell dot indicator wired into the Reminders tray.
- Per-type push alert toggles (Shoot & Delivery, Payment / Invoice Due), once-per-load IANA timezone sync, and a debounced Send Test Notification control wired into `#remindersTray` with full unit, UI, and static tests.
- Implemented the daily Vercel Cron Web Push dispatcher with exact Shoot & Delivery parity, Payment Due overdue alerts, IANA timezone rollover, service-role idempotency logging, and privacy-safe deep-link payloads.
- Implemented warm-tab and cold-start Web Push notification deep-linking into Tracker projects with iOS Home Screen fallback, deleted-project toast handling, and zero auto-acknowledgement.

---

## v1.0 MVP (Shipped: 2026-12-18)

**Delivered:** Hardened multi-user Luminosity studio platform with admin-provisioned authentication, per-user PostgreSQL RLS & local cache isolation, transactional sync & XSS/CSV security fixes, a user-scoped Client Directory, Shoot & Delivery Reminders, responsive mobile layouts, reload-safe invoice handoff, and configurable Web Audio UI feedback.

**Phases completed:** 4 phases, 11 plans, 24 tasks (plus archived quick tasks `261216-lkf` & `261216-lwt`)
**Closeout type:** `override_closeout` (user-approved; Phases 1–3 verification digests marked `stale` only because Phases 2–4 extended shared client files; verified non-regressed across `38/38` wiring links & `6/6` E2E flows in `v1.0-MILESTONE-AUDIT.md`; live Supabase/Vercel/browser UAT deferred until env vars are configured)

**Key accomplishments:**
- Server-verified Studio User ID login via Supabase Auth JWTs, env-only `/api/config`, active-user cache isolation, and strict `auth.uid() = user_id` PostgreSQL RLS + RPCs
- Admin-secret-gated `/api/admin/users` CRUD endpoint using `crypto.timingSafeEqual` + Supabase Auth Admin API, paired with the dark-obsidian `/admin` provisioning console (`admin.html`)
- Pinned CDN Subresource Integrity (`@supabase/supabase-js@2.120.1` and `html2pdf.js@0.10.1`), pre-boot cross-user `localStorage` isolation, `#activeUserChip`/`#logoutBtn` wiring, and hardened Vercel CSP/HSTS headers
- Eliminated the remaining inline `onclick=` handler on `#leftTrackerStrip` in `invoices.html`, hardened `exportInvoicesCsv()` with `csvSafeCell()` formula neutralization, fixed same-ID historical PDF draft isolation in `exportInvoiceAsPDF()`, and verified `FIX-02`–`FIX-11` and `SEC-01` across `invoices.js`, `db.js`, and `supabase-schema.sql`.
- Multi-tenant `public.clients` PostgreSQL schema with `client_id` foreign-key linking, offline-tombstone-safe `StudioDB` client CRUD & Realtime sync, user cache isolation, and Invoice Studio `#invoiceClientSelect` Bill-To auto-fill
- Tracker `Clients` workspace (`#viewClientsBtn`, `#clientsView`, `#clientModalOverlay`), XSS-safe `tracker-clients.js` controller, `#projectClientSelect` auto-fill linking, enriched Invoice Studio handoff, and v7 JSON backup support
- Header bell (`#remindersBtn`) with live overdue/upcoming `#remindersBadge`, pure `classifyProjectReminders()` date-delta classifier, `#remindersTray` with `1d`/`3d`/`7d`/`14d` lead-time controls and `Acknowledge Reminder`/`Restore Acknowledged` workflows, and per-user `studio_kv` (`reminders:prefs`) Realtime sync
- Zero-dependency Web Audio synthesizer (`window.LuminosityAudio`) wired to Studio Portal `#soundToggleBtn` and login transition, alongside `100dvh` scrollable mobile viewports and `>= 44px` touch targets on `index.html` and `admin.html`.
- Tracker mobile responsive layout (`<= 860px` / `<= 520px`), header `Invoice Studio` navigation pill, allowlisted `#table`/`#grid`/`#analytics`/`#clients` hash + `sessionStorage` persistence, `stagedAt` invoice handoff, and guarded `LuminosityAudio` feedback cues across all Tracker workflows.
- Reload-safe `Official Invoice` staging commit ordering and `flushPendingDraftSave()` cross-page navigation, `<= 900px` `#mobileModeBar` segmented `Controls` / proportional `--sheet-scale` `A4 Preview` workspace, and synchronized `LuminosityAudio` cues across Invoice Studio.

**Stats:**
- 92 files changed (`afb94f5~1..df58c8d`), 17,601 LOC across HTML/CSS/JS/SQL
- 4 phases, 11 plans, 24 tasks (+ 2 archived quick tasks)
- 2 days (`2026-12-16` → `2026-12-18`)

**Git range:** `3841fca` → `5e25bed`

**What's next:** Configure Vercel/Supabase env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`), execute `supabase-schema.sql`, complete live environment UAT, and start v1.1 planning with `/gsd-new-milestone`.

---
