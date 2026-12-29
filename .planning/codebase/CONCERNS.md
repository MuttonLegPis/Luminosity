---
last_mapped_commit: 08a23cf8f92dd44ab079713fb5b58a1f9c78a68b
last_mapped_at: 2026-12-30
---
# Codebase Concerns

**Analysis Date:** 2026-12-30

Issue source: Cross-checked directly against the current codebase; resolved debug sessions live in `.planning/debug/resolved/`.

## Tech Debt

**Monolithic client modules:**
- Issue: Three single-file domains carry whole subsystems in one script: `luminosity/scripts/core/db.js` (1831 lines — Supabase sync, pending-delete ledgers, legacy migration, KV, invoice seq), `luminosity/scripts/invoices/app.js` (1741 lines — settings, editor, PDF export, history), `luminosity/scripts/push/client.js` (1278 lines).
- Files: `luminosity/scripts/core/db.js`, `luminosity/scripts/invoices/app.js`, `luminosity/scripts/push/client.js`
- Impact: Hard to review, test, and change safely; no module boundaries to isolate regressions.
- Fix approach: Split along the pattern the tracker already follows — `luminosity/scripts/tracker/{state,render,modals,io,clients,reminders,app}.js` with external `luminosity/styles/tracker.css`. Start with `db.js` (sync vs. KV vs. seq vs. migration), keeping the `window.StudioDB` public surface stable.

**Admin console monolith:**
- Issue: `admin.html` is a 1151-line page at the repo root with ~51.8 KB of inline CSS+JS, including the admin-secret gate logic.
- Files: `admin.html`
- Impact: Every admin change re-ships the whole page; inline script also forces the CSP `'unsafe-inline'` allowance (see Security).
- Fix approach: Extract to `luminosity/scripts/admin/` modules + external stylesheet, mirroring `luminosity/scripts/tracker/` and `luminosity/styles/`.

**Issue tracking consolidation:**
- Status: Resolved — the legacy untracked `Bugs and Issues.txt` file has been deleted. Resolved debug sessions live in `.planning/debug/resolved/` (`invoice-page-extra-scrollbars.md`, `push-subscribe-localhost-vercel-dev.md`, `web-push-not-configured-prod.md`).
- Files: `.planning/debug/resolved/`
- Impact: For GSD phase execution, track any active or triaged bugs in `.planning/debug/` or phase plans.

## Known Bugs

**Invoice date does not auto-update on status change (OPEN):**
- Symptoms: Moving a project from "ongoing" to "payment pending" does not update any invoice date; the linked invoice keeps its original date.
- Files: `luminosity/scripts/tracker/render.js` (`updateProjectStatus`, lines 522-532 — sets only `status`/`updatedAt`), `luminosity/scripts/tracker/modals.js` (`openInInvoiceGenerator`, lines 61-83 — handoff `date` comes from project start date via `getProjectDates(p).start`, falling back to today)
- Trigger: Change a project's status in the tracker; open/refresh the linked invoice.
- Workaround: Edit the invoice date manually in the invoice studio.
- Note: No code path anywhere ties a status transition to an invoice-date update (verified by grep across `luminosity/scripts/tracker/`).

**"Remove Logo" appears not to work (OPEN — root cause identified):**
- Symptoms: After clicking "Remove logo", the preview still shows a logo image.
- Files: `luminosity/scripts/invoices/app.js` — handler at lines 718-723 correctly clears `settings.logoDataUrl`, repopulates the form, re-renders, and persists; but `renderLogoImage` (lines 220-233) falls back to `/luminosity/images/logo-dark.png` whenever the data URL is empty, so `#settingsLogoPreview` (line 589-590) and the invoice `#logoBox` (lines 325-326) always render the default brand mark.
- Trigger: Settings → Logo & Brand Mark → "Remove logo".
- Workaround: None — the clear-and-persist itself works; the visual symptom is the fallback.
- Fix approach: Decide the intended empty state (the HTML default is an "L" initial box — `luminosity/invoices.html:115`) and make `renderLogoImage`/its call sites render that (or nothing) instead of the brand PNG when `logoDataUrl` is empty.

**Extra scrollbars on invoice page (RESOLVED — do not re-file):**
- Symptoms: Duplicate scrollbars / A4 preview overflow on `luminosity/invoices.html`.
- Files: `luminosity/scripts/invoices/app.js`
- Resolution: Commit `f841c1f` (2026-12-26) "fix(invoices): remove extra scrollbars and fit A4 preview to viewport"; session closed in `.planning/debug/resolved/invoice-page-extra-scrollbars.md`.

**Mobile UX unoptimized / buggy (OPEN):**
- Symptoms: Mobile views are overly spacy, buggy, and provide poor UX across devices.
- Files: `luminosity/styles/`, `luminosity/tracker.html`, `luminosity/invoices.html`, `admin.html`
- Fix approach: Full mobile layout rehaul and device testing across Portal, Tracker, Invoices, and Admin views.

**Invoice ID format request (feature ask, not a bug):**
- Current behavior: `generateInvoiceId` (`luminosity/scripts/invoices/app.js:157`) builds `#` + 3-letter month + 2-digit monthly sequence + 2 random alphanumeric chars, with the monthly counter stored under `seq:<YYYY-MM>` via `StudioDB.nextInvoiceSeq` (localStorage fallback at lines 165-168) and up to 5 collision retries (line 181).
- If a different format is requested, change `generateInvoiceId` and the counter key scheme together; existing history IDs must stay stable (`getHistoryIndex` dedupe at lines 172-178).

## Security Considerations

**Real business data committed to git:**
- Risk: Five git-tracked backup JSONs contain live studio data (projects, shoots, invoices, settings): `backups/studio-backup-2026-08-29.json`, `backups/studio-backup-2026-09-23.json`, `backups/studio-backup-2026-09-23 (1).json` (duplicate), `backups/studio-backup-2026-09-28.json`, `backups/studio-backup-2026-12-01.json`. Anyone with repo read access obtains client and billing data; `.vercelignore` keeps them off the deploy but not out of git history.
- Files: `backups/`, `.vercelignore`
- Current mitigation: Deploy exclusion only.
- Recommendations: `git rm --cached backups/` + add `backups/` to `.gitignore`; store future backups outside the repo (or encrypted); purge history (e.g. `git filter-repo`) if the exposed data is sensitive.

**Admin secret cached in sessionStorage:**
- Risk: `admin.html` stores the `x-admin-secret` value under sessionStorage key `luminosity:admin_secret` and resends it as a header; any XSS on the admin page can exfiltrate it for the tab's lifetime.
- Files: `admin.html`, `api/admin/users.js`
- Current mitigation: Server-side check is sound — SHA-256 digests compared with `crypto.timingSafeEqual` against `ADMIN_SECRET_KEY` in `api/admin/users.js`; sessionStorage is tab-scoped.
- Recommendations: Keep the server-side gate as the only trust boundary; prefer an httpOnly cookie session or short-lived token if the admin surface grows.

**CSP allows `'unsafe-inline'` scripts:**
- Risk: `vercel.json` CSP includes `'unsafe-inline'` in `script-src`, so any injected script runs; this amplifies the XSS risks above, especially given heavy `innerHTML` templating in `luminosity/scripts/tracker/` and `luminosity/scripts/invoices/app.js` (most interpolations are escaped via `escapeHtml`/`escapeHTML`, e.g. `luminosity/scripts/tracker/clients.js:272`, but the pattern is easy to break).
- Files: `vercel.json`
- Current mitigation: Escaping helpers + SRI-pinned Supabase SDK.
- Recommendations: Externalize inline scripts (admin extraction above) and move to nonce/hash-based CSP.

**Third-party script without SRI:**
- Risk: `html2pdf.js@0.10.1` loads from cdnjs with no integrity attribute (`luminosity/invoices.html:29`), while `@supabase/supabase-js@2.120.1` is SRI-pinned (`luminosity/invoices.html:35`, `luminosity/tracker.html:208`).
- Files: `luminosity/invoices.html`
- Recommendations: Add SRI or bundle the PDF library locally.

**No application-level rate limiting on auth endpoints:**
- Risk: `api/auth/login.js` has no throttle/lockout logic (verified by grep); brute-force surface depends entirely on platform controls.
- Files: `api/auth/login.js`
- Recommendations: Add throttling or document the relied-upon Vercel/platform protection.

**Secret-file hygiene (existence noted only — contents never read):**
- `.env`, `.env.local`, and `env variables.txt` exist at the repo root; all three are gitignored (`.gitignore:27,29`) and deploy-excluded (`.vercelignore`). `env variables.txt` is a plaintext credential list — keep it out of any sync/share/backup path.
- `.planning/milestones/v1.0-phases/01-multi-user-auth-data-isolation-security-foundation/01-PATTERNS.md:42` contains an example JWT with a Supabase anon key. Anon keys are public-by-design and RLS is enforced (`database/schema.sql`), so this is informational; phase plans also carry a grep gate keeping `api/config.js` clean.

## Performance Bottlenecks

**None measured during mapping.**
- Problem: No runtime hot spots identified; the cost of the oversized files above is maintainability, not latency (see Tech Debt).
- Files: `luminosity/scripts/core/db.js`, `admin.html` (~52 KB inline payload parsed on every admin load — minor)
- Improvement path: Re-audit after module splits if admin load time or sync latency becomes a user-reported issue.

## Fragile Areas

**Tracker → invoice handoff via storage keys:**
- Files: `luminosity/scripts/tracker/modals.js` (lines 61-83 stages the payload with a `stagedAt` timestamp), consumed by `luminosity/scripts/invoices/app.js`
- Why fragile: Cross-page contract is a bare storage key + ad-hoc payload shape; staging failures are swallowed, so a broken handoff fails silently.
- Safe modification: Treat the key name and payload fields (`projectId`, `clientId`, `title`, `date`, `payment`, `paid`, `stagedAt`) as a stable contract; change both sides in one commit.
- Test coverage: None (no tracker/invoices tests exist).

**Invoice ID generation and monthly counters:**
- Files: `luminosity/scripts/invoices/app.js` (lines 157-182)
- Why fragile: Dual-path counter (`StudioDB.nextInvoiceSeq` cloud vs. localStorage `seq:<YYYY-MM>` fallback) and only 5 collision retries with 2 random chars; concurrent generation on the fallback path can collide.
- Safe modification: Keep counter increments atomic through `StudioDB` when cloud is connected; test ID uniqueness across tabs before changing the format.

**Cloud-sync state machine in db.js:**
- Files: `luminosity/scripts/core/db.js` — per-user key namespacing (`userKey`, line 70), pending-delete ledgers (lines 158-280), legacy migration (`migrateLegacyProjectsCache`, line 136), RPC-error handling (`isMissingRpcError`, line 288), `createClient` (line 566)
- Why fragile: Sync semantics span offline writes, pending deletes, and migration in one 1831-line file; a wrong change causes silent cross-device data loss.
- Safe modification: Add characterization tests around sync/delete/migration paths before refactoring; prefer extraction over in-place surgery.

**Inert service worker contract:**
- Files: `luminosity/sw.js` (291 lines)
- Why fragile: Intentionally registers zero fetch listeners and performs zero Cache API operations; future PWA/offline work must preserve or consciously change that contract.

## Scaling Limits

**Not detected.**
- Current capacity: Vercel serverless API + Supabase with per-user RLS (`database/schema.sql` — all user-owned tables scoped by `auth.uid() = user_id`) scales horizontally.
- Limit: The only client-side ceiling is browser storage quota for the offline KV fallback (settings, drafts, `seq:<month>` counters in `luminosity/scripts/invoices/app.js` and `luminosity/scripts/core/db.js`).
- Scaling path: Ensure cloud sync stays connected so KV operations route through `StudioDB` instead of localStorage.

## Dependencies at Risk

**web-push:**
- Risk: None detected — sole runtime dependency (`web-push@^3.6.7`, `package.json`), used by `api/push/`; actively maintained.
- Impact: N/A.
- Migration plan: N/A.

**CDN-loaded runtime libraries:**
- Risk: `@supabase/supabase-js@2.120.1` (jsdelivr, SRI-pinned) and `html2pdf.js@0.10.1` (cdnjs, no SRI, older pin) are fetched at runtime; a CDN outage or tampered unpinned asset breaks the app.
- Files: `luminosity/invoices.html:29,35`, `luminosity/tracker.html:208`
- Migration plan: Add SRI to html2pdf or bundle both libraries locally during the module-split work.

## Missing Critical Features

**Invoice-date automation on status transitions:**
- Problem: Nothing updates invoice dates when a project moves to "payment pending" (see Known Bugs); the billing workflow requires manual date edits.
- Blocks: Automated ongoing → payment-pending → invoiced billing workflow.

**Customizable invoice ID format:**
- Problem: ID format is hardcoded in `generateInvoiceId` (`luminosity/scripts/invoices/app.js:157`).
- Blocks: Studio numbering conventions that match the user's existing invoice series.

## Test Coverage Gaps

**Entire client app surface is untested:**
- What's not tested: `luminosity/scripts/core/db.js` (sync/data integrity), `luminosity/scripts/invoices/app.js` (money math, ID generation, settings persistence), `luminosity/scripts/tracker/*` (state, render, handoff), `admin.html` + `api/admin/users.js`, `api/auth/*`.
- Files: `tests/push/*.test.cjs` (12 files) and `tests/site/*.test.cjs` (2 files) are the complete suite (`package.json` scripts: `npm run test:push`, `npm run test:site`; runner `node --test`, Node >= 22).
- Risk: Regressions in sync, invoicing, or auth ship silently — these are the money- and data-integrity-critical paths.
- Priority: High — start with `db.js` sync/delete paths and invoice ID/counter logic; use the existing `node --test` + `.test.cjs` pattern from `tests/push/`.

---

*Concerns audit: 2026-12-30*
