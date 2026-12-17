# Phase 4: Mobile Experience, Navigation Flow & Audio Feedback - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Users experience responsive mobile layouts across Portal (`index.html`), Admin (`admin.html`), Tracker (`tracker.html`), and Invoice Studio (`invoices.html`) with zero horizontal overflow, touch-friendly controls (`>= 44px`), readable cards/tables, and a mobile segmented switcher (`Editor / Database / Settings` vs scaled `A4 Preview`) in Invoice Studio (`QOL-03`), seamless cross-page navigation where triggering `"Official Invoice"` survives page reloads without losing staged drafts (`QOL-04`), and subtle synthesized UI audio feedback enabled by default with a persistent mute/enable toggle (`QOL-05`).

</domain>

<decisions>
## Implementation Decisions

### Mobile Layout & UI Audio Preferences
- On mobile viewports (`<= 900px`), Invoice Studio adapts its split workspace using a mobile segmented switcher toggling between `Controls (Editor / Database / Settings)` and scaled `A4 Preview` (`QOL-03`)
- UI audio feedback starts enabled by default at subtle low volume (unlocked lazily on first user gesture) with a persistent speaker mute/enable toggle button in headers/sidebars across Portal, Tracker, and Invoice Studio (`QOL-05`)

### Decided autonomously
- [Audio Engine (QOL-05)] Q: "How should UI audio feedback be synthesized?" → Selected: "Zero-dependency Web Audio API synthesizer (assets/js/audio.js, window.LuminosityAudio) generating subtle low-gain tones (login, save, delete, export, reminder, nav) lazily unlocked on first user gesture and safely no-oping when AudioContext is unavailable" — self-contained IIFE module with zero external dependencies
- [Safe Invoice Handoff (QOL-04)] Q: "How should Official Invoice handoff survive page reloads without losing staged drafts?" → Selected: "Keep invoiceApp:incoming_project in user-namespaced localStorage with stagedAt and clear it only after StudioDB.storeSet(invoice:draft) commits, plus expose mobile-friendly header navigation links between Portal, Tracker views, and Invoice Studio and persist active Tracker tab hash" — isolated to handoff staging/consumption in tracker-modals.js and invoices.js
- [Portal & Tracker Mobile (QOL-03)] Q: "How should Portal, Admin, and Tracker viewports eliminate horizontal overflow and clipping?" → Selected: "Fix index.html/admin.html min-height: 100dvh overflow-y: auto clipping, wrap Tracker header controls cleanly with mobile-accessible Invoice Studio link, size #remindersTray as a full-width mobile sheet, and enforce 44px touch targets" — scoped responsive CSS media queries and header nav link

### the agent's Discretion
Exact Web Audio frequency/envelope shapes, responsive A4 preview transform/zoom math, mobile navigation header layout details, and Node/VM verification harness structure.

</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `index.html`, `admin.html` — Obsidian `.login-card` and `/admin` console markup/CSS
- `tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-*.js` — Header nav, view tabs (`Table`, `Grid`, `Analytics`, `Clients`), `#remindersTray`, `#dropletOverlay`, `#rightInvoiceStrip`
- `invoices.html`, `assets/css/invoices.css`, `assets/js/invoices.js` — Split `.app-container`, `#stageInvoiceView` (`#sheet`), `#stageDatabaseView`, `.sidebar-panel`, `#leftTrackerStrip`, `consumeIncomingProject()`
- `assets/js/auth.js` (`window.LuminosityAuth`) & `assets/js/db.js` (`window.StudioDB`) — User-namespaced `localStorage` keys and `studio_kv` persistence

### Established Patterns
- Zero-build `'use strict'` IIFEs sharing `window.*` namespaces
- Delegated `data-action` click handlers (zero inline `onclick=`)
- User-namespaced `localStorage` keys cleared cleanly on logout (`LuminosityAuth.clearUserCache()`)

### Integration Points
- `assets/js/audio.js` — New zero-dependency Web Audio synthesizer loaded on `index.html`, `tracker.html`, and `invoices.html`
- `index.html` & `admin.html` — Responsive `100dvh` scroll & mobile card/table styling + Portal sound toggle
- `tracker.html`, `assets/css/tracker.css`, `assets/js/tracker-app.js`, `assets/js/tracker-modals.js` — Mobile layout, accessible Invoice Studio nav button, tab persistence, audio triggers, and safe `incoming_project` staging
- `invoices.html`, `assets/css/invoices.css`, `assets/js/invoices.js` — Mobile segmented Preview/Controls bar, scaled A4 preview, mobile `.db-table-wrap` scroll, accessible Tracker nav button, reload-safe `incoming_project` consumption, and audio triggers

</code_context>

<specifics>
## Specific Ideas

No specific requirements — follow existing obsidian studio design system (`01-UI-SPEC.md`–`03-UI-SPEC.md`).

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>
