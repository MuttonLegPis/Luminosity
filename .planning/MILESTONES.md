# Milestones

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
