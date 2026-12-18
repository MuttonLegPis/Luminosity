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

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Plans | Key Change |
|-----------|--------|-------|------------|
| v1.0 | 4 | 11 | Modularized zero-build IIFE frontend + headless Node VM verification + full review/security/UI gates |

### Cumulative Quality

| Milestone | Verification | Zero-Dep Additions | Status |
|-----------|--------------|-------------------|--------|
| v1.0 | 25/25 reqs, 38/38 wiring links, 6/6 E2E flows (Node VM + static scans; live Supabase/browser UAT deferred until env setup) | Web Audio synth (`audio.js`), zero runtime npm deps added | Shipped (local git tag `v1.0`) |

### Top Lessons (Verified Across Milestones)

1. Headless Node `vm` harnesses give high-confidence regression testing even in zero-build static vanilla JS repositories.
2. Pre-boot cache isolation and server-verified JWTs prevent silent cross-user leaks on shared browsers.
