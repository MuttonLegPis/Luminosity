---
phase: 16-live-browser-e2e-safety-net
reviewed: 2027-01-02T10:30:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - playwright.config.cjs
  - tests/e2e/server.cjs
  - tests/e2e/mocks.cjs
  - tests/e2e/fixtures.cjs
  - tests/e2e/smoke.spec.cjs
  - tests/e2e/mobile.spec.cjs
  - package.json
  - .gitignore
  - .vercelignore
  - README.md
findings:
  critical: 0
  warning: 6
  info: 6
  total: 12
status: issues_found
---

# Phase 16: Code Review Report

**Reviewed:** 2027-01-02T10:30:00Z
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

Reviewed all Phase 16 E2E infrastructure, Playwright specs, configuration, ignore files, and documentation updates (`playwright.config.cjs`, `tests/e2e/{server,mocks,fixtures,smoke.spec,mobile.spec}.cjs`, `package.json`, `.gitignore`, `.vercelignore`, and `README.md`), cross-referenced against `vercel.json`, `api/config.js`, `luminosity/scripts/admin/{users,app}.js`, and `tests/site/hygiene.test.cjs`.

Overall the suite is well-structured, strictly offline, follows repo conventions (`.cjs`, `'use strict';`, zero inline scripts, pinned `@playwright/test`), and keeps `tests/e2e/` separated from the browser-free `npm test` suite. No critical vulnerabilities were found. However, adversarial review surfaced **6 Warnings** (1 High, 5 Medium — including a synchronous `fs.stat` crash on null-byte URLs, keep-alive shutdown hang, sticky `allowExpected401` masking subsequent 401s, unvalidated `MOCK_ADMIN_SECRET` in the mock `/api/admin/session` handler, `networkidle` flakiness risk, and `seedAuthenticatedSession` re-seeding on subsequent navigations) and **6 Info** items (Low/Info — dead code, duplicate route branch, mock fidelity, hardcoded secret literal, dotfile exposure if `E2E_HOST` is overridden, and stale README metadata).

*(Note: `~/.gemini/antigravity/gsd-core/references/necessity-review.md` was not present in this environment, so `necessity:` scoring is omitted from frontmatter.)*

## Narrative Findings (AI reviewer)

## High

### WR-01: Unhandled null-byte URL crashes `server.cjs` synchronously (`ERR_INVALID_ARG_VALUE`)

**Severity:** high (Warning)
**File:** `tests/e2e/server.cjs:99,152`
**Issue:** `decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname)` decodes `%00` into a literal `\0` character. Passing that path to `fs.stat(resolved, ...)` throws **synchronously** in Node.js 22 (`ERR_INVALID_ARG_VALUE: The argument 'path' must be a string, Uint8Array, or URL without null bytes`) instead of passing an error to the callback, crashing the entire E2E static server process.
**Fix:** Reject null bytes right after decoding (returning `400 Bad Request`):
```js
try {
  pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
} catch {
  res.statusCode = 400;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Bad Request');
  return;
}
if (pathname.includes('\0')) {
  res.statusCode = 400;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Bad Request');
  return;
}
```

## Medium

### WR-02: `allowExpected401` is sticky for the whole page lifetime and never asserts the 401 occurred

**Severity:** medium (Warning)
**File:** `tests/e2e/fixtures.cjs:12-30,77-84`
**Issue:** `allowExpected401(page, '/api/admin/users')` adds a substring to a per-`page` `Set` and never removes it. Once enabled in a test (e.g., for initial unauthenticated `/admin` bootstrap), **every** subsequent 401 on `/api/admin/users` (including an unexpected 401 *after* unlocking the console, or regressions in cookie attachment) is silently swallowed. Additionally:
1. `loc.includes(sub)` matches substrings anywhere in the URL (e.g., query params or `/api/admin/users-extra`), not just the pathname.
2. There is no verification that an allowed 401 actually fired (leaving stale allowlist calls unnoticed).
**Fix:** Track a one-shot expected count or pathname-scoped matcher, and remove/consume each entry when matched (optionally returning a `clear()` helper or asserting consumption after a block):
```js
function allowExpected401(page, urlPath, count = 1) {
  let map = expected401ByPage.get(page);
  if (!map) {
    map = new Map();
    expected401ByPage.set(page, map);
  }
  map.set(urlPath, (map.get(urlPath) || 0) + count);
}

function isAllowedExpected401(page, text, locationUrl) {
  if (!EXPECTED_401_RE.test(text)) return false;
  const map = expected401ByPage.get(page);
  if (!map || map.size === 0) return false;
  let pathname = '';
  try { pathname = new URL(locationUrl).pathname; } catch { return false; }
  const remaining = map.get(pathname) || 0;
  if (remaining <= 0) return false;
  if (remaining === 1) map.delete(pathname);
  else map.set(pathname, remaining - 1);
  return true;
}
```

### WR-03: `server.cjs` `shutdown()` can hang on HTTP keep-alive connections

**Severity:** medium (Warning)
**File:** `tests/e2e/server.cjs:187-191`
**Issue:** `server.close(...)` in Node.js waits for open HTTP/1.1 keep-alive sockets (which Chromium keeps alive) before invoking its callback. On `SIGINT`/`SIGTERM`, `server.cjs` can hang until Playwright forcefully terminates it.
**Fix:** Close idle/active connections and add a short fallback timer (or call `server.closeAllConnections()` after `server.close()`):
```js
function shutdown() {
  const timer = setTimeout(function onTimeout() {
    process.exit(0);
  }, 2000);
  timer.unref();
  server.close(function onClosed() {
    clearTimeout(timer);
    process.exit(0);
  });
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
}
```

### WR-04: Mock `/api/admin/session` unlocks on any secret and leaves `MOCK_ADMIN_SECRET` unused

**Severity:** medium (Warning)
**File:** `tests/e2e/mocks.cjs:7,448-460`
**Issue:** `POST /api/admin/session` unconditionally sets `state.adminUnlocked = true` without inspecting `req.postData()` against `MOCK_ADMIN_SECRET`. Meanwhile `MOCK_ADMIN_SECRET` is exported from `mocks.cjs:584` but unused in `mocks.cjs`, `smoke.spec.cjs`, and `mobile.spec.cjs` (both specs hardcode `'e2e-admin-secret'`). A regression where the UI sends an empty or malformed secret field would still pass both tests.
**Fix:** Validate the posted secret against `MOCK_ADMIN_SECRET` (returning `401` on mismatch), and import `MOCK_ADMIN_SECRET` in `smoke.spec.cjs` and `mobile.spec.cjs`:
```js
const body = safeJsonParse(req.postData()) || {};
if (body.secret !== MOCK_ADMIN_SECRET) {
  return fulfillJson(
    route,
    401,
    { error: 'Invalid admin secret key.' },
    { 'Cache-Control': 'no-store' }
  );
}
state.adminUnlocked = true;
```

### WR-05: `seedAuthenticatedSession` uses `addInitScript` which re-seeds session on every future navigation

**Severity:** medium (Warning)
**File:** `tests/e2e/fixtures.cjs:40-61`
**Issue:** When called before the first `page.goto()` (the standard usage in `mobile.spec.cjs`), `isHttpOrigin` is `false`, so `seedAuthenticatedSession` installs `page.addInitScript(...)`. Because `addInitScript` executes on **every** subsequent navigation/reload in that page context, any future test that seeds a session and then exercises logout + reload will have its cleared session silently re-injected.
**Fix:** Either document this constraint clearly or guard the init script with a `window.name` / one-shot flag (e.g., only seed once per tab unless already seeded) — or perform the seed via `page.evaluate` after navigating to a same-origin static URL first.

### WR-06: `mobile.spec.cjs` relies on `{ waitUntil: 'networkidle' }` on every route

**Severity:** medium (Warning)
**File:** `tests/e2e/mobile.spec.cjs:19,26,35,45,63`
**Issue:** Every `page.goto` in `mobile.spec.cjs` uses `{ waitUntil: 'networkidle' }`. Playwright discourages `networkidle` for SPA/realtime apps because long-lived connections or retries can make tests flaky or slow. The tracker, invoices, and admin tests already assert concrete DOM readiness (`#trackerProgressBar`, `#invoiceProgressBar`, `#btnExportPdf`, `#adminProgressBar`), making `networkidle` unnecessary.
**Fix:** Use the default `load` wait (matching `smoke.spec.cjs`) and rely on explicit Playwright web-first assertions for hydration readiness.

## Low / Info

### IN-01: Redundant ternary returning `saved` in both branches

**Severity:** info (Info)
**File:** `tests/e2e/mocks.cjs:258`
**Issue:** `return fulfillJson(route, wantsRepresentation ? 200 : 201, wantsRepresentation ? saved : saved, CORS_HEADERS);` evaluates to `saved` regardless of `wantsRepresentation`.
**Fix:** Simplify to `return fulfillJson(route, wantsRepresentation ? 200 : 201, saved, CORS_HEADERS);` (or return `null` when `!wantsRepresentation` if matching strict PostgREST `return=minimal` semantics).

### IN-02: Duplicate/unreachable RPC dispatch branch in `installE2EMocks`

**Severity:** info (Info)
**File:** `tests/e2e/mocks.cjs:540-552`
**Issue:** Handler 10 registers `${MOCK_SUPABASE_URL}/rest/v1/rpc/**`, and handler 11 registers `${MOCK_SUPABASE_URL}/rest/v1/*` with an inner `if (url.pathname.startsWith('/rest/v1/rpc/'))` check. Because Playwright `*` does not cross `/`, the inner `if` branch in handler 11 is dead duplicate code.
**Fix:** Remove the duplicate `if (url.pathname.startsWith('/rest/v1/rpc/'))` block in handler 11.

### IN-03: `wantsObject` returns HTTP `200` with `null` instead of `406` on empty result

**Severity:** low (Info)
**File:** `tests/e2e/mocks.cjs:237,255,286,295,310`
**Issue:** When `Accept: application/vnd.pgrst.object+json` (Supabase `.single()`) finds zero rows, real PostgREST responds with `406 Not Acceptable` (`PGRST116`), whereas the mock returns `200` with `null`. That difference could hide error-handling bugs in future tests.
**Fix:** Return `406` with `{ code: 'PGRST116', message: 'The result contains 0 rows' }` when `wantsObject && !rows[0]`.

### IN-04: `PATCH /api/admin/users` mock merges raw request body (including `password`/`userId`) into `state.adminUsers`

**Severity:** low (Info)
**File:** `tests/e2e/mocks.cjs:505`
**Issue:** `state.adminUsers[idx] = { ...state.adminUsers[idx], ...body };` copies arbitrary request fields (including plaintext `password` on password resets or `userId`) into the user row object.
**Fix:** Only merge known safe fields (`isActive`, `displayName`) onto `state.adminUsers[idx]`.

### IN-05: `server.cjs` serves dotfiles/excluded repo files if `E2E_HOST` is overridden

**Severity:** low (Info)
**File:** `tests/e2e/server.cjs:9,143-150`
**Issue:** `isInsideRoot(resolved)` prevents traversal outside `ROOT`, and `HOST` defaults safely to `'127.0.0.1'`. However, if someone sets `E2E_HOST=0.0.0.0`, `server.cjs` would serve dotfiles (like `.env`) or `database/schema.sql` inside `ROOT`.
**Fix:** Reject path segments starting with `.` (or return `403` for dotfiles) and/or log a warning when `HOST !== '127.0.0.1' && HOST !== 'localhost'`.

### IN-06: Stale version and omitted `smoke.spec.cjs` in `README.md`

**Severity:** info (Info)
**File:** `README.md:1,102`
**Issue:**
1. Line 1 still reads `(v0.1.2)` while `package.json` is `"version": "0.1.4"`.
2. Line 102 lists `(tests/e2e/mocks.cjs, tests/e2e/fixtures.cjs, tests/e2e/mobile.spec.cjs)` and omits `tests/e2e/smoke.spec.cjs`.
**Fix:** Update the heading version to `v0.1.4` and include `tests/e2e/smoke.spec.cjs` in the E2E summary sentence.

---

_Reviewed: 2027-01-02T10:30:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
