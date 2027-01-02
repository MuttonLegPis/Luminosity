# Phase 16: Live Browser E2E Safety Net - Research

**Researched:** 2027-01-02
**Domain:** Offline Playwright E2E testing for zero-build multi-page web app with strict `script-src 'self'` CSP
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Run the E2E suite completely offline and deterministically against an isolated local static server and mocked `/api/*` + Supabase Auth/PostgREST/Realtime endpoints (via Playwright `page.route` and/or local mock server handlers). No real credentials, no network access to production Supabase, and zero production data mutation.
- **D-02:** Seed realistic, deterministic studio fixtures (user session, projects, clients, kv defaults) per test run so every run starts from a clean, reproducible state and leaves zero lingering state.
- **D-03:** Target Chromium only (reusing local Playwright browser cache when available). Include a desktop viewport project (`1280×800`) for the primary full-workflow smoke suite plus a mobile viewport project (`390×844`) for a focused mobile smoke pass verifying Phase 14's responsive layouts load cleanly with zero horizontal overflow, console errors, or CSP violations.
- **D-04:** Primary desktop E2E flow covers the full critical path end-to-end: login at `/luminosity/login` → Tracker load & project creation/selection at `/luminosity/tracker` → Client creation/verification → **Official Invoice** handoff to `/luminosity/invoices` (asserting Phase 15 autofill populates project/client/line-item/payment/pending-date cleanly with zero `"undefined"`/`"null"` strings) → PDF export triggered through the real UI (verifying `html2pdf` runs and produces a valid non-empty PDF download or clean export completion without errors).
- **D-05:** Also verify secondary smoke checks across `/` (landing), `/luminosity/login` (portal), `/admin` (lock screen + mock session unlock), ensuring Phase 15 loading states clear deterministically and zero inline scripts or CSP blocks occur.
- **D-06:** Attach a shared page fixture/helper on every E2E test that captures `console` (`error` level), `pageerror`, and `securitypolicyviolation` events across every visited screen and fails the test on any unexpected console error, uncaught exception, or CSP violation.
- **D-07:** Serve the repository statically from a lightweight local Node `http` server started/stopped automatically by Playwright's `webServer` config, mirroring `vercel.json` rewrites and exact security/CSP headers (especially `Content-Security-Policy` with `script-src 'self'`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Service-Worker-Allowed` / `Cache-Control` for `/luminosity/sw.js`).
- **D-08:** Place Playwright tests and local harness under `tests/e2e/` and configuration at root `playwright.config.cjs` (using `.cjs` to match repo CommonJS conventions).
- **D-09:** Expose `npm run test:e2e` (and optionally `test:e2e:headed` if helpful) in `package.json`. Keep `test:e2e` separate from `npm test` so fast Node unit tests remain browser-free and untouched.
- **D-10:** Add Playwright output directories (`test-results/`, `playwright-report/`, `blob-report/`, `playwright/.cache/`) to `.gitignore` and ensure `.vercelignore` excludes `playwright.config.cjs` (alongside already-excluded `tests`). Update `README.md` to document running the E2E suite.
- **D-11 [informational]:** After execution completes, run `npm test`, `npm run test:e2e`, `gsd-verifier`, `gsd-code-reviewer`, and `gsd-security-auditor` in parallel, fixing any blockers/flakes/violations before closing Phase 16.

### the agent's Discretion
- Exact structure and naming of helper files under `tests/e2e/` (e.g., `server.cjs`, `fixtures.cjs`, `mocks.cjs`, `smoke.spec.cjs`, `mobile.spec.cjs`).
- Exact Playwright version pin (`@playwright/test` devDependency in `package.json`).
- Whether to stub Google Fonts requests in offline mode so tests never fail or log console errors due to external font CDN unavailability.
- Exact PDF verification mechanism (intercepting Blob/download event produced by `html2pdf.bundle.min.js` and asserting non-empty `%PDF-` header or download filename).

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| E2ET-01 | Playwright E2E smoke suite runs offline against local static server with mocked API/Supabase backends and verifies full critical path (`login → tracker → client → Official Invoice handoff → PDF export`) | Verified local Playwright cache (`chromium-1260`, `playwright-core@1.66.1`), exact API/PostgREST/Realtime contracts, exact DOM selectors, `html2pdf` download interception |
| E2ET-02 | Mobile (`390×844`) & secondary screen smoke (`/`, `/luminosity/login`, `/admin` unlock) pass with zero horizontal overflow, zero console errors, zero uncaught exceptions, and zero CSP violations | Verified `vercel.json` headers/rewrites, Google Fonts offline stubbing, `e2e-mock.supabase.co` CSP compliance, `sessionStorage`/`localStorage` keys, and admin unlock contract |
</phase_requirements>

## Summary

The repository is exceptionally well suited for a deterministic, completely offline Playwright E2E suite: all runtime scripts (`luminosity/scripts/vendor/supabase.min.js`, `luminosity/scripts/vendor/html2pdf.bundle.min.js`) are already self-hosted under `luminosity/scripts/vendor/`, and the local machine already has Chromium build `chromium-1260` and `chromium_headless_shell-1260` cached in `%LOCALAPPDATA%\ms-playwright` matching `@playwright/test` `1.66.1` `[VERIFIED: npm registry / local cache]`.

The single most important CSP constraint for offline mocking is `connect-src 'self' https://*.supabase.co wss://*.supabase.co` in `vercel.json` `[VERIFIED: vercel.json:89]`. The mocked `GET /api/config` response **must** return a synthetic `https://e2e-mock.supabase.co` URL (not `http://127.0.0.1`), and Playwright must intercept `https://e2e-mock.supabase.co/**` with `context.route()` and `wss://e2e-mock.supabase.co/**` with `context.routeWebSocket()` (or `page.routeWebSocket()`). Google Fonts (`fonts.googleapis.com` and `fonts.gstatic.com`) should likewise be stubbed in offline mode so they never emit network-error console messages.

**Primary recommendation:** Pin `@playwright/test` to `1.66.1` as a `devDependency`, serve the repo with a zero-dependency Node `http` server (`tests/e2e/server.cjs`) that loads `vercel.json` directly for rewrites/redirects/headers, route Supabase HTTPS/WSS + Google Fonts via Playwright mocks (`tests/e2e/mocks.cjs`), enforce strict console/pageerror/CSP assertions in a shared fixture (`tests/e2e/fixtures.cjs`), and verify real PDF downloads via `page.waitForEvent('download')` asserting `.pdf` extension and `%PDF-` header bytes.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Playwright runner & local static server | ✓ | `v24.15.0` (engine `>=22`) | — |
| npm | Installing `@playwright/test` | ✓ | `11.12.1` | — |
| Playwright Chromium cache (`%LOCALAPPDATA%\ms-playwright`) | Offline Chromium E2E runs | ✓ | `chromium-1260` / `chromium_headless_shell-1260` | — |
| Cached `playwright-core` (npx cache) | Confirms exact revision match | ✓ | `1.66.1` | — |

**Exact cached browser executables** `[VERIFIED: local disk inspection]`:
- `%LOCALAPPDATA%\ms-playwright\chromium-1260\chrome-win64\chrome.exe`
- `%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1260\chrome-headless-shell-win64\chrome-headless-shell.exe`
- Supporting dirs present: `ffmpeg-1013`, `winldd-1007`

## Standard Stack

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@playwright/test` | `1.66.1` | Browser E2E test runner, `webServer`, `route`, `routeWebSocket`, `download` events | Matches cached `playwright-core@1.66.1` / `chromium-1260` with zero extra browser download `[VERIFIED: npm view @playwright/test version]` |

**Installation:**
```bash
npm install --save-dev @playwright/test@1.66.1
```

No other packages are needed. The local static server (`tests/e2e/server.cjs`) uses Node built-ins (`node:http`, `node:fs`, `node:path`, `node:url`).

## Verified Runtime Contracts & Selectors

### 1. Portal Login Flow (`luminosity/index.html`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/core/auth.js`, `api/auth/login.js`, `api/config.js`)

**DOM Selectors** `[VERIFIED: luminosity/index.html:522-555]`:
- Form: `#loginForm`
- Studio User ID input: `#studioUserId`
- Password input: `#passKey`
- Submit button: `#loginBtn` (text switches to `VERIFYING...` then `ACCESS GRANTED`)
- Error container: `#loginError`

**API Request/Response Contracts**:
- `POST /api/auth/login` `[VERIFIED: api/auth/login.js:23-134]`:
  - Request JSON: `{ "userId": "<lowercase handle>", "password": "<string>" }`
  - Success `200` JSON:
    ```json
    {
      "access_token": "<mock-jwt>",
      "refresh_token": "<mock-refresh>",
      "expires_in": 3600,
      "expires_at": <unix-seconds-in-future>,
      "token_type": "bearer",
      "user": {
        "id": "<uuid>",
        "studioUserId": "alex",
        "displayName": "Alex Rivera"
      }
    }
    ```
- `GET /api/config` `[VERIFIED: api/config.js:31-37]`:
  - Success `200` JSON:
    ```json
    {
      "supabaseUrl": "https://e2e-mock.supabase.co",
      "supabaseAnonKey": "e2e-mock-anon-key",
      "configured": true,
      "vapidPublicKey": "",
      "pushConfigured": false
    }
    ```
- `GET /api/auth/session` / `POST /api/auth/session` (optional background refresh/verify in `auth.js`): return `200` with `{ user, access_token, refresh_token, expires_in, expires_at }`.
- `POST /api/auth/logout`: return `200` `{ "ok": true }`.

**Storage Keys** `[VERIFIED: luminosity/scripts/core/auth.js:11-39]`:
- **`sessionStorage`** (NOT `localStorage`!):
  - `'luminosity:auth_session'` — JSON `{ access_token, refresh_token, expires_in, expires_at, token_type, user }`
  - `'invoiceApp:incoming_project'` — transient handoff payload staged by Tracker
  - `'luminosity:tracker:view'` — active Tracker view
- **`localStorage`**:
  - `'luminosity:active_user_id'` — active user UUID
  - `'luminosity:pending_project_id'` — optional pending deep-link project id
  - Per-user namespaced keys prefixed with `'luminosity:u:<userId>:'` (e.g. `'luminosity:u:<userId>:projects-data'`, `'luminosity:u:<userId>:clients-data'`, `'luminosity:u:<userId>:invoiceApp:incoming_project'`).

**Redirect Timing** `[VERIFIED: luminosity/scripts/portal/app.js:239-247]`:
- After `POST /api/auth/login` resolves `200`, the cinematic shutter animation runs for **`1280ms`** before setting `window.location.href = '/luminosity/tracker'` (or `/luminosity/tracker?project=<id>` if pending). Always wait with `await page.waitForURL('**/luminosity/tracker*')`.

---

### 2. Tracker Flow (`luminosity/tracker.html`, `luminosity/scripts/tracker/*.js`, `luminosity/scripts/core/db/*.js`)

**Supabase Endpoints Hit on Load/Save** `[VERIFIED: luminosity/scripts/core/db/state.js:343-348, db.js:206-411, projects.js, clients.js, kv.js]`:
- Schema verification on `init()` (`verifyCloudSchema`):
  - `GET /rest/v1/clients?select=id&limit=1`
  - `GET /rest/v1/projects?select=id&limit=1`
  - `GET /rest/v1/studio_kv?select=key&limit=1`
  - `GET /rest/v1/invoices?select=id&limit=1`
- Stats refresh (`refreshCloudStats`):
  - `HEAD` or `GET /rest/v1/projects?select=*` (with `Prefer: count=exact` → return `Content-Range: 0-N/count` header!)
  - `HEAD` or `GET /rest/v1/invoices?select=*` (with `Content-Range: 0-N/count`)
- CRUD endpoints (all under `https://e2e-mock.supabase.co`):
  - `GET/POST/PATCH/DELETE /rest/v1/projects` (columns: `id`, `user_id`, `client_id`, `title`, `start_date`, `pending_date`, `end_date`, `deliverables`, `payment`, `expenses`, `expense_items`, `status`, `payment_records`, `created_at`, `updated_at`)
  - `GET/POST/PATCH/DELETE /rest/v1/clients` (columns: `id`, `user_id`, `name`, `company`, `email`, `phone`, `notes`, `created_at`, `updated_at`)
  - `GET/POST/PATCH/DELETE /rest/v1/studio_kv` (columns: `user_id`, `key`, `value`, `updated_at`)
  - `GET/POST/PATCH/DELETE /rest/v1/invoices` (columns: `id`, `user_id`, `client_id`, `date`, `bill_name`, `bill_company`, `bill_phone`, `bill_email`, `project`, `items`, `discount`, `advance`, `total`, `saved_at`)
- PostgREST RPCs:
  - `POST /rest/v1/rpc/upsert_invoice_kv`
  - `POST /rest/v1/rpc/delete_invoice_kv`
  - `POST /rest/v1/rpc/next_invoice_seq` (returns integer sequence number)
  - `POST /rest/v1/rpc/replace_invoice_kv`
  - `POST /rest/v1/rpc/replace_all_projects`
  - `POST /rest/v1/rpc/replace_all_clients`
  - `POST /rest/v1/rpc/clear_all_projects`
  - `POST /rest/v1/rpc/clear_all_clients`
- Auth endpoint called by `supabase.auth.setSession()`:
  - `GET /auth/v1/user` (returns mock user object matching `session.user`)
- Realtime WebSocket:
  - `wss://e2e-mock.supabase.co/realtime/v1/websocket*` — intercept with `context.routeWebSocket()` and respond cleanly to Phoenix heartbeat/join messages (or simply accept and ignore) so zero WebSocket errors occur in console.
- Note on `studio_kv` `.maybeSingle()` requests: when `Accept: application/vnd.pgrst.object+json` is sent and no row matches, return `200` with `null` or `204` empty body (or `406` is avoided by returning `{}` / single object when matched and `null` / `200` with `Content-Type: application/json`). For PostgREST `.maybeSingle()` with `supabase-js`, returning HTTP `200` with an empty JSON array `[]` (when `Accept` is standard JSON) or HTTP `200` with `null` works cleanly.

**Key DOM Selectors** `[VERIFIED: luminosity/tracker.html:217-1020]`:
- Progress bar: `#trackerProgressBar` (active when `.is-active`, `aria-hidden="false"`)
- Cloud status pill: `#headerCloudStatus` / `#headerCloudDot` / `.cloud-status-text`
- New Project FAB button: `#fabBtn`
- New/Edit Project Modal: `#dropletOverlay` (`.open`), form `#projectForm`
  - Linked client select: `#projectClientSelect`
  - Title input: `#titleInput`
  - Start / End date: `#modalStartDate`, `#modalEndDate`
  - Deliverables: `#deliverablesInput`
  - Quotation / Payment input: `#paymentInput`
  - Status selector buttons: `.status-opt[data-status="upcoming|ongoing|pending|completed"]`
  - Save button: `#modalSaveBtn`
- View switching buttons:
  - Table/Grid toggle: `#viewToggleBtn`
  - Analytics: `#analyticsBtn`
  - Clients view: `#viewClientsBtn`
- Clients View (`#clientsView`):
  - Add Client button: `#addClientBtn`
  - Client Modal: `#clientModalOverlay` (`.open`), form `#clientForm`
  - Client inputs: `#clientNameInput`, `#clientCompanyInput`, `#clientEmailInput`, `#clientPhoneInput`, `#clientNotesInput`
  - Save Client button: `#saveClientBtn`
  - Clients grid: `#clientsGrid`, cards `.client-card[data-client-id="..."]`
- Payment Ledger Modal (`#paymentLedgerModalOverlay`):
  - Open via `[data-action="open-payment-recorder"][data-project-id="..."]`
  - Record payment inputs: `#payLedgerAmtInput`, `#payLedgerDateInput`, `#payLedgerMethodSelect`, `#payLedgerNoteInput`, `#payLedgerSubmitBtn`
  - Official Invoice handoff button inside ledger: `#payLedgerGenOfficialInvoiceBtn`
- Direct **Official Invoice** handoff button on project row/card:
  - `[data-action="open-invoice-generator"][data-project-id="..."]`
  - Sets both `localStorage[luminosity:u:<userId>:invoiceApp:incoming_project]` and `sessionStorage['invoiceApp:incoming_project']` `[VERIFIED: luminosity/scripts/tracker/modals.js:119-131]`, then transitions after `360ms` to `/luminosity/invoices`.

---

### 3. Invoice Studio Flow (`luminosity/invoices.html`, `luminosity/scripts/invoices/*.js`)

**Handoff Consumption** `[VERIFIED: luminosity/scripts/invoices/app.js:230-355]`:
- On `init()`, reads `localStorage[luminosity:u:<userId>:invoiceApp:incoming_project]` and `sessionStorage['invoiceApp:incoming_project']` (picking newer `stagedAt`).
- Validates `title` is a non-empty string and sanitizes `"null"` / `"undefined"` / `"nan"`.
- Populates `N.invoice`:
  - `date` ← `incomingProject.date` (which uses `pendingDate || startDate || today`)
  - `clientId`, `billName`, `billCompany`, `billPhone`, `billEmail`
  - `project` ← `projectScope || deliverables || title`
  - `items` ← single line item `{ description: deliverables || 'Studio & Production Services', qty: 1, price: payment }`
  - `advance` ← `incomingProject.paid`
- Commits `invoice:draft` via `storeSet('invoice:draft', ...)` and clears staging keys once committed.
- Note: while hydrating, `#invoiceProgressBar` has `.is-active` and inputs/buttons are `disabled`. Wait for `#btnExportPdf` to be enabled (`await expect(page.locator('#btnExportPdf')).toBeEnabled()`).

**Key DOM Selectors** `[VERIFIED: luminosity/invoices.html:100-350]`:
- Export PDF button: `#btnExportPdf`
- Save invoice button: `#btnSaveInvoice`
- Autofilled form inputs:
  - Saved client select: `#invoiceClientSelect`
  - Client name: `#billName`
  - Client company: `#billCompany`
  - Phone: `#billPhone`
  - Email: `#billEmail`
  - Project details: `#projectDetails`
  - Date: `#invoiceDate`
  - Invoice #: `#invoiceIdInput`
  - Line item rows: `#itemsContainer .item-row` (`.item-desc`, `.item-qty`, `.item-price`)
  - Discount / Advance: `#invoiceDiscount`, `#invoiceAdvance`
- Rendered A4 Preview (`#sheet`):
  - `#metaDate`, `#metaId`, `#chipId`, `#billBlock`, `#projectBlock`, `#itemsBody`, `#subtotalsBlock`, `#totalAmount`
- Status notice: `#invoiceStatusNotice`
- Mobile mode buttons (`<= 768px`): `#mobileModeControlsBtn`, `#mobileModePreviewBtn`, `#mobileExportBtn`

**PDF Export Verification** `[VERIFIED: luminosity/scripts/invoices/export.js:76-99]`:
- Clicking `#btnExportPdf` saves to history (`saveBeforeOutput()`) then invokes `html2pdf().set(...).from(el).save()`.
- `html2pdf.bundle.min.js` triggers a real browser Blob download with filename `${invoice.id} - ${safeName}.pdf`.
- In Playwright, wrap the click in:
  ```js
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#btnExportPdf').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const filePath = await download.path();
  const bytes = fs.readFileSync(filePath);
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  ```
- Also note: `export.js` checks `ignoreElements` for `#leftTrackerStrip`, `.sidebar`, `.stage-toolbar`, etc. and resets `--sheet-scale` to `1` before calling `html2pdf`. Wait for `#btnExportPdf` to return to `'Export PDF'` / not disabled if asserting completion after download.

---

### 4. Admin Flow (`admin.html`, `luminosity/scripts/admin/*.js`, `api/admin/session.js`, `api/admin/users.js`)

**DOM Selectors** `[VERIFIED: admin.html:21-200, luminosity/scripts/admin/users.js:89-105]`:
- Gate (lock screen): `#adminGateView`, form `#adminGateForm`, input `#adminSecretInput`, submit `#unlockBtn`, error `#adminGateError`
- Console view (hidden until unlocked via `.hidden`): `#adminConsoleView`
- User count badge: `#adminUserCountPill`
- Provisioned users table body: `#usersTableBody` (rows `tr` with `.user-handle`, `.user-name`, `.user-status`)
- Empty state: `#usersEmptyState`
- Lock button: `#lockConsoleBtn`

**API Contracts**:
- On page load, `bootstrapAdminSession()` immediately sends `GET /api/admin/users` `[VERIFIED: luminosity/scripts/admin/app.js:311-316]`:
  - Return `401` `{ "error": "Admin session expired or invalid." }` initially so `#adminGateView` stays visible and `#adminGateError` is cleared.
- On unlock submit (`#adminGateForm`):
  - `POST /api/admin/session` with `{ "secret": "<value>" }` → return `200` `{ "authenticated": true, "expiresAt": <future-ms> }` (and set a mock `Set-Cookie` header if desired).
  - Then `GET /api/admin/users` → return `200` `{ "users": [ { "id": "<uuid>", "studioUserId": "alex", "displayName": "Alex Rivera", "isActive": true, "createdAt": "<iso>" } ] }`.
- On lock click (`#lockConsoleBtn`):
  - `DELETE /api/admin/session` → return `200` `{ "authenticated": false }`.

---

### 5. `vercel.json` Headers, Rewrites & `tests/site/readme.test.cjs`

**`vercel.json` Mirroring** `[VERIFIED: vercel.json:9-142]`:
- The local server (`tests/e2e/server.cjs`) should read `vercel.json` directly so routes and headers never drift:
  - Apply `redirects` (`301`/`308` permanent redirects)
  - Apply `rewrites` for local destinations (skip external `https://` proxy rewrites like `/special/*`)
  - Apply `headers` matching source patterns (`/(.*)`, `/luminosity/sw.js`, `/luminosity/manifest.webmanifest`)
  - Exact CSP header:
    `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self' blob:`
  - Set correct `Content-Type` MIME types (`.html`, `.js`, `.css`, `.png`, `.svg`, `.json`, `.webmanifest`, `.woff2`).
  - Note: on HTTP `127.0.0.1`, browsers ignore `Strict-Transport-Security` cleanly, and `http://127.0.0.1` is considered a **secure context** so Service Worker registration (`/luminosity/sw.js` with `Service-Worker-Allowed: /luminosity/`) works natively!

**`tests/site/readme.test.cjs` Constraints** `[VERIFIED: tests/site/readme.test.cjs:30-100]`:
When updating `README.md` to document `npm run test:e2e`:
- Keep all required terms: `/luminosity`, `/admin`, `database/schema.sql`, `replace_invoice_kv`, `Vercel Cron`, `npm test`, `npm run test:push`, `/api/push/dispatch`, and `Row Level Security` or `RLS`.
- Do **not** add invented uppercase backticked variables inside `## Environment Variables`.
- Every backticked path starting with `api/`, `luminosity/`, `database/`, `tests/`, `admin.html`, `index.html`, `vercel.json`, or `package.json` **must exist on disk**! (So create `tests/e2e/` files before or alongside updating `README.md`.)
- No JWT-like strings, `sb_secret_`, stale `passcode` or `builds/` mentions.
- Keep `/admin` documented as *not linked* from the landing page.

## Common Pitfalls & CSP Gotchas

1. **CSP blocks `http://127.0.0.1` Supabase mocks:** `connect-src` only permits `'self'`, `https://*.supabase.co`, and `wss://*.supabase.co`. Always serve mock `supabaseUrl` as `https://e2e-mock.supabase.co` and intercept via Playwright `context.route()` / `context.routeWebSocket()`.
2. **Offline Google Fonts cause console errors:** Intercept `https://fonts.googleapis.com/**` (empty CSS `200`) and `https://fonts.gstatic.com/**` (empty `200`) so tests stay 100% offline with zero console errors.
3. **`luminosity:auth_session` lives in `sessionStorage`, not `localStorage`:** Seeding or inspecting sessions must target `sessionStorage`.
4. **Login redirect waits `1280ms`:** Don't assert immediate navigation after clicking `#loginBtn`; use `await page.waitForURL('**/luminosity/tracker*')`.
5. **Realtime WebSocket noise:** `setupRealtime()` opens a WebSocket to `wss://e2e-mock.supabase.co/realtime/v1/websocket`. Stub it with `routeWebSocket` so Chromium does not emit `WebSocket connection failed` console errors.
6. **Invoice Studio controls start `disabled`:** Wait for `#btnExportPdf` to be enabled before asserting fields or clicking Export PDF.
7. **Service Worker on `http://127.0.0.1`:** Works as a secure context and receives `Service-Worker-Allowed: /luminosity/` + `Cache-Control: no-cache, no-store, must-revalidate` from `vercel.json`. Note `luminosity/sw.js` registers zero `fetch` handlers, so it will never interfere with Playwright route mocking.
8. **Repository Hygiene:** Ensure `playwright.config.cjs` is added to `.vercelignore` and `test-results/`, `playwright-report/`, `blob-report/`, `playwright/.cache/` are added to `.gitignore` without adding any `!` negation lines in `.vercelignore` (checked by `tests/site/hygiene.test.cjs`).
9. **Local vs. CI Playwright execution:** Using `@playwright/test@1.66.1` reuses `%LOCALAPPDATA%\ms-playwright\chromium-1260` automatically without requiring a browser download.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Playwright Test (`@playwright/test` `1.66.1`) |
| Config file | `playwright.config.cjs` (Wave 1) |
| Quick run command | `npm run test:e2e` |
| Existing unit suite | `npm test` (unchanged, browser-free) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| E2ET-01 | Full desktop critical path: login → tracker → project → client → Official Invoice handoff → PDF export (`%PDF-`) | E2E (Chromium `1280×800`) | `npm run test:e2e` | ❌ to create (`tests/e2e/smoke.spec.cjs`) |
| E2ET-02 | Secondary screens (`/`, `/luminosity/login`, `/admin` unlock) + mobile (`390×844`) responsive overflow, zero console/page/CSP errors | E2E (Chromium `1280×800` & `390×844`) | `npm run test:e2e` | ❌ to create (`tests/e2e/mobile.spec.cjs`) |

## Sources

### Primary (HIGH confidence)
- Repository source files opened and read verbatim this session:
  - `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, `README.md`
  - `tests/_paths.cjs`, `tests/site/hygiene.test.cjs`, `tests/site/readme.test.cjs`
  - `luminosity/index.html`, `luminosity/scripts/portal/app.js`, `luminosity/scripts/core/auth.js`, `api/auth/login.js`, `api/config.js`
  - `luminosity/tracker.html`, `luminosity/scripts/tracker/{state,render,modals,clients,app}.js`, `luminosity/scripts/core/db/{state,projects,clients,kv}.js`, `luminosity/scripts/core/db.js`
  - `luminosity/invoices.html`, `luminosity/scripts/invoices/{form,data,export,app}.js`
  - `admin.html`, `luminosity/scripts/admin/{state,users,app}.js`, `api/admin/{session,users}.js`
  - `luminosity/sw.js`, `luminosity/scripts/push/server.js`
- Local environment & npm registry verified via shell commands:
  - Node `v24.15.0`, npm `11.12.1`
  - `%LOCALAPPDATA%\ms-playwright` containing `chromium-1260` & `chromium_headless_shell-1260`
  - Cached `playwright-core` `1.66.1` matching `npm view @playwright/test version` = `1.66.1`

## Metadata

**Confidence breakdown:**
- Standard stack & local cache: HIGH — exact cached revision and npm version match
- Runtime contracts & selectors: HIGH — read verbatim from source files
- CSP & offline mocking gotchas: HIGH — verified against `vercel.json` and `db.js` / `export.js`

**Research date:** 2027-01-02
**Valid until:** 30 days
