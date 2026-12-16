---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# External Integrations

**Analysis Date:** 2026-12-16

## APIs & External Services

**Backend-as-a-Service (BaaS):**
- Supabase - Cloud PostgreSQL persistence, PostgREST CRUD operations, and live multi-device synchronization
  - SDK/Client: `@supabase/supabase-js@2` loaded via `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2` in `tracker.html` and `invoices.html`, wrapped by `window.StudioDB` in `assets/js/db.js`
  - Auth: Project `anon` key fetched at runtime from `/api/config` (`api/config.js` reading `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`), overridden via `localStorage` keys (`luminosity_supabase_url`, `luminosity_supabase_key`), or resolved from bundled fallback constants (`HARDCODED_SUPABASE_URL`, `HARDCODED_SUPABASE_KEY`) in `assets/js/db.js`

**CDN & Font Services:**
- jsDelivr (`cdn.jsdelivr.net`) - Serves `@supabase/supabase-js@2` in `tracker.html` and `invoices.html`
- cdnjs (`cdnjs.cloudflare.com`) - Fallback CDN for `html2pdf.js/0.10.1/html2pdf.bundle.min.js` in `invoices.html` if `assets/js/vendor/html2pdf.bundle.min.js` fails to define `html2pdf`
- Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) - Serves `Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, and `JetBrains Mono` in `index.html`, `tracker.html`, and `invoices.html`

**External Rewrite Proxy:**
- GitHub Pages (`https://MuttonLegPis.github.io/Birthday-assignment/`) - Proxied via Vercel rewrites for `/special/` and `/special/:path*` in `vercel.json` with caching disabled (`x-vercel-enable-rewrite-caching: 0`, `Cache-Control: no-store, no-cache, must-revalidate`)

## Data Storage

**Databases:**
- Supabase PostgreSQL (`public` schema defined in `supabase-schema.sql`)
  - Connection: `SUPABASE_URL` + `SUPABASE_ANON_KEY` via `window.supabase.createClient` in `assets/js/db.js`
  - Client: `@supabase/supabase-js@2` (`window.StudioDB`)
  - Tables:
    - `public.projects` - Shoot/project records, dates, deliverables, quotation `payment`, `expenses`, `expense_items` (jsonb), `status`, `payment_records` (jsonb), and timestamps
    - `public.invoices` - Structured invoice records (`id`, `date`, `bill_*`, `project`, `items` jsonb, `discount`, `advance`, `total`, `saved_at`, `updated_at`)
    - `public.studio_kv` - Key-value store for studio settings (`settings`), monthly sequence counters (`seq:YYYY-MM`), drafts (`invoice:draft`), individual invoice payloads (`invoice:<id>`), and `invoice-history`
  - Realtime: `supabase_realtime` publication enabled for `projects`, `invoices`, and `studio_kv` in `supabase-schema.sql`; `assets/js/db.js` subscribes to `postgres_changes` on `projects` and `studio_kv` via channel `luminosity-live-sync` (suppressing self-echoes within `SELF_ECHO_WINDOW_MS = 2500`)

**File Storage:**
- Local browser storage & client-side file import/export only (`localStorage`, `sessionStorage`, `Blob` + `URL.createObjectURL` for JSON/CSV/PDF downloads, and `FileReader` for JSON backup restore and logo image data URLs in `tracker.html` and `assets/js/invoices.js`)
- `localStorage` keys: `projects-data`, `shoots-data`, `projects-data-backup`, `invoiceApp:*`, `luminosity_projects_dirty`, `luminosity_cloud_disabled`, `luminosity_supabase_url`, `luminosity_supabase_key`
- `sessionStorage` keys: `luminosity:authenticated` (`assets/js/auth.js`) and `invoiceApp:incoming_project` (tracker-to-invoice handoff in `tracker.html` and `assets/js/invoices.js`)

**Caching:**
- Optimistic `localStorage` read/write cache in `assets/js/db.js` with dirty-flag sync (`luminosity_projects_dirty`) for offline resilience
- HTTP edge cache header on `api/config.js`: `Cache-Control: s-maxage=60, stale-while-revalidate`

## Authentication & Identity

**Auth Provider:**
- Custom client-side passcode gate (`window.LuminosityAuth` in `assets/js/auth.js`)
  - Implementation: Compares entered passcode against `STUDIO_PASSCODE` in `assets/js/auth.js` and stores `'true'` in `sessionStorage` under `luminosity:authenticated`; `requireSession()` in `tracker.html` and `invoices.html` redirects unauthenticated tabs to `index.html`
- Supabase access uses anonymous key auth (`auth: { persistSession: false }` in `assets/js/db.js`) with permissive RLS policies (`for all to public using (true) with check (true)`) granted to `anon`, `authenticated`, and `service_role` in `supabase-schema.sql`

## Monitoring & Observability

**Error Tracking:**
- None (client-side `console.error` / `console.warn` only)

**Logs:**
- Browser console logging (`assets/js/db.js`, `assets/js/invoices.js`)
- Live connection status UI pills updated via `studio:db-status` `CustomEvent` and `.cloud-status-dot` / `.cloud-status-text` DOM selectors in `assets/js/db.js`, `tracker.html`, and `invoices.html`

## CI/CD & Deployment

**Hosting:**
- Vercel (configured via `vercel.json` with clean URL rewrites and security headers `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, plus serverless endpoint `api/config.js`)

**CI Pipeline:**
- None detected in repository (no `.github/workflows/` or CI config files)

## Environment Configuration

**Required env vars:**
- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) - Optional in Vercel if relying on fallback in `api/config.js` / `assets/js/db.js`
- `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) - Optional in Vercel if relying on fallback in `api/config.js` / `assets/js/db.js`

**Secrets location:**
- Vercel project environment variables (consumed by `api/config.js`); fallback Supabase URL/anon key and studio passcode are embedded directly in `api/config.js`, `assets/js/db.js`, and `assets/js/auth.js`

## Webhooks & Callbacks

**Incoming:**
- None (`api/config.js` is a read-only GET configuration endpoint)

**Outgoing:**
- None (real-time updates use Supabase Realtime WebSockets rather than webhooks)

---

*Integration audit: 2026-12-16*
