---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
# Codebase Structure

**Analysis Date:** 2026-12-16

## Directory Layout

```text
Luminosity/
├── api/                         # Vercel serverless functions
│   └── config.js                # GET /api/config runtime Supabase config endpoint
├── assets/                      # Shared active client CSS, JS, images, and vendor libs
│   ├── css/
│   │   └── invoices.css         # Stylesheet for Invoice Studio (`invoices.html`)
│   ├── images/
│   │   └── logo-dark.png        # Studio brand mark used across portal, tracker, invoices
│   └── js/
│       ├── auth.js              # Portal passcode & `sessionStorage` guard (`LuminosityAuth`)
│       ├── db.js                # Supabase + `localStorage` sync repository (`StudioDB`)
│       ├── invoices.js          # Invoice Generator engine, preview, PDF & DB UI logic
│       └── vendor/
│           └── html2pdf.bundle.min.js  # Bundled client-side PDF generator
├── backups/                     # Reference JSON backup snapshots (excluded from Vercel deploy)
├── builds/                      # Historical static release archives (`v1.0/`, `v1.1/`, excluded from deploy)
│   ├── v1.0/                    # Legacy v1.0 snapshot
│   └── v1.1/                    # Legacy v1.1 snapshot
├── .planning/                   # Planning and codebase documentation artifacts
│   └── codebase/                # Generated codebase analysis docs
├── index.html                   # Entry point 1: Executive Studio Portal (login)
├── tracker.html                 # Entry point 2: Project Tracker, Financial Ledger & Analytics
├── invoices.html                # Entry point 3: Invoice Generator Studio
├── supabase-schema.sql          # PostgreSQL DDL, grants, RLS policies, and Realtime setup
├── vercel.json                  # Vercel static hosting config, clean URLs, rewrites, headers
├── .vercelignore                # Files/directories excluded from Vercel deployments
├── .gitignore                   # OS and IDE ignore rules
├── LICENSE                      # MIT License
└── README.md                    # Legacy project documentation (predates Supabase & passcode updates)
```

## Directory Purposes

**Root (`/`):**
- Purpose: Hosts the three primary HTML entry points, Vercel deployment configuration, SQL schema, and project metadata.
- Contains: HTML pages (`index.html`, `tracker.html`, `invoices.html`), `vercel.json`, `.vercelignore`, `supabase-schema.sql`, `README.md`, `LICENSE`.
- Key files: `index.html`, `tracker.html`, `invoices.html`, `vercel.json`, `supabase-schema.sql`.

**`api/`:**
- Purpose: Serverless API routes deployed by Vercel alongside static assets.
- Contains: Node.js CommonJS HTTP handler(s).
- Key files: `api/config.js`.

**`assets/`:**
- Purpose: Shared static resources referenced by the root HTML entry points.
- Contains: Subdirectories `css/`, `js/`, `js/vendor/`, and `images/`.
- Key files: `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `assets/css/invoices.css`, `assets/images/logo-dark.png`.

**`assets/js/vendor/`:**
- Purpose: Third-party client libraries vendored locally for offline/direct-launch reliability.
- Contains: Minified vendor bundle(s).
- Key files: `assets/js/vendor/html2pdf.bundle.min.js`.

**`backups/`:**
- Purpose: Stored `.json` studio backup snapshots (`studio-backup-YYYY-MM-DD.json`) for manual restore/testing.
- Contains: JSON exports matching the `projects` + `invoicesData` backup schema.
- Key files: `backups/studio-backup-2026-12-01.json`, `backups/studio-backup-2026-09-28.json`.

**`builds/`:**
- Purpose: Archived earlier iterations (`v1.0/`, `v1.1/`) of the standalone HTML/JS app before Supabase integration and refactoring.
- Contains: Unreferenced legacy HTML/CSS/JS/PNG snapshots (`shoot_tracker.html`, `invoiceGeneratorLuminavFilms.*`, `login.html`).
- Key files: `builds/v1.0/`, `builds/v1.1/`.

## Key File Locations

**Entry Points:**
- `index.html`: Studio portal login screen (`/` via `vercel.json`)
- `tracker.html`: Project tracker, payment ledger, expenses, analytics, backup center (`/tracker` via `vercel.json`)
- `invoices.html`: Invoice generator, live A4 preview, defaults, and invoice archive (`/invoices` via `vercel.json`)
- `api/config.js`: Vercel serverless config endpoint (`/api/config`)

**Configuration:**
- `vercel.json`: Static framework settings (`framework: null`, `outputDirectory: "."`), clean URLs, rewrites (`/`, `/tracker`, `/invoices`, `/special/`), security headers (`X-Content-Type-Options`, `X-Frame-Options`)
- `.vercelignore`: Excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, `supabase-schema.sql` from Vercel production bundles
- `supabase-schema.sql`: Supabase PostgreSQL table definitions (`projects`, `invoices`, `studio_kv`), indexes, grants, RLS policies, Realtime publication

**Core Logic:**
- `assets/js/auth.js`: Passcode verification and `sessionStorage` tab gating (`window.LuminosityAuth`)
- `assets/js/db.js`: Supabase client init, Realtime sync, project/KV/invoice repositories, and bundled `DEFAULT_STUDIO_BACKUP` (`window.StudioDB`)
- `assets/js/invoices.js`: Invoice form bindings, A4 sheet rendering, sequence ID generator, PDF export, JSON backup I/O
- `tracker.html`: Inline `<style>` and `<script>` implementing all project tracker views, modals, calculations, and CSV/JSON export

**Testing:**
- Not detected (no test runner config, test directory, or `*.test.*`/`*.spec.*` files exist in the repository).

## Naming Conventions

**Files:**
- Active root pages: lowercase single-word `.html` (`index.html`, `tracker.html`, `invoices.html`)
- Active shared modules & stylesheets: lowercase single-word `.js` / `.css` (`auth.js`, `db.js`, `invoices.js`, `invoices.css`)
- Vendor bundles: retain upstream filename in `assets/js/vendor/` (`html2pdf.bundle.min.js`)
- Backup exports: `studio-backup-YYYY-MM-DD.json` in `backups/`

**Directories:**
- Lowercase plural nouns for asset/archive groups (`api/`, `assets/`, `backups/`, `builds/`, `images/`) and standard short tech names (`css/`, `js/`, `vendor/`).

**Storage Keys & IDs:**
- `localStorage` / `sessionStorage`: colon-delimited namespaces (`luminosity:authenticated`, `invoiceApp:settings`, `invoiceApp:seq:YYYY-MM`, `invoiceApp:invoice:<ID>`, `invoiceApp:invoice-history`, `invoiceApp:invoice:draft`, `invoiceApp:incoming_project`) and kebab/snake keys (`projects-data`, `shoots-data`, `luminosity_projects_dirty`).
- Domain IDs: `prj_<base36>` for projects (`tracker.html:1820`), `py_<base36>` for payment installments (`tracker.html:1821`), `<MON><SEQ2><RAND2>` for invoices (`assets/js/invoices.js:113`).

## Where to Add New Code

**New Feature (Tracker Domain — views, modals, financial metrics):**
- Primary code: `tracker.html` (or extract new modules into `assets/js/<feature>.js` and `assets/css/<feature>.css` and include via `<script>` / `<link>` before the inline page script)
- Persistence extensions: `assets/js/db.js` (`window.StudioDB`) and `supabase-schema.sql` if new columns or tables are required

**New Feature (Invoice Studio — templates, export formats, settings):**
- Primary code: `assets/js/invoices.js`, markup in `invoices.html`, styles in `assets/css/invoices.css`
- Settings/KV keys: Persist through `storeGet()` / `storeSet()` in `assets/js/invoices.js` (backed by `StudioDB` and `studio_kv`)

**New Page / Route:**
- Implementation: Create `<page>.html` in repository root, guard `<head>` with `assets/js/auth.js` (`LuminosityAuth.requireSession()`), include `assets/js/db.js` if data-backed, and add a clean-URL rewrite in `vercel.json`

**New Serverless API Route:**
- Implementation: Add `api/<endpoint>.js` exporting a CommonJS handler `module.exports = function handler(req, res)`

**Shared Client Utilities / Services:**
- Shared helpers: Add IIFE module `assets/js/<name>.js` attaching to `window.<Name>` and load it via `<script src="assets/js/<name>.js"></script>` in the target HTML pages

## Special Directories

**`builds/`:**
- Purpose: Historical release snapshots (`builds/v1.0/`, `builds/v1.1/`) kept for reference.
- Generated: No (manual snapshots).
- Committed: Yes, but excluded from Vercel deployments via `.vercelignore`. Do not edit when changing active application behavior.

**`backups/`:**
- Purpose: Reference JSON studio backups for manual import/restore.
- Generated: Exported from the app UI (`tracker.html` / `invoices.html`).
- Committed: Yes, excluded from Vercel deployments via `.vercelignore`.

**`.planning/`:**
- Purpose: GSD planning and codebase mapping documentation.
- Generated: Yes (by GSD tooling).
- Committed: Yes (excluded from Vercel deployments via `.vercelignore`).

---

*Structure analysis: 2026-12-16*
