# Phase 14: App-Like Mobile Redesign - Context

**Gathered:** 2026-12-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver app-like mobile layouts at `<= 768px` across all four studio screens — Portal (`luminosity/index.html`), Tracker (`luminosity/tracker.html`), Invoice Studio (`luminosity/invoices.html`), and Admin (`admin.html`) — gated by a user-approved UI design contract with interactive mockups before any mobile implementation code is written (`MOB-01`–`MOB-05`). Desktop (`> 768px`), including existing `<= 860px` (`tracker.css`) and `<= 900px` (`invoices.css`) rules between `769px` and `900px`, must remain visually and behaviorally unchanged.

Out of scope (locked by `REQUIREMENTS.md`): removing `style-src 'unsafe-inline'`, browser E2E test frameworks, real-device iOS testing (iOS is emulated only; real-device sign-off is on Android), and any new backend/domain features.

</domain>

<decisions>
## Implementation Decisions

### Tracker Bottom Bar & Header
- **D-01:** Use a 4-tab bottom bar on Tracker at `<= 768px`: **Projects · Clients · Analytics · Invoices**. Collapse the desktop Table/Grid switcher into a single mobile Projects card list and replace the desktop Invoices edge-strip with the 1-tap Invoices bottom tab.
- **D-02:** Place the primary creation button in a context-aware gold Floating Action Button (FAB) positioned bottom-right above the tab bar: creates a new Project on the Projects tab, adds a new Client on the Clients tab, and hides on the Analytics tab.
- **D-03:** Keep Tracker's mobile top app bar compact with **Brand/Screen Title + Cloud Sync dot + Reminders bell (with badge) + Overflow menu (`⋯`)**. Tapping `⋯` opens a bottom sheet containing Sound toggle, Data & Export Center, and Sign out; hide keyboard shortcuts on mobile.
- **D-04:** Display Tracker's KPI summary as a single-row horizontal snap-scrolling strip at the top of the Projects tab, followed by a compact search input and filter/sort chip row so project cards appear immediately above the fold on 360px–390px viewports.

### Tracker Cards & Full-Screen Forms
- **D-05:** Render each mobile Project card with Title, Client, tappable Status pill, Dates, and Total/Balance progress bar, plus two direct quick-action buttons (**Payments** and **Invoice**) and a `⋯` menu for Financial Summary and Delete; tapping the card body opens Project Edit.
- **D-06:** Render mobile Client cards on the Clients tab with Name, Company, linked project count & billed total, 1-tap `tel:`/`mailto:` contact chips, and direct Edit and Delete buttons.
- **D-07:** Present heavy forms and ledgers (**Project Form**, **Client Form**, **Payment Ledger**, **Financial Summary**) as full-screen `100dvh` views with sticky header (`×` Close) and sticky bottom primary action bar; present quick overlays (**Reminders Tray**, **Data & Export**, **Overflow `⋯`**, **Confirm dialogs**) as rounded bottom sheets.
- **D-08:** Keep the collapsible "Completed & Paid" drawer at the bottom of the mobile Projects tab (collapsed by default with count badge), and stack Analytics charts/breakdowns into full-width single-column mobile cards.

### Invoice Studio Mobile Flow
- **D-09:** Replace the two-level mobile switcher at `<= 768px` with a unified 4-tab bottom bar (**Edit · Preview · Saved · Defaults**) and a compact top app bar holding `[← Tracker]`, screen title, and sound/cloud controls. Preserve the existing `#mobileModeBar` behavior between `769px` and `900px`.
- **D-10:** Add a contextual sticky action bar directly above the bottom tab bar on Invoice Studio: **Save** + **Preview** on the `Edit` tab, and **Export PDF** (primary) + **Print** + **New draft** on the `Preview` tab.
- **D-11:** Convert the Saved (`Database`) invoice table into a mobile card list at `<= 768px` (showing Invoice ID, Client, Date, Total, Load, and Delete) matching Tracker's card language, with CSV/Backup/Restore actions in a compact top action bar or `⋯` sheet.
- **D-12:** Default Invoice Studio's initial mobile tab contextually: open on **Preview** when arriving via Tracker's "Official Invoice" handoff (ready to verify and export immediately), and open on **Edit** when navigating to Invoice Studio directly.

### Admin, Portal & Visual Chrome
- **D-13:** Give the unlocked Admin console (`/admin`) a 2-tab bottom bar (**Users · Add User**) at `<= 768px`: `Users` displays mobile account cards (Studio ID, status badge, timestamps, Reset Password, Suspend/Activate, Delete), `Add User` presents a focused provisioning form, and the top app bar holds Brand, Refresh, and Lock. Omit the bottom tab bar on the Admin Secret lock screen.
- **D-14:** Style the Portal login screen (`luminosity/index.html`) at `<= 768px` as a full-bleed app launch screen (no bordered desktop card, no bottom tab bar) with centered brand header over the dark obsidian backdrop, 48px+ touch-friendly inputs, full-width primary button, and `100dvh` keyboard-safe scrolling.
- **D-15:** Anchor all four screens' mobile chrome in **frosted obsidian glass** (`backdrop-filter: blur` translucent dark top/bottom bars with hairline borders), warm gold active tab pill/icon accent, elevated dark cards, and `env(safe-area-inset-*)` padding for Android/iOS gesture bars.

### Mockup Approval Gate (`MOB-01`)
- **D-16:** Produce clickable interactive HTML/CSS 390px phone-frame mockups covering Portal, Tracker, Invoice Studio, and Admin (including key tabs and sheets) alongside `14-UI-SPEC.md`, and obtain explicit user approval before writing any production mobile CSS/JS code.

### the agent's Discretion
- Exact CSS token names, spacing rhythm, icon SVGs, and transition timing curves for the frosted obsidian glass bars, FAB, and bottom sheets (within Luminosity's existing obsidian/gold palette and fonts).
- Whether mobile CSS lives inside existing stylesheets (`tracker.css`, `invoices.css`, `admin.css`, `luminosity/index.html` or extracted `portal.css`) or a shared mobile chrome stylesheet (`luminosity/styles/mobile.css`), provided desktop (`> 768px`, including `769px–900px`) is untouched and `script-src 'self'` CSP stays strictly clean (zero inline scripts).
- Exact touch-gesture details (e.g., swipe-to-dismiss on bottom sheets vs. backdrop tap + close handle) and responsive A4 sheet scaling math on the Invoice `Preview` tab at 360px/390px/768px.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone & Phase Scope
- `.planning/PROJECT.md` — Core value, constraints, zero-build static architecture, and shipped Phase 1–13 decisions
- `.planning/REQUIREMENTS.md` — Phase 14 requirements (`MOB-01`–`MOB-05`) and Out of Scope guardrails
- `.planning/ROADMAP.md` — Phase 14 goal, success criteria, and `769px–900px` preservation note

### Codebase Structure & Conventions
- `.planning/codebase/CONVENTIONS.md` — Vanilla ES6 IIFE conventions, CSS naming, and accessibility/DOM patterns
- `.planning/codebase/STRUCTURE.md` — Directory layout, script load order, and stylesheet organization
- `.planning/codebase/STACK.md` — Zero-build stack, fonts, and Vercel static deployment constraints

### Target Pages & Stylesheets
- `luminosity/tracker.html` and `luminosity/styles/tracker.css` — Tracker views (`stats`, `clients`, Table/Grid), modals, reminders tray, and existing `<= 860px` / `<= 520px` media queries
- `luminosity/invoices.html` and `luminosity/styles/invoices.css` — Invoice Studio `#mobileModeBar`, sidebar tabs (`invoice`, `settings`, `database`), `#sheet` A4 preview, and existing `<= 900px` / `<= 420px` media queries
- `admin.html` and `luminosity/styles/admin.css` — Admin lock gate, provisioning form, users table, reset/delete modals, and existing `<= 680px` media query
- `luminosity/index.html` — Portal login view, particle canvas, and existing `<= 520px` media query

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `luminosity/styles/tracker.css` (lines 1180, 1264), `luminosity/styles/invoices.css` (lines 1191, 1404, 1563), `luminosity/styles/admin.css` (line 431), `luminosity/index.html` (line 472) — Existing media queries and CSS custom properties (`--bg-primary`, gold accent tokens, font stacks) to preserve above 768px and extend at `<= 768px`.
- `luminosity/scripts/tracker/render.js`, `modals.js`, `clients.js`, `reminders.js`, `app.js` — Modular `window.TrackerApp` controllers where mobile bottom-tab switching, FAB context updates, and overflow sheet triggers plug in cleanly.
- `luminosity/scripts/invoices/app.js`, `data.js`, `form.js`, `export.js` — Modular `window.InvoiceStudio` controllers handling `data-tab` switching, `#mobileModeBar` state, staged `incoming_project` boot detection (for D-12 smart default), and saved-invoice rendering.
- `luminosity/scripts/admin/app.js`, `users.js`, `state.js` — Modular `window.LuminosityAdmin` controllers extracted in Phase 11, ready to render mobile user cards and 2-tab state without inline scripts.

### Established Patterns
- Strict `script-src 'self'` CSP (Phase 13): zero inline `<script>` tags or `on*=` attributes are permitted in any HTML file; all new mobile interaction scripts must be external `.js` files loaded via `<script src="...">`.
- `style-src 'unsafe-inline'` remains allowed (out of scope to remove), though keeping mobile styling in external CSS files maintains clean separation.
- Existing `npm test` characterization suites (`tests/tracker/`, `tests/invoices/`, `tests/admin/`, `tests/site/`) pin DOM IDs, actions, and handoff contracts — mobile markup must preserve existing IDs/classes/behaviors used by desktop and tests.

### Integration Points
- Breakpoint boundary discipline: every new mobile redesign rule must be strictly scoped to `@media (max-width: 768px)` (and any JS layout toggles must check `window.matchMedia('(max-width: 768px)')`) so `769px–900px` and desktop `> 900px` remain 100% unchanged.
- Invoice handoff detection (`invoiceApp:incoming_project` in `luminosity/scripts/invoices/app.js`): hook D-12 so a valid staged handoff selects the `Preview` tab at `<= 768px`, while direct navigation defaults to `Edit`.
- Viewport meta & safe-area support: ensure `viewport-fit=cover` and `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)` work smoothly on Android Chrome and emulated iOS Safari.

</code_context>

<specifics>
## Specific Ideas

- Mobile chrome should feel like a cohesive dark-mode native app with frosted obsidian glass top/bottom bars, warm gold active indicators, elevated cards, and full-screen `100dvh` sheets for forms/ledgers.
- Tracker's Projects card balances scannability and speed: tapping the card opens Edit, while Payments and Official Invoice are 1-tap buttons directly on the card (Summary and Delete tucked in `⋯`).
- Invoice Studio's mobile flow flattens the old two-level switcher into 4 bottom tabs (`Edit · Preview · Saved · Defaults`) with a contextual sticky action bar above the tabs, and opens straight onto `Preview` when arriving from Tracker's "Official Invoice" handoff.
- `MOB-01` approval happens via clickable interactive HTML/CSS 390px phone-frame mockups paired with `14-UI-SPEC.md` before any production mobile code is written.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 14-app-like-mobile-redesign*
*Context gathered: 2026-12-30*
