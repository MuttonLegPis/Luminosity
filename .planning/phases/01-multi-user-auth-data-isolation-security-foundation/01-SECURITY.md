---
phase: "01"
slug: "multi-user-auth-data-isolation-security-foundation"
status: secured
asvs_level: 1
block_on: high
threats_open: 0
reviewed_at: "2026-12-16T16:47:48Z"
---

# Phase 1: Security Audit Report

**Phase:** 01 — Multi-User Auth, Data Isolation & Security Foundation
**Verdict:** `SECURED`
**ASVS Level:** 1
**Block On:** `high`
**Threats Open:** `0` (`11/11` mitigate threats CLOSED; `1` low-severity `accept` risk `T-01-SC` logged below)

## Threat Verification

| Threat ID | Category | Severity | Disposition | Status | Evidence |
|-----------|----------|----------|-------------|--------|----------|
| T-01-01 | Spoofing | high | mitigate | CLOSED | `api/auth/login.js` (`/auth/v1/token?grant_type=password`, `401` invalid, `403` disabled), `api/auth/session.js` (`/auth/v1/user` Bearer check & refresh rotation), `assets/js/auth.js` (`verifyServerSession` forcing `logout()` on `401`/`403`, zero `STUDIO_PASSCODE`), `assets/js/tracker-app.js`, `assets/js/invoices.js`, `supabase-schema.sql` |
| T-01-02 | Information Disclosure | high | mitigate | CLOSED | `supabase-schema.sql` revokes `anon, public` on schema, tables, sequences, and functions; enables RLS and enforces `auth.uid() = user_id` on `projects`, `invoices`, `studio_kv`, `studio_profiles`; all 6 RPCs guard `auth.uid() is null` |
| T-01-03 | Information Disclosure | high | mitigate | CLOSED | `api/config.js` reads env vars only and returns HTTP `500` when missing; `assets/js/db.js` fetches `/api/config` exclusively with zero hardcoded Supabase credentials or `localStorage` overrides and zero `DEFAULT_STUDIO_BACKUP` |
| T-01-04 | Tampering | high | mitigate | CLOSED | `supabase-schema.sql` enforces `user_id uuid not null default auth.uid()`, composite PKs `(user_id, key)` on `studio_kv` and `(user_id, id)` on `projects`/`invoices`, and `auth.uid()` checks + composite conflict targets in all 6 RPCs |
| T-01-05 | Elevation of Privilege | critical | mitigate | CLOSED | `api/admin/users.js` gates all methods with `x-admin-secret` verified via `crypto.timingSafeEqual` over SHA-256 digests against `process.env.ADMIN_SECRET_KEY`; `SUPABASE_SERVICE_ROLE_KEY` never exposed to client HTML/JS |
| T-01-06 | Spoofing | high | mitigate | CLOSED | `admin.html` stores admin secret only in tab-scoped `sessionStorage['luminosity:admin_secret']` after server `200`, sends `x-admin-secret` on every request, clears on `lockConsole()` and HTTP `401` |
| T-01-07 | Tampering / XSS | medium | mitigate | CLOSED | `admin.html` and `api/admin/users.js` enforce `STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/`; `admin.html` uses `escapeHTML()`, delegated `data-*` click listeners, and `.textContent` |
| T-01-08 | Repudiation / Orphan Data | medium | mitigate | CLOSED | `api/admin/users.js` deletes newly created `auth.users` record if `studio_profiles` insert fails (`POST`), and rolls back `auth.users` `ban_duration`/`user_metadata` if `studio_profiles` update fails (`PATCH`) |
| T-01-09 | Tampering (Supply Chain) | high | mitigate | CLOSED | `tracker.html` and `invoices.html` pin `@supabase/supabase-js@2.120.1` with SHA-384 `integrity` and `crossorigin="anonymous"`; `invoices.html` pins `html2pdf.js@0.10.1` fallback with SHA-384 `integrity` |
| T-01-10 | Information Disclosure | high | mitigate | CLOSED | `assets/js/tracker-app.js` and `assets/js/invoices.js` run `ensureUserCacheIsolation()` before `localStorage` reads; `assets/js/auth.js` namespaces keys per `user_id` and clears session + cache on `logout()` |
| T-01-11 | Spoofing / Downgrade | medium | mitigate | CLOSED | `vercel.json` sets `Strict-Transport-Security`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy` (`object-src 'none'`, `frame-ancestors 'self'`, `form-action 'self'`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`) |
| T-01-SC | Tampering | low | accept | CLOSED (Accepted) | Zero-build static repo has no `package.json`/build-time installs; serverless functions use Node built-ins only; CDN scripts use SHA-384 SRI or vendored bundles |

## Accepted Risks Log

| Threat ID | Risk | Severity | Justification |
|-----------|------|----------|---------------|
| T-01-SC | Build-time package manager supply chain (`npm`/`pip`/`cargo`) | low | Zero-build static repository uses no `package.json` or build-time `npm`/`pip`/`cargo` installs; serverless functions (`api/*.js`) use only Node.js built-ins (`crypto`, `fetch`), and browser CDN libraries are pinned with SHA-384 SRI (`T-01-09`) or vendored (`assets/js/vendor/html2pdf.bundle.min.js`). |

## Unregistered Flags

None.
