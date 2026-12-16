# Walking Skeleton — Luminosity

**Phase:** 1
**Generated:** 2026-12-16

## Capability Proven End-to-End

> An admin provisions a Studio User ID account via `/admin`, that user logs in through `index.html` via server-verified `POST /api/auth/login`, and reads/writes only their own `projects`, `invoices`, and `studio_kv` records in `tracker.html` / `invoices.html` enforced by PostgreSQL `auth.uid() = user_id` RLS, then logs out with full cache isolation.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Zero-build static HTML5 / CSS3 / vanilla ES6+ `'use strict'` IIFE modules + Vercel CommonJS Serverless Functions (`api/*.js`) | Preserves existing zero-bundler deployment model on Vercel (`framework: null`) while moving authentication and admin provisioning off the client. |
| Data layer | Supabase PostgreSQL (`public.projects`, `public.invoices`, `public.studio_kv`, `public.studio_profiles`) with `user_id uuid references auth.users(id)` and composite PK `(user_id, key)` on `studio_kv` | Native PostgreSQL Row-Level Security (`auth.uid() = user_id`) and Realtime RLS enforcement isolate every user's rows at the database engine level. |
| Auth | Supabase Auth (`auth.users` + synthetic email `${studioUserId}@users.luminosity.internal`) + Vercel `/api/auth/*` and `/api/admin/users` (guarded by `ADMIN_SECRET_KEY` + `SUPABASE_SERVICE_ROLE_KEY`) | Keeps short memorable Studio User IDs on `index.html`, blocks public self-registration, issues real Supabase Auth JWTs, and enforces server-side verification. |
| Deployment target | Vercel static hosting + Node.js Serverless Functions with pinned SRI scripts and strict CSP/Referrer-Policy/HSTS headers (`vercel.json`) | Eliminates hardcoded fallback Supabase keys (`SEC-05`), pins supply-chain scripts (`SEC-04`), and configures `/api/config` + `/admin` rewrites cleanly. |
| Directory layout | Root HTML entry points (`index.html`, `admin.html`, `tracker.html`, `invoices.html`), `assets/js/*.js` IIFE namespaces (`LuminosityAuth`, `StudioDB`, `TrackerApp`), `api/{config,auth/*,admin/*}.js`, and `supabase-schema.sql` | Matches established brownfield structure and keeps admin provisioning separated from daily workspace UIs. |

## Stack Touched in Phase 1

- [x] Routing & headers — `/`, `/tracker`, `/invoices`, `/admin`, `/api/config`, `/api/auth/*`, `/api/admin/users` in `vercel.json`
- [x] Database — `studio_profiles`, `user_id` columns + backfill, composite `(user_id, key)` PK on `studio_kv`, strict `auth.uid() = user_id` RLS, and `user_id`-scoped transactional RPCs in `supabase-schema.sql`
- [x] API & Auth — server-side `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, CRUD `/api/admin/users`, and env-only `/api/config`
- [x] UI & Client Isolation — `index.html` (Studio User ID + Password), `admin.html` (Admin Gate + User Provisioning Console), `assets/js/auth.js`, `assets/js/db.js`, `tracker.html` / `assets/js/tracker-app.js`, `invoices.html` / `assets/js/invoices.js`
- [x] Local verification — Node.js CommonJS API smoke tests + syntax/integrity/schema checks against local static server (`python3 -m http.server` / Vercel dev)

## Out of Scope (Deferred to Later Slices)

> Anything that is *not* in the Phase 1 skeleton. Future phases build directly on this auth and `user_id` RLS contract without re-litigating Phase 1.

- Removing remaining inline `onclick="..."` DOM handlers in `tracker.html` / `assets/js/tracker-render.js` / `assets/js/tracker-modals.js` and `logoDataUrl` XSS hardening (Phase 2: `SEC-01`, `SEC-02`)
- Offline delete tombstones hardening, atomic invoice sequence / CSV export fixes, and view render optimizations (Phase 2: `FIX-02`..`FIX-11`, `SEC-03`)
- User-scoped `clients` table and shoot/delivery reminders (Phase 3: `QOL-01`, `QOL-02`)
- Mobile responsive layouts, cross-page draft handoff resilience, and UI audio feedback (Phase 4: `QOL-03`..`QOL-05`)

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this authenticated, `user_id`-isolated skeleton without altering its architectural decisions:

- Phase 2: Harden sync reliability, transactional persistence, CSV/PDF exports, and remaining inline/XSS surfaces (`FIX-02`..`FIX-11`, `SEC-01`..`SEC-03`)
- Phase 3: Add `user_id`-scoped Client Directory (`public.clients` with `auth.uid() = user_id` RLS) and Shoot Reminders (`QOL-01`, `QOL-02`)
- Phase 4: Optimize mobile layouts, cross-page navigation draft handoff, and configurable UI audio (`QOL-03`..`QOL-05`)
