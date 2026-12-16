---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# Codebase Concerns

**Analysis Date:** 2026-12-16

## Tech Debt

**Monolithic `tracker.html` File:**
- Issue: `tracker.html` combines ~1,075 lines of CSS, ~630 lines of HTML, and ~2,000 lines of inline JavaScript in a single 3,724-line file, mixing DOM templating, state management, analytics calculations, modal animations, CSV/JSON export, and cloud sync listeners (unlike `invoices.html`, which splits CSS and JS into `assets/css/invoices.css` and `assets/js/invoices.js`).
- Files: `tracker.html`
- Impact: Increases merge conflicts, prevents modular reuse or unit testing of financial helpers, and complicates maintenance.
- Fix approach: Extract inline styles to `assets/css/tracker.css` and split inline scripts into focused modules under `assets/js/` (e.g., state/calculations, rendering, modals, import/export).

**Duplicated Legacy Builds and Committed Backup Snapshots:**
- Issue: `builds/v1.0/` and `builds/v1.1/` store identical ~1.2 MB release archives (including two extra 905 KB copies of `html2pdf.bundle.min.js`), and `backups/` stores five historical studio backup JSON files (including `backups/studio-backup-2026-09-23 (1).json`).
- Files: `builds/v1.0/`, `builds/v1.1/`, `backups/`
- Impact: Bloats repository size and leaves old, vulnerable/outdated code snapshots alongside active source files (excluded from Vercel deployment via `.vercelignore`, but still tracked in git).
- Fix approach: Remove `builds/` archive snapshots (rely on git tags/releases) and move sample backups out of version control or replace with anonymized fixture templates.

**Orphaned Cloud Management APIs and Embedded Backup Data in `assets/js/db.js`:**
- Issue: `DEFAULT_STUDIO_BACKUP` (`assets/js/db.js:24-180`) embeds ~155 lines of hardcoded studio/client project and invoice records in client JS, and four public `window.StudioDB` methods (`configureCredentials`, `pullCloudToLocal`, `migrateLocalDataToCloud`, `syncStudioBackupToCloud`) have zero UI callers across `tracker.html` and `invoices.html`.
- Files: `assets/js/db.js:24-180`, `assets/js/db.js:415-488`, `assets/js/db.js:996-1197`
- Impact: Increases bundle weight, exposes real client/project records in client code, and leaves untested dead code paths.
- Fix approach: Remove `DEFAULT_STUDIO_BACKUP` from `assets/js/db.js` and either wire UI controls for cloud management or prune unused methods.

**Triple-Redundant `localStorage` Project Caching:**
- Issue: `writeLocalProjectsCache` (`assets/js/db.js:539-548`) and `saveProjects` (`tracker.html:1924-1927`) serialize and store the full `projects` array under up to three keys (`projects-data`, `shoots-data`, `projects-data-backup`).
- Files: `assets/js/db.js:12-14`, `assets/js/db.js:539-548`, `tracker.html:1924-1927`
- Impact: Triples `localStorage` quota consumption (~5 MB browser limit) and CPU JSON serialization cost on every project write.
- Fix approach: Migrate legacy `shoots-data` once on boot, remove `projects-data-backup`, and persist a single canonical `projects-data` key.

**Dual-Store Invoice Persistence Without Read Alignment:**
- Issue: `storeSet` (`assets/js/db.js:838-851`) and `replaceInvoiceKV` (`assets/js/db.js:976-984`) write invoices to both `studio_kv` (`invoice:<id>`) and the `invoices` table sequentially without a transaction, while `assets/js/invoices.js` reads solely from `studio_kv`.
- Files: `assets/js/db.js:754-797`, `assets/js/db.js:838-851`, `assets/js/invoices.js:23-66`
- Impact: If `syncInvoiceToTable` fails after `studio_kv` succeeds, the `invoices` table silently drifts out of sync from `studio_kv`.
- Fix approach: Make `invoices` the authoritative table via a single Postgres RPC or read/write exclusively through one normalized store.

**Outdated `README.md` Documentation:**
- Issue: `README.md` describes the app as having "zero backend dependencies" and "100% private local storage" (`README.md:5, 207`), lists the old passcode `luminav2026` (`README.md:107`) instead of `1234` (`assets/js/auth.js:11`), and omits `api/config.js`, `assets/js/db.js`, `assets/js/auth.js`, `supabase-schema.sql`, and `vercel.json`.
- Files: `README.md`, `assets/js/auth.js:11`, `api/config.js`, `supabase-schema.sql`, `vercel.json`
- Impact: Misleads contributors and operators on authentication, data privacy, and deployment prerequisites.
- Fix approach: Update `README.md` to reflect Supabase cloud sync, Vercel `/api/config`, current auth behavior, and actual backup filenames.

**Unrelated External Rewrite in `vercel.json`:**
- Issue: `vercel.json:10-16, 31-38, 55-67` defines a permanent redirect and external rewrite proxy for `/special/` pointing to `https://MuttonLegPis.github.io/Birthday-assignment/`.
- Files: `vercel.json:10-67`
- Impact: Couples an unrelated external site to the Luminosity studio production deployment configuration.
- Fix approach: Remove `/special` redirect/rewrite/header rules if no longer required, or isolate to a separate deployment.

## Known Bugs

**Dead "Export all to CSV" Button in Invoice Studio:**
- Symptoms: Clicking "Export all to CSV" in the Invoice Studio Database sidebar panel does nothing.
- Files: `invoices.html:322`, `assets/js/invoices.js`
- Trigger: Click `#btnExportCsv` in the Database tab of `invoices.html`.
- Workaround: Export project financial CSV from `tracker.html` (`#exportCsvBtn`), or export JSON backup from `invoices.html` (`#btnExportBackup`).

**Offline/Failed Project Deletions Resurrect on Next Load:**
- Symptoms: Deleting a project while offline or when Supabase delete fails causes the project to reappear after reloading or focusing the window.
- Files: `assets/js/db.js:570-593`, `assets/js/db.js:722-749`
- Trigger: `deleteProject(id)` removes the record locally and sets `luminosity_projects_dirty = '1'` (`assets/js/db.js:732, 745`), then `loadProjects()` sees the dirty flag and calls `saveProjects(pendingLocal)` (`assets/js/db.js:571-572`) which only runs `.upsert()` without deleting removed IDs before pulling `select('*')` from Supabase.
- Workaround: Use `replaceAllProjects` or delete again once online.

**Historical PDF Export Can Overwrite Active Invoice Draft:**
- Symptoms: Exporting a past invoice as PDF from the Database tab can overwrite the user's in-progress `invoice:draft` in `studio_kv`.
- Files: `assets/js/invoices.js:322-327`, `assets/js/invoices.js:809-876`
- Trigger: `exportInvoiceAsPDF` temporarily sets global `invoice = targetInvoice` and calls `renderPreview()` (`assets/js/invoices.js:818-819`), which arms `draftSaveTimer` (`setTimeout(..., 1000)`). If `html2pdf` takes longer than 1,000 ms before `finally` restores `invoice`, `storeSet('invoice:draft', ...)` persists the historical invoice.
- Workaround: Suppress draft autosave during `exportInvoiceAsPDF` or render PDF from an isolated DOM clone.

**Backup Exports Can Omit Cloud-Only Records:**
- Symptoms: Exporting a full studio JSON backup from `tracker.html` misses invoices/settings not yet cached in `localStorage`; exporting from `invoices.html` misses projects not cached in `localStorage`.
- Files: `tracker.html:3366-3381`, `tracker.html:3427-3428`, `assets/js/invoices.js:525-541`
- Trigger: `getInvoiceDatabaseBackup()` (`tracker.html:3366`) reads only `localStorage` instead of `StudioDB.listAllKeys()`/`storeGet()`, while `exportAllDataBackup()` (`assets/js/invoices.js:535-541`) reads `projects-data` from `localStorage` instead of `StudioDB.loadProjects()`.
- Workaround: Visit both `tracker.html` and `invoices.html` while connected to populate local caches before exporting.

**Encoding Artifact in Analytics Pie Chart Readout:**
- Symptoms: The pie chart summary displays a literal `?` character (`"N total projects ? hover to inspect"`).
- Files: `tracker.html:2287`
- Trigger: Open Analytics view (`3`) in `tracker.html` with at least one project and no slice hovered.
- Workaround: Replace `?` with `•` or `—`.

**`ensureReady()` Skips Sync Wait on Non-`connected` States:**
- Symptoms: Database calls made while `state.status` is `'syncing'` or `'error'` re-invoke `init()`, which returns the already-resolved initial `initPromise` (`true`) without awaiting active sync or retrying connection.
- Files: `assets/js/db.js:271-280`
- Trigger: Concurrent read/write during an active write (`status === 'syncing'`) or after a post-init connection error (`status === 'error'`).
- Workaround: Reload the page to reset `initPromise`.

**Non-Atomic Invoice Sequence Generation:**
- Symptoms: Two concurrent tabs or devices generating invoices in the same month can read the same `seq:${monKey}` counter and produce colliding invoice IDs.
- Files: `assets/js/invoices.js:113-125`
- Trigger: Create new invoices simultaneously across two sessions; `generateInvoiceId` does a client-side `storeGet` + `storeSet` without atomic increment or collision check against `invoice-history`.
- Workaround: Manually edit `#invoiceIdInput` before saving.

## Security Considerations

**Unauthenticated Public Full-Access Database & Exposed Credentials:**
- Risk: Anyone on the internet can read, modify, or delete all `projects`, `invoices`, and `studio_kv` records (including client PII and financial ledgers) directly against Supabase.
- Files: `supabase-schema.sql:58-92`, `api/config.js:7-8`, `assets/js/db.js:182-183`
- Current mitigation: Relying on `anon` key obscurity and client-side portal passcode (`assets/js/auth.js`). However, `api/config.js` publicly serves `supabaseUrl` and `supabaseAnonKey` from `/api/config`, `assets/js/db.js` hardcodes both values in client JS, and `supabase-schema.sql` grants `all privileges` to `anon` with `using (true) with check (true)`.
- Recommendations: Enable Supabase Auth (email/password or OAuth), restrict RLS policies to `authenticated` user/org ownership (`auth.uid()`), remove hardcoded fallback credentials from `assets/js/db.js` and `api/config.js`, and rotate the exposed anon key if moving to authenticated access.

**Client-Side-Only Authentication with Hardcoded Weak Passcode:**
- Risk: Portal authentication provides no real access control; `STUDIO_PASSCODE = '1234'` is hardcoded in plain text in `assets/js/auth.js:11`, and protected pages only check `sessionStorage.getItem('luminosity:authenticated') === 'true'`.
- Files: `assets/js/auth.js:11-74`, `index.html:600-611`, `tracker.html:7-10`, `invoices.html:8-11`
- Current mitigation: `requireSession()` redirects to `index.html` if `sessionStorage` flag is absent.
- Recommendations: Replace client-side passcode verification with server-side authentication (e.g., Supabase Auth or Vercel Edge/Serverless session verification).

**DOM/Stored XSS via Unsanitized `logoDataUrl` and Inline `onclick` Interpolation:**
- Risk: Malicious `settings.logoDataUrl` values (e.g., from compromised `studio_kv` or imported backup JSON) execute arbitrary JavaScript because `logoDataUrl` is interpolated unescaped into `<img src="${settings.logoDataUrl}">` via `innerHTML`. Additionally, `p.id` and `r.id` are interpolated unescaped into inline `onclick="...('${p.id}')"` handlers in `tracker.html`.
- Files: `assets/js/invoices.js:231-233`, `assets/js/invoices.js:390-392`, `tracker.html:2052-2099`, `tracker.html:2121`, `tracker.html:2142`, `tracker.html:2164-2168`, `tracker.html:2738`, `tracker.html:2907`, `tracker.html:2959`, `tracker.html:2971-2985`, `tracker.html:3126`
- Current mitigation: Text fields use `escapeHtml` / `escapeHTML`, but `logoDataUrl` and IDs in inline JS handlers are unescaped.
- Recommendations: Validate `logoDataUrl` starts with `data:image/(png|jpeg|webp);base64,` and set `.src` via DOM properties (`img.src = ...`) instead of `innerHTML`; replace inline `onclick` string interpolation with `data-*` attributes + delegated event listeners.

**CSV Formula Injection on Financial Export:**
- Risk: Opening exported CSV files in Excel or Google Sheets can execute spreadsheet formulas if `title`, `deliverables`, or payment `note` starts with `=`, `+`, `-`, `@`, `\t`, or `\r`.
- Files: `tracker.html:3476-3491`
- Current mitigation: Quotes double-quotes (`replace(/"/g, '""')`), which prevents column breakout but not formula evaluation.
- Recommendations: Prefix cell values matching `/^[=+\-@\t\r]/` with a leading single quote (`'`).

**Missing CSP, Security Headers, and Subresource Integrity (SRI):**
- Risk: Compromise of `cdn.jsdelivr.net` or `cdnjs.cloudflare.com`, or an XSS injection, executes with full access to `localStorage`, `sessionStorage`, and Supabase APIs.
- Files: `vercel.json:41-54`, `tracker.html:1090`, `invoices.html:20`, `invoices.html:24`
- Current mitigation: `vercel.json` sets `X-Content-Type-Options: nosniff` and `X-Frame-Options: SAMEORIGIN`.
- Recommendations: Pin `@supabase/supabase-js` to an exact version, add `integrity` + `crossorigin="anonymous"` SRI attributes on external `<script>` tags, and add `Content-Security-Policy`, `Referrer-Policy`, and `Strict-Transport-Security` headers in `vercel.json`.

**Client/Studio PII Committed in Source and Backups:**
- Risk: Real client names, phone numbers, email addresses, and project financials are stored in `assets/js/db.js` and `backups/*.json` in git history.
- Files: `assets/js/db.js:24-180`, `backups/`
- Current mitigation: `.vercelignore` excludes `backups/` from Vercel static hosting, though `assets/js/db.js` is deployed publicly.
- Recommendations: Strip `DEFAULT_STUDIO_BACKUP` from `assets/js/db.js` and purge real client backups from git tracking.

## Performance Bottlenecks

**Full-Table Refetch on Window Focus and Realtime Events:**
- Problem: Every window `focus` event (`tracker.html:3716-3720`) and every `studio:remote-project-change` event (`tracker.html:3348-3352`) calls `loadProjects()`, fetching all rows (`select('*')`) from Supabase and rewriting `localStorage` three times.
- Files: `tracker.html:3348-3352`, `tracker.html:3716-3720`, `assets/js/db.js:577-592`
- Cause: Coarse event handlers reload the entire dataset instead of applying incremental realtime `payload.new` / `payload.old` diffs or throttling focus refreshes.
- Improvement path: Apply `postgres_changes` insert/update/delete payloads directly in memory and debounce/throttle focus syncs.

**Full-Dataset Upsert on Single-Field Mutations:**
- Problem: Editing one project's status, adding one payment, or updating one expense upserts every project in the `projects` array to Supabase.
- Files: `tracker.html:1915-1933`, `assets/js/db.js:634-670`
- Cause: `saveProjects()` sends `projectsList.map(mapProjectToDb)` in one `.upsert(dbRows)` call instead of persisting only the modified project ID.
- Improvement path: Add `saveProject(project)` in `assets/js/db.js` for single-row upserts and use it from `updateProjectStatus`, `submitModalPayment`, `deletePaymentRecord`, and form submit.

**Unthrottled Full Multi-View DOM Rebuild on Keystrokes:**
- Problem: Every search input keystroke (`tracker.html:3291-3294`) triggers `renderAll()`, which rebuilds all Table rows, all Grid cards, the SVG pie chart, and KPI cards simultaneously regardless of which view is active, while calling `buildProjectSeqMap()` (`O(n log n)`) inside each view render.
- Files: `tracker.html:2457-2470`, `tracker.html:3291-3294`
- Cause: Lack of input debouncing and eager rendering of hidden view panels (`#tableView`, `#gridView`, `#statsView`).
- Improvement path: Render only `currentView`, memoize `seqMap` across renders, and debounce search input (~150 ms).

**Unrevoked Blob Object URLs in `tracker.html`:**
- Problem: JSON backup and CSV exports create `Blob` object URLs without calling `URL.revokeObjectURL`.
- Files: `tracker.html:3447-3451`, `tracker.html:3495-3499`
- Cause: Missing cleanup after `a.click()` (unlike `assets/js/invoices.js:561`).
- Improvement path: Call `URL.revokeObjectURL(a.href)` after triggering download.

**Unconditional Database View Re-render on Background KV Updates:**
- Problem: `studio:remote-kv-change` (`assets/js/invoices.js:977-984`) fetches `invoice-history` and rebuilds `#dbTableBody` even when the user is on the Invoice editor or Settings tab.
- Files: `assets/js/invoices.js:977-984`
- Cause: Listener does not check whether `#panel-database` is active.
- Improvement path: Defer `renderDatabaseView()` until the Database tab is visible or switched to.

## Fragile Areas

**Non-Transactional Destructive Cloud Replacements:**
- Files: `assets/js/db.js:603-632`, `assets/js/db.js:672-720`, `assets/js/db.js:967-993`
- Why fragile: `clearAllProjects`, `replaceAllProjects`, and `replaceInvoiceKV(..., true)` run `.delete()` followed by `.upsert()` in separate HTTP calls without a SQL transaction. A network failure or error after `.delete()` wipes remote data with no rollback.
- Safe modification: Replace multi-step delete+upsert flows with atomic PostgreSQL RPC functions (`create or replace function ...`) so wipe-and-insert executes in one transaction.
- Test coverage: None.

**Timestamp-Window Realtime Self-Echo Suppression:**
- Files: `assets/js/db.js:198-200`, `assets/js/db.js:365-372`
- Why fragile: `SELF_ECHO_WINDOW_MS = 2500` ignores all incoming realtime events for 2.5 seconds after any local write, silently dropping legitimate remote edits from other devices during that window while allowing slow (>2.5s) self-echoes through.
- Safe modification: Tag mutations with a per-tab client ID or compare `updated_at` / payload equality instead of a blind 2.5s clock window.
- Test coverage: None.

**Single-Key `invoice-history` JSON Index:**
- Files: `assets/js/invoices.js:623-659`, `assets/js/invoices.js:759-767`
- Why fragile: All invoice summaries are stored as one JSON array under `studio_kv` key `invoice-history`. Simultaneous saves from two devices overwrite each other (last-write-wins), orphaning `invoice:<id>` records from the Database table.
- Safe modification: Derive the Database view directly from the `invoices` table (`select('id, date, bill_name, project, total, saved_at')`) instead of maintaining a separate `invoice-history` array in `studio_kv`.
- Test coverage: None.

**Ephemeral Cross-Page Staging Key (`incoming_project`):**
- Files: `tracker.html:2507-2527`, `assets/js/invoices.js:993-1027`
- Why fragile: `openInInvoiceGenerator` writes `invoiceApp:incoming_project` to `localStorage`/`sessionStorage` and navigates to `invoices.html`, which deletes the key immediately on read (`assets/js/invoices.js:998-999`). Reloading `invoices.html` before autosave completes loses the staged invoice.
- Safe modification: Pass `?projectId=<id>` in the URL or await `draft` persistence before clearing the staging key.
- Test coverage: None.

## Scaling Limits

**`localStorage` 5 MB Quota and Base64 Logo Storage:**
- Current capacity: Browser `localStorage` is typically capped at ~5 MB per origin.
- Limit: Three copies of `projects-data` (`assets/js/db.js:542-544`), `invoice-history` (up to 500 entries), individual `invoice:<id>` strings, and base64-encoded `logoDataUrl` inside `settings` (`assets/js/invoices.js:463`) share the same origin quota; exceeding 5 MB silently breaks offline caching (`safeLSSet` swallows errors at `assets/js/db.js:206`).
- Scaling path: Deduplicate project cache keys, move logos to Supabase Storage instead of base64 in `studio_kv`, and query `invoices` with pagination rather than caching every `invoice:<id>` in `localStorage`.

**500-Invoice Cap and Serial Pruning Loop:**
- Current capacity: `MAX_HISTORY = 500` (`assets/js/invoices.js:647`).
- Limit: Exceeding 500 invoices triggers a serial `for ... await storeDelete` loop (`assets/js/invoices.js:651-653`) and permanently deletes older invoices rather than paginating/archiving them.
- Scaling path: Query the `invoices` table with server-side pagination/search and remove the 500-record truncation.

## Dependencies at Risk

**Unpinned `@supabase/supabase-js@2` CDN Script:**
- Risk: Loaded via floating major tag `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2` (`tracker.html:1090`, `invoices.html:24`) with no exact version pin, no SRI hash, and no local vendored fallback.
- Impact: Any CDN outage disables cloud sync (`state.client = null`), and upstream 2.x changes or supply-chain compromise execute directly in the browser.
- Migration plan: Pin an exact tested version with SRI `integrity` attributes or vendor the UMD bundle locally under `assets/js/vendor/`.

**Vendored & CDN `html2pdf.js` (`0.10.1`):**
- Risk: `assets/js/vendor/html2pdf.bundle.min.js` (with fallback to `cdnjs.cloudflare.com/.../0.10.1/html2pdf.bundle.min.js` at `invoices.html:20`) is manually vendored without a `package.json` or lockfile to track upstream security or `html2canvas` rendering fixes.
- Impact: PDF layout regressions and unpatched client-side dependencies require manual replacement across the repo.
- Migration plan: Track third-party dependencies via `package.json` (or documented pinned SRI URLs) and remove duplicate copies in `builds/`.

**Google Fonts External Dependency:**
- Risk: `index.html:13`, `tracker.html:13`, `invoices.html:14` depend on `fonts.googleapis.com` for five font families (`Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono`).
- Impact: Offline environments or network restrictions fall back to system fonts, affecting A4 invoice PDF layout metrics.
- Migration plan: Self-host `.woff2` font files in `assets/fonts/` if deterministic offline PDF typography is required.

## Missing Critical Features

**Real Server-Side Authentication & Multi-User Access Control:**
- Problem: There is no server-verified login, session token, or role-based access control; only a hardcoded client passcode (`1234`) and an open `anon` Supabase schema.
- Blocks: Safe public hosting on Vercel without exposing studio financials and client records.

**Working Invoice Database CSV Export:**
- Problem: `#btnExportCsv` (`invoices.html:322`) has no JS event listener or export implementation in `assets/js/invoices.js`.
- Blocks: Exporting issued invoice registers to CSV/Excel from the Invoice Studio.

**Cloud Sync Settings & Conflict Resolution UI:**
- Problem: `StudioDB` implements `configureCredentials`, `pullCloudToLocal`, `migrateLocalDataToCloud`, and `syncStudioBackupToCloud` (`assets/js/db.js`), but no UI exposes them, and offline edits lack per-record conflict detection.
- Blocks: Switching Supabase instances, toggling local-only mode without DevTools, or safely resolving multi-device edit conflicts.

## Test Coverage Gaps

**Zero Automated Test Suite, Linter, or CI Pipeline:**
- What's not tested: The entire codebase has no `package.json`, no test framework, no automated tests, no static analysis/linting, and no CI workflows.
- Files: `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `tracker.html`, `invoices.html`, `index.html`, `api/config.js`
- Risk: Regressions in financial math, cloud sync/dirty-flag recovery, backup restore, or XSS escaping go undetected until data loss or UI breakage occurs in production.
- Priority: High

**Financial Ledger & Invoice Calculation Logic:**
- What's not tested: Quotation totals, installment sums, auto-completion status transitions, profit margins, discount/advance deductions, and CSV escaping (`tracker.html:1849-1877`, `tracker.html:2336-2358`, `tracker.html:2808-2817`, `tracker.html:3463-3502`, `assets/js/invoices.js:261-280`, `assets/js/invoices.js:631-634`).
- Files: `tracker.html`, `assets/js/invoices.js`
- Risk: Silent miscalculation of client balances, net studio profit, or invoice totals.
- Priority: High

**Cloud Sync, Offline Dirty-Flag Recovery, and Destructive Backup Restore:**
- What's not tested: `loadProjects`, `saveProjects`, `replaceAllProjects`, `deleteProject`, `storeSet`, `replaceInvoiceKV` (`assets/js/db.js:561-994`), and merge/replace backup flows (`tracker.html:3539-3589`, `assets/js/invoices.js:564-618`).
- Files: `assets/js/db.js`, `tracker.html`, `assets/js/invoices.js`
- Risk: Data loss or deleted-project resurrection during offline/online transitions or backup imports.
- Priority: High

**Session Auth Guard & `pageshow` bfcache Handling:**
- What's not tested: `verifyPasscode`, `grantSession`, `clearSession`, `requireSession` (`assets/js/auth.js:19-74`).
- Files: `assets/js/auth.js`, `index.html`, `tracker.html`, `invoices.html`
- Risk: Broken navigation redirects or stale authenticated state in restricted storage contexts.
- Priority: Medium

---

*Concerns audit: 2026-12-16*
