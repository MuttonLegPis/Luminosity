# Phase 3: Client Directory & Shoot Reminders - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Studio users can create, search, edit, and delete personal client profiles (`name`, `company`, `email`, `phone`, `notes`/billing details) scoped strictly to their account (`user_id`), link/auto-populate saved clients when creating or editing projects in Tracker and invoices in Invoice Studio (`QOL-01`), and view, configure lead times for, and dismiss/acknowledge upcoming and overdue shoot and delivery reminders in Tracker (`QOL-02`).

</domain>

<decisions>
## Implementation Decisions

### Client Data Model & Linking
- Add a dedicated `public.clients` table with composite `(user_id, id)` primary key, `auth.uid() = user_id` PostgreSQL RLS, and Realtime replication, plus nullable `client_id` columns on `public.projects` and `public.invoices`, backed by user-namespaced `localStorage` cache (`clients-data`) and delete tombstones in `StudioDB` — **Reversibility:** costly — Alters PostgreSQL schema (`supabase-schema.sql`), `StudioDB` repository API, and project/invoice serialization shapes

### Client Directory & Shoot Reminders UI
- Present Client Management (`QOL-01`) as a dedicated `Clients` view tab in Tracker's header alongside Table, Grid, and Analytics, paired with a saved-client selector inside the Tracker Project Modal and Invoice Studio Bill-To panel
- Present Shoot & Delivery Reminders (`QOL-02`) via a Header Bell button with unread/active count badge that opens a Reminders Tray listing overdue and upcoming shoots/deliveries with per-item Dismiss/Acknowledge buttons and a configurable lead-time selector

### Decided autonomously
- [Reminder State (QOL-02)] Q: "How should reminder lead-time preferences and dismissed/acknowledged reminder IDs be persisted?" → Selected: "Store per-user JSON under studio_kv (reminders:prefs, e.g. { leadDays: 3, dismissed: {} }) mirrored in user-namespaced localStorage" — single KV key read/written via existing StudioDB.storeGet and storeSet
- [Reminder Classification (QOL-02)] Q: "Which projects trigger shoot/delivery reminders?" → Selected: "Non-completed (status !== completed) projects with valid startDate or endDate: overdue when date < today, upcoming when within leadDays (0..leadDays)" — pure client filter calculation over existing projects array

### the agent's Discretion
Client form fields/validation details, client-to-project/invoice auto-populate mapping (`clientId`, `billName`, `billCompany`, `billPhone`, `billEmail`), reminder badge animation/empty-state details, and Node/VM test harness structure.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `assets/js/db.js` (`window.StudioDB`) — Multi-tenant Supabase repository (`auth.uid()` scoping, `luminosity:u:<uid>:` cache keys, delete tombstones, Realtime channel)
- `assets/js/tracker-state.js` & `assets/js/tracker-app.js` — `currentView` view-switching (`renderAll()`, `syncActiveViewUI()`), `escapeHTML()`, delegated `data-action` click handling
- `assets/js/tracker-modals.js` — Droplet Project Modal (`#projectForm`, `#projectTitle`) and Invoice handoff payload (`incoming_project`)
- `assets/js/invoices.js` — Bill-To fields (`#billName`, `#billCompany`, `#billPhone`, `#billEmail`) and `incoming_project` consumer
- `supabase-schema.sql` — Multi-tenant schema with `projects`, `invoices`, `studio_kv`, `studio_profiles` and RLS policies

### Established Patterns
- Zero-build `'use strict'` IIFEs sharing `window.TrackerApp` and `window.StudioDB`
- Delegated `data-action` + `escapeHTML()`-escaped `data-*` attributes (zero inline `onclick=`)
- Idempotent PostgreSQL DDL with composite `(user_id, id)` PKs and `authenticated`-only RLS

### Integration Points
- `tracker.html` & `assets/css/tracker.css` — 4th `Clients` view tab + `#clientsView` container + Header Bell button & Reminders Tray
- `tracker.html` Project Modal — Saved-client picker auto-populating client name/details and storing `clientId`
- `invoices.html` & `assets/js/invoices.js` — Saved-client picker in Bill-To panel auto-populating `billName`, `billCompany`, `billPhone`, `billEmail` and storing `clientId`
- `supabase-schema.sql` & `assets/js/db.js` — `public.clients` table, `projects.client_id` & `invoices.client_id`, and `StudioDB` client CRUD + Realtime

</code_context>

<specifics>
## Specific Ideas

No specific requirements — follow existing obsidian studio design system (`01-UI-SPEC.md` / `02-UI-SPEC.md`).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>
