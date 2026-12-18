# Phase 1: Multi-User Auth, Data Isolation & Security Foundation - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Studio administrators can provision isolated user accounts with unique user IDs and securely hashed passwords stored in PostgreSQL (no open self-registration), users can log in through `index.html` using their Studio User ID and password verified server-side, per-user PostgreSQL Row-Level Security (`user_id` + `auth.uid()`) isolates all `projects`, `invoices`, and `studio_kv` records, logout clears session and user-scoped local caches, and client JS/deployment headers remove hardcoded fallback credentials while adding SRI, CSP, Referrer-Policy, and HSTS. (`FIX-01` was already completed in quick task `261216-lwt` and should be verified intact.)

</domain>

<decisions>
## Implementation Decisions

### Auth Architecture & Data Migration
- Use Supabase Auth + Vercel Admin Serverless API (`api/admin/*.js`) so server-issued Supabase Auth JWTs enforce native PostgreSQL `auth.uid() = user_id` RLS and Realtime subscriptions directly, while admin provisioning uses `SUPABASE_SERVICE_ROLE_KEY` on the server — **Reversibility:** one-way — Establishes Supabase `auth.users` identity, JWT issuance, and PostgreSQL `auth.uid() = user_id` RLS policies across all tables
- Migrate `public.studio_kv` to a composite `(user_id, key)` primary key and backfill existing unowned rows in `projects`, `invoices`, and `studio_kv` to the first bootstrap admin/owner UUID before enforcing `NOT NULL` + RLS — **Reversibility:** costly — Alters `studio_kv` primary key, RPC signatures, and `user_id` ownership across persisted studio tables

### Admin Provisioning & Portal UX
- Provision and manage studio user accounts via a dedicated `/admin` page (`admin.html` / `/admin` rewrite in `vercel.json`) backed by a secret/admin-gated `/api/admin/users` Vercel serverless endpoint, keeping `tracker.html` and `invoices.html` UIs uncluttered
- Authenticate users on `index.html` with a Studio User ID handle (e.g. `alex`) + Password mapped cleanly server-side to Supabase Auth accounts (preventing open public self-registration while keeping short memorable studio IDs)

### Decided autonomously
- [Session & Cache] Q: "How should logout clear user data? (AUTH-03)" → Selected: "Clear session token + wipe/namespace user-scoped localStorage keys (projects-data, invoiceApp:*, tombstones/dirty flags) on logout & user mismatch" — isolated to client storage helpers in assets/js/auth.js and assets/js/db.js
- [Supply Chain & Headers] Q: "How should external scripts and HTTP headers be hardened? (SEC-04)" → Selected: "Pin @supabase/supabase-js to an exact version with SRI integrity + crossorigin=anonymous and add Content-Security-Policy, Referrer-Policy, and Strict-Transport-Security in vercel.json" — declarative header and HTML script attribute changes
- [Client Credentials] Q: "How should hardcoded Supabase fallback keys be removed? (SEC-05)" → Selected: "Remove HARDCODED_SUPABASE_URL / HARDCODED_SUPABASE_KEY from assets/js/db.js (and fallback literals in api/config.js when env vars are required) so /api/config supplies runtime public config" — single config lookup path in db.js and api/config.js

### the agent's Discretion
All internal helper names, Supabase user-handle mapping storage (e.g. synthetic domain or `studio_profiles` lookup), admin auth guard UX on `admin.html`, and unit/smoke verification harness choices are at the agent's discretion within the locked architectural boundaries above.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `assets/js/auth.js` (`window.LuminosityAuth`) — Centralizes session checking (`requireSession()`, `isAuthenticated()`, `clearSession()`) across `index.html`, `tracker.html`, and `invoices.html`
- `assets/js/db.js` (`window.StudioDB`) — Manages Supabase client initialization, `/api/config` fetch, offline-first `localStorage` caching, tombstone deletes, and transactional RPC calls
- `api/config.js` — Vercel CommonJS serverless function serving `/api/config`
- `assets/js/tracker-state.js` & `assets/js/tracker-app.js` — Modularized tracker state and boot lifecycle (extracted in quick task `261216-lkf`)

### Established Patterns
- Zero-build static HTML/CSS/ES6+ vanilla JS `'use strict'` IIFE modules (`window.LuminosityAuth`, `window.StudioDB`, `window.TrackerApp`)
- CommonJS serverless handlers (`module.exports = function handler(req, res)`) under `api/`
- Idempotent PostgreSQL DDL and PL/pgSQL RPCs in `supabase-schema.sql`
- Clean URL rewrites and security headers configured in `vercel.json`

### Integration Points
- `index.html` — Portal login form and shutter transition to `tracker.html`
- `tracker.html` & `invoices.html` — Protected entry points loading `auth.js`, pinned `@supabase/supabase-js@2`, and `db.js` in `<head>` / `<body>`
- `supabase-schema.sql` — `projects`, `invoices`, `studio_kv` tables, RLS policies, and the 6 existing transactional RPCs (`next_invoice_seq`, `clear_all_projects`, `replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`)

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches within the chosen Supabase Auth + `/admin` + Studio User ID design.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>
