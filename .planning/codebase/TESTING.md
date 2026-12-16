---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# Testing Patterns

**Analysis Date:** 2026-12-16

## Test Framework

**Runner:**
- Not detected — no automated test runner (`jest`, `vitest`, `playwright`, `cypress`, or `node:test`), `package.json`, or CI test pipeline exists in the repository.

**Assertion Library:**
- Not applicable (no automated test suite).

**Run Commands:**
```bash
# Serve the app locally for manual browser testing (recommended over file://)
python3 -m http.server 8000

# Verify Vercel serverless config endpoint locally when using Vercel CLI
vercel dev
```

## Test File Organization

**Location:**
- No `*.test.*` or `*.spec.*` files exist anywhere in the workspace.
- Archived snapshots for manual data-restore verification live in `backups/` (`backups/studio-backup-2026-08-29.json`, `backups/studio-backup-2026-09-23.json`, `backups/studio-backup-2026-12-01.json`).

**Naming:**
- Not applicable.

**Structure:**
```text
Luminosity/
├── api/config.js                     # Serverless config endpoint (no unit tests)
├── assets/js/
│   ├── auth.js                       # Session & passcode guard (no unit tests)
│   ├── db.js                         # Supabase + localStorage sync layer (no unit tests)
│   └── invoices.js                   # Invoice generator + built-in storage diagnostic
├── backups/*.json                    # Manual JSON backup fixtures for import/restore testing
├── index.html                        # Portal login UI
├── tracker.html                      # Project tracker & financial ledger UI
└── invoices.html                     # Invoice studio UI
```

## Test Structure

**Suite Organization:**
- Not applicable — verification currently relies on runtime self-diagnostics and manual browser testing.

**Built-in Runtime Diagnostics (Implemented Patterns):**
- **LocalStorage write/persistence probe** in `assets/js/invoices.js` (`runPersistenceDiagnostic` and `lsAvailable`):
  ```javascript
  async function runPersistenceDiagnostic() {
    let workingNow = false;
    try {
      const marker = 'ok-' + Date.now();
      localStorage.setItem(STORAGE_PREFIX + 'diagnostic:write-test', marker);
      workingNow = localStorage.getItem(STORAGE_PREFIX + 'diagnostic:write-test') === marker;
    } catch (e) { workingNow = false; }

    const previousLoadMarker = workingNow ? localStorage.getItem(STORAGE_PREFIX + 'diagnostic:last-load') : null;
    if (workingNow) {
      try { localStorage.setItem(STORAGE_PREFIX + 'diagnostic:last-load', String(Date.now())); } catch (e) { }
    }
    return { workingNow, survivedRefresh: !!previousLoadMarker };
  }
  ```
- **Cloud schema verification probe** in `assets/js/db.js` (`verifyCloudSchema`):
  ```javascript
  async function verifyCloudSchema(client) {
    const checks = await Promise.all([
      client.from('projects').select('id').limit(1),
      client.from('studio_kv').select('key').limit(1),
      client.from('invoices').select('id').limit(1)
    ]);

    const labels = ['projects', 'studio_kv', 'invoices'];
    for (let i = 0; i < checks.length; i++) {
      const err = checks[i].error;
      if (err) {
        if (err.code === '42P01' || (err.message && err.message.includes('does not exist'))) {
          const schemaErr = new Error(`Table "${labels[i]}" not found! Please run supabase-schema.sql in your Supabase SQL Editor.`);
          schemaErr.isSchemaMissing = true;
          throw schemaErr;
        }
        throw new Error(`Supabase "${labels[i]}" error: ` + (err.message || 'Connection failed'));
      }
    }
  }
  ```

**Patterns:**
- Transient diagnostic keys (`diagnostic:write-test`, `diagnostic:last-load`, `incoming_project`) are explicitly excluded from cloud sync and backup exports via `TRANSIENT_KV_KEYS` in `assets/js/db.js` and filters in `assets/js/invoices.js` and `tracker.html`.

## Mocking

**Framework:** Not applicable.

**Patterns:**
- In-memory fallback store exists in `assets/js/invoices.js` (`memoryStore`) when `window.StudioDB` is absent and `localStorage` is blocked.
- Offline/local-only mode in `assets/js/db.js` can be triggered via `window.StudioDB.configureCredentials('', '')`, which sets `luminosity_cloud_disabled = '1'` and bypasses Supabase network calls.

**What to Mock (when adding automated tests):**
- `window.localStorage` / `window.sessionStorage` for storage-blocked and cross-session state tests.
- `window.supabase.createClient` and `fetch('/api/config')` in `assets/js/db.js` to test offline fallback, dirty-flag recovery (`luminosity_projects_dirty`), and `verifyCloudSchema` error handling without hitting live Supabase.
- `html2pdf` and `window.print` in `assets/js/invoices.js` to test PDF export and print fallback behavior.

**What NOT to Mock (when adding automated tests):**
- Pure calculation and mapping logic (`mapDbToProject`, `mapProjectToDb`, `buildInvoiceRow`, `getProjectPaidTotal`, `getProjectExpensesTotal`, `filterAndSortIndex`, `escapeHtml`).

## Fixtures and Factories

**Test Data:**
- Embedded seed dataset `DEFAULT_STUDIO_BACKUP` in `assets/js/db.js` (4 projects + `settings` + sequence counters + sample invoice `JUL0171`).
- Item and record factories exist in application code:
  ```javascript
  // assets/js/invoices.js
  function newItem() {
    return { key: Math.random().toString(36).slice(2, 9), description: '', qty: 1, price: 0 };
  }

  // tracker.html
  function uid() { return 'prj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function payUid() { return 'py_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  ```

**Location:**
- `backups/` contains full JSON studio backups (`backups/studio-backup-2026-08-29.json`, `backups/studio-backup-2026-09-23.json`, `backups/studio-backup-2026-12-01.json`) that can be imported via the Data & CSV modal in `tracker.html` or the Database tab in `invoices.html`.

## Coverage

**Requirements:** None enforced (0% automated test coverage).

**View Coverage:**
```bash
# Not configured — no test runner or coverage tool is installed
```

## Test Types

**Unit Tests:**
- Not used. Core business logic in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `api/config.js`, and `tracker.html` has no automated unit test coverage.

**Integration Tests:**
- Not used. Supabase persistence (`assets/js/db.js`), Vercel runtime config (`api/config.js`), and cross-page handoff (`invoiceApp:incoming_project` from `tracker.html` to `invoices.html`) are verified manually in the browser.

**E2E Tests:**
- Not used.

## Common Patterns

**Async Testing:**
- Not applicable in automated form. Production async flows (`assets/js/db.js`, `assets/js/invoices.js`, `tracker.html`) use `async/await` and `Promise.all`; if introducing Node/Vitest/Playwright tests, preserve `window.LuminosityAuth`, `window.StudioDB`, and `CustomEvent` (`studio:db-status`, `studio:remote-project-change`, `studio:remote-kv-change`) boundaries.

**Error Testing:**
- Not applicable in automated form. Manual error verification covers:
  - Entering invalid passcode on `index.html` (triggers shake animation and `#loginError` alert).
  - Opening `tracker.html` or `invoices.html` directly in a fresh tab without session auth (redirects to `index.html` via `LuminosityAuth.requireSession()`).
  - Running under `file://` or private browsing to verify `localStorage` fallback diagnostics in `invoices.html`.

---

*Testing analysis: 2026-12-16*
