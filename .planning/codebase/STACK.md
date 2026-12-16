---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# Technology Stack

**Analysis Date:** 2026-12-16

## Languages

**Primary:**
- JavaScript (ES6+ / ES2017+) - Client-side application logic in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, and inline `<script>` blocks in `index.html` and `tracker.html`
- JavaScript (CommonJS / Node.js) - Serverless configuration endpoint in `api/config.js`
- HTML5 - Multi-page application views in `index.html`, `tracker.html`, and `invoices.html`
- CSS3 - Styling via CSS custom properties, Flexbox, Grid, animations, and `@media print` rules in `assets/css/invoices.css` and inline `<style>` blocks in `index.html` and `tracker.html`

**Secondary:**
- SQL (PostgreSQL / PL/pgSQL) - Database schema, indexes, role grants, Row Level Security policies, and Realtime publication setup in `supabase-schema.sql`
- JSON - Deployment routing/header config in `vercel.json` and studio data export snapshots in `backups/`

## Runtime

**Environment:**
- Browser (modern evergreen browsers supporting ES6+, `fetch`, `localStorage`, `sessionStorage`, Canvas 2D, and `Blob`/`FileReader`)
- Vercel Serverless Node.js runtime (for `api/config.js`, invoked via `GET /api/config`)

**Package Manager:**
- None (zero-dependency static frontend; no `package.json`, build step, or bundler)
- Lockfile: Missing / Not applicable

## Frameworks

**Core:**
- Vanilla Web Platform (no frontend UI framework) - Direct DOM manipulation, custom Web Components/IIFE modules (`window.LuminosityAuth`, `window.StudioDB`), and native CSS styling

**Testing:**
- Not detected (no test runner, test suite, or linter configuration present)

**Build/Dev:**
- Vercel Static Hosting (`vercel.json` with `"framework": null`, `"buildCommand": null`, `"installCommand": null`, `"outputDirectory": "."`)
- Local static HTTP servers for development (`python3 -m http.server 8000`, `npx serve .`, `php -S localhost:8000`, or VS Code Live Server, documented in `README.md`)

## Key Dependencies

**Critical:**
- `@supabase/supabase-js@2` (via jsDelivr CDN in `tracker.html` and `invoices.html`) - PostgreSQL REST queries and Realtime WebSocket subscriptions in `assets/js/db.js`
- `html2pdf.bundle.min.js` (vendored at `assets/js/vendor/html2pdf.bundle.min.js`, with CDN fallback to `html2pdf.js@0.10.1` on `cdnjs.cloudflare.com` in `invoices.html`) - Client-side A4 PDF generation bundling `html2canvas` and `jsPDF`

**Infrastructure:**
- Google Fonts (`Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono` in `index.html`, `tracker.html`, and `invoices.html`) - UI and invoice typography

## Configuration

**Environment:**
- `api/config.js` reads `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) and `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) from `process.env`, falling back to bundled project defaults
- `assets/js/db.js` also allows runtime credential overrides stored in browser `localStorage` (`luminosity_supabase_url`, `luminosity_supabase_key`, `luminosity_cloud_disabled`)
- No `.env*` files are present in the repository

**Build:**
- `vercel.json` - Configures clean URLs, `/` -> `/index.html`, `/tracker` -> `/tracker.html`, `/invoices` -> `/invoices.html` rewrites, `/special` -> `/special/` redirect and proxy rewrite, and HTTP security/cache headers
- `.vercelignore` - Excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, and `supabase-schema.sql` from Vercel deployments
- `.gitignore` - Excludes macOS metadata, IDE folders (`.vscode/`, `.idea/`), and log files
- `supabase-schema.sql` - Manual SQL script executed in the Supabase SQL Editor to provision tables, grants, RLS policies, and Realtime replication

## Platform Requirements

**Development:**
- Any modern browser and a local static file server (`python3`, Node.js, PHP, or VS Code Live Server)
- Optional Vercel CLI / environment for testing `/api/config` locally (when `/api/config` is unavailable, `assets/js/db.js` falls back to its bundled Supabase credentials or local-only storage)

**Production:**
- Vercel static hosting + Serverless Functions (`vercel.json` + `api/config.js`)
- Supabase PostgreSQL project provisioned with `supabase-schema.sql`
- Note: Historical static snapshots also exist under `builds/v1.0/` and `builds/v1.1/` (ignored by `.vercelignore`)

---

*Stack analysis: 2026-12-16*
