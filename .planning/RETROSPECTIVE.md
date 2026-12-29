# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — MVP

**Shipped:** 2026-12-18
**Phases:** 4 | **Plans:** 11 | **Tasks:** 24

### What Was Built
- Modularized monolithic `tracker.html` into `assets/css/tracker.css` and `assets/js/tracker-{state,render,modals,clients,reminders,io,app}.js` before feature expansion.
- Admin-provisioned authentication (`admin.html`, `/api/admin/users`, `/api/auth/{login,session,logout}`, env-only `/api/config`), strict `auth.uid() = user_id` RLS + transactional PostgreSQL RPCs, pinned SRI, CSP/HSTS headers, and pre-boot per-user `localStorage` isolation.
- Security & sync hardening: `DEFAULT_STUDIO_BACKUP` removal, offline delete tombstones, `next_invoice_seq` atomic sequences, historical PDF export draft isolation, zero inline `onclick=`/`onsubmit=` via `data-action` delegation, `logoDataUrl` sanitization, and `csvSafeCell()` CSV formula neutralization.
- User-scoped Client Directory (`public.clients`, Tracker `Clients` view, Project & Invoice client pickers, v7 backups) and Shoot & Delivery Reminders (`classifyProjectReminders()`, Header Bell + Tray, `reminders:prefs` sync).
- Responsive mobile layouts across Portal/Admin/Tracker/Invoice Studio (`#mobileModeBar`, proportional `--sheet-scale` A4 preview), reload-safe `Official Invoice` handoff (`stagedAt`, commit-gated staging cleanup, `flushPendingDraftSave()`), and configurable `LuminosityAudio` Web Audio cues.

### What Worked
- Breaking `tracker.html` into modular `'use strict'` IIFEs (`261216-lkf`) right at the start kept Phase 2–4 changes isolated, testable headlessly in Node VM harnesses (`tracker-state.js` with zero DOM dependencies), and easy to review.
- Running adversarial code reviews, security audits, verifiers, and UI audits after every phase caught subtle regressions before shipping (`CR-01` offline `Official Invoice` handoff overwrite, `WR-02` mobile PDF scale reset, `WR-04` `#invoiceStatusNotice`, `WR-05` mobile tray/FAB overlap, `WR-06` audio preference epoch guard, and `.btn-primary` missing style alias).

### What Was Inefficient
- Sharing core client files across sequential phases invalidated earlier phase `covered_digest` hashes in Phases 1–3 (`init.manager` reported stale digests until checked globally by `gsd-integration-checker`).
- `02-01-SUMMARY.md` and `02-02-SUMMARY.md` triggered minor YAML frontmatter parser warnings in `summary-extract` (handled manually during audit, though `milestone.complete` parsed them cleanly).
- Live environment secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET_KEY`) were not configured yet during local autonomous build, requiring end-to-end live Supabase RLS & mobile browser UAT to be queued together post-setup.

### Patterns Established
- `window.LuminosityAuth`, `window.StudioDB`, and `window.LuminosityAudio` global IIFE namespaces with `luminosity:u:<uid>:` cache scoping and synchronous `ensureUserCacheIsolation()` before DOM hydration.
- Escaped `data-action` + `data-*` delegated listeners for zero inline event handlers (`SEC-02`), alongside `csvSafeCell()` for all CSV exports (`SEC-03`).
- Offline-first optimistic mutations with user-scoped delete tombstones flushed prior to cloud reads, plus explicit `try/finally` state guards (`suppressDraftAutosave`, `isExportingPdf`, `--sheet-scale: 1`).

### Key Lessons
1. Keep pure business logic (like `classifyProjectReminders()`) free of DOM globals so zero-build browser scripts can still be exhaustively unit-tested inside headless Node `vm` harnesses.
2. Pair optimistic `localStorage` caches with timestamps/dirty flags (`stagedAt`, `localUpdatedAt`) wherever cloud hydration runs asynchronously, so stale network responses or reconnect reloads cannot clobber newer local edits.
3. Run a cross-phase integration check before milestone closeout whenever sequential phases extend shared UI/DB modules.

### Cost Observations
- Executed sequentially across 4 phases (11 plans + quick tasks) with autonomous subagent execution, code review/fix, security audit, verification, and UI review gates.
- Notable: Modular extraction (`261216-lkf`) dramatically reduced context churn across Phases 2–4.

---

## Milestone: v0.1.1 — alpha 0.1.1

**Shipped:** 2026-12-24
**Phases:** 3 | **Plans:** 13 | **Tasks:** 22

### What Was Built
- **Phase 5 (Web Push Foundation & VAPID Pipeline):** Added CommonJS `web-push@^3.6.7`, RLS-protected `public.push_subscriptions` schema with host-boundary-anchored HTTPS `CHECK` constraints, `/api/push/subscriptions` CRUD with 20-device cap and cross-user cleanup, `/api/_lib/push.js` multi-device fan-out (`Promise.allSettled`, `TTL: 86400`, `404`/`410` auto-pruning, 3850B plaintext ceiling), root push-only `sw.js`, dark-theme "L" monogram PWA icon set + `manifest.webmanifest`, and `assets/js/push.js` with ordered logout/`403`/shared-device cleanup.
- **Phase 6 (Reminders Tray Opt-In, Preferences & Test Notifications):** Built the 7-state pure tray mapper (`assets/js/push-tray-state.js`), optimistic master device toggle with inline error/retry and bell dot indicator, isolated `push:prefs` `studio_kv` storage with `/api/push/preferences` (per-type toggles + IANA timezone sync), `/api/push/test` with 5s cooldown, and actionable `PGRST205` schema-missing / Brave guidance.
- **Phase 7 (Daily Scheduled Dispatch & Notification Deep-Linking):** Added service-role `public.push_dispatch_log` idempotency schema, `api/_lib/push-dispatch.js` (exact Shoot & Delivery parity + overdue unpaid Payment alerts), `CRON_SECRET`-authenticated `/api/push/dispatch` scheduled daily at `0 8 * * *` in `vercel.json`, and warm-tab + cold-start `?project=<id>` deep-linking with iOS Home Screen `localStorage` fallback and deleted-project toast handling.

### What Worked
- Dedicated Node `node --test` suites (`tests/push-*.test.cjs`, growing to 102/102 passing tests) verified Service Worker VM dispatch, SSRF/open-redirect adversarial URLs, JS/SQL regex parity, RFC 8291 encrypted payload sizes, and UI tray states deterministically.
- Gap-closure waves (`05-04`–`05-06`, `06-04`–`06-05`) caught and closed subtle edge cases (WHATWG dot-segment open redirects, unowned shared-device subscriptions, iOS tray state priority, `saveReminderPrefs()` clobbering `push:prefs`, and `PGRST205` schema diagnostics) before shipping.

### What Was Inefficient
- Later phases modifying Phase 5 files (`api/_lib/push.js`, `assets/js/push.js`, `assets/js/auth.js`, `supabase-schema.sql`) invalidated Phase 5's `covered_digest`, requiring a re-verification pass at milestone closeout.
- Live Supabase schema migration (`public.push_subscriptions`) was initially unapplied during Phase 6 localhost UAT, surfacing as a generic 502 until `06-05` added explicit `PGRST205` -> 503 diagnostics.

### Patterns Established
- Strict WHATWG same-origin URL sanitization in both `sw.js` and `api/_lib/push.js` (rejecting control chars, backslashes, and dot-segment `//` collapses).
- Isolated `studio_kv` keys (`push:prefs` separate from `reminders:prefs`) so client-side reminder mutations never clobber server-enforced push settings.
- Service-role-only idempotency tables (`public.push_dispatch_log`) with composite PKs and transient-only slot release on zero-sent delivery failures.

### Key Lessons
1. Always surface missing-schema (`PGRST205`) errors distinctly from generic upstream 502s so live deployment setup mistakes are immediately actionable.
2. Separate `push:prefs` from `reminders:prefs` in KV storage whenever both client UI and server cron jobs mutate/read preferences independently.
3. Re-verify shared-file phases (`covered_digest`) and keep `.planning/debug/` sessions closed as soon as gap-closure plans resolve them.

### Cost Observations
- Executed across 3 phases (13 plans, 84 commits, 93 files changed) with automated Node test suites, adversarial code reviews, security audits, and live UAT verification.

---

## Milestone: v0.1.2 — Subfolder Migration, Restructure, Landing Page & Polish

**Shipped:** 2026-12-25
**Phases:** 3 | **Plans:** 7 | **Tasks:** 19

### What Was Built
- **Phase 8 (Subfolder Migration, Domain Restructure & Edge Routing):** Relocated the entire Luminosity frontend under `luminosity/` with domain-organized `scripts/{core,push,tracker,invoices,vendor}`, `styles/`, and `images/` directories; kept `admin.html` at root `/admin` and Vercel Functions at root `api/`; query-string-preserving 308 legacy redirects (`/tracker`, `/invoices` → `/luminosity/...`); subfolder-scoped manifest/`sw.js` with `Service-Worker-Allowed: /luminosity/`; four-layer Web Push alignment; removed obsolete `builds/`; relocated `database/schema.sql`; restructured test suites into `tests/push/*.test.cjs` with shared `tests/_paths.cjs` contract registry.
- **Phase 9 (Push & KV Tech-Debt Fixes & Legacy SW Cleanup):** Closed all v0.1.1 tech debt — `PROTECTED_KV_KEYS` guarding `push:prefs`/`reminders:prefs` across SQL RPC, localStorage, and PostgREST restore layers (DEBT-01); passive-401-only `preservePendingProject` with clear-on-logout/403 (DEBT-02); warm-tab `notificationclick` focus-via-`postMessage` with `!messaged` navigate fallback, no reload (DEBT-03); strict `getRegistration('/luminosity/')` + one-time legacy root `/sw.js` unregistration (DEBT-04).
- **Phase 10 (Root Landing Page & Documentation Rewrite):** CSS-only Luminav Films "Coming Soon" landing page at `/` (obsidian `#12100e` / warm gold `#d9a463` palette, `prefers-reduced-motion` support, discreet Studio Portal link, zero Luminosity JS); full `README.md` rewrite with automated doc guards (`tests/site/landing.test.cjs`, `tests/site/readme.test.cjs`, `npm run test:site`).

### What Worked
- The shared `tests/_paths.cjs` path registry let contract tests survive the large-scale file relocation in one pass — 103/103 tests green immediately after the move, then 118/118 push + 15/15 site tests at ship.
- Treating the subfolder migration as three sequential vertical slices (portal/tracker → invoices/vendor → test restructure + audit) kept each wave reviewable and prevented a single unreviewable mega-commit.
- Closing all v0.1.1 push/KV tech debt (Phase 9) before shipping new surface area meant the landing page and migration had no known debt hanging over them.

### What Was Inefficient
- Milestone closeout was split across two passes: an initial partial closeout (`4784085`, archive + MILESTONES entry, tagged `v0.1.2`) landed before Phases 10's final commits, leaving the tag pointing at a pre-final commit and requiring a local + origin tag delete/recreate/force-push at true closeout.
- The unconfigured production Web Push environment surfaced as a debug session (`web-push-not-configured-prod`) that only got resolved near the end; environment checks should run before, not during, closeout.

### Patterns Established
- Domain-organized subfolder structure with a single `PORTAL_URL = '/luminosity/login'` constant as the root-absolute path contract.
- `PROTECTED_KV_KEYS` as the single guard list for KV keys that must survive every backup-restore layer.
- CSS-only pages with automated a11y + doc-accuracy guards (`npm run test:site`) so static marketing/docs surfaces can't silently drift.

### Key Lessons
1. Query-string-preserving 308 redirects are mandatory when relocating entry points that carry deep-links (`?project=<id>`); stripping query params breaks bookmarks and notification deep-links alike.
2. Confine Service Worker scope strictly (`/luminosity/`) and migrate registrations explicitly — legacy root workers must be unregistered once, not left to ghost around.
3. Complete milestone closeout in a single pass and tag only at the final closeout commit; a split closeout leaves stale tags and half-updated planning docs.

### Cost Observations
- Executed sequentially across 3 phases (7 plans, 19 tasks) with automated Node test suites and phase verification gates; no live-env UAT blockers remained at ship.

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Plans | Key Change |
|-----------|--------|-------|------------|
| v1.0 | 4 | 11 | Modularized zero-build IIFE frontend + headless Node VM verification + full review/security/UI gates |
| v0.1.1 | 3 | 13 | Added `node --test` push regression suite (102 tests), live Supabase/Vercel/iOS UAT, and security-first gap-closure waves |
| v0.1.2 | 3 | 7 | Subfolder migration with query-preserving 308 redirects, shared `tests/_paths.cjs` contract registry, tech-debt closure phase, and CSS-only landing + doc-guard tests |

### Cumulative Quality

| Milestone | Verification | Zero-Dep Additions | Status |
|-----------|--------------|-------------------|--------|
| v1.0 | 25/25 reqs, 38/38 wiring links, 6/6 E2E flows | Web Audio synth (`audio.js`), zero runtime npm deps | Shipped (tag `v0.1.0-alpha`) |
| v0.1.1 | 13/13 reqs, 102/102 push tests, 3/3 phases verified & UAT passed | `web-push@^3.6.7` (CommonJS serverless) | Shipped (tag `v0.1.1`) |
| v0.1.2 | 14/14 reqs, 118/118 push + 15/15 site tests, 3/3 phases verified | Zero new runtime deps (reused `web-push@^3.6.7`) | Shipped (tag `v0.1.2`) |

### Top Lessons (Verified Across Milestones)

1. Headless Node `vm` and `node --test` harnesses give high-confidence regression testing even in zero-build static vanilla JS repositories.
2. Pre-boot cache isolation, server-verified JWTs, and shared-device push ownership checks prevent silent cross-user leaks on shared browsers.
3. Explicit schema/environment diagnostics (`PGRST205`, VAPID config checks) save significant debugging time during live Vercel + Supabase deployments.
4. Finish milestone closeout in one pass and tag only at the final closeout commit — split closeouts leave stale tags and half-updated planning docs (v0.1.2).
