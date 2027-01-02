---
phase: "13"
slug: "security-hardening"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-30"
---

# Phase 13 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register authored at plan time (`13-01/02/03-PLAN.md`). Audited independently against implemented code and full test suite (`npm test`) by `gsd-security-auditor`. The SUMMARY files carry no Threat Flags.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser / untrusted client -> `POST /api/auth/login` | Untrusted credentials and HTTP forwarding headers cross into serverless auth handler | Studio User ID, password, client IP headers |
| Browser (`/admin`) -> `POST /api/admin/session` | Untrusted admin secret submission and IP headers cross into server verification and lockout | Admin secret key, client IP headers |
| Browser (`/admin`) -> `/api/admin/users` & `GET /api/admin/session` | Signed `HttpOnly` session cookie crosses back on every admin API request | HMAC-SHA256 signed session cookie |
| Browser DOM / JS -> Browser storage | Compromised script or extension must have zero access to `ADMIN_SECRET_KEY` or session token | DOM state, `sessionStorage`, `localStorage` |
| `api/_lib/lockout.js` -> Supabase PostgreSQL (`public.auth_lockouts`) | Serverless function reads/writes lockout state using `service_role` credentials | Lockout keys, failure counts, expiry timestamps |
| `anon` / `authenticated` PostgREST clients -> `public.auth_lockouts` | Studio users hold Supabase JWTs and must never read, modify, or clear lockout counters | PostgREST / RPC requests |
| Browser HTML/DOM -> JavaScript engine | Browser parses HTML pages and enforces `Content-Security-Policy` over executable scripts | HTML documents, static JS assets |
| Third-party CDN -> Browser execution context | Eliminated: all vendor libraries (`supabase-js`, `html2pdf`) are self-hosted | None (boundary closed) |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|----------|-------------|-----------------------|--------|
| T-13-01 | Spoofing | `api/auth/login.js` | high | mitigate | `api/auth/login.js:76-86,106-111,122` & `api/_lib/lockout.js:6-8`: checks `login:<studioUserId>:<ip>` lockout before `/auth/v1/token`, returns `429` + `Retry-After` after 5 failures for 15 minutes, records on `400`/`401`, clears on success | closed |
| T-13-02 | Repudiation | `api/_lib/lockout.js` (`getClientIp`) | high | mitigate | `api/_lib/lockout.js:22-33`: prefers `x-vercel-forwarded-for` before `x-forwarded-for`, `x-real-ip`, and socket address; normalizes `::ffff:`, lowercases, and truncates to 64 chars | closed |
| T-13-03 | Elevation of privilege | `database/schema.sql` (`public.auth_lockouts`, `record_auth_failure`) | high | mitigate | `database/schema.sql:885-888,901,961-962`: RLS enabled with zero policies, `revoke all ... from anon, public, authenticated` on table and RPC, granted exclusively to `service_role`, `set search_path = public` | closed |
| T-13-04 | Denial of service | `api/_lib/lockout.js` against unmigrated live DB | medium | mitigate | `api/_lib/lockout.js:61-70,109-118,146-154`: fails open with `console.error` on `PGRST205`/`42P01`/network error; verified in `tests/auth/login.test.cjs` | closed |
| T-13-05 | Tampering | `public.record_auth_failure` concurrent attempts | high | mitigate | `database/schema.sql:907-951`: atomic single-statement `insert into public.auth_lockouts ... on conflict (lock_key) do update ... returning *` eliminates read-modify-write race conditions | closed |
| T-13-06 | Elevation of privilege | `vercel.json` CSP & all 5 HTML pages | high | mitigate | `vercel.json:77` enforces `script-src 'self';`; all 5 inline `<script>` blocks removed/externalized (`core/clear-session.js`, `core/require-session.js`, `portal/app.js`); 0 inline `<script>`, 0 `on*=` handlers, 0 `javascript:` URLs across all 5 HTML pages | closed |
| T-13-07 | Tampering | `tracker.html`, `invoices.html`, `luminosity/scripts/vendor/supabase.min.js` | high | mitigate | `@supabase/supabase-js@2.120.1` self-hosted at `luminosity/scripts/vendor/supabase.min.js` (SHA-384 `V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ` verified); `cdnjs` fallback deleted from `invoices.html`; CDN hosts removed from pages and `vercel.json` CSP | closed |
| T-13-08 | Tampering | `tests/site/script-order.test.cjs` | medium | mitigate | `tests/site/script-order.test.cjs:170-244` enforces zero inline scripts, zero `on*=` handlers, self-hosted script sources across all 5 pages, pinned `supabase.min.js` SHA-384, and exact `script-src 'self'` in `vercel.json` | closed |
| T-13-09 | Information disclosure | `style-src 'unsafe-inline'` in `vercel.json` | low | accept | AR-13-01 | closed |
| T-13-10 | Information disclosure | `luminosity/scripts/admin/*` & `Set-Cookie` | high | mitigate | `api/_lib/admin-session.js:169-177` emits `HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=1800; Secure`; `luminosity/scripts/admin/{state,users,app}.js` hold zero `sessionStorage`/`localStorage` secret helpers and clear input on unlock/lock (`app.js:35`, `users.js:103`) | closed |
| T-13-11 | Tampering | `api/_lib/admin-session.js` | high | mitigate | `api/_lib/admin-session.js:34-126`: HKDF-SHA256 domain-separated signing key (`luminosity:admin-session:v1`), HMAC-SHA256 over base64url `{ v, iat, exp, jti }`, `crypto.timingSafeEqual` verification, expiry and 60s skew checks | closed |
| T-13-12 | Elevation of privilege | `api/admin/users.js` & `api/admin/session.js` | high | mitigate | `api/admin/users.js:4,447-452` enforces cookie-only auth via `verifyAdminSessionCookie` (0 `x-admin-secret` references across repo); `api/admin/session.js:55-76` enforces 5-failure / 15-minute lockout via `api/_lib/lockout.js` before `isValidAdminSecret` | closed |
| T-13-13 | Tampering | `/api/admin/*` CSRF surface | high | mitigate | `api/_lib/admin-session.js:172,180` sets `SameSite=Strict; Path=/api/admin`; `api/admin/session.js:9` and `api/admin/users.js:435` emit `Cache-Control: no-store`; mutating routes parse JSON bodies via `readJsonBody` | closed |
| T-13-14 | Information disclosure | Admin logout & key rotation (`api/admin/session.js`) | medium | mitigate | `api/admin/session.js:14-17` & `api/_lib/admin-session.js:7,34-43,179-185`: `DELETE /api/admin/session` clears cookie immediately (`Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`), 30-minute TTL, and HKDF binding invalidates all tokens when `ADMIN_SECRET_KEY` rotates | closed |
| T-13-SC | Tampering | npm/pip/cargo installs | low | accept | AR-13-02 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above `workflow.security_block_on` (`high`) count toward `threats_open`*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-13-01 | T-13-09 | `style-src 'unsafe-inline'` is explicitly out of scope per `.planning/REQUIREMENTS.md` (pages rely heavily on inline styles) | `13-02-PLAN.md` threat model & `REQUIREMENTS.md` | 2026-12-30 |
| AR-13-02 | T-13-SC | Phase 13 installs zero packages (`package.json` unchanged); `node:crypto` is built-in and vendored `supabase.min.js` matches pinned SHA-384 digest | `13-01/02/03-PLAN.md` threat models | 2026-12-30 |

---

## Operational Notes

- **Live Supabase SQL Migration:** Re-run `database/schema.sql` (idempotent) in Supabase Dashboard -> SQL Editor after deploy so Section 11 (`public.auth_lockouts`, RLS, grants, and `public.record_auth_failure`) is active on the live project. Until applied, `api/_lib/lockout.js` logs `console.error` and fails open (T-13-04).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 15 | 15 | 0 | `gsd-security-auditor` (L1 configured, L2/L3 verified, `npm test` green) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30
