<!-- GSD:project-start source:PROJECT.md -->

## Project

**Luminosity**

Luminosity is a static multi-page web application for creative/production studio management, combining a studio login portal (`index.html`), a project & financial ledger tracker (`tracker.html`), and an A4 PDF invoice generator (`invoices.html`) backed by browser `localStorage` and Supabase PostgreSQL (`assets/js/db.js`, `api/config.js`, `supabase-schema.sql`). This milestone hardens and debugs the existing brownfield codebase, replaces the single hardcoded passcode with an admin-provisioned multi-user authentication system with per-user data isolation, and adds key quality-of-life features for daily studio operations.

**Core Value:** Each studio user can securely log in to manage their own projects, clients, payments, expenses, and invoices reliably across desktop and mobile without data loss, leaks, or sync corruption.

### Constraints

- **Deployment Platform:** Must continue running cleanly on Vercel static hosting + Vercel Serverless Functions (`api/*.js`) with Supabase PostgreSQL.
- **Data Integrity:** Existing schema migrations and multi-tenant isolation (`user_id` scoping + RLS) must protect existing data and avoid breaking offline/online sync semantics.
- **No Unapproved Open Access:** User accounts must be provisioned exclusively by an admin; unauthenticated database access must be closed.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages

- JavaScript (ES6+ / ES2017+) - Client-side application logic in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, and inline `<script>` blocks in `index.html` and `tracker.html`
- JavaScript (CommonJS / Node.js) - Serverless configuration endpoint in `api/config.js`
- HTML5 - Multi-page application views in `index.html`, `tracker.html`, and `invoices.html`
- CSS3 - Styling via CSS custom properties, Flexbox, Grid, animations, and `@media print` rules in `assets/css/invoices.css` and inline `<style>` blocks in `index.html` and `tracker.html`
- SQL (PostgreSQL / PL/pgSQL) - Database schema, indexes, role grants, Row Level Security policies, and Realtime publication setup in `supabase-schema.sql`
- JSON - Deployment routing/header config in `vercel.json` and studio data export snapshots in `backups/`

## Runtime

- Browser (modern evergreen browsers supporting ES6+, `fetch`, `localStorage`, `sessionStorage`, Canvas 2D, and `Blob`/`FileReader`)
- Vercel Serverless Node.js runtime (for `api/config.js`, invoked via `GET /api/config`)
- None (zero-dependency static frontend; no `package.json`, build step, or bundler)
- Lockfile: Missing / Not applicable

## Frameworks

- Vanilla Web Platform (no frontend UI framework) - Direct DOM manipulation, custom Web Components/IIFE modules (`window.LuminosityAuth`, `window.StudioDB`), and native CSS styling
- Not detected (no test runner, test suite, or linter configuration present)
- Vercel Static Hosting (`vercel.json` with `"framework": null`, `"buildCommand": null`, `"installCommand": null`, `"outputDirectory": "."`)
- Local static HTTP servers for development (`python3 -m http.server 8000`, `npx serve .`, `php -S localhost:8000`, or VS Code Live Server, documented in `README.md`)

## Key Dependencies

- `@supabase/supabase-js@2` (via jsDelivr CDN in `tracker.html` and `invoices.html`) - PostgreSQL REST queries and Realtime WebSocket subscriptions in `assets/js/db.js`
- `html2pdf.bundle.min.js` (vendored at `assets/js/vendor/html2pdf.bundle.min.js`, with CDN fallback to `html2pdf.js@0.10.1` on `cdnjs.cloudflare.com` in `invoices.html`) - Client-side A4 PDF generation bundling `html2canvas` and `jsPDF`
- Google Fonts (`Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono` in `index.html`, `tracker.html`, and `invoices.html`) - UI and invoice typography

## Configuration

- `api/config.js` reads `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) and `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) from `process.env`, falling back to bundled project defaults
- `assets/js/db.js` also allows runtime credential overrides stored in browser `localStorage` (`luminosity_supabase_url`, `luminosity_supabase_key`, `luminosity_cloud_disabled`)
- No `.env*` files are present in the repository
- `vercel.json` - Configures clean URLs, `/` -> `/index.html`, `/tracker` -> `/tracker.html`, `/invoices` -> `/invoices.html` rewrites, `/special` -> `/special/` redirect and proxy rewrite, and HTTP security/cache headers
- `.vercelignore` - Excludes `.git`, `.planning`, `backups`, `builds`, `README.md`, `LICENSE`, and `supabase-schema.sql` from Vercel deployments
- `.gitignore` - Excludes macOS metadata, IDE folders (`.vscode/`, `.idea/`), and log files
- `supabase-schema.sql` - Manual SQL script executed in the Supabase SQL Editor to provision tables, grants, RLS policies, and Realtime replication

## Platform Requirements

- Any modern browser and a local static file server (`python3`, Node.js, PHP, or VS Code Live Server)
- Optional Vercel CLI / environment for testing `/api/config` locally (when `/api/config` is unavailable, `assets/js/db.js` falls back to its bundled Supabase credentials or local-only storage)
- Vercel static hosting + Serverless Functions (`vercel.json` + `api/config.js`)
- Supabase PostgreSQL project provisioned with `supabase-schema.sql`
- Note: Historical static snapshots also exist under `builds/v1.0/` and `builds/v1.1/` (ignored by `.vercelignore`)

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## Naming Patterns

- Use lowercase single-word or hyphenated names for HTML entry points and top-level assets: `index.html`, `tracker.html`, `invoices.html`, `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `assets/css/invoices.css`.
- Use kebab-case for configuration/schema files and backup snapshots: `supabase-schema.sql`, `vercel.json`, `backups/studio-backup-2026-12-01.json`.
- Place third-party minified bundles under `assets/js/vendor/` (`assets/js/vendor/html2pdf.bundle.min.js`).
- Use `camelCase` for all functions and methods: `verifyPasscode`, `loadProjects`, `renderProjectTableRow`, `generateInvoiceId`, `formatDisplayDate`.
- Prefix boolean predicates with `is` or `has`: `isAuthenticated`, `isCloudDisabled`, `isCompletedAndPaid`, `lsAvailable`.
- Prefix DOM event/UI action helpers with `open`, `close`, `bind`, `render`, `sync`, `update`, or `toggle`: `openPaymentRecorder`, `closeDropletModal`, `bindInvoiceFields`, `renderPreview`, `syncActiveViewUI`, `updateDOMStatusIndicators`, `toggleCompletedProjects`.
- Prefix DB/storage mapping and safe wrappers with `map`, `safe`, `build`, or `ensure`: `mapDbToProject`, `mapProjectToDb`, `safeLSGet`, `buildInvoiceRow`, `ensureReady`, `ensureProjectId`.
- Attach functions called from inline HTML `onclick` attributes or shared across scripts to `window`: `window.LuminosityAuth`, `window.StudioDB`, `window.openEditProject`, `window.slideTransitionToTracker`, `window.triggerCinematicLogin`.
- Use `camelCase` for mutable state and local variables: `currentView`, `editingId`, `initPromise`, `lastLocalProjectWriteAt`.
- Use `UPPER_SNAKE_CASE` for module-level constants, storage keys, lookup tables, and configuration limits: `STUDIO_PASSCODE`, `SESSION_AUTH_KEY`, `STORAGE_PROJECTS_KEY`, `SELF_ECHO_WINDOW_MS`, `DEFAULT_STUDIO_BACKUP`, `PAYMENT_METHODS`, `MONTHS`, `STATUS`, `ICONS`.
- Use `$` and `$$` as DOM query shortcuts inside `tracker.html`:
- Use `camelCase` for JavaScript domain object properties (`startDate`, `endDate`, `paymentRecords`, `expenseItems`, `billName`, `billCompany`, `createdAt`, `updatedAt`).
- Use `snake_case` for PostgreSQL/Supabase table names (`projects`, `invoices`, `studio_kv`) and column names (`start_date`, `expense_items`, `payment_records`, `bill_name`, `saved_at`, `updated_at`), translated explicitly in `mapDbToProject`, `mapProjectToDb`, and `buildInvoiceRow` inside `assets/js/db.js`.
- Use `PascalCase` for ES6 classes when needed (`DustParticle` in `index.html`) and namespace globals (`LuminosityAuth` in `assets/js/auth.js`, `StudioDB` in `assets/js/db.js`).
- Use prefixed string IDs for generated records: `prj_` for projects (`uid()`), `py_` for payment installments (`payUid()`), and `MON + SEQ(2) + RAND(2)` for invoices (`generateInvoiceId()`).
- Use colon-delimited namespaces for `localStorage`/`studio_kv` keys (`invoiceApp:settings`, `invoiceApp:invoice-history`, `invoiceApp:seq:2026-08`, `luminosity:authenticated`).
- Use `kebab-case` for CSS classes and CSS custom properties: `.cloud-status-dot`, `.pay-progress-mini`, `--bg-primary`, `--accent-glow`, `--ease-out`.
- Use `camelCase` for DOM element `id` attributes referenced by JavaScript: `passKey`, `projectsGrid`, `tableBody`, `itemsContainer`, `stageDatabaseView`, `btnExportPdf`.

## Code Style

- No automated formatter (`prettier`, `biome`, `.editorconfig`) is configured in the repository.
- Use 2-space indentation in JavaScript, CSS, and HTML (`assets/js/auth.js`, `assets/js/db.js`, `api/config.js`, `index.html`, `tracker.html`, `invoices.html`).
- Note: `assets/js/invoices.js` and `assets/css/invoices.css` retain deeper indentation on inner blocks from earlier extraction out of inline HTML; keep new code in those files aligned with surrounding blocks or at 2-space increments.
- Use single quotes (`'...'`) for plain JavaScript strings and template literals (`` `...` ``) for interpolation and HTML fragments.
- Always include semicolons at statement ends.
- No linter (`eslint`, `biome`) is configured.
- Always begin script IIFEs with `'use strict';` (or `"use strict";`), as seen in `assets/js/auth.js`, `assets/js/db.js`, `assets/js/invoices.js`, `index.html`, and `tracker.html`.
- Keep all client JavaScript compatible with direct browser execution (ES6+, no bundler, no `import`/`export` syntax in browser files). Use CommonJS (`module.exports = function handler(req, res)`) only in Vercel serverless functions (`api/config.js`).

## Import Organization

- Do not use ES module `import`/`export` in browser scripts. Guard all cross-script dependencies against missing globals:
- Communicate asynchronous state changes between modules via browser `CustomEvent`s on `window` (`studio:db-status`, `studio:remote-project-change`, `studio:remote-kv-change`) rather than direct callbacks.

## Error Handling

- Wrap all `localStorage` and `sessionStorage` access in `try/catch` helpers (`safeLSGet`, `safeLSSet`, `safeLSRemove` in `assets/js/db.js`; `grantSession`/`clearSession`/`isAuthenticated` in `assets/js/auth.js`) so strict browser privacy modes or `file://` sandboxes never crash the app.
- Wrap `JSON.parse` calls in `try/catch` and fall back to safe defaults (`[]`, `null`, or `{}`):
- Implement optimistic local-first persistence in `assets/js/db.js`: write to `localStorage` first, mark dirty (`LS_PROJECTS_DIRTY_KEY`) if cloud sync fails or is offline, and return `boolean` (`true`/`false`) from `saveProjects`, `storeSet`, `deleteProject` rather than throwing.
- Support explicit `options.throwOnError` in `loadProjects(options)` when callers require strict failure propagation (`assets/js/db.js`), while defaulting to local cache fallback for seamless UX.
- Surface errors to users via UI primitives rather than unhandled exceptions:
- Fall back gracefully on export failure: `exportInvoiceAsPDF()` in `assets/js/invoices.js` catches `html2pdf` errors and invokes `printInvoiceCleanly()`.
- Always escape user-supplied strings before injecting into `innerHTML` using `escapeHTML()` (`tracker.html`) or `escapeHtml()` (`assets/js/invoices.js`):

## Logging

- Use `console.warn(...)` for recoverable cloud sync, realtime subscription, `localStorage` write, or PDF export fallbacks (`assets/js/db.js`, `assets/js/invoices.js`).
- Use `console.error(...)` for unexpected Supabase initialization or write failures (`assets/js/db.js`).
- Prefix diagnostic messages with the operation/subsystem name (e.g., `'Supabase storeSet error:'`, `'Failed to initialize Supabase client:'`).
- Never use `console.log` for production debugging; no `console.log` calls exist in application code.

## Comments

- Use uppercase banner dividers to separate logical sections in large files:
- Comment non-obvious browser/UI mechanics (e.g., `// Force reflow so repeated invalid submits replay shake` in `index.html`, `// If there are unsynced local mutations, push them before pulling cloud state` in `assets/js/db.js`).
- Use JSDoc (`/** ... */`) with `@param` and `@returns` tags on shared library entry points (`assets/js/auth.js`) and file-level doc headers (`assets/js/auth.js`, `assets/js/db.js`).

## Function Design

- Prefer short positional parameters for helpers and an optional `options` object for behavioral flags (e.g., `loadProjects(options)` checking `Boolean(options && options.throwOnError)` in `assets/js/db.js`).
- Guard against missing or null inputs early with defensive coercions (`Number(n) || 0`, `String(str || '')`, `Array.isArray(...)`).
- Return structured result objects (`{ success, message }`, `{ count, cloudSynced }`, `{ projectsCount, kvCount }`) for multi-step async workflows (`configureCredentials`, `replaceInvoiceKV`, `migrateLocalDataToCloud` in `assets/js/db.js`).
- Return booleans for simple persistence mutations (`storeSet`, `saveProjects`, `deleteProject`).

## Module Design

- Wrap every browser script in an IIFE `(function (window) { 'use strict'; ... })(window);` (or `(function () { "use strict"; ... })();`) to avoid leaking private state into global scope.
- Expose a single cohesive namespace object per shared module (`window.LuminosityAuth` in `assets/js/auth.js`, `window.StudioDB` in `assets/js/db.js`).
- Export a single `module.exports = function handler(req, res)` function in `api/config.js`.

## SQL & Schema Conventions

- Write PostgreSQL DDL in lowercase (`create table if not exists`, `create index if not exists`, `alter table`) in `supabase-schema.sql`.
- Explicitly qualify objects with `public.` and name indexes `idx_<table>_<column>`.
- Keep migrations idempotent using `if not exists`, `drop policy if exists`, and `do $$ ... end $$;` guards.

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

```text

```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Studio Portal | Passcode authentication UI, particle canvas, shutter transition into tracker | `index.html` |
| Session Guard | Centralized passcode verification and `sessionStorage` tab gating | `assets/js/auth.js` |
| Project Tracker | Project CRUD, multi-installment payments, itemized expenses, KPI analytics, JSON/CSV import/export | `tracker.html` |
| Invoice Studio Shell | Split-pane layout (live A4 invoice preview, database table, right sidebar controls) | `invoices.html` |
| Invoice Engine | Invoice state, monthly sequence ID generation, live preview rendering, PDF export (`html2pdf.js`), backup I/O | `assets/js/invoices.js` |
| Invoice Stylesheet | Print styles, A4 sheet typography, dark sidebar layout, slide-transition curtain | `assets/css/invoices.css` |
| Cloud Sync & Storage Layer | Supabase client lifecycle, schema verification, offline `localStorage` cache, dirty-flag sync, Realtime listeners | `assets/js/db.js` |
| Config Serverless Endpoint | Serves runtime `supabaseUrl` and `supabaseAnonKey` from Vercel env vars with hardcoded fallback | `api/config.js` |
| Database Schema | Defines `projects`, `invoices`, `studio_kv` tables, permissive RLS policies, and Realtime publication | `supabase-schema.sql` |
| Edge Routing & Headers | Clean URL rewrites (`/`, `/tracker`, `/invoices`, `/special/`), security headers | `vercel.json` |

## Pattern Overview

- **Zero-build static architecture:** Pages load vanilla ES6 IIFEs and CDN dependencies (`@supabase/supabase-js@2`, Google Fonts) directly without a bundler, transpiler, or `package.json`.
- **Global namespace modules:** Shared client services attach explicit APIs onto `window` (`window.LuminosityAuth`, `window.StudioDB`) rather than using ES modules (`import`/`export`).
- **Offline-first dual persistence:** Every write updates browser `localStorage` synchronously and mirrors asynchronously to Supabase PostgreSQL (`projects`, `studio_kv`, `invoices`), using a `luminosity_projects_dirty` flag to reconcile offline mutations.
- **Cross-page state handoff:** Navigation between `tracker.html` and `invoices.html` uses full page redirects (`window.location.href`) paired with CSS curtain transitions and an `invoiceApp:incoming_project` payload staged in `localStorage`/`sessionStorage`.

## Layers

- Purpose: Renders three standalone HTML entry points with clean URL routing via `vercel.json` (`/`, `/tracker`, `/invoices`) plus an external rewrite for `/special/`.
- Location: Root HTML files (`index.html`, `tracker.html`, `invoices.html`) and `assets/css/invoices.css`.
- Contains: Inline styles and markup (`index.html`, `tracker.html`), external stylesheet (`assets/css/invoices.css`), inline DOM event handlers (`window.*`), and PDF/print layouts.
- Depends on: `window.LuminosityAuth`, `window.StudioDB`, `assets/js/invoices.js`, `assets/js/vendor/html2pdf.bundle.min.js`.
- Used by: End users in desktop/mobile browsers.
- Purpose: Gates access to `tracker.html` and `invoices.html` using a tab-scoped `sessionStorage` flag (`luminosity:authenticated`).
- Location: `assets/js/auth.js`.
- Contains: `verifyPasscode`, `grantSession`, `clearSession`, `isAuthenticated`, `requireSession`.
- Depends on: `window.sessionStorage` and `window.location.replace('index.html')`.
- Used by: Inline `<head>` scripts in `index.html`, `tracker.html`, and `invoices.html`.
- Purpose: Owns domain state for projects, payment installments, expenses, analytics KPIs, invoice drafts, settings, and history indexes.
- Location: `tracker.html` (lines 1721–3722) and `assets/js/invoices.js`.
- Contains: State arrays/objects, DOM template renderers, filter/sort/KPI calculators, CSV/JSON backup serializers, and PDF export orchestration.
- Depends on: `window.StudioDB` (with direct `localStorage` fallback), `html2pdf`.
- Used by: DOM events and custom `studio:*` events.
- Purpose: Abstracts Supabase CRUD, `localStorage` caching, credential discovery, schema verification, and Supabase Realtime subscriptions.
- Location: `assets/js/db.js`.
- Contains: Projects repository (`loadProjects`, `saveProjects`, `replaceAllProjects`, `clearAllProjects`, `deleteProject`), KV/Invoice repository (`storeGet`, `storeSet`, `storeDelete`, `listAllKeys`, `replaceInvoiceKV`), and migration/backup helpers (`pullCloudToLocal`, `migrateLocalDataToCloud`, `syncStudioBackupToCloud`).
- Depends on: `window.supabase` (CDN `@supabase/supabase-js@2`), `/api/config` (`api/config.js`), and `window.localStorage`.
- Used by: `tracker.html` and `assets/js/invoices.js`.
- Purpose: Exposes public Supabase project credentials at `/api/config` and defines PostgreSQL schema/RLS/Realtime replication.
- Location: `api/config.js`, `supabase-schema.sql`.
- Contains: CommonJS Vercel serverless handler (`module.exports = function handler(req, res)`) and idempotent SQL DDL.
- Depends on: Vercel Node.js runtime environment variables (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, or `NEXT_PUBLIC_*`) and Supabase PostgreSQL.
- Used by: `assets/js/db.js` during `init()`.

## Data Flow

### Primary Request Path (Portal Login → Tracker Boot → Project Mutation)

### Cross-Module Invoice Generation & Dual-Table Sync Flow

- **Projects state:** Held in module-scoped `let projects = []` inside `tracker.html:1752`, persisted as a JSON array in `localStorage` (`projects-data`, `shoots-data`, `projects-data-backup`) and as relational rows in `public.projects`.
- **Invoices & settings state:** Held in module-scoped `settings` and `invoice` objects inside `assets/js/invoices.js:73-94`, persisted as prefixed keys (`invoiceApp:*`) in `localStorage`, mirrored in `public.studio_kv`, and projected into `public.invoices`.
- **Realtime synchronization:** `setupRealtime()` (`assets/js/db.js:358`) listens to `postgres_changes` on `projects` and `studio_kv`, suppresses self-echoes within `SELF_ECHO_WINDOW_MS = 2500` ms (`assets/js/db.js:200`), and dispatches `studio:remote-project-change` and `studio:remote-kv-change` events on `window` (`tracker.html:3348`, `assets/js/invoices.js:977`).

## Key Abstractions

- Purpose: Single repository facade unifying Supabase PostgreSQL access, `localStorage` offline caching, schema validation, and backup restoration.
- Examples: `assets/js/db.js`, consumed in `tracker.html:1896`, `tracker.html:3397`, `assets/js/invoices.js:24`, `assets/js/invoices.js:39`.
- Pattern: Revealing Module / IIFE singleton exposing async methods and a shared `state` object.
- Purpose: Centralizes passcode verification and tab-level session authorization across all three HTML entry points.
- Examples: `assets/js/auth.js`, invoked at `index.html:9`, `index.html:603`, `tracker.html:9`, `invoices.html:10`.
- Pattern: IIFE singleton wrapping `window.sessionStorage`.
- Purpose: Translates camelCase JS domain objects (`startDate`, `expenseItems`, `paymentRecords`, `billName`) to snake_case PostgreSQL columns (`start_date`, `expense_items`, `payment_records`, `bill_name`) and computes invoice totals on write.
- Examples: `assets/js/db.js:503-537`, `assets/js/db.js:754-781`.
- Pattern: Pure mapper functions inside the repository layer.
- Purpose: Decouples `assets/js/db.js` connection/realtime state changes from page-specific UI controllers without direct callbacks.
- Examples: `studio:db-status` (`assets/js/db.js:221`), `studio:remote-project-change` (`assets/js/db.js:367`), `studio:remote-kv-change` (`assets/js/db.js:371`).
- Pattern: Browser `CustomEvent` pub-sub on `window`.

## Entry Points

- Location: `index.html` (served at `/` via `vercel.json:20-21`).
- Triggers: Direct browser navigation, logout links (`tracker.html:1124`, `invoices.html:169`), or `LuminosityAuth.requireSession()` redirects.
- Responsibilities: Clears existing tab session, validates passcode, grants `sessionStorage` token, runs shutter transition, redirects to `tracker.html`.
- Location: `tracker.html` (served at `/tracker` via `vercel.json:24-25`).
- Triggers: Login success redirect, slide-back from `invoices.html`, or direct URL navigation (when authenticated).
- Responsibilities: Optimistic boot from `localStorage`, Supabase project sync, Table/Grid/Analytics views, payment ledger, expense tracking, backup import/export.
- Location: `invoices.html` (served at `/invoices` via `vercel.json:28-29`).
- Triggers: Edge-strip slide or "Official Invoice" handoff from `tracker.html`, or direct URL navigation (when authenticated).
- Responsibilities: Renders A4 invoice editor/preview, manages defaults and invoice database views, generates client-side PDFs via `html2pdf`, syncs `studio_kv` and `invoices`.
- Location: `api/config.js` (served at `/api/config` on Vercel).
- Triggers: `fetch('/api/config')` from `assets/js/db.js:301`.
- Responsibilities: Returns JSON `{ supabaseUrl, supabaseAnonKey, configured: true }` with `s-maxage=60, stale-while-revalidate`.

## Architectural Constraints

- **Threading:** Single-threaded browser main loop; all rendering, JSON/CSV serialization, and `html2pdf` canvas-to-PDF generation run on the UI thread.
- **Global state:** Non-bundled IIFEs communicate exclusively through `window.LuminosityAuth`, `window.StudioDB`, inline `window.*` handlers in `tracker.html` and `assets/js/invoices.js`, and shared `localStorage` keys (`projects-data`, `shoots-data`, `invoiceApp:*`).
- **Circular imports:** None; scripts load via ordered `<script>` tags (`auth.js` → CDN `@supabase/supabase-js@2` → `db.js` → page script).
- **Client-side security boundary:** `assets/js/auth.js` gates UI routes in `sessionStorage` with a client-visible passcode (`'1234'`), and `supabase-schema.sql:84-91` grants permissive `for all to public` RLS access using the public `anon` key (`assets/js/db.js:182-183`, `api/config.js:7-8`); authentication is UI-only and does not restrict API/database access.
- **Static hosting assumptions:** When launched via `file://` or static servers without Vercel functions, `fetch('/api/config')` fails silently (`assets/js/db.js:309-311`) and falls back to hardcoded Supabase credentials in `assets/js/db.js:182-183`.

## Anti-Patterns

### Monolithic Single-File HTML/CSS/JS in `tracker.html`

### Direct `localStorage` Reads Bypassing `StudioDB`

### Duplicate Hardcoded Supabase Credentials Across Layers

## Error Handling

- **Cloud degradation:** If Supabase is unreachable, missing `window.supabase`, or missing tables (`err.code === '42P01'` at `assets/js/db.js:261`), `StudioDB` sets `state.status` (`'offline'` or `'error'`), updates `.cloud-status-dot`/`.cloud-status-text` elements, and falls back to `localStorage`.
- **Write resilience:** Failed cloud writes (`saveProjects`, `replaceAllProjects`, `clearAllProjects`, `deleteProject`) set `luminosity_projects_dirty = '1'` (`assets/js/db.js:20`) and return `false` so callers (`tracker.html:1919`, `tracker.html:3630`) warn the user via `showToast(..., 'error')` while preserving local edits for retry on the next `loadProjects()`.
- **Storage sandboxing:** `assets/js/auth.js:27-55`, `assets/js/db.js:202-210`, and `assets/js/invoices.js:13-21` wrap `localStorage` and `sessionStorage` access in `try/catch`, with `assets/js/invoices.js:11` falling back to an in-memory `memoryStore` object.

## Cross-Cutting Concerns

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
