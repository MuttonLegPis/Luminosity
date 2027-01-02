---
last_mapped_commit: 825860afca705034dadd28e1e5fe6bafd2ed73c9
last_mapped_at: 2027-01-02
---
# Codebase Concerns

**Analysis Date:** 2027-01-02

Issue source: Cross-checked directly against live v0.1.3 repository files (`825860a`), `vercel.json`, `database/schema.sql`, `api/`, `luminosity/`, and `tests/`.

## Tech Debt

**Monolithic client modules and admin console (RESOLVED in v0.1.3):**
- Status: Resolved across Phases 11–14. All previously monolithic scripts have been decomposed into cohesive namespace modules:
  - `luminosity/scripts/core/db.js` (422 lines, down from 1,831) + `luminosity/scripts/core/db/{state,projects,clients,kv}.js` (467 / 468 / 424 / 342 lines)
  - `luminosity/scripts/invoices/app.js` (337 lines, down from 1,741) + `luminosity/scripts/invoices/{state,data,form,export,mobile}.js` (301 / 531 / 541 / 311 / 354 lines)
  - `luminosity/scripts/push/client.js` (335 lines, down from 1,278) + `luminosity/scripts/push/{platform,tray-state,subscription,server}.js` (192 / 85 / 483 / 417 lines)
  - `admin.html` (217 lines, down from 1,151) + `luminosity/scripts/admin/{state,users,mobile,app}.js` (153 / 197 / 69 / 267 lines) + `luminosity/styles/admin.css` (421 lines)

**Duplicated serverless helper functions:**
- Issue: `readJsonBody(req)` is duplicated in four files (`api/_lib/auth.js:6`, `api/admin/users.js:11`, `api/auth/login.js:9`, `api/auth/session.js:2`), and both `parseJsonSafe(response)` and `serviceHeaders(serviceRoleKey, extra)` are duplicated between `api/_lib/auth.js:79,87` and `api/admin/users.js:49,85`.
- Files: `api/_lib/auth.js`, `api/admin/users.js`, `api/auth/login.js`, `api/auth/session.js`
- Impact: Fixes to JSON body size limits, malformed JSON handling, or auth headers must be applied in multiple places.
- Fix approach: Import `readJsonBody`, `parseJsonSafe`, and `serviceHeaders` directly from `api/_lib/auth.js` in all serverless handlers (matching `api/_lib/lockout.js:4` and `api/admin/session.js:4`).

**Large unminified CSS and HTML entry files:**
- Issue: `luminosity/styles/mobile.css` (1,959 lines), `luminosity/styles/tracker.css` (1,538 lines), `luminosity/styles/invoices.css` (1,384 lines), and `luminosity/tracker.html` (1,041 lines) remain large single files without a CSS modularization or build step.
- Files: `luminosity/styles/mobile.css`, `luminosity/styles/tracker.css`, `luminosity/styles/invoices.css`, `luminosity/tracker.html`
- Impact: Slower review and higher selector-override risk in `mobile.css` across all four screens.
- Fix approach: Split `mobile.css` per surface (or colocate mobile rules) only if cross-screen cascade regressions appear.

**Package version metadata drift:**
- Issue: `package.json:3` still declares `"version": "0.1.2"` after the v0.1.3 milestone archive (`442ac20`).
- Files: `package.json`
- Impact: Minor version-reporting mismatch between repo metadata and milestone tags/archives.
- Fix approach: Bump `package.json` version during milestone completion or archive automation.

**Untracked local artifacts in working tree:**
- Issue: `temp.txt` (1 line), `docs/`, and `supabase/` appear as untracked entries in `git status`.
- Files: `temp.txt`, `docs/`, `supabase/`
- Impact: Risk of accidentally staging scratch files (`temp.txt`) or diverging from tracked configuration.
- Fix approach: Delete `temp.txt` and decide whether `docs/` and `supabase/` should be committed or gitignored.

## Known Bugs

**"Remove Logo" appears not to work (RESOLVED):**
- Resolution: `renderLogoImage` in `luminosity/scripts/invoices/state.js:264-278` now clears the container and renders `<span class="mono">L</span>` whenever `logoDataUrl` is empty or fails `isSafeLogoDataUrl(...)` (never falling back to `/luminosity/images/logo-dark.png`).

**Invoice date does not auto-update on status change (PARTIALLY RESOLVED):**
- Current behavior: `window.updateProjectStatus` in `luminosity/scripts/tracker/render.js:596-610` sets `p.pendingDate = getLocalTodayISO()` when transitioning a project to `'pending'`, and `window.openInInvoiceGenerator` in `luminosity/scripts/tracker/modals.js:82` hands off `date: p.pendingDate || start || new Date().toISOString().slice(0, 10)`.
- Remaining gap: Already-saved historical invoices in `invoices` / `studio_kv` are not mutated when a project status changes. This avoids silent edits to issued invoices, but requires manual editing if a user expects draft/existing invoices to shift automatically.
- Files: `luminosity/scripts/tracker/render.js`, `luminosity/scripts/tracker/modals.js`

**Extra scrollbars on invoice page (RESOLVED):**
- Resolution: Fixed in commit `f841c1f`; debug session archived in `.planning/debug/resolved/invoice-page-extra-scrollbars.md`.

**Mobile UX unoptimized / buggy (ADDRESSED in v0.1.3 Phase 14):**
- Current state: Dedicated mobile stylesheets and controllers now exist across all views (`luminosity/styles/mobile.css`, `luminosity/scripts/core/mobile-sheet.js`, `luminosity/scripts/tracker/mobile.js`, `luminosity/scripts/invoices/mobile.js`, `luminosity/scripts/admin/mobile.js`) with automated checks in `tests/site/mobile.test.cjs` and `tests/tracker/mobile.test.cjs`.
- Remaining risk: CSS layout edge cases still require periodic verification on real iOS Safari and Android Chrome devices after UI changes.

**Legacy invoice ID heuristic comment:**
- Issue: `generateInvoiceId` in `luminosity/scripts/invoices/state.js:201` contains the repo's sole `shortcut:` comment: hand-typed IDs matching the old shape are treated as legacy sequence entries (which can only skip sequence numbers, never collide).
- Files: `luminosity/scripts/invoices/state.js`
- Impact: Benign occasional sequence gap when users manually enter legacy-shaped invoice IDs.

## Security Considerations

**Admin secret cached in `sessionStorage` (RESOLVED):**
- Resolution: Replaced with server-issued HMAC-SHA256 signed (HKDF-derived key) `HttpOnly; SameSite=Strict; Secure` (except plain-HTTP localhost) cookies scoped to `Path=/api/admin` with a 30-minute TTL (`api/_lib/admin-session.js`, `api/admin/session.js`, `api/admin/users.js`). `luminosity/scripts/admin/state.js` uses `credentials: 'same-origin'` and stores no admin secret in browser storage.

**CSP allows `'unsafe-inline'` scripts (RESOLVED):**
- Resolution: `vercel.json` now sets `script-src 'self'` with no `'unsafe-inline'` allowance. Note: `style-src` still allows `'unsafe-inline'` alongside `https://fonts.googleapis.com`.

**Third-party CDN scripts without SRI (RESOLVED):**
- Resolution: Both runtime JS libraries are now self-hosted under `luminosity/scripts/vendor/` (`supabase.min.js` loaded at `luminosity/tracker.html:210` and `luminosity/invoices.html:27`; `html2pdf.bundle.min.js` loaded at `luminosity/invoices.html:26`). No external `<script src="https://...">` tags remain in any HTML page.

**Real business data committed to git (RESOLVED):**
- Resolution: `backups/` is listed in `.gitignore` and `.vercelignore`, and `git ls-files backups/` plus `git log --oneline -- backups/` return empty (local directory still exists on disk).

**No application-level rate limiting on auth endpoints (RESOLVED):**
- Resolution: Both `api/auth/login.js` and `api/admin/session.js` enforce atomic Supabase-backed throttling via `lockout.reserveAttempt()` calling `public.reserve_auth_attempt` (`database/schema.sql:965`, `api/_lib/lockout.js:140-188`: 5 failed attempts, 900s window/lockout). Stale rows older than 86,400s are pruned daily during the cron dispatch via `lockout.pruneStaleLockouts()` calling `public.prune_stale_auth_lockouts` (`api/push/dispatch.js:184`, `database/schema.sql:1061`).

**Fail-open behavior on auth lockout errors (OPEN):**
- Risk: In `api/_lib/lockout.js:140-188`, `reserveAttempt()` returns `{ reserved: false, allowed: true, failedAttempts: 0, locked: false, retryAfter: 0 }` when `SUPABASE_SERVICE_ROLE_KEY` is missing, when the RPC returns non-OK, or when `fetch` throws. During a Supabase REST hiccup or misconfiguration, brute-force protection silently disables itself.
- Files: `api/_lib/lockout.js`, `api/auth/login.js`, `api/admin/session.js`
- Current mitigation: `console.error` / `console.warn` logs on failure; `api/admin/session.js:44` already refuses `POST` when `serviceRoleKey` is absent.
- Recommendations: Decide whether `api/auth/login.js` should fail closed (`503`) on missing `SUPABASE_SERVICE_ROLE_KEY` or RPC outage; add alerting on `Lockout reserve error` logs.

**Lockout cleared before checking `is_active === false` (OPEN — minor):**
- Risk: In `api/auth/login.js:124-156`, `lockout.clearLockout()` runs immediately after `authRes.ok` and before verifying `studio_profiles.is_active === false`. A disabled user with valid credentials resets their own lockout counter before receiving `403`.
- Files: `api/auth/login.js`
- Recommendations: Move `clearLockout()` after the `is_active` check completes cleanly.

**Secret-file hygiene (existence noted only — contents never read):**
- `.env` and `.env.local` exist at the repo root; both are gitignored (`.gitignore`) and excluded from Vercel deploys (`.vercelignore`). Keep them out of sync/share paths.

## Performance Bottlenecks

**Sequential unbundled script/stylesheet loading (minor):**
- Problem: Because the project intentionally uses a zero-build static architecture, each page (`luminosity/tracker.html`, `luminosity/invoices.html`) loads many individual `<script>` tags in dependency order, plus large unminified stylesheets (`luminosity/styles/mobile.css` 1,959 lines, `tracker.css` 1,538 lines, `invoices.css` 1,384 lines).
- Files: `luminosity/tracker.html`, `luminosity/invoices.html`, `luminosity/styles/mobile.css`
- Cause: No bundler or minifier step (`vercel.json` has `"buildCommand": null`).
- Improvement path: HTTP/2 mitigates most latency; revisit only if real-device LCP/TTI degrades.

**Self-hosted vendor bundle weight:**
- Problem: `luminosity/scripts/vendor/html2pdf.bundle.min.js` and `luminosity/scripts/vendor/supabase.min.js` are served from the app origin rather than a shared public CDN cache.
- Files: `luminosity/scripts/vendor/html2pdf.bundle.min.js`, `luminosity/scripts/vendor/supabase.min.js`
- Cause: Intentional trade-off to enforce `script-src 'self'` CSP and eliminate third-party JS availability/SRI risk.
- Improvement path: Rely on standard edge caching; consider loading `html2pdf.bundle.min.js` lazily on PDF export if invoice page initial load becomes slow on mobile.

## Fragile Areas

**Tracker → invoice handoff via storage keys:**
- Files: `luminosity/scripts/tracker/modals.js:61-95` → `luminosity/scripts/invoices/`
- Why fragile: Cross-page contract relies on the scoped `invoiceApp:incoming_project` storage key and payload shape (`projectId`, `clientId`, `title`, `date`, `payment`, `paid`, `stagedAt`).
- Safe modification: Update producer and consumer together and run `npm run test:tracker` (`tests/tracker/handoff.test.cjs`).

**Global namespace script load order:**
- Files: `luminosity/tracker.html`, `luminosity/invoices.html`, `admin.html`
- Why fragile: Zero-build IIFEs attach to `window.StudioDB`, `window.InvoiceStudio`, `window.LuminosityAdmin`, and `window.LuminosityTracker` in strict `<script>` order.
- Safe modification: Always run `npm run test:site` (`tests/site/script-order.test.cjs`) after adding, renaming, or reordering `<script>` tags.

**Invoice ID generation and monthly sequence counters:**
- Files: `luminosity/scripts/invoices/state.js:174-230`
- Why fragile: Uses dual-path sequencing (`StudioDB.nextInvoiceSeq` atomic cloud RPC vs. `localStorage` fallback under `seq:<YYYY-MM>`) plus a `for (;;)` collision-retry loop (10 attempts per sequence number).
- Safe modification: Keep cloud counter increments atomic through `public.next_invoice_seq` (`database/schema.sql:437`) and verify changes with `npm run test:invoices`.

**Cloud-sync state machine across `db/` modules:**
- Files: `luminosity/scripts/core/db.js`, `luminosity/scripts/core/db/{state,projects,clients,kv}.js`
- Why fragile: Pending-delete ledgers, per-user key namespacing, legacy migration, and self-echo suppression span five files; regressions can cause silent cross-device data loss.
- Safe modification: Run `npm run test:core` (`tests/core/db.test.cjs`) before and after any sync change.

**Service worker notification contract:**
- Files: `luminosity/sw.js` (291 lines)
- Why fragile: Scoped to `/luminosity/` with `Cache-Control: no-cache, no-store, must-revalidate` (`vercel.json`); push/notification changes must not accidentally introduce stale caching of auth-gated pages.
- Safe modification: Verify with `npm run test:push` (`tests/push/sw.test.cjs`).

## Scaling Limits

**Daily stale-lockout pruning tied to push dispatch cron:**
- Current capacity: `auth_lockouts` pruning runs once daily at `08:00 UTC` via `vercel.json` cron `/api/push/dispatch` (`api/push/dispatch.js:184`, `STALE_LOCKOUT_SECONDS = 86400`).
- Limit: If `CRON_SECRET` / push dispatch is disabled or returns early on missing push schema (`api/push/dispatch.js:172-180`), `pruneStaleLockouts()` is skipped and stale `auth_lockouts` rows accumulate.
- Scaling path: Run `pruneStaleLockouts()` unconditionally in the cron path or via a separate scheduled job / `pg_cron`.

**Browser storage quota on offline fallback:**
- Current capacity: `localStorage` backs offline project/client caches and KV fallbacks (`luminosity/scripts/core/db/`, `luminosity/scripts/invoices/data.js`).
- Limit: Typically ~5 MB per origin across browsers (large base64 logos consume quota quickly).
- Scaling path: Keep cloud sync active and enforce compressed JPEG logo resizing (`luminosity/scripts/invoices/form.js:494`).

## Dependencies at Risk

**`web-push` (`^3.6.7`):**
- Risk: Low — sole runtime npm dependency (`package.json`), Node `>=22` required.
- Impact: Breaks `/api/push/dispatch` and `/api/push/test` if unmaintained or incompatible with future Node runtimes.
- Migration plan: Monitor releases; isolated behind `api/_lib/push.js`.

**Vendored client libraries:**
- Risk: `luminosity/scripts/vendor/supabase.min.js` and `luminosity/scripts/vendor/html2pdf.bundle.min.js` have no automated dependency-update tooling (e.g., Dependabot/Renovate) because they are committed minified bundles.
- Impact: Upstream security or browser-compatibility fixes must be applied manually.
- Migration plan: Periodically refresh vendored bundles and record exact versions alongside `package.json` or a vendor README.

**Google Fonts stylesheet:**
- Risk: External CSS dependency (`fonts.googleapis.com` / `fonts.gstatic.com` in `luminosity/invoices.html:23-24`, `luminosity/tracker.html`) — the only external runtime asset left after self-hosting JS libraries.
- Impact: Degrades typography to system fallbacks when offline or blocked.

## Missing Critical Features

**Automated linting, formatting, and CI gates:**
- Problem: No `eslint`, `prettier`, `biome`, or `.github/workflows/` CI pipeline enforces code style or automatically runs `npm test` on PRs/pushes.
- Blocks: Automated regression gating before Vercel deploys.

**Customizable invoice ID format:**
- Problem: ID format is hardcoded as `MON + LEAD RAND + SEQ(2+) + TAIL RAND` in `luminosity/scripts/invoices/state.js:174-230`.
- Blocks: Studios requiring custom prefixes or matching an existing sequential series.

## Test Coverage Gaps

**Previously untested client/API surfaces (RESOLVED in v0.1.3):**
- Current suite: 26 `*.test.cjs` files runnable via `npm test` (`node --test`, Node `>=22`):
  - `tests/admin/` (`console`, `session-api`, `users-api`)
  - `tests/auth/` (`login`, `logout`, `session`)
  - `tests/core/` (`db`)
  - `tests/invoices/` (`app`)
  - `tests/push/` (10 files covering client, deeplink, dispatch, kv-restore, pipeline, preferences, sw, test-endpoint, tray, tray-prefs)
  - `tests/site/` (`hygiene`, `landing`, `mobile`, `readme`, `script-order`)
  - `tests/tracker/` (`handoff`, `mobile`, `state`)

**No browser E2E, live DB/RLS, or coverage reporting:**
- What's not tested: Real browser layout/CSS rendering (especially mobile breakpoints in `luminosity/styles/mobile.css`), actual `html2pdf` PDF output, live Supabase PostgreSQL RLS/RPC execution against `database/schema.sql`, and end-to-end Web Push delivery to physical browsers.
- Files: `package.json`, `database/schema.sql`, `luminosity/styles/mobile.css`
- Risk: Visual regressions, SQL/RLS drift, or PDF rendering bugs can pass unit/static `node --test` checks.
- Priority: Medium — add a `node --test --experimental-test-coverage` script and a lightweight Playwright smoke suite if visual/mobile regressions recur.

---

*Concerns audit: 2027-01-02*
