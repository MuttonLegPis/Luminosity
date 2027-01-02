# Phase 16: Live Browser E2E Safety Net - Context

**Gathered:** 2027-01-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Establish a repeatable Playwright browser E2E smoke suite verifying the core studio workflow end-to-end (`login → tracker → client → invoice → PDF export`) with zero unexpected console errors, zero CSP violations, and zero production data mutation before larger `v0.2.0-alpha` UI/branding changes.

Requirements covered: `E2ET-01`, `E2ET-02`.

</domain>

<decisions>
## Implementation Decisions

### Backend & Data Isolation
- **D-01:** Run the E2E suite completely offline and deterministically against an isolated local static server and mocked `/api/*` + Supabase Auth/PostgREST/Realtime endpoints (via Playwright `page.route` and/or local mock server handlers). No real credentials, no network access to production Supabase, and zero production data mutation.
- **D-02:** Seed realistic, deterministic studio fixtures (user session, projects, clients, kv defaults) per test run so every run starts from a clean, reproducible state and leaves zero lingering state.

### Browsers & Viewports
- **D-03:** Target Chromium only (reusing local Playwright browser cache when available). Include a desktop viewport project (`1280×800`) for the primary full-workflow smoke suite plus a mobile viewport project (`390×844`) for a focused mobile smoke pass verifying Phase 14's responsive layouts load cleanly with zero horizontal overflow, console errors, or CSP violations.

### Workflow & Assertion Depth
- **D-04:** Primary desktop E2E flow covers the full critical path end-to-end: login at `/luminosity/login` → Tracker load & project creation/selection at `/luminosity/tracker` → Client creation/verification → **Official Invoice** handoff to `/luminosity/invoices` (asserting Phase 15 autofill populates project/client/line-item/payment/pending-date cleanly with zero `"undefined"`/`"null"` strings) → PDF export triggered through the real UI (verifying `html2pdf` runs and produces a valid non-empty PDF download or clean export completion without errors).
- **D-05:** Also verify secondary smoke checks across `/` (landing), `/luminosity/login` (portal), `/admin` (lock screen + mock session unlock), ensuring Phase 15 loading states clear deterministically and zero inline scripts or CSP blocks occur.
- **D-06:** Attach a shared page fixture/helper on every E2E test that captures `console` (`error` level), `pageerror`, and `securitypolicyviolation` events across every visited screen and fails the test on any unexpected console error, uncaught exception, or CSP violation.

### Harness, CSP & Repo Hygiene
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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project & Requirements
- `.planning/ROADMAP.md` — Phase 16 goal, dependencies, and success criteria
- `.planning/REQUIREMENTS.md` — `E2ET-01` and `E2ET-02` definitions
- `.planning/STATE.md` — Current project decisions and Phase 15 completion state

### Deployment, CSP & Routing
- `vercel.json` — Exact CSP header (`script-src 'self'`), rewrites (`/`, `/admin`, `/luminosity/login`, `/luminosity/tracker`, `/luminosity/invoices`), redirects, and SW/manifest headers
- `.gitignore` — Ignore rules for build/test artifacts (must keep existing secret rules untouched)
- `.vercelignore` — Deployment exclusions (must keep existing rules without `!` negations)

### Test & Hygiene Contracts
- `package.json` — Existing `npm test` scripts and `engines.node >=22`
- `tests/_paths.cjs` — Shared path registry and script load-order constants
- `tests/site/hygiene.test.cjs` — Static hygiene/CSP invariants that must continue passing
- `tests/site/readme.test.cjs` — README accuracy assertions to keep green when updating `README.md`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `vercel.json` — Single source of truth for rewrites, redirects, and security/CSP headers; the local E2E static server can read `vercel.json` directly so headers never drift.
- `luminosity/scripts/vendor/supabase.min.js` and `luminosity/scripts/vendor/html2pdf.bundle.min.js` — Already self-hosted under `luminosity/scripts/vendor/`, so the app runs offline with zero script CDNs.
- `%LOCALAPPDATA%\ms-playwright` — Local Playwright browser cache already exists on this machine.

### Established Patterns
- Strict CommonJS (`.cjs` for tests/config because `package.json` has no `"type": "module"`).
- Strict `script-src 'self'` CSP — zero inline `<script>` blocks, zero `on*=` handlers, zero CDN script hosts.
- Node native test runner (`node --test`) powers `npm test` across 7 domain suites (`push`, `site`, `core`, `invoices`, `tracker`, `admin`, `auth`).
- `tests/site/hygiene.test.cjs` and `tests/site/readme.test.cjs` enforce repo hygiene and documentation accuracy automatically.

### Integration Points
- `package.json` (`devDependencies`, `scripts.test:e2e`)
- `.gitignore` and `.vercelignore`
- `README.md`
- `tests/e2e/*` and `playwright.config.cjs`

</code_context>

<specifics>
## Specific Ideas

- User asked for recommended defaults on all 4 gray areas.
- Keep existing `npm test` suites untouched and green.
- Ensure zero production data mutation and strict `script-src 'self'` CSP enforcement throughout.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 16-live-browser-e2e-safety-net*
*Context gathered: 2027-01-02*
