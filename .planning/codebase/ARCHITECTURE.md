---
last_mapped_commit: 6741d9e56f0dfa3a0446d3ff5d80b65df4c5198d
last_mapped_at: 2026-12-16
---
<!-- refreshed: 2026-12-16 -->
# Architecture

**Analysis Date:** 2026-12-16

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Static Entry Pages & Vercel Routing                  │
│                            `vercel.json`                                │
├───────────────────────┬───────────────────────┬─────────────────────────┤
│   Login Portal        │   Project Tracker     │   Invoice Studio        │
│   `index.html`        │   `tracker.html`      │   `invoices.html`       │
│                       │                       │   `assets/js/invoices.js`│
└──────────┬────────────┴───────────┬───────────┴────────────┬────────────┘
           │                        │                        │
           ▼                        ▼                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 Client Auth & Cloud/Local Persistence                   │
│   `assets/js/auth.js` (`window.LuminosityAuth`)                         │
│   `assets/js/db.js` (`window.StudioDB`)                                 │
└──────────┬────────────────────────┬────────────────────────┬────────────┘
           │                        │                        │
           ▼                        ▼                        ▼
┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐
│  Vercel Config API   │ │  Browser Storage     │ │  Supabase Postgres   │
│  `api/config.js`     │ │  `localStorage` /    │ │  & Realtime          │
│  (`/api/config`)     │ │  `sessionStorage`    │ │  `supabase-schema.sql`│
└──────────────────────┘ └──────────────────────┘ └──────────────────────┘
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

**Overall:** Multi-Page Static Application (MPA) with Client-Side Offline-First Cloud Sync

**Key Characteristics:**
- **Zero-build static architecture:** Pages load vanilla ES6 IIFEs and CDN dependencies (`@supabase/supabase-js@2`, Google Fonts) directly without a bundler, transpiler, or `package.json`.
- **Global namespace modules:** Shared client services attach explicit APIs onto `window` (`window.LuminosityAuth`, `window.StudioDB`) rather than using ES modules (`import`/`export`).
- **Offline-first dual persistence:** Every write updates browser `localStorage` synchronously and mirrors asynchronously to Supabase PostgreSQL (`projects`, `studio_kv`, `invoices`), using a `luminosity_projects_dirty` flag to reconcile offline mutations.
- **Cross-page state handoff:** Navigation between `tracker.html` and `invoices.html` uses full page redirects (`window.location.href`) paired with CSS curtain transitions and an `invoiceApp:incoming_project` payload staged in `localStorage`/`sessionStorage`.

## Layers

**Presentation & Routing Layer (`index.html`, `tracker.html`, `invoices.html`, `assets/css/invoices.css`, `vercel.json`):**
- Purpose: Renders three standalone HTML entry points with clean URL routing via `vercel.json` (`/`, `/tracker`, `/invoices`) plus an external rewrite for `/special/`.
- Location: Root HTML files (`index.html`, `tracker.html`, `invoices.html`) and `assets/css/invoices.css`.
- Contains: Inline styles and markup (`index.html`, `tracker.html`), external stylesheet (`assets/css/invoices.css`), inline DOM event handlers (`window.*`), and PDF/print layouts.
- Depends on: `window.LuminosityAuth`, `window.StudioDB`, `assets/js/invoices.js`, `assets/js/vendor/html2pdf.bundle.min.js`.
- Used by: End users in desktop/mobile browsers.

**Client Session Guard Layer (`assets/js/auth.js`):**
- Purpose: Gates access to `tracker.html` and `invoices.html` using a tab-scoped `sessionStorage` flag (`luminosity:authenticated`).
- Location: `assets/js/auth.js`.
- Contains: `verifyPasscode`, `grantSession`, `clearSession`, `isAuthenticated`, `requireSession`.
- Depends on: `window.sessionStorage` and `window.location.replace('index.html')`.
- Used by: Inline `<head>` scripts in `index.html`, `tracker.html`, and `invoices.html`.

**Application Logic Layer (`tracker.html` inline script, `assets/js/invoices.js`):**
- Purpose: Owns domain state for projects, payment installments, expenses, analytics KPIs, invoice drafts, settings, and history indexes.
- Location: `tracker.html` (lines 1721–3722) and `assets/js/invoices.js`.
- Contains: State arrays/objects, DOM template renderers, filter/sort/KPI calculators, CSV/JSON backup serializers, and PDF export orchestration.
- Depends on: `window.StudioDB` (with direct `localStorage` fallback), `html2pdf`.
- Used by: DOM events and custom `studio:*` events.

**Data & Sync Repository Layer (`assets/js/db.js`):**
- Purpose: Abstracts Supabase CRUD, `localStorage` caching, credential discovery, schema verification, and Supabase Realtime subscriptions.
- Location: `assets/js/db.js`.
- Contains: Projects repository (`loadProjects`, `saveProjects`, `replaceAllProjects`, `clearAllProjects`, `deleteProject`), KV/Invoice repository (`storeGet`, `storeSet`, `storeDelete`, `listAllKeys`, `replaceInvoiceKV`), and migration/backup helpers (`pullCloudToLocal`, `migrateLocalDataToCloud`, `syncStudioBackupToCloud`).
- Depends on: `window.supabase` (CDN `@supabase/supabase-js@2`), `/api/config` (`api/config.js`), and `window.localStorage`.
- Used by: `tracker.html` and `assets/js/invoices.js`.

**Backend & Database Layer (`api/config.js`, `supabase-schema.sql`):**
- Purpose: Exposes public Supabase project credentials at `/api/config` and defines PostgreSQL schema/RLS/Realtime replication.
- Location: `api/config.js`, `supabase-schema.sql`.
- Contains: CommonJS Vercel serverless handler (`module.exports = function handler(req, res)`) and idempotent SQL DDL.
- Depends on: Vercel Node.js runtime environment variables (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, or `NEXT_PUBLIC_*`) and Supabase PostgreSQL.
- Used by: `assets/js/db.js` during `init()`.

## Data Flow

### Primary Request Path (Portal Login → Tracker Boot → Project Mutation)

1. User opens `index.html`, which immediately clears any prior tab session via `window.LuminosityAuth.clearSession()` (`index.html:9`) and renders the passcode form.
2. Submitting the form calls `triggerCinematicLogin()` (`index.html:600`), verifies the passcode via `window.LuminosityAuth.verifyPasscode()` (`assets/js/auth.js:19`), calls `grantSession()` (`assets/js/auth.js:26`), plays the shutter animation, and navigates to `tracker.html` (`index.html:668`).
3. `tracker.html` runs `window.LuminosityAuth.requireSession()` synchronously in `<head>` (`tracker.html:9`), redirecting unauthenticated tabs back to `index.html` (including `pageshow` BFCache restores).
4. `assets/js/db.js` auto-initializes on `DOMContentLoaded` (`assets/js/db.js:1201`), resolves Supabase URL/anon key (`localStorage` override → `GET /api/config` in `api/config.js:3` → hardcoded fallback in `assets/js/db.js:182-183`), creates the Supabase client, runs `verifyCloudSchema()` (`assets/js/db.js:250`), subscribes to `postgres_changes` (`assets/js/db.js:358`), and emits `studio:db-status`.
5. `bootTracker()` (`tracker.html:3694`) renders cached `localStorage` (`projects-data` / `shoots-data`) immediately for optimistic UI, then awaits `loadProjects()` (`tracker.html:1893` → `StudioDB.loadProjects()` at `assets/js/db.js:561`) to flush any `luminosity_projects_dirty` local edits and pull ordered rows from `public.projects`.
6. User edits (project save, status update, payment installment, delete) mutate the in-memory `projects` array and call `saveProjects()` (`tracker.html:1915`), which writes `localStorage` immediately and upserts mapped snake_case rows to Supabase `projects` (`assets/js/db.js:634`).

### Cross-Module Invoice Generation & Dual-Table Sync Flow

1. User triggers "Official Invoice" on a project in `tracker.html`; `window.openInInvoiceGenerator(id)` (`tracker.html:2507`) serializes project metadata, quotation, and paid total into `localStorage` and `sessionStorage` under `invoiceApp:incoming_project` and slides to `invoices.html`.
2. `invoices.html` enforces `window.LuminosityAuth.requireSession()` (`invoices.html:10`), loads `html2pdf.bundle.min.js` (with `cdnjs` fallback at `invoices.html:18-22`), `@supabase/supabase-js@2`, `assets/js/db.js`, and `assets/js/invoices.js`.
3. `init()` in `assets/js/invoices.js:959` reads and clears `invoiceApp:incoming_project` (`assets/js/invoices.js:995-999`), generates a monthly sequential ID (`MON + SEQ(2) + RAND(2)` via `generateInvoiceId()` at `assets/js/invoices.js:113`), populates the form, and binds live preview updates.
4. Saving an invoice calls `saveCurrentInvoiceToHistory()` (`assets/js/invoices.js:629`), writing `invoice-history` and `invoice:<ID>` through `StudioDB.storeSet()` (`assets/js/db.js:824`), which writes `localStorage` (`invoiceApp:<key>`), upserts into `public.studio_kv`, and mirrors `invoice:*` records (excluding `invoice:draft`) into the structured `public.invoices` table via `syncInvoiceToTable()` (`assets/js/db.js:783`).

**State Management:**
- **Projects state:** Held in module-scoped `let projects = []` inside `tracker.html:1752`, persisted as a JSON array in `localStorage` (`projects-data`, `shoots-data`, `projects-data-backup`) and as relational rows in `public.projects`.
- **Invoices & settings state:** Held in module-scoped `settings` and `invoice` objects inside `assets/js/invoices.js:73-94`, persisted as prefixed keys (`invoiceApp:*`) in `localStorage`, mirrored in `public.studio_kv`, and projected into `public.invoices`.
- **Realtime synchronization:** `setupRealtime()` (`assets/js/db.js:358`) listens to `postgres_changes` on `projects` and `studio_kv`, suppresses self-echoes within `SELF_ECHO_WINDOW_MS = 2500` ms (`assets/js/db.js:200`), and dispatches `studio:remote-project-change` and `studio:remote-kv-change` events on `window` (`tracker.html:3348`, `assets/js/invoices.js:977`).

## Key Abstractions

**`window.StudioDB` (`assets/js/db.js:1179`):**
- Purpose: Single repository facade unifying Supabase PostgreSQL access, `localStorage` offline caching, schema validation, and backup restoration.
- Examples: `assets/js/db.js`, consumed in `tracker.html:1896`, `tracker.html:3397`, `assets/js/invoices.js:24`, `assets/js/invoices.js:39`.
- Pattern: Revealing Module / IIFE singleton exposing async methods and a shared `state` object.

**`window.LuminosityAuth` (`assets/js/auth.js:76`):**
- Purpose: Centralizes passcode verification and tab-level session authorization across all three HTML entry points.
- Examples: `assets/js/auth.js`, invoked at `index.html:9`, `index.html:603`, `tracker.html:9`, `invoices.html:10`.
- Pattern: IIFE singleton wrapping `window.sessionStorage`.

**Field Mapping (`mapDbToProject` / `mapProjectToDb` / `buildInvoiceRow` in `assets/js/db.js:503-537, 754-781`):**
- Purpose: Translates camelCase JS domain objects (`startDate`, `expenseItems`, `paymentRecords`, `billName`) to snake_case PostgreSQL columns (`start_date`, `expense_items`, `payment_records`, `bill_name`) and computes invoice totals on write.
- Examples: `assets/js/db.js:503-537`, `assets/js/db.js:754-781`.
- Pattern: Pure mapper functions inside the repository layer.

**Window Event Bus (`studio:*` CustomEvents):**
- Purpose: Decouples `assets/js/db.js` connection/realtime state changes from page-specific UI controllers without direct callbacks.
- Examples: `studio:db-status` (`assets/js/db.js:221`), `studio:remote-project-change` (`assets/js/db.js:367`), `studio:remote-kv-change` (`assets/js/db.js:371`).
- Pattern: Browser `CustomEvent` pub-sub on `window`.

## Entry Points

**Studio Login Portal (`index.html`):**
- Location: `index.html` (served at `/` via `vercel.json:20-21`).
- Triggers: Direct browser navigation, logout links (`tracker.html:1124`, `invoices.html:169`), or `LuminosityAuth.requireSession()` redirects.
- Responsibilities: Clears existing tab session, validates passcode, grants `sessionStorage` token, runs shutter transition, redirects to `tracker.html`.

**Project Tracker & Financial Ledger (`tracker.html`):**
- Location: `tracker.html` (served at `/tracker` via `vercel.json:24-25`).
- Triggers: Login success redirect, slide-back from `invoices.html`, or direct URL navigation (when authenticated).
- Responsibilities: Optimistic boot from `localStorage`, Supabase project sync, Table/Grid/Analytics views, payment ledger, expense tracking, backup import/export.

**Invoice Generator Studio (`invoices.html`):**
- Location: `invoices.html` (served at `/invoices` via `vercel.json:28-29`).
- Triggers: Edge-strip slide or "Official Invoice" handoff from `tracker.html`, or direct URL navigation (when authenticated).
- Responsibilities: Renders A4 invoice editor/preview, manages defaults and invoice database views, generates client-side PDFs via `html2pdf`, syncs `studio_kv` and `invoices`.

**Runtime Config Endpoint (`api/config.js`):**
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

**What happens:** `tracker.html` embeds ~1,075 lines of CSS, ~630 lines of HTML modals/views, and ~2,000 lines of inline JavaScript with `onclick="window.*"` string handlers in a single 3,724-line file.
**Why it's wrong:** Prevents independent caching, code reuse, or modular unit testing, and causes global `window` namespace pollution (`window.openEditProject`, `window.executeDelete`, etc.).
**Do this instead:** Follow the separation pattern used by `invoices.html`, `assets/css/invoices.css`, and `assets/js/invoices.js`—extract CSS into `assets/css/` and JavaScript into `assets/js/` using `addEventListener` delegation instead of inline `onclick` attributes.

### Direct `localStorage` Reads Bypassing `StudioDB`

**What happens:** `tracker.html:3366-3381` (`getInvoiceDatabaseBackup`) and `tracker.html:3697` (`bootTracker`) read `localStorage` directly with hardcoded key prefixes (`'invoiceApp:'`, `'projects-data'`), duplicating key-filtering logic (`TRANSIENT_KV_KEYS`) already defined in `assets/js/db.js:21`.
**Why it's wrong:** If `invoices` or `studio_kv` contain cloud records not yet cached in `localStorage` (e.g., on a fresh browser before visiting `invoices.html`), `getInvoiceDatabaseBackup()` exports an incomplete backup; key changes must also be updated in two places.
**Do this instead:** Route all storage reads, exports, and key enumeration through `window.StudioDB` (`StudioDB.listAllKeys()`, `StudioDB.storeGet()`, `StudioDB.pullCloudToLocal()` in `assets/js/db.js:888, 799, 996`).

### Duplicate Hardcoded Supabase Credentials Across Layers

**What happens:** The fallback Supabase URL and anon key are duplicated verbatim in both `api/config.js:7-8` and `assets/js/db.js:182-183`.
**Why it's wrong:** Rotating or changing the Supabase project requires updating two separate files and redeploying, and overriding via Vercel env vars only takes effect when `fetch('/api/config')` succeeds.
**Do this instead:** Rely on `/api/config` (`api/config.js`) environment variables as the single source of truth in hosted deployments, and configure custom local overrides via `StudioDB.configureCredentials()` (`assets/js/db.js:415`).

## Error Handling

**Strategy:** Graceful degradation with status events, toast/inline notifications, and automatic `localStorage` fallback.

**Patterns:**
- **Cloud degradation:** If Supabase is unreachable, missing `window.supabase`, or missing tables (`err.code === '42P01'` at `assets/js/db.js:261`), `StudioDB` sets `state.status` (`'offline'` or `'error'`), updates `.cloud-status-dot`/`.cloud-status-text` elements, and falls back to `localStorage`.
- **Write resilience:** Failed cloud writes (`saveProjects`, `replaceAllProjects`, `clearAllProjects`, `deleteProject`) set `luminosity_projects_dirty = '1'` (`assets/js/db.js:20`) and return `false` so callers (`tracker.html:1919`, `tracker.html:3630`) warn the user via `showToast(..., 'error')` while preserving local edits for retry on the next `loadProjects()`.
- **Storage sandboxing:** `assets/js/auth.js:27-55`, `assets/js/db.js:202-210`, and `assets/js/invoices.js:13-21` wrap `localStorage` and `sessionStorage` access in `try/catch`, with `assets/js/invoices.js:11` falling back to an in-memory `memoryStore` object.

## Cross-Cutting Concerns

**Logging:** `console.warn` and `console.error` in `assets/js/db.js` for network/Supabase diagnostics, paired with user-facing toast notifications (`showToast` in `tracker.html:1935`) and DOM status badges (`.cloud-status-dot` / `.cloud-status-text` updated by `StudioDB.updateDOMStatusIndicators()` in `assets/js/db.js:228`).
**Validation:** HTML5 input constraints (`required`, `min="0"`, `type="number"`, `type="date"`) plus defensive coercion (`Number(...) || 0`, `escapeHTML` in `tracker.html:1823`, `escapeHtml` in `assets/js/invoices.js:146`, `parseISO` in `assets/js/invoices.js:127`) and JSON backup schema checks in `tracker.html:3512-3521` and `assets/js/invoices.js:569-585`.
**Authentication:** Tab-scoped `sessionStorage` check (`window.LuminosityAuth.requireSession()` in `assets/js/auth.js:61`) executed synchronously in `<head>` of protected pages (`tracker.html:9`, `invoices.html:10`).

---

*Architecture analysis: 2026-12-16*
