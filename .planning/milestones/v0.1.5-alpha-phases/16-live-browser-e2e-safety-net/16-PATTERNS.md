# Phase 16: Live Browser E2E Safety Net - Pattern Map

**Mapped:** 2027-01-02
**Files analyzed:** 11 (new Playwright harness + specs + repo config updates)
**Analogs found:** 10 / 11

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `playwright.config.cjs` | config | batch | `package.json` (`.cjs` convention from `tests/_paths.cjs`) | convention-match |
| `tests/e2e/server.cjs` | utility / test-server | request-response | `vercel.json` + `tests/_paths.cjs` (`ROOT`, `VERCEL_JSON`) | exact (config-source) |
| `tests/e2e/fixtures.cjs` | utility / test-fixture | event-driven | `tests/tracker/handoff.test.cjs` (`createTrackerHarness`) + `tests/auth/login.test.cjs` (`makeEnvManager`/`createFetchSpy`) | role-match |
| `tests/e2e/mocks.cjs` | utility / mock-router | request-response | `api/config.js` + `tests/auth/login.test.cjs` (`makeJsonResponse`) | role-match |
| `tests/e2e/smoke.spec.cjs` | test (E2E desktop) | request-response | `tests/tracker/handoff.test.cjs` + `tests/site/loading.test.cjs` | role-match |
| `tests/e2e/mobile.spec.cjs` | test (E2E mobile) | request-response | `tests/site/loading.test.cjs` + `tests/tracker/handoff.test.cjs` | role-match |
| `tests/e2e/secondary.spec.cjs` (optional split or inside `smoke.spec.cjs`) | test (E2E secondary) | request-response | `tests/site/loading.test.cjs` + `tests/site/script-order.test.cjs` | role-match |
| `package.json` | config | batch | Existing `scripts.test:*` entries in `package.json` | exact |
| `.gitignore` | config | file-I/O | Existing artifact blocks in `.gitignore` | exact |
| `.vercelignore` | config | file-I/O | Existing exclusion list in `.vercelignore` | exact |
| `README.md` | docs | file-I/O | Existing `## Testing` and `## Directory Structure` sections in `README.md` | exact |

---

## Exact File Conventions & Naming Patterns

- **CommonJS `.cjs` extension is mandatory** for every test, helper, and root config file under Node (`package.json` has no `"type"` field, `engines.node >= 22`). Use `playwright.config.cjs` and `tests/e2e/*.cjs` (never `.js` or `.mjs` or `.ts`).
- **Strict directive header:** Line 1 of every `.cjs` file must be `'use strict';`, followed by a concise `//` comment stating responsibility (and Phase/requirement tags like `E2ET-01`, `E2ET-02`).
- **Lowercase hyphenated/single-word filenames:** `server.cjs`, `fixtures.cjs`, `mocks.cjs`, `smoke.spec.cjs`, `mobile.spec.cjs`.
- **Imports:** Built-ins use the `node:` prefix (`require('node:http')`, `require('node:fs')`, `require('node:path')`). Relative imports reuse `tests/_paths.cjs` (`const { ROOT, VERCEL_JSON } = require('../_paths.cjs');`).
- **Formatting:** 2-space indentation, semicolons on every statement, single quotes for plain strings, template literals for interpolated URLs/paths/messages.
- **No production data / no real secrets:** Fake values only in mocks/fixtures (matching `tests/auth/login.test.cjs` lines 16–19: `11111111-2222-4333-8444-555555555555`, `https://fake-project.supabase.co`, `fake-anon-key`).
- **Local browser cache reuse:** `%LOCALAPPDATA%\ms-playwright` already contains `chromium-1260`, `chromium_headless_shell-1260`, `ffmpeg-1013`, and `winldd-1007`. Target Chromium only in `playwright.config.cjs`.

---

## Existing Invariants That Must NOT Be Broken

### 1. `npm test` Must Remain Untouched and Browser-Free
**Source:** `package.json` lines 8–16
- Keep `scripts.test` running the exact 7 Node suites (`test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, `test:auth`).
- Add `test:e2e` (e.g. `"playwright test"`) and optionally `test:e2e:headed` separately so `npm test` never launches a browser.
- Do **not** put `*.test.cjs` files inside `tests/e2e/` — use `*.spec.cjs` so the two runners never collide.

### 2. Strict CSP & Script-Loading Hygiene (`tests/site/script-order.test.cjs`)
**Source:** `tests/site/script-order.test.cjs` lines 129–243, `vercel.json` lines 78–140
- `vercel.json` `/(.*)` rule must keep:
  - `script-src 'self'` (exact string match asserted)
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`
  - `worker-src 'self' blob:`
- All 5 HTML pages (`index.html`, `admin.html`, `luminosity/index.html`, `luminosity/tracker.html`, `luminosity/invoices.html`) must keep zero inline `<script>` blocks, zero inline `on*=` handlers, and zero external CDN `<script>` hosts.
- Do **not** modify any pinned script list in `tests/_paths.cjs` (`DB_SCRIPTS`, `INVOICES_SCRIPTS`, `PUSH_CLIENT_SCRIPTS`, `ADMIN_SCRIPTS`) or alter HTML `<script src>` order.
- `tests/e2e/server.cjs` must read `vercel.json` directly to apply `redirects`, `rewrites`, and `headers` (including `Service-Worker-Allowed: /luminosity/` and `Cache-Control: no-cache, no-store, must-revalidate` for `/luminosity/sw.js`, and `Content-Type: application/manifest+json; charset=utf-8` for `/luminosity/manifest.webmanifest`).

### 3. Secret & Deploy Hygiene (`tests/site/hygiene.test.cjs`)
**Source:** `tests/site/hygiene.test.cjs` lines 18–92
- `.gitignore`: Keep existing `.env`, `.env.*`, `env variables.txt`, `backups/`, `Exported JSONs/` rules untouched and un-negated (`git check-ignore --no-index -v` must still report `.gitignore` as the source for every probe). Append Playwright output directories only:
  - `test-results/`
  - `playwright-report/`
  - `blob-report/`
  - `playwright/.cache/`
- `.vercelignore`: Must retain `.env`, `.env.*`, `env variables.txt`, `backups`, `Exported JSONs` and must contain **zero lines starting with `!`** (no negations allowed anywhere in `.vercelignore`). Add `playwright.config.cjs` alongside already-excluded `tests`.
- Zero tracked `.env*`, `backups/`, or `Exported JSONs/` files.

### 4. README Accuracy (`tests/site/readme.test.cjs`)
**Source:** `tests/site/readme.test.cjs` lines 31–100
- Preserve all required terms: `/luminosity`, `/admin`, `database/schema.sql`, `replace_invoice_kv`, `Vercel Cron`, `npm test`, `npm run test:push`, `/api/push/dispatch`, `Row Level Security` / `RLS`, cron schedule `0 8 * * *`.
- **Do not** add non-API uppercase backticked tokens inside `## Environment Variables` (the test asserts every backticked `UPPER_CASE` token in that table is actually read in `api/`).
- Every backticked repo path starting with `api/`, `luminosity/`, `database/`, `tests/`, `admin.html`, `index.html`, `vercel.json`, or `package.json` must exist on disk. Only reference `tests/e2e/` paths that are actually created in this phase.
- Never include JWT-like strings (`eyJ...`), `sb_secret_`, `service_role=...`, `passcode`, or `builds/`.
- Never claim `/admin` is linked from the landing page.

### 5. `tests/_paths.cjs` Stability
**Source:** `tests/_paths.cjs` lines 1–101
- All existing exports (`ROOT`, `VERCEL_JSON`, HTML paths, script lists, `readScripts`, `runScripts`) must stay unchanged. `tests/e2e/server.cjs` imports `ROOT` and `VERCEL_JSON` read-only without needing to edit `tests/_paths.cjs`.

### 6. Phase 15 Loading States & PDF Export Selector Safety
**Source:** `tests/site/loading.test.cjs` lines 105–120, `luminosity/scripts/invoices/export.js` lines 78–103
- E2E assertions can rely on:
  - `.loading-progress-bar[role="progressbar"]` (`#invoiceProgressBar` on Invoices, plus Tracker/Admin equivalents)
  - `.is-loading` / `aria-busy="true"` clearing deterministically after navigation/submit/export
  - `#sheet` unscaled PDF export via vendored `html2pdf.bundle.min.js` with `ignoreElements` excluding `#leftTrackerStrip`, `#slideCurtainLeft`, `#invoiceStatusNotice`, `.loading-progress-bar`, `.sidebar`, `.stage-toolbar`, `.invoice-toast`.

---

## Pattern Assignments & Analogies

### `playwright.config.cjs` (config, batch)
**Analog:** `package.json` (lines 1–21) + repo `.cjs` convention (`tests/_paths.cjs`)
- Export via `module.exports = defineConfig({ ... })`.
- `testDir: './tests/e2e'`, `testMatch: /.*\.spec\.cjs/`.
- `webServer` launches `node tests/e2e/server.cjs` on an isolated localhost port (e.g., `127.0.0.1:4173`) with `reuseExistingServer: !process.env.CI`.
- Two Chromium-only projects (`D-03`):
  - `desktop`: `{ viewport: { width: 1280, height: 800 } }` matching `smoke.spec.cjs`
  - `mobile`: `{ viewport: { width: 390, height: 844 } }` matching `mobile.spec.cjs`
- Use `fullyParallel: false` or `workers: 1` (or isolated per-test storage/contexts) for deterministic offline runs.

### `tests/e2e/server.cjs` (utility / test-server, request-response)
**Analog:** `vercel.json` (lines 1–149) + `tests/_paths.cjs` (`ROOT`, `VERCEL_JSON`)
- **Imports pattern:**
  ```js
  'use strict';

  const http = require('node:http');
  const fs = require('node:fs');
  const path = require('node:path');
  const { ROOT, VERCEL_JSON } = require('../_paths.cjs');
  ```
- Read `vercel.json` once at startup to apply:
  - Exact `redirects` (`301`/`308` Location headers for `/tracker`, `/invoices`, etc.)
  - Exact `rewrites` (`/`, `/admin`, `/luminosity`, `/luminosity/`, `/luminosity/login`, `/luminosity/tracker`, `/luminosity/invoices`) — skip external `/special/*` proxy rewrites in offline mode
  - Exact `headers` matching `/(.*)`, `/luminosity/sw.js`, `/luminosity/manifest.webmanifest`
- Serve files strictly confined to `ROOT` (resolve + verify `target.startsWith(ROOT + path.sep)` to prevent path traversal).
- Proper MIME types for `.html`, `.js`, `.css`, `.svg`, `.png`, `.jpg`, `.webp`, `.json`, `.webmanifest`, `.woff2`.

### `tests/e2e/mocks.cjs` (utility / mock-router, request-response)
**Analog:** `api/config.js` (lines 31–37) + `tests/auth/login.test.cjs` (lines 16–67)
- **Fake constants pattern** (copy style from `tests/auth/login.test.cjs` lines 16–19):
  - `TEST_USER_UUID = '11111111-2222-4333-8444-555555555555'`
  - `FAKE_SUPABASE_URL = 'https://fake-project.supabase.co'`
  - `FAKE_ANON_KEY = 'fake-anon-key'`
- **`GET /api/config` response shape** (copy exact keys from `api/config.js` lines 31–37):
  ```js
  {
    supabaseUrl: FAKE_SUPABASE_URL,
    supabaseAnonKey: FAKE_ANON_KEY,
    configured: true,
    vapidPublicKey: '',
    pushConfigured: false
  }
  ```
- Intercept via Playwright `page.route` (deterministic offline state per test context, zero shared mutable server state):
  - `/api/config`, `/api/auth/login`, `/api/auth/session`, `/api/auth/logout`
  - `/api/admin/session`, `/api/admin/users`
  - `/api/push/subscriptions`, `/api/push/preferences`, `/api/push/test`
  - `https://fake-project.supabase.co/rest/v1/**` (in-memory per-context projects, clients, `invoice_kv` RPC/rows) and `/auth/v1/**`
  - External Google Fonts (`https://fonts.googleapis.com/**`, `https://fonts.gstatic.com/**`) stubbed with empty `200 text/css` / `204` so offline runs never log console errors for unreachable font CDNs.
- In-memory state seeded fresh per test (`D-02`) with realistic, deterministic studio fixtures (user session, projects, clients, kv defaults).

### `tests/e2e/fixtures.cjs` (utility / test-fixture, event-driven)
**Analog:** `tests/tracker/handoff.test.cjs` (`createTrackerHarness`)
- Extend Playwright's `base.test` with a shared fixture that:
  1. Attaches listeners on every `page` for:
     - `page.on('console', msg => ...)` capturing `msg.type() === 'error'`
     - `page.on('pageerror', err => ...)`
     - `document.addEventListener('securitypolicyviolation', ...)` injected via `page.addInitScript` (note: zero inline HTML `<script>` — `addInitScript` runs in Playwright's harness context, though verify it does not trigger CSP itself; fallback/complement by inspecting `console` errors containing `Content Security Policy` or `Refused to`).
  2. Installs `mocks.cjs` routes on the `context`/`page` before navigation.
  3. Asserts zero unexpected console errors, zero uncaught page errors, and zero CSP violations in teardown (`D-06`).
- Provide helper `seedAuthenticatedSession(page, fixtures)` matching the `localStorage` keys documented in project conventions (`luminosity:auth_session`, `luminosity:active_user_id`).

### `tests/e2e/smoke.spec.cjs` (test E2E desktop, request-response)
**Analog:** `tests/tracker/handoff.test.cjs` (lines 200–270, 500–643) + `luminosity/scripts/invoices/export.js` (lines 74–103)
- Covers `D-04` full critical path on `1280×800`:
  1. Login at `/luminosity/login`
  2. Tracker load & project creation/selection at `/luminosity/tracker`
  3. Client creation/verification
  4. **Official Invoice** handoff to `/luminosity/invoices` — assert Phase 15 autofill populates project, client, line item, payment, and pending date cleanly with zero literal `"undefined"` or `"null"` strings (reusing invariants from `tests/tracker/handoff.test.cjs` lines 536–643)
  5. PDF export triggered through the real UI — intercept the Blob/download event produced by vendored `html2pdf.bundle.min.js` and assert a non-empty download whose bytes start with `%PDF-` (or clean completion without errors/fallback warning)
- Covers `D-05` secondary smoke checks:
  - `/` (landing page — loads cleanly, Studio Portal link present, no admin link)
  - `/luminosity/login` (portal)
  - `/admin` (lock screen + mock session unlock, loading states clear, zero CSP violations)

### `tests/e2e/mobile.spec.cjs` (test E2E mobile, request-response)
**Analog:** `tests/site/loading.test.cjs`
- Runs on `390×844` viewport (`D-03`).
- Visits `/`, `/luminosity/login`, `/luminosity/tracker`, `/luminosity/invoices`, and `/admin`.
- Asserts `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow), loading states clear deterministically, zero console errors, zero uncaught page errors, zero CSP violations.

---

## Shared Patterns

### Storage & Session Isolation
- Use fresh Playwright `BrowserContext` per test so `localStorage`, `sessionStorage`, and cookies never leak between tests.
- All fake auth tokens/UUIDs follow `tests/auth/login.test.cjs` (`11111111-2222-4333-8444-555555555555`, `https://fake-project.supabase.co`, `fake-anon-key`).

### Zero-Leak CSP Header Mirroring
- Single source of truth: `vercel.json` is parsed directly by `tests/e2e/server.cjs` — no duplicated CSP string literals in E2E code.

### Reusable Error Gate (`D-06`)
- Every E2E spec imports `{ test, expect }` from `./fixtures.cjs` (never directly from `@playwright/test`), guaranteeing uniform `console.error`, `pageerror`, and CSP-violation failure gates across desktop and mobile specs.

---

## File Ownership Boundaries (for Parallel Execution Plans)

| Plan Slice | Owned Files | Dependencies |
|------------|-------------|--------------|
| **Plan A: Harness & Config** | `package.json`, `playwright.config.cjs`, `tests/e2e/server.cjs`, `tests/e2e/mocks.cjs`, `tests/e2e/fixtures.cjs`, `.gitignore`, `.vercelignore` | None (installs `@playwright/test`, builds offline server + route mocks + error-gate fixtures) |
| **Plan B: Desktop E2E Smoke** | `tests/e2e/smoke.spec.cjs` | Depends on Plan A (`fixtures.cjs`, `mocks.cjs`, `playwright.config.cjs`) |
| **Plan C: Mobile E2E & Docs** | `tests/e2e/mobile.spec.cjs`, `README.md` | Depends on Plan A (`fixtures.cjs`, `playwright.config.cjs`); `README.md` references created `tests/e2e/` paths so `tests/site/readme.test.cjs` stays green |

*Note:* Plan B and Plan C own disjoint files and can execute in parallel after Plan A completes.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `playwright.config.cjs` | config | batch | First browser E2E runner in this repo; follow standard `@playwright/test` CommonJS config syntax with `.cjs` extension. |

## Metadata

**Analog search scope:** `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, `README.md`, `api/config.js`, `luminosity/scripts/invoices/export.js`, `tests/_paths.cjs`, `tests/site/{hygiene,script-order,readme,loading}.test.cjs`, `tests/tracker/handoff.test.cjs`, `tests/invoices/app.test.cjs`, `tests/auth/login.test.cjs`.
**Files scanned:** 15
**Pattern extraction date:** 2027-01-02
