---
last_mapped_commit: 45e831adcc7ec352c375e6a95f8e3f5fdadc0564
last_mapped_at: 2026-12-23
---
# Codebase Concerns

**Analysis Date:** 2026-12-23

## Tech Debt

**Committed build snapshots and duplicate vendor bundle:**
- Issue: `builds/v1.0/` and `builds/v1.1/` are full historical app snapshots (2.4 MB, 16 tracked files) including duplicate 905 KB `html2pdf.bundle.min.js` copies and legacy login pages that still contain the old hard-coded passcode. The current vendor bundle is also committed at `assets/js/vendor/html2pdf.bundle.min.js` (~892 KB) with no version metadata. `.gitignore` only covers OS/editor/log files (`:1-18`) and does not ignore `builds/` or `backups/`; `.vercelignore` only hides them from deployment.
- Files: `builds/v1.0/`, `builds/v1.1/`, `assets/js/vendor/html2pdf.bundle.min.js`, `.gitignore`, `.vercelignore`
- Impact: Repository bloat, duplicate third-party code, stale code search results, and legacy passcode material retained in git history. Reviewers and agents can mistake `builds/` files for current source.
- Fix approach: Remove `builds/` from Git (`git rm -r builds` plus history purge if needed), rely on tags/releases for snapshots, track vendor library version/license alongside `assets/js/vendor/`, and add `builds/` to `.gitignore`.

**Stale repository documentation contradicts current architecture:**
- Issue: `README.md` still states "zero backend dependencies" and "100% private local storage" (`README.md:5`), lists a hard-coded Studio Passcode `luminav2026` (`README.md:107`), claims client financial data is never sent to an external server (`README.md:212`), documents a project structure that omits `api/`, `admin.html`, `admin.js`/tracker modules, `assets/js/auth.js`, `assets/js/db.js`, `supabase-schema.sql`, and references `backups/projects-backup-2026-08-29.json` which is not present (`README.md:228,246`). `GEMINI.md` is similarly stale: it describes passcode `'1234'`, permissive `for all to public` RLS, hardcoded Supabase credentials in `db.js`, and cites obsolete monolithic `tracker.html` line numbers (`GEMINI.md:245-263,276`) although `tracker.html` is now 764 lines and the app uses Supabase JWT auth + RLS.
- Files: `README.md`, `GEMINI.md`
- Impact: Operators and coding agents following these docs will use the wrong auth model, expect local-only storage, or reference non-existent files/line numbers. Misleading security assumptions ("100% private local storage") are especially risky.
- Fix approach: Rewrite `README.md` and `GEMINI.md` to match the Supabase multi-user architecture (`/api/*`, `supabase-schema.sql`, `admin.html`, per-user storage scoping) and current module layout; remove the old passcode and missing file references.

**Duplicated serverless request helpers and environment resolution:**
- Issue: `readJsonBody()` is copy-pasted in `api/auth/login.js:5-41`, `api/auth/session.js:2-38`, and `api/admin/users.js:32-68`. `getBearerToken()` is duplicated in `api/auth/session.js:40-46` and `api/auth/logout.js:2-8`. Supabase URL/anon/service-role env resolution is repeated across all handlers. The milestone audit already records this as known info debt (`IN-01` listener cleanup, `IN-02` helper extraction in `.planning/milestones/v1.0-MILESTONE-AUDIT.md`).
- Files: `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`, `api/config.js`
- Impact: Fixes only land in one handler and drift across endpoints; body parsing bugs and env validation inconsistencies persist.
- Fix approach: Extract shared helpers under `api/_lib/` (body parser with stream destroy/listener cleanup and explicit `Content-Length`/byte cap, bearer token extractor, Supabase env resolver) and update all handlers to import them.

**Duplicated invoice total computation and dual persistence paths:**
- Issue: Invoice totals are recomputed independently in `assets/js/invoices.js` (`renderPreview` `:369-371`, `saveCurrentInvoiceToHistory` `:961-964`) and in `assets/js/db.js:1707-1739` (`buildInvoiceRow`: `subtotal - discount - advance`). Each invoice is written both to `studio_kv` JSON and the normalized `public.invoices` row via RPCs (`supabase-schema.sql:685-746`); fallback paths write the two stores separately (`assets/js/db.js:1807-1823,2016-2034`). Similarly, project expenses are stored duplicatively as `projects.expenses` numeric and `projects.expense_items` JSONB (`supabase-schema.sql:49-51`; `assets/js/db.js:855-857`) while `getProjectExpensesTotal()` prefers `expenseItems` when non-empty (`assets/js/tracker-state.js:313-318`).
- Files: `assets/js/db.js`, `assets/js/invoices.js`, `assets/js/tracker-state.js`, `supabase-schema.sql`
- Impact: Any future change to discount/advance/expense rules can make DB rows, KV JSON, UI summaries, and exports disagree. Non-transactional fallback writes can leave `studio_kv` updated while `invoices` is stale.
- Fix approach: Centralize invoice total and project expense calculations in one shared helper (or compute server-side in the RPC); keep `expenses` derived from `expenseItems` at one mapping boundary; require transactional RPC paths and remove or harden non-atomic fallbacks.

**Unused code and dead UI controls:**
- Issue: `initials()` in `assets/js/invoices.js:247-253` is never called. `invoices.html:356` contains a hidden duplicate `#btnExportBackup2` control while the active button is `#btnExportBackup` (`invoices.html:355`). Diagnostic/legacy helpers (`runPersistenceDiagnostic`, `memoryStore` fallback) remain in `assets/js/invoices.js:11,1524-1549`. The milestone audit notes these under `IN-02` for phase 02.
- Files: `assets/js/invoices.js`, `invoices.html`
- Impact: Confusing wiring surface and false handler/code coverage; dead hidden controls invite future accidental duplicate bindings.
- Fix approach: Delete unused helpers/hidden controls, or wire the second control intentionally with a single shared event path; verify with a JS static scan that every `getElementById` target exists and every helper is referenced.

**No package manifest, linting, formatting, or repeatable verification scripts:**
- Issue: There is no `package.json`, ESLint/Prettier/Biome config, TypeScript config, or test config in the repository. Verification in the milestone was done with ad hoc Node VM harnesses and static scans that are not committed (documented in `.planning/RETROSPECTIVE.md`, `.planning/milestones/v1.0-MILESTONE-AUDIT.md`).
- Files: repository root (no `package.json`, no lint/test configs)
- Impact: No blocking quality gate for syntax, unused symbols, escaping checks, or sync regressions; every change relies on manual inspection.
- Fix approach: Add a minimal `package.json` with scripts for `node --check` over all JS, lint/format, and tests; run them in CI.

**Swallowed errors and ad hoc logging:**
- Issue: 59 empty `catch` blocks exist across `assets/js/` and HTML entry points (e.g., `assets/js/db.js:56-67,1769-1777`, `assets/js/invoices.js:1795`, `assets/js/tracker-app.js:871`), and warnings use `console.warn`/`console.error` inconsistently (35 `console.*` calls; no `console.log`). Failed `safeLSSet` quota/write errors return silently (`assets/js/db.js:60-63`).
- Files: `assets/js/db.js`, `assets/js/invoices.js`, `assets/js/tracker-app.js`, `assets/js/tracker-state.js`, `assets/js/auth.js`, `assets/js/audio.js`
- Impact: Storage failures, malformed persisted JSON, and partial cloud writes fail silently and surface later as missing data or confusing UI state.
- Fix approach: Replace silent catches around persistence paths with structured error reporting and user-visible degraded-mode notices; at minimum log key/context (never tokens or PII).

## Known Bugs

**Offline `studio_kv` edits are overwritten on reconnect by `StudioDB.storeGet()`:**
- Symptoms: Edits to `invoice:draft`, `settings`, `invoice:<id>`, `invoice-history`, or `reminders:prefs` saved while offline exist only in localStorage; after reconnect/reload, `storeGet()` reads the cloud row and unconditionally overwrites the local scoped cache (`assets/js/db.js:1771-1773`) before any flush exists.
- Files: `assets/js/db.js:1757-1886`, `assets/js/invoices.js:39-64,1569-1601`, `assets/js/tracker-state.js:854-891`
- Trigger: Disconnect network, edit draft/settings/invoice, reconnect, reload page (known QOL-04 warning in `.planning/milestones/v1.0-MILESTONE-AUDIT.md`).
- Workaround: None for KV keys. Projects/clients are protected by `LS_PROJECTS_DIRTY_KEY`/tombstones (`assets/js/db.js:19-24,1007-1063`), but KV keys have no dirty-flag or pending-write queue.
- Fix approach: Add per-key KV dirty/tombstone tracking (timestamps or version) with flush-before-pull in `storeGet`/init/remote handlers, mirroring the projects/clients reconciliation flow.

**Offline invoice deletion can resurrect records and stale history:**
- Symptoms: `deleteInvoiceById()` calls `storeSet('invoice-history', ...)` and `storeDelete('invoice:' + id)` sequentially (`assets/js/invoices.js:1103-1114`). When offline, `storeSet`/`storeDelete` update local storage but return `false` with no queue (`assets/js/db.js:1790-1793,1851-1854`). On reconnect, cloud `invoice-history` still contains the invoice and `storeGet` overwrites local history; `listAllKeys()` also merges cloud keys (`assets/js/db.js:1922-1950`), so the deleted invoice reappears.
- Files: `assets/js/invoices.js:957-999,1103-1114`, `assets/js/db.js:1757-1886,1922-1950`
- Trigger: Delete an invoice while offline and reload after reconnecting.
- Workaround: Export backup before offline deletion; manually delete again while online.
- Fix approach: Implement KV dirty/deletion queues similar to project/client tombstones; write history and record atomically through the `delete_invoice_kv` RPC when online.

**Client card `invoiceCount` only reads localStorage cache:**
- Symptoms: `getClientUsageCounts()` scans localStorage keys `<userPrefix>invoiceApp:invoice:*` (`assets/js/tracker-state.js:492-521`). On a fresh browser/device, or until Invoice Studio has loaded invoice records locally, every client card shows only project counts (0 invoices) even when `public.invoices` has rows (QOL-01).
- Files: `assets/js/tracker-state.js:492-521`, `assets/js/tracker-clients.js:55-67`, `assets/js/db.js:169-180` (no invoice list loader)
- Trigger: Open Tracker on a fresh browser/device and switch to Clients view.
- Workaround: Open Invoice Studio once on that device so invoice records populate localStorage; counts are still wrong for invoices not cached there.
- Fix approach: Add a cloud-backed invoice summary query (or load invoice history index into Tracker boot) and compute counts from the same source as the invoice database; keep localStorage as cache only.

**Cross-device `audio:prefs` changes are not live-synced:**
- Symptoms: `LuminosityAudio.syncFromCloud()` runs on Tracker boot (`assets/js/tracker-app.js:888-890`) and via same-device `storage` events (`assets/js/audio.js:539-553`), but there is no listener for `studio:remote-kv-change` for `audio:prefs`. A mute/unmute on device A does not update device B until reload/navigation (QOL-05).
- Files: `assets/js/audio.js:300-342,527-553`, `assets/js/tracker-app.js:888-890`
- Trigger: Toggle sound on one device while another device has Tracker open.
- Workaround: Reload the second device.
- Fix approach: Subscribe to `studio:remote-kv-change` when `detail.key === AUDIO_PREFS_KEY`, re-run `syncFromCloud()` with the existing epoch/dirty guard, and keep the local timestamp comparison.

**Invoice sequence fallback can generate duplicate IDs across devices:**
- Symptoms: `nextInvoiceSeq()` calls the atomic RPC, but on any non-missing RPC error it silently falls through to a local-only counter (`assets/js/db.js:1908-1919`) without writing to cloud; on a missing RPC it performs non-atomic `storeGet` + `storeSet` (`:1903-1907`). `generateInvoiceId()` then appends only two random digits with 5 local-history attempts (`assets/js/invoices.js:157-187`) and does not check cloud records.
- Files: `assets/js/db.js:1888-1920`, `assets/js/invoices.js:157-187`
- Trigger: Transient network/RPC failure, concurrent devices saving invoices in the same month, or schema without `next_invoice_seq`.
- Workaround: Ensure `supabase-schema.sql` is fully applied and verify network before generating IDs; manually check/rename collisions.
- Fix approach: Treat sequence allocation as fatal/retryable instead of falling back to local-only increments when cloud is enabled; use the server sequence as the sole source and verify candidate uniqueness against `public.invoices`.

**"Replace All" backup import does not clear sections absent from the backup:**
- Symptoms: `handleBackupFileChange()` replace branch only invokes `replaceAllProjects`, `replaceAllClients`, or `restoreInvoiceDatabase(..., true)` when that section exists in the uploaded JSON (`assets/js/tracker-io.js:412-434`); `importAllDataBackup()` in Invoice Studio similarly only replaces `normalizedProjects`/`normalizedClients` if present (`assets/js/invoices.js:899-939`). The confirm dialog says "replace everything", but a projects-only backup leaves existing clients and invoices intact.
- Files: `assets/js/tracker-io.js:412-449`, `assets/js/invoices.js:893-945`
- Trigger: Choose "Replace All" with a backup that contains only one data category.
- Workaround: Manually clear each section before importing if full replacement is intended.
- Fix approach: On replace, explicitly clear/replace every data category (including empty lists) or reword the UI to "Replace included sections" and list what will be cleared.

**UTC vs local "today" mismatch in payment default date:**
- Symptoms: `openPaymentRecorder()` sets the default payment date from `new Date().toISOString().slice(0, 10)` (UTC date) at `assets/js/tracker-modals.js:340`, while invoice defaults use local date fields in `todayISO()` (`assets/js/invoices.js:143-148`) and reminders use local `getLocalTodayISO()` (`assets/js/tracker-state.js:721-727`). In timezones ahead of UTC (e.g., IST +05:30), payments opened between local midnight and 05:30 default to the previous day.
- Files: `assets/js/tracker-modals.js:340`, `assets/js/invoices.js:143-148`, `assets/js/tracker-state.js:721-727`
- Trigger: Open payment recorder shortly after local midnight in a positive-offset timezone.
- Workaround: Manually correct the date field before saving payment.
- Fix approach: Export and reuse a single local-date helper for all default dates (payments, invoices, reminders).

**Invoice history truncation deletes old records before persisting the new index:**
- Symptoms: When history exceeds `MAX_HISTORY = 500`, `saveCurrentInvoiceToHistory()` deletes removed `invoice:<id>` records sequentially and only then writes the new `invoice-history` and current invoice (`assets/js/invoices.js:977-988`). If a later write fails (quota/network), removed records are gone while history may still reference them.
- Files: `assets/js/invoices.js:957-999`
- Trigger: Saving the 501st invoice, especially with a storage/network failure during the save.
- Workaround: Export a backup regularly; retry the save.
- Fix approach: Write the new index/current invoice first, then prune old records; perform pruning via a batched/server RPC when online.

## Security Considerations

**Tracked backup files expose real client and financial PII in Git:**
- Risk: Five `backups/studio-backup-*.json` files (~228 KB total) are tracked in Git (`backups/studio-backup-2026-08-29.json`, `backups/studio-backup-2026-09-23 (1).json`, `backups/studio-backup-2026-09-23.json`, `backups/studio-backup-2026-09-28.json`, `backups/studio-backup-2026-12-01.json`). They contain real client names, project titles, contact emails/phones (aggregate scan found up to 6 emails and 72 phone-number-like strings in a single file), payment records, and amounts. `.gitignore` does not ignore `backups/`; `.vercelignore` only excludes it from deployment, not from the repository or its history. No `.env` files exist in the workspace, but this PII is in version control.
- Files: `backups/`, `.gitignore`, `.vercelignore`, `README.md:228,245-247`
- Current mitigation: `.vercelignore` prevents public static serving on Vercel; no other mitigation exists for repo clones/history.
- Recommendations: Purge `backups/` from git history (e.g., `git filter-repo`), delete/replace with synthetic sanitized fixtures, add `backups/` and `builds/` to `.gitignore`, notify affected parties if the repo has been shared, and add a secret/PII pre-commit or CI scan.

**Disabled-account enforcement is fail-open in login and session handlers:**
- Risk: `api/auth/login.js:119-147` only checks `studio_profiles.is_active` when `SUPABASE_SERVICE_ROLE_KEY` is set, the profile fetch succeeds, and a profile row exists; fetch/HTTP errors are swallowed (`:144-146`) and login proceeds. `api/auth/session.js:48-89` `checkProfileActive()` defaults `isActive = true`, ignores non-OK responses and exceptions, and treats a missing profile row as active. If the service key is missing/misconfigured or the PostgREST profile query errors, a disabled user (or user with no profile) can obtain or refresh a session.
- Files: `api/auth/login.js:119-147`, `api/auth/session.js:48-89,137-145,182-190`
- Current mitigation: Admin disable also sets Supabase Auth `ban_duration` via `api/admin/users.js:321-323`, so Supabase may reject new token grants; however both the login and refresh paths still depend on the fail-open profile enrichment for the application-level check.
- Recommendations: Make the `is_active`/profile check fail closed when cloud auth is enabled: require `SUPABASE_SERVICE_ROLE_KEY`, deny on fetch/non-OK/missing profile, and return a 503/403 rather than issuing/refreshing tokens when status cannot be verified.

**No rate limiting, lockout, audit log, or rotation for login/admin endpoints:**
- Risk: `/api/auth/login`, `/api/auth/session`, and `/api/admin/users` have no throttling, failed-attempt lockout, CAPTCHA, or origin/IP restrictions. All admin operations are gated by one shared static `ADMIN_SECRET_KEY` compared via `x-admin-secret` (`api/admin/users.js:457-476,25-30`); there is no per-admin identity, audit trail, or rotation workflow. `admin.html` stores the secret in `sessionStorage` (`SESSION_ADMIN_SECRET_KEY = 'luminosity:admin_secret'` at `admin.html:662,722-730,1000`) and sends it on every request (`admin.html:794`). `api/config.js` and auth endpoints also lack rate limiting. The timing-safe SHA-256 comparison at `api/admin/users.js:21-30` is good but does not address secret compromise or guessing volume.
- Files: `api/auth/login.js`, `api/auth/session.js`, `api/admin/users.js:457-499`, `admin.html:662,722-730,794,1000`, `api/config.js`
- Current mitigation: `Cache-Control: no-store` on API responses; timing-safe secret comparison; admin endpoint requires service-role env vars (`api/admin/users.js:465-469`).
- Recommendations: Add per-IP/user rate limiting and progressive backoff (Vercel WAF or edge middleware), log authentication/admin mutations, rotate `ADMIN_SECRET_KEY` and prefer short-lived admin sessions or per-admin accounts instead of a shared static secret, and avoid persisting the secret in `sessionStorage` longer than necessary.

**Weak CSP (`'unsafe-inline'`) plus JWT storage in `sessionStorage`:**
- Risk: `vercel.json:66-68` sets `script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com` and `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`. Inline scripts exist in all entry points (`index.html:9,581-815`, `tracker.html:9-11`, `invoices.html:10-12,18-26`, `admin.html:658+`) and `'unsafe-inline'` prevents CSP from blocking injected inline scripts. Access/refresh tokens are kept in `sessionStorage` (`assets/js/auth.js:11,229-240`; `admin.html:722`), so any XSS or compromised third-party CDN script can read tokens and call Supabase/API endpoints. The `'unsafe-inline'` requirement also weakens protection from same-origin HTML injection. Mitigations present: SRI on jsDelivr Supabase and cdnjs html2pdf fallback (`tracker.html:16`, `invoices.html:22,27`), broad `escapeHtml`/`escapeHTML` usage, `isSafeLogoDataUrl` (`assets/js/invoices.js:215-218`), `csvSafeCell` (`assets/js/tracker-io.js:205-216`), and zero inline `on*=` handlers.
- Files: `vercel.json:45-84`, `index.html`, `tracker.html`, `invoices.html`, `admin.html:658+`, `assets/js/auth.js`, `assets/js/invoices.js:208-220`, `assets/js/tracker-io.js:205-216`
- Current mitigation: Escaping helpers and SRI; HSTS/X-Frame-Options/nosniff/Referrer-Policy headers at `vercel.json:49-64`.
- Recommendations: Move inline scripts/styles into external files (or use hashes/nonces if Vercel header generation supports it), remove `'unsafe-inline'`, eliminate the external html2pdf CDN fallback because a local vendor copy exists, and avoid storing long-lived tokens in web-readable storage.

**Unrelated external rewrite under `/special` serves third-party content on the studio origin:**
- Risk: `vercel.json:10-16,36-42` redirects `/special` to `/special/` and rewrites `/special/` and `/special/:path*` to `https://MuttonLegPis.github.io/Birthday-assignment/` (with caching disabled at `:71-83`). This appears unrelated to the studio suite and exposes content from an external personal GitHub Pages repo under the Luminosity domain path.
- Files: `vercel.json:10-16,36-42,71-83`
- Current mitigation: CSP still applies to the document response headers depending on rewrite behavior; cache overrides disable edge caching.
- Recommendations: Confirm whether this route is intentionally owned; remove it if obsolete. If needed, isolate it on a separate domain or with its own restrictive headers rather than rewriting arbitrary paths under the app origin.

**Backup import accepts loosely validated arbitrary JSON objects:**
- Risk: `handleBackupFileChange()` and `normalizeImportedProjects`/`normalizeImportedClients` (`assets/js/tracker-io.js:296-456`) and `importAllDataBackup()` (`assets/js/invoices.js:835-946`) accept parsed JSON objects and shallow-copy arbitrary fields via `Object.assign({}, p)`. There is no schema/type whitelist for `status`, `payment`, `expenseItems`, `paymentRecords`, long strings, or nested keys; a crafted backup can introduce malformed values, prototype-polluting `__proto__` keys through `Object.assign`, and unexpected data size into localStorage/Supabase. Import has no file-size cap.
- Files: `assets/js/tracker-io.js:296-456`, `assets/js/invoices.js:835-946`
- Current mitigation: Only top-level structure/array checks (`Array.isArray`, object checks, duplicate ID regeneration) and `JSON.parse` error handling.
- Recommendations: Enforce a maximum file size, validate and normalize every persisted field against an explicit schema (types, enums, numeric bounds, string length), copy only whitelisted keys with `Object.create(null)`/explicit picking, and test with malformed/hostile fixtures.

**Partial admin updates can leave auth and profile state inconsistent:**
- Risk: `handlePatch()` updates Supabase Auth first (password, `ban_duration`, metadata) and then the `studio_profiles` row (`api/admin/users.js:316-405`). Rollback covers `ban_duration`/`user_metadata` only (`:317-324,388-397`); if a combined `password` + profile change fails, the password change is not rolled back. `handlePost()` rollback on profile insert failure is best-effort and swallows rollback errors (`:218-227`).
- Files: `api/admin/users.js:203-233,316-405`
- Current mitigation: Pre-validates profile existence before profile-only changes (`:312-314`); returns errors to the admin UI.
- Recommendations: Reorder or compensate transactions explicitly (e.g., update profile first where possible, then auth; verify/rollback password via a stored hash path is not possible, so avoid combining password changes with profile updates in one request or clearly report partial failure and require retry), and log rollback failures.

**RLS/schema protections depend on manual SQL deployment and are not verified by the client:**
- Risk: Multi-tenant isolation relies entirely on `supabase-schema.sql` being applied (revokes `anon`/`public`, RLS policies `auth.uid() = user_id`, transactional RPC grants at `supabase-schema.sql:271-348,771-787`). `verifyCloudSchema()` only checks that `clients`, `projects`, `studio_kv`, and `invoices` tables exist (`assets/js/db.js:331-351`); it does not verify RLS is enabled, policies exist, or RPC signatures match. Legacy migration backfills all rows with `user_id IS NULL` to the earliest Supabase Auth user (`supabase-schema.sql:125-152`), which is risky on an already-shared database. Local caches (`luminosity:u:<uid>:*`) hold PII in plaintext localStorage and remain on a shared machine until that user logs out; `clearUserCache()` only runs on logout for the active user (`assets/js/auth.js:197-223,445-469`).
- Files: `supabase-schema.sql`, `assets/js/db.js:331-351`, `api/config.js`, `assets/js/auth.js:197-223,445-469`
- Current mitigation: The schema revokes `anon`/`public` privileges and uses invoker-rights RPCs (no `SECURITY DEFINER`) with `auth.uid()` checks and `search_path = public`; `clearSession`/logout clears active-user caches; no hardcoded Supabase credentials remain in current source (only `/api/config` serves the anon key, which is public by design).
- Recommendations: Document schema/RLS as a hard deployment prerequisite, add a schema/RPC capability check or migration version check, verify RLS policies explicitly during deployment, avoid auto-backfilling unowned rows to an arbitrary first user in shared environments, and consider cache expiry/clear-on-tab-close for shared devices.

## Performance Bottlenecks

**N+1 cloud queries during backup export and per-key storage access:**
- Problem: `getInvoiceDatabaseBackup()` (`assets/js/tracker-io.js:57-89`) fetches `listAllKeys()` then awaits `StudioDB.storeGet(relKey)` for every key; each `storeGet()` calls `ensureReady()` and a `.maybeSingle()` query (`assets/js/db.js:1757-1781`). `exportAllDataBackup()` in `assets/js/invoices.js:776-812` repeats the same loop. A studio with 500 invoices performs 500+ sequential/overlapping network reads per export, plus one for each key during `listAllKeys()` (`assets/js/db.js:1938-1947`).
- Files: `assets/js/tracker-io.js:57-89`, `assets/js/invoices.js:776-812`, `assets/js/db.js:1757-1781,1922-1950`
- Cause: Key-value abstraction exposes only single-key `storeGet`; export loops per key.
- Improvement path: Add a bulk `listAllKV()`/`select('key,value')` method to `StudioDB` and use it for backups and invoice listing; avoid per-key `ensureReady()`.

**`ensureReady()` and token checks run on every KV operation:**
- Problem: `storeGet`, `storeSet`, `storeDelete`, `nextInvoiceSeq`, and `listAllKeys` all call `await ensureReady()` (`assets/js/db.js:1758,1785,1850,1890,1923`). `ensureReady()` can await `activeSyncPromise`, check session expiry, call `verifyServerSession()` (network refresh), and reinitialize the client (`:419-458,490-503`). In loops (draft save, history save, backup export), this adds repeated awaits and potential network round trips.
- Files: `assets/js/db.js:419-458,1757-1920`
- Cause: Synchronous-looking storage API built on async auth/connection state machine without a fast-path cache.
- Improvement path: Cache a validated connection/auth fast path (bounded staleness) and batch KV operations; avoid triggering server verification inside storage getters/setters.

**Client card render scans all localStorage keys per client:**
- Problem: `getClientUsageCounts(clientId)` (`assets/js/tracker-state.js:492-521`) iterates `localStorage.length` and `JSON.parse` each `invoiceApp:invoice:*` entry; called once per client card in `renderClientCard()` (`assets/js/tracker-clients.js:64`). Rendering N clients over K local invoice keys is O(N × K) plus JSON parsing on every render/search keystroke.
- Files: `assets/js/tracker-state.js:492-521`, `assets/js/tracker-clients.js:55-67,125`
- Cause: No in-memory invoice-count cache or cloud index; usage count derived during rendering.
- Improvement path: Build a per-client usage map once per render/boot (or from a single queried invoice summary), then read O(1) per card; debounce search re-renders if needed.

**Full-array saves and full DOM re-renders scale linearly with project/client count:**
- Problem: `saveProjects`/`saveClients` upsert the entire array (`assets/js/db.js:941-980,1378-1417`), `buildProjectSeqMap()` rebuilds a signature string of all project IDs/createdAt on every render (`assets/js/tracker-state.js:365-380`), and `renderAll()` replaces `innerHTML` for tables and grids (`assets/js/tracker-render.js:220-257`, `assets/js/tracker-clients.js:125`). `getFilteredProjects()` also sorts on render.
- Files: `assets/js/db.js`, `assets/js/tracker-state.js:365-380`, `assets/js/tracker-render.js`, `assets/js/tracker-app.js`
- Cause: Whole-collection persistence/rendering model; no pagination or keyed incremental updates.
- Improvement path: Use `saveProject`/`deleteProject` per record for routine edits (already present), batch only for import/replace; memoize sequence maps keyed by a cheap version counter; render only visible/active view with keyed updates.

**Realtime `studio_kv` events trigger extra settings reads and DB re-renders:**
- Problem: `assets/js/invoices.js:1696-1710` listens to `studio:remote-kv-change` for any key, then fetches `settings` and re-renders the database view if active. Every remote invoice/draft write causes a settings query and possible table rebuild. Similarly, every own write relies on value comparison to suppress echo (`assets/js/db.js:752-766`); echo tracking caps at 250 entries (`MAX_TRACKED_ECHOES`, `:28,81-97`), so bulk operations evict earlier entries and can cause own writes to be processed as remote updates/reloads.
- Files: `assets/js/invoices.js:1696-1710`, `assets/js/db.js:28,81-97,728-772`, `assets/js/tracker-app.js:380-459`
- Cause: Broad event handlers without key filtering; fixed-size echo maps.
- Improvement path: Filter events by `detail.key` (`settings`, `invoice-history`, `invoice:*`), only refresh relevant UI; replace fixed-cap value echo tracking with operation IDs or larger time-based tracking for bulk writes.

**Main-thread PDF and animation work:**
- Problem: PDF export runs `html2pdf`/`html2canvas` at `scale: 2` on the UI thread (`assets/js/invoices.js:1303-1324`), freezes the page during capture, has no timeout/abort, and can be especially slow on mobile or invoice sheets with many rows. The login page runs a continuous `requestAnimationFrame` particle loop with 65 particles (`index.html:585-637`). `MAX_HISTORY` pruning also issues sequential delete requests (`assets/js/invoices.js:977-984`).
- Files: `assets/js/invoices.js`, `index.html`
- Cause: Client-only PDF pipeline and continuous canvas animation; no batching for history pruning.
- Improvement path: Add an export timeout/status and consider server-side/worker PDF generation or lower `scale` on mobile; pause the particle animation when the tab is hidden (`visibilitychange`/`document.hidden`); batch history pruning.

**Login/admin responses do not guard upstream fetch latency:**
- Problem: All serverless handlers call `fetch()` to Supabase without `AbortController`/timeout (`api/auth/login.js:78-88,121-130`, `api/auth/session.js:55-64,117-124,163-169`, `api/admin/users.js` many fetches, `api/auth/logout.js:24-30`). Slow upstream responses can hold Vercel function invocations until platform timeout.
- Files: `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`
- Cause: No request timeouts.
- Improvement path: Wrap upstream fetches with `AbortSignal.timeout(...)` and return 502/503 promptly on timeouts.

## Fragile Areas

**`StudioDB` initialization/serialization state machine:**
- Files: `assets/js/db.js:44-54,353-458,461-608,1144-1221`
- Why fragile: Module-level mutable state (`initPromise`, `initInFlight`, `activeSyncPromise`, `lastSyncedAccessToken`) and `ensureReady()` error-reset paths interact with `runTrackedSync()` serialization, token refresh, `syncSession()` user-switch re-init, and per-operation `ensureReady()` calls. A hung promise from any network call (`fetch('/api/config')`, Supabase RPC, `verifyServerSession`) can queue or block later writes; error paths reset `initPromise` in specific branches only. The milestone audit records prior fixes here (`FIX-06`, `FIX-10`), so regressions are plausible whenever sync code is edited.
- Safe modification: Preserve `runTrackedSync` ordering and the `initPromise = null` reset semantics on every failure branch; add timeouts around network calls; test `ensureReady` transitions under error/offline/token-refresh conditions before changing this file.
- Test coverage: None committed.

**Realtime echo suppression and direct localStorage writes:**
- Files: `assets/js/db.js:49-54,81-97,610-772`
- Why fragile: Own-event filtering relies on per-tab client ID, value comparisons for KV upserts, and fixed-size maps capped at 250 (`MAX_TRACKED_ECHOES`). Deletes use separate tracking; bulk imports can evict entries; remote KV handlers write directly to localStorage (`:760-762`) bypassing dirty flags and can race with `storeGet` or user switching. Same-value concurrent updates cannot be distinguished by value equality.
- Safe modification: Keep `user_id` filtering and echo maps consistent when adding new storage tables; avoid direct localStorage writes for keys that have pending local edits; consider a monotonic mutation ID or timestamp per row for comparison.
- Test coverage: None committed.

**Invoice Studio hidden UI state during export/drafting:**
- Files: `assets/js/invoices.js:313-314,1250-1375,1489-1494,1570-1619,1839-1845`
- Why fragile: Global flags `suppressDraftAutosave`, `isExportingPdf`, `draftSaveTimer`, `isHydrated`, and mutable `invoice` coordinate export of historical invoices, draft autosave, and navigation. Export temporarily swaps `invoice`, suppresses autosave, waits 80 ms, hides strips, then restores in `finally`; if `html2pdf().save()` hangs, flags remain locked and autosave stays disabled. Navigation calls `flushPendingDraftSave()` (`:1605-1619`) which can run concurrently with an export or a debounced render timer. Recent fixes (`WR-02`, `CR-01`) touched this area.
- Safe modification: Keep all state swaps inside `try/finally` with timeouts; guard against overlapping save/export/navigation using a single operation token; ensure `suppressDraftAutosave` is scoped to the export promise only; add regression tests around export/load/save while draft timer is pending.
- Test coverage: None committed.

**Import/restore format compatibility and replace semantics:**
- Files: `assets/js/tracker-io.js:103-136,138-203,296-456`, `assets/js/invoices.js:835-946`, `assets/js/db.js:1952-2046`
- Why fragile: Export writes both v7 keys (`projects`, `shoots`, `clients`, `invoicesData`, `data`, `version: 7`) (`tracker-io.js:172-181`); import accepts v7 or bare KV maps, regenerates duplicate IDs only in some modes, and merges/replaces silently per section. Replace clears only included sections (bug above), and `replaceInvoiceKV` fallback path deletes all cloud rows then inserts non-transactionally (`db.js:2019-2034`). Any format change must keep old backups readable.
- Safe modification: Centralize backup schema validation/versioning, replace all sections consistently, log/reject unknown records, and test migration from older backup shapes (including missing `clients`/`invoicesData`).
- Test coverage: None committed.

**Denormalized schema fields and manual SQL migration:**
- Files: `supabase-schema.sql:1-160,271-348,389-787`, `assets/js/db.js:827-867,1707-1739`, `assets/js/tracker-state.js:313-318,593-599`
- Why fragile: `projects.expenses` is written directly (`db.js:856`) while UI calculations prefer `expenseItems` sum (`tracker-state.js:313-318`); imported/legacy rows may have only one populated, and `loadProjects` normalizes only when `expenseItems` is not an array. The SQL script performs in-place PK migrations, NOT NULL enforcement, and legacy backfill inside `DO $$` blocks (`:112-268`); re-running against a partially migrated/RLS-enabled database requires care. Client fallbacks tolerate missing RPCs (`isMissingRpcError` branches in `db.js`), meaning an older schema silently activates non-atomic code paths.
- Safe modification: Change schema and client mappers together; always set `expenses` from the canonical item sum in one place; take a database backup before re-running `supabase-schema.sql`; test RPC availability as part of schema setup.
- Test coverage: None committed; live Supabase verification was deferred per `.planning/milestones/v1.0-MILESTONE-AUDIT.md`.

**Admin multi-step auth/profile mutations:**
- Files: `api/admin/users.js:203-233,277-405`
- Why fragile: User creation and updates span multiple Supabase Auth and PostgREST calls with best-effort rollbacks. Network failures between steps can leave an auth user without a profile or a changed password/ban state without the corresponding profile update. `readJsonBody` size overflow calls `resolve(null)` while listeners continue accumulating request data (`:32-68`; same pattern in `api/auth/*.js`), and `Content-Length` is not checked before buffering.
- Safe modification: Extract shared request helper with `req.destroy()`/listener cleanup on overflow; keep validation before any writes; make rollback explicit and log failures; avoid combining password and profile changes in a single PATCH where compensation is impossible.
- Test coverage: None committed.

**Silent in-memory storage fallback:**
- Files: `assets/js/invoices.js:11-13,21,39-107`
- Why fragile: When localStorage is unavailable, `memoryStore` holds all invoice data only in memory; the UI does show a persistence diagnostic warning in some paths (`runPersistenceDiagnostic` at `:1524-1549`), but any reload loses data and the fallback accepts writes as successful locally (`storeSet` returns true for memoryStore). `StudioDB` may also be absent/failed, causing mixed cloud/local behavior.
- Safe modification: Treat memory-only mode as explicit read-only/degraded with prominent persistent warning; block silent saves or warn on unload; do not rely on `memoryStore` for backups.
- Test coverage: None committed.

**Tracker boot/focus/live-sync refresh can replace open-form state:**
- Files: `assets/js/tracker-app.js:380-459,850-917`, `assets/js/tracker-modals.js`
- Why fragile: Boot renders optimistic cache then fetches and replaces `state.projects`/`state.clients` arrays (`tracker-app.js:850-893`). A throttled `focus` listener (15 s cooldown) reloads projects/clients/reminders (`:903-917`), and remote change handlers mutate/replace the same arrays (`:380-447`). If the user is editing a project/client modal during a refresh, the modal's working copy may become stale relative to the refreshed list, or quick sequential saves/loads can interleave despite `runTrackedSync` serializing DB operations (state-array updates happen outside DB serialization).
- Safe modification: Reconcile active modal ids against refreshed arrays (or pause background refresh while a modal is dirty), use operation versions during boot/focus sync, and test concurrent edit + focus/remote event scenarios.
- Test coverage: None committed.

## Scaling Limits

**No pagination on project/client/invoice/KV cloud reads:**
- Current capacity: Queries fetch all rows with `.select('*')`/`.select('key')` (`assets/js/db.js:1042-1046` projects, `:1479-1483` clients, `:1938-1947` KV keys, `api/admin/users.js:117-123` profiles, `supabase-schema.sql` client fallback listing). PostgREST typically caps responses at its configured max rows (default 1000) with no range headers requested.
- Limit: Beyond the PostgREST max-rows limit, data is silently truncated in memory/cache; `refreshCloudStats()` counts full tables (`db.js:780-812`) while lists are capped, producing count/UI mismatches.
- Scaling path: Add `.range()` pagination loops to `loadProjects`, `loadClients`, `listAllKV`/`listAllKeys`, and admin listing; or implement server-side filtered queries for views; surface truncation errors.

**Browser `localStorage` quota (~5 MB per origin):**
- Current capacity: Entire projects/clients arrays, KV entries (settings, up to ~500 invoices and history, draft, logo data URL compressed to ≤400 px, reminders, audio prefs), and per-user cache copies are stored under `luminosity:u:<uid>:*`. `safeLSSet` silently swallows quota errors (`assets/js/db.js:60-63`).
- Limit: Large numbers of invoices/projects or a large settings/logo can exceed quota; writes then fail silently while UI assumes success, and cloud fallback paths may overwrite or drop local data on reload.
- Scaling path: Detect quota errors and surface them; keep only bounded caches locally (metadata/index instead of full invoice JSON), offload logo to compressed storage/IndexedDB, and use IndexedDB for larger local caches if needed.

**Client usage counts O(clients × localStorage keys):**
- Current capacity: Each `renderClientCard()` scans every `localStorage` key and JSON-parses invoice records (`assets/js/tracker-state.js:492-521`; called from `assets/js/tracker-clients.js:64`).
- Limit: N clients × K local invoice keys per render/search keystroke becomes noticeable at hundreds of clients/invoices; combined with full DOM rebuild (`innerHTML` for all cards) it degrades UI responsiveness.
- Scaling path: Precompute counts once per render/boot from the cloud index or maintain a cached map invalidated by invoice history changes; use keyed/diff rendering or virtualization for large lists.

**Fixed-size echo tracking and full-dataset writes:**
- Current capacity: Echo maps/sets cap at `MAX_TRACKED_ECHOES = 250` (`assets/js/db.js:28,81-97`), and `saveProjects`/`saveClients`/`replaceAll*` send whole arrays/rows (projects upsert in one request, clients likewise). `invoices.js` caps history at 500 with sequential deletes (`:977-984`).
- Limit: Bulk imports or rapid edits beyond 250 tracked writes lose echo suppression, causing self-triggered reloads/renders; large full-dataset upserts can hit serverless request/body or PostgREST limits; history pruning makes up to many individual queries.
- Scaling path: Replace fixed echo cap with time/UUID-based suppression or per-request transaction markers; chunk bulk imports; prune history in one batched RPC.

**Serverless request body buffering without early abort:**
- Current capacity: `readJsonBody()` caps at 65536 characters by calling `resolve(null)` but continues reading/concatenating until `end` (`api/auth/login.js:21-40`, `api/auth/session.js:18-37`, `api/admin/users.js:48-67`).
- Limit: Large or malicious request bodies still consume memory/bandwidth until the function ends; slow clients can hold invocations.
- Scaling path: Check `Content-Length`, destroy the stream immediately on overflow, and apply Vercel body-size limits/rate limits.

## Dependencies at Risk

**Supabase JS SDK loaded from CDN only:**
- Risk: `tracker.html:16` and `invoices.html:27` load `@supabase/supabase-js@2.120.1` UMD from `cdn.jsdelivr.net` with pinned SRI; there is no local vendor copy. If jsDelivr is blocked/outage or CSP changes, `window.supabase` is undefined and `assets/js/db.js:556-560` degrades to offline/local-only mode with no cloud sync.
- Impact: Cloud auth, RLS-enforced data access, realtime sync, clients, and invoices revert to local-only behavior.
- Files: `tracker.html:16`, `invoices.html:27`, `assets/js/db.js:548-560`, `vercel.json:66-68`
- Migration/Lockdown plan: Vendor a pinned local copy (like `html2pdf`) or self-host, update SRI/version manifest, and add a CI check for upstream integrity/version.

**`html2pdf` vendor bundle is unpinned/undocumented and duplicated:**
- Risk: `assets/js/vendor/html2pdf.bundle.min.js` (~892 KB) has no recorded version (`0.x` bundle by its header) and is duplicated inside `builds/v1.0/` and `builds/v1.1/`. `invoices.html:18-26` also injects a `cdnjs` `html2pdf.js/0.10.1` fallback if the local bundle fails to load. html2canvas/jsPDF compatibility with newer browsers is untested; no fallback exception surfaced until export time when `window.print()` triggers (`assets/js/invoices.js:1328-1340`).
- Impact: PDF export failures/regressions or blocked CDN fallback break the main deliverable; repo carries duplicate licensed code.
- Files: `assets/js/vendor/html2pdf.bundle.min.js`, `invoices.html:17-26`, `assets/js/invoices.js:1302-1340`, `builds/v1.0/html2pdf.bundle.min.js`, `builds/v1.1/html2pdf.bundle.min.js`
- Migration/Lockdown plan: Pin/document the version and license, remove duplicate build copies, keep a single local fallback strategy, add an export smoke test, and evaluate maintenance status of html2pdf/html2canvas.

**External `/special` GitHub Pages rewrite:**
- Risk: `vercel.json:36-42` proxies an external `MuttonLegPis.github.io/Birthday-assignment/` app under `/special/*`. Availability, content changes, and ownership of that repo are outside project control.
- Impact: Broken routes, unexpected content, or removal of external repo can break `/special`; domain reputation/phishing risk if external repo content changes.
- Files: `vercel.json:10-16,36-42,71-83`
- Migration/Lockdown plan: Remove the rewrite if obsolete; otherwise move the content in-repo or to an explicitly owned subdomain with its own CSP/headers and availability monitoring.

**Schema-RPC compatibility fallback branches:**
- Risk: Client code contains multiple fallback paths for missing RPCs (`isMissingRpcError` in `assets/js/db.js:288-298`, and branches in `replaceAllProjects`, `replaceAllClients`, `replaceInvoiceKV`, `nextInvoiceSeq`, `storeSet`, `storeDelete`, `clearAll*`). These fallbacks are non-atomic and receive no automated tests; if production schema drifts (RPC missing/misgranted), sync silently degrades and can corrupt/duplicate data.
- Impact: Hidden partial failures, duplicated invoice IDs, stale KV/invoice tables.
- Files: `assets/js/db.js:288-298,1191-1208,1600-1655,1807-1823,1861-1875,1903-1907,2016-2035`, `supabase-schema.sql`
- Migration/Lockdown plan: Treat `supabase-schema.sql` as versioned migration; detect missing RPC after deployment and fail loudly; remove or test legacy fallbacks once all environments apply the schema.

**Google Fonts and CDN assets:**
- Risk: Four HTML entry points load Google Fonts CSS from `fonts.googleapis.com` (`tracker.html:12-14`, `invoices.html:13-16`, likely `index.html`/`admin.html`); CSP allows these origins. Blocked networks/privacy tooling fall back to system fonts; external requests leak visitor IPs.
- Impact: Cosmetic/typography degradation and external network dependency, plus privacy consideration.
- Files: `tracker.html`, `invoices.html`, `index.html`, `admin.html`, `vercel.json:66-68`
- Migration/Lockdown plan: Self-host font files with `font-display: swap` and `font-src 'self'` if privacy/offline resilience matters; otherwise document the dependency.

## Missing Critical Features

**Automated regression test suite and CI gate:**
- Problem: No unit, integration, or E2E tests exist in the repo; no `package.json` or CI workflow. High-risk sync/auth/import/export behavior is verified only by manual inspection and ephemeral Node VM scripts.
- Blocks: Safe refactoring of `assets/js/db.js`, auth API handlers, backup import, and invoice/PDF flows; confidence in future milestones.
- Fix approach: Add a minimal test setup (Node's built-in `node:test` for vanilla IIFE modules + mocked `fetch` for API handlers, Playwright for browser flows, Supabase local/CLI for RLS/RPC checks) and run it in CI.

**Offline write queue/conflict resolution for `studio_kv`:**
- Problem: Only `projects`/`clients` have dirty flags and pending delete tombstones. Settings, drafts, invoice records/history, reminder prefs, and audio prefs are written directly with no pending-write ledger, causing offline edits to be lost or overwritten (see Known Bugs QOL-04).
- Blocks: Reliable offline use of Invoice Studio and reminders; trusting cloud as source of truth without losing local edits.

**Cloud-backed client invoice counts / invoice index in Tracker:**
- Problem: Tracker client cards derive invoice counts from localStorage-scanned records (`tracker-state.js:492-521`), which requires Invoice Studio to have populated that browser’s cache (QOL-01).
- Blocks: Accurate client usage stats on fresh devices and bulk client management.

**Rate limiting, auth audit trail, and admin identity/rotation:**
- Problem: No server-side rate limiting/lockout, admin action audit log, or per-admin authentication; one shared static `ADMIN_SECRET_KEY` stored in `sessionStorage` gates all admin operations.
- Blocks: Detection/response to credential stuffing, brute force, and admin secret compromise.

**Strict CSP / inline-script removal:**
- Problem: `'unsafe-inline'` in `script-src`/`style-src` and inline scripts across all HTML pages undermine XSS containment while tokens live in `sessionStorage`; external CDN fallback for html2pdf remains despite local vendor bundle.
- Blocks: Meaningful defense-in-depth against XSS/token exfiltration.

**Schema/RLS deployment verification and data hygiene:**
- Problem: Client only verifies table existence, not RLS/RPC configuration; git history contains real PII backups and legacy build snapshots; no PII/secret scanning.
- Blocks: Safe deployment to shared environments and compliant data handling.

**Observability and error reporting:**
- Problem: Errors are logged only to `console` (or swallowed in empty catches); no client/server error reporting, sync conflict telemetry, or admin audit logging. Live environment UAT (.planning/milestones/v1.0-MILESTONE-AUDIT.md) was deferred until Supabase/Vercel env vars are configured.
- Blocks: Diagnosing production sync failures, data loss reports, or auth abuse.

## Test Coverage Gaps

**Overall:**
- What's not tested: Repository has zero test files (`*.test.*`/`*.spec.*` absent), no test framework/config, no `package.json`, no lint/type-check setup, and no committed harness. `find` confirms no `jest.config.*`, `vitest.config.*`, or `tsconfig.json`.
- Files: repository-wide
- Risk: Every change relies on manual inspection; high-risk financial/auth/sync logic has no automated regression protection.
- Priority: High

**Sync engine (`assets/js/db.js`):**
- What's not tested: `init`/`ensureReady`/`runTrackedSync`/`syncSession` state transitions and error recovery; `storeGet`/`storeSet`/`storeDelete` offline behavior and KV dirty handling; project/client dirty-flag and tombstone reconciliation; RPC fallback branches (`isMissingRpcError`); realtime echo suppression with >250 writes; `nextInvoiceSeq` failure and fallback; `replaceInvoiceKV` / `replaceAllProjects` transactional paths; `buildInvoiceRow` totals.
- Files: `assets/js/db.js`
- Risk: Data loss, duplicated invoice IDs, resurrection of deleted records, or stuck sync queues under offline/error/concurrent-device conditions.
- Priority: High

**Auth/session and admin API handlers:**
- What's not tested: `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js` behavior when service-role profile queries fail/return no rows/non-OK (currently fail-open), oversized body overflow handling, missing env vars, upstream timeouts/failures, partial admin update rollback, secret comparison validation, and audit/rate-limit absence.
- Files: `api/auth/login.js`, `api/auth/session.js`, `api/auth/logout.js`, `api/admin/users.js`, `api/config.js`, `assets/js/auth.js`
- Risk: Disabled users retaining/refreshing access, orphaned auth profiles, brute-force exposure, or handler crashes.
- Priority: High

**Backup import/export and invoice database:**
- What's not tested: `tracker-io.js` merge/replace semantics (including sections absent from backup), malformed/hostile JSON, duplicate IDs, large files, v7 format compatibility; `invoices.js` `importAllDataBackup` replace mode, `saveCurrentInvoiceToHistory` truncation ordering, offline delete resurrection, `generateInvoiceId` collision handling, `renderPreview`/form validation escaping.
- Files: `assets/js/tracker-io.js`, `assets/js/invoices.js`, `assets/js/tracker-state.js`
- Risk: Silent data corruption/loss, PII/value injection via crafted backups, and partial restores that appear successful.
- Priority: High

**Reminder and usage-count logic:**
- What's not tested: `classifyProjectReminders()` boundary/dismissal/lead-day behavior (`assets/js/tracker-state.js:744-840`), local vs UTC date handling, `getClientUsageCounts()` invoice count logic, `buildProjectSeqMap()` cache invalidation, reminder prefs persistence/offline behavior.
- Files: `assets/js/tracker-state.js`, `assets/js/tracker-reminders.js`, `assets/js/tracker-clients.js`
- Risk: Wrong reminder alerts near boundaries/timezones and incorrect client usage totals (known QOL-01).
- Priority: Medium

**Audio and UI/document flows:**
- What's not tested: `LuminosityAudio.syncFromCloud()` timestamp/epoch merge across tabs/devices, live `studio:remote-kv-change` handling (missing), audio toggle persistence; Invoice Studio PDF export state restoration (`suppressDraftAutosave`, `isExportingPdf`, `--sheet-scale`) and navigate-away draft flush; mobile layout/responsive views. Live Web Audio output and PDF print verification were deferred in the milestone audit.
- Files: `assets/js/audio.js`, `assets/js/invoices.js`, `assets/js/tracker-app.js`, `invoices.html`, `tracker.html`, `admin.html`, `index.html`
- Risk: Stale/blocked export state, unsaved drafts, audio prefs divergence across devices, mobile regressions.
- Priority: Medium

**Database schema, RLS, and RPC authorization:**
- What's not tested: `supabase-schema.sql` idempotency on partially migrated databases, legacy backfill assignment, RLS policy enforcement for two users, grants/revokes for `anon`/`authenticated`/`service_role`, RPC `auth.uid()` checks and composite `(user_id, id)` conflict handling; `verifyCloudSchema()` only checks table existence.
- Files: `supabase-schema.sql`, `assets/js/db.js:331-351`
- Risk: Cross-tenant data exposure or write failures if SQL script is misapplied; no automated proof of isolation.
- Priority: High (live Supabase verification listed as deferred in `.planning/milestones/v1.0-MILESTONE-AUDIT.md`)

**Static/HTML security checks:**
- What's not tested: Escaping coverage across all dynamic `innerHTML` templates (60 occurrences in tracker/invoice modules), CSP/SRI header verification, no-inline-event-handler rule, CSV formula neutralization, logo data URL guard, and that no hardcoded credentials/passcodes are shipped in current source. Ad hoc scans during the milestone found zero inline `on*=` attributes, but no CI check enforces it.
- Files: `assets/js/tracker-*.js`, `assets/js/invoices.js`, `*.html`, `vercel.json`, `api/*.js`
- Risk: XSS regression, CSP drift, or secret reintroduction.
- Priority: Medium

---

*Concerns audit: 2026-12-23*
