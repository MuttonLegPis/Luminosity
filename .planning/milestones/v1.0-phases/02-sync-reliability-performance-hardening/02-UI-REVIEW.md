# Phase 02 — UI Review

**Audited:** 2026-12-17
**Baseline:** `02-UI-SPEC.md` (approved 2026-12-17T04:42:16Z)
**Screenshots:** not captured (no dev server on localhost:3000, 5173 or 8080 — code-only audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Core CTAs and sync errors match contract; table empty state, reset warning, and quick-pay validation copy drift |
| 2. Visuals | 2/4 | `onclick=` removed and Tracker row buttons accessible, but 4 icon-only buttons lack `aria-label` and `invoices.css` lacks `:focus-visible` |
| 3. Color | 2/4 | `--status-pending` collides with `--accent` (`#d9a463`), status/surface tokens diverge from spec, 33 hex colors/file, 92 accent references |
| 4. Typography | 1/4 | 20 font sizes (`tracker.css`) and 14 (`invoices.css`), 4 weights (`500/600/700/800`), and 6 font stacks vs contracted 4 sizes / 2 weights / 2 fonts |
| 5. Spacing | 2/4 | `.modal-close` honors 44px target, but 94 CSS rules (`tracker.css`) and 53 (`invoices.css`) use non-multiples-of-4 spacing |
| 6. Experience Design | 3/4 | Strong offline sync, `FIX-04` isolation, and `SEC-01`/`SEC-03` guards; lacks Tracker submit locks and uses native `alert()`/`confirm()` in Invoice Studio |

**Overall: 13/24**

---

## Top 3 Priority Fixes

1. **Normalize Typography Scale, Weights, and Font Stack (`assets/css/tracker.css`, `assets/css/invoices.css`, `tracker.html`, `invoices.html`)** — Twenty font sizes (`10px`–`28px` with fractional `10.5px`/`12.8px`), four explicit weights (`500`/`600`/`700`/`800`), and six font stacks (`Inter`, `Outfit`, `Urbanist`, unimported `Fraunces`) create typographic inconsistency across views and bloat Google Fonts requests — consolidate both stylesheets to `Plus Jakarta Sans` + `JetBrains Mono`, strictly weights `400` and `700`, and the contracted `12px`/`14px`/`20px`/`30px` scale (or update `02-UI-SPEC.md` if invoice print requires an explicit exception).
2. **Add Missing `aria-label` Attributes and `:focus-visible` Focus Rings (`tracker.html`, `invoices.html`, `assets/js/invoices.js`, `assets/css/invoices.css`)** — Four standalone icon-only buttons (`#shortcutsBtn`, `#resetBtn`, `#btnRegenId`, `.remove-item`) expose no accessible label to screen readers, and Invoice Studio defines zero `:focus-visible` rules — add explicit `aria-label` + `type="button"` on all four controls and add `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` rules to `assets/css/invoices.css`.
3. **Align Color Tokens & Curb Accent Overuse (`assets/css/tracker.css`, `assets/css/invoices.css`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`)** — `--status-pending` shares `--accent` (`#d9a463`), blurring pending status indicators with primary CTAs, while `--bg-primary` (`#141210`), `--status-upcoming` (`#e07a5f`), `--status-ongoing` (`#4da8da`), and Invoice Studio's `#eceae3` stage diverge from `02-UI-SPEC.md` — map `--status-pending` to `#e89c54`, align status/surface CSS variables, replace hardcoded `.cloud-status-dot` hex colors (`#52c41a`, `#faad14`, `#f5222d`) with semantic tokens, and restrict `--accent` to primary CTAs, active indicators, focus rings, and net profit/progress highlights.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)
- **PASS — Primary CTAs & Core Error States:** `New Project` (`tracker.html:295`), `Export all to CSV` (`invoices.html:324`), `Export PDF` (`invoices.html:75`), `Project title / client is required` (`assets/js/tracker-app.js:72`), `Saved locally, but cloud sync failed` (`assets/js/tracker-state.js:449,455,474`), `Deleted locally, but cloud sync failed` (`assets/js/tracker-modals.js:720`), `Backup restored locally, but syncing to the cloud database failed. Check your connection in the Project Tracker.` (`assets/js/invoices.js:701`), `No invoices` (`assets/js/invoices.js:886`), and `\u2022` pie chart readout (`assets/js/tracker-render.js:276`) match `02-UI-SPEC.md`.
- **WARNING — Table Empty State Missing Zero-Project Copy (`assets/js/tracker-render.js:209-213`):** While Grid View (`assets/js/tracker-render.js:234-237`) correctly distinguishes `No projects logged yet` vs `No matching projects`, Table View always renders `"No projects found matching your filters."` even when `state.projects.length === 0`. Fix: mirror the `state.projects.length ? 'No matching projects' : 'No projects logged yet'` branch in `renderTable()`.
- **WARNING — Reset Confirmation Copy Drift & Cloud Inaccuracy (`assets/js/tracker-app.js:413-420`):** `confirmMessage` states `"This will irrevocably erase all projects, expenses, and payment records from your browser."`, diverging from `02-UI-SPEC.md` (`"This will permanently delete ALL {N} projects from your tracker. We recommend exporting a JSON backup first."`) and misleadingly implying local-only erasure when `executeReset()` calls `StudioDB.clearAllProjects()`.
- **WARNING — Inconsistent Validation & Error Tone:**
  - `assets/js/tracker-modals.js:581-582` (`winAddPayment`) shows curt `'Enter valid amount'` / `'Pick a date'` toasts instead of `submitModalPayment`'s `'Please enter a valid payment amount'` / `'Please select a payment date'` (`assets/js/tracker-modals.js:358-359`).
  - `assets/js/invoices.js:655,663` uses informal `"That file doesn't look like a valid backup."` via `alert()`, inconsistent with `assets/js/tracker-io.js:360` (`"Invalid JSON backup file: ..."`).
  - `assets/js/tracker-modals.js:698` omits `"This action cannot be undone."` from `confirmDeleteProject`.
  - `assets/js/tracker-app.js:64` still references legacy phrasing `'Dates cleared (Flexible / Edit Project)'`, and `assets/js/tracker-render.js:89,162` abbreviates the Invoice Studio CTA inconsistently (`Inv`, `Official Inv`, vs `Official Invoice` at `tracker.html:459`).

### Pillar 2: Visuals (2/4)
- **PASS — Zero Inline `onclick=` & Semantic Tracker Row Controls (`SEC-02`):** Verified `0` `onclick=` attributes across `tracker.html`, `invoices.html`, `assets/js/tracker-*.js`, and `assets/js/invoices.js`. `.pay-progress-mini`, `.expense-breakdown-title`, and `.preset-chip` render as `<button type="button">` with `aria-expanded` toggling (`assets/js/tracker-render.js:128,189,482`; `assets/js/tracker-modals.js:412,476`) and delegated `click` listeners (`assets/js/tracker-app.js:331-526`; `assets/js/invoices.js:1095`).
- **WARNING — Standalone Icon-Only Buttons Missing `aria-label`:**
  - `tracker.html:44-46`: `#shortcutsBtn` (SVG `?` icon) has `title="Keyboard Shortcuts (?)"` but no `aria-label`.
  - `tracker.html:56`: `#resetBtn` (`.btn-skull`, SVG trash icon) has `title="Danger: Reset all data"` but no `aria-label`.
  - `invoices.html:224-225`: `#btnRegenId` (SVG refresh icon) has `title="Generate a new invoice number"` but no `aria-label`.
  - `assets/js/invoices.js:246`: `.remove-item` (`&times;`) has `title="Remove item"` but no `aria-label` and no `type="button"`.
- **WARNING — Missing `:focus-visible` Styles in Invoice Studio (`assets/css/invoices.css`):** `grep -rn "focus-visible" assets/css/invoices.css` returns `0` matches. Interactive buttons, tabs (`.tab-btn`), `#leftTrackerStrip`, `.remove-item`, and `.db-link` lack custom focus-visible rings matching Tracker's `2px solid var(--accent)` ring (`assets/css/tracker.css:443-452`).
- **WARNING — Incomplete Dialog Semantics & Omitted `type="button"` Attributes:**
  - `#dropletFormContainer` (`tracker.html:303`) and `.payments-modal-window` (`tracker.html:478`) omit `role="dialog"`, and no modal exposes `aria-modal="true"`.
  - Non-submit buttons in `tracker.html:38,44,56,146,249-251,293,490-492,597-607`, `invoices.html:73-75,179-181,224,232,247-249,287,304-306,324-326`, and `assets/js/invoices.js:246,797-800` omit explicit `type="button"`.
- **NOTE (Code-Only Visual Assessment):** Because no dev server was running, visual rendering of the SVG pie chart, responsive breakpoints (`1440x900`, `768x1024`, `375x812`), and A4 PDF layout could not be visually inspected.

### Pillar 3: Color (2/4)
- **WARNING — Status & Surface Token Divergence from `02-UI-SPEC.md`:**
  - `--bg-primary` is `#141210` (`assets/css/tracker.css:3`, also hardcoded at lines `479`, `931`, `940`) vs contracted `#12100e`.
  - `assets/css/invoices.css:5` sets `--app-bg: #eceae3` (warm light stage) for Invoice Studio rather than `#12100e`, keeping only the 410px sidebar dark (`#1c1a17`).
  - Status tokens diverge in `assets/css/tracker.css:18-20`, `assets/js/tracker-state.js:16-18`, and `assets/js/tracker-render.js:369-372`:
    - `--status-upcoming`: `#e07a5f` (actual) vs `#a884d8` (`02-UI-SPEC.md`).
    - `--status-ongoing`: `#4da8da` (actual) vs `#70a3f3` (`02-UI-SPEC.md`).
    - `--status-pending`: `#d9a463` (actual) vs `#e89c54` (`02-UI-SPEC.md`), causing pending status badges/slices to collide with `--accent` (`#d9a463`).
- **WARNING — Accent Overuse (92 References):** `var(--accent)` or `#d9a463` appears `51` times in `assets/css/tracker.css`, `19` times in `assets/css/invoices.css`, `8` times in `tracker.html`, `3` times in `invoices.html`, and `11` times in JS files — applied to body/metadata text (`.table-dates`, `.project-dates`, `.pr-date`, `.kbd-key`, `#settingsSaveStatus`, `#sidebarDbTotal`, `#payLedgerAdvance50Btn`, `#payLedgerFillFullBtn`) beyond the 4 declared accent uses in `02-UI-SPEC.md`.
- **WARNING — Hardcoded Hex Colors (33 Unique Hexes per CSS File):**
  - `assets/css/tracker.css` contains 33 unique hex colors, including `#52c41a`, `#faad14`, `#f5222d` on `.cloud-status-dot` (`assets/css/tracker.css:961-971`) and `#f87171` on negative profit (`assets/css/tracker.css:333`, `assets/js/tracker-modals.js:249`) instead of `--status-completed`, `--accent`, and `--danger` (`#c0554a`).
  - `assets/css/invoices.css` contains 33 unique hex colors, including `#52c41a`, `#faad14`, `#f5222d` (`1150-1160`) and inline hexes in `invoices.html:279,287,306,314` and `tracker.html:567-568` / `assets/js/tracker-modals.js:681` (`#2f855a`, `#b9803c`).

### Pillar 4: Typography (1/4)
- **BLOCKER (Contract Divergence) — Oversized Font-Size Inventory:** `02-UI-SPEC.md` specifies 4 sizes (`12px`, `14px`, `20px`, `30px`). Actual code uses:
  - `assets/css/tracker.css`: **20 distinct sizes** (`10px`, `10.5px`, `11px`, `11.5px`, `12px`, `12.5px`, `13px`, `13.5px`, `14px`, `14.5px`, `15px`, `15.5px`, `16px`, `17px`, `18px`, `19px`, `20px`, `21px`, `22px`, `28px`), plus inline sizes in `tracker.html`, `tracker-render.js`, and `tracker-modals.js`.
  - `assets/css/invoices.css`: **14 distinct sizes** (`11px`, `11.5px`, `12px`, `12.5px`, `12.8px`, `13px`, `13.5px`, `14px`, `15px`, `16px`, `18px`, `20px`, `32px`, `34px`).
- **BLOCKER (Contract Divergence) — 4 Font Weights Instead of Strictly 2:** `02-UI-SPEC.md` mandates strictly `400` and `700`. Actual CSS uses `500`, `600`, `700`, and `800`:
  - `assets/css/tracker.css`: `700` (x17), `600` (x12), `800` (x4), `500` (x1).
  - `assets/css/invoices.css`: `600` (x12), `700` (x10), `800` (x2), `500` (x1).
- **WARNING — 6 Font Stacks Instead of Declared Pairing:** `tracker.html:13` and `invoices.html:14` load 5 Google Fonts (`Plus Jakarta Sans`, `Outfit`, `Inter`, `Urbanist`, `JetBrains Mono`). `assets/css/invoices.css:31,260,340,442` defaults to `'Inter'`, while `assets/css/tracker.css:735,739` and `assets/css/invoices.css:363,654,999` use `'Urbanist'` and unimported `'Fraunces', serif`.

### Pillar 5: Spacing (2/4)
- **PASS — 44px Hit Target Exception Honored:** `.modal-close` (`assets/css/tracker.css:412`) sets `min-width: 44px; min-height: 44px;` and `.left-strip-tab` (`assets/css/invoices.css:76`) sets `width: 44px`.
- **WARNING — Widespread Non-Multiple-of-4 Spacing:** `02-UI-SPEC.md` restricts spacing to multiples of 4 (`4, 8, 16, 24, 32, 48, 64` + `44px` exception).
  - `assets/css/tracker.css` contains **94 non-4px spacing declarations**, e.g., `padding: 14px 36px` (`L56`), `padding: 5px` (`L67`), `gap: 10px` (`L81`), `padding: 7px 15px` (`L86`), `padding: 5px 10px; gap: 5px` (`L99`), `padding: 3px 8px` (`L100`), `padding: 12px 18px` (`L127`), `padding: 22px` (`L305,352`), `padding: 26px` (`L405`), `padding: 28px` (`L547`), `padding: 60px 20px` (`L390`), `padding-bottom: 110px` (`L44`).
  - `assets/css/invoices.css` contains **53 non-4px spacing declarations**, e.g., `padding: 18px 8px 18px 20px` (`L123`), `padding: 22px 22px 18px` (`L212`), `padding: 14px 22px 0` (`L252`), `padding: 20px 22px 100px` (`L282`), `padding: 9px 11px` (`L339`), `margin: 26px 0 12px; padding: 14px` (`L367-368`).
  - Inline `style` spacing in `tracker.html` (`padding:4px 7px`, `margin-bottom:7px`, `margin-bottom:18px`, `padding:5px 9px`), `invoices.html` (`gap:6px`, `margin-bottom:14px`, `margin-bottom:10px`), and `assets/js/tracker-render.js:89-93` (`padding:4px 7px`, `padding:4px 6px`) also bypasses the 4px grid.

### Pillar 6: Experience Design (3/4)
- **PASS — Phase 2 Hardening & Sync Resilience:**
  - `SEC-01` logo validation (`isSafeLogoDataUrl`, DOM `img.src`, `assets/images/logo-dark.png` fallback at `assets/js/invoices.js:196-214`) prevents script/SVG injection.
  - `SEC-03` `csvSafeCell()` (`assets/js/tracker-io.js:187-197`, `assets/js/invoices.js:870-881`) neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` while keeping finite numbers unprefixed and revoking Blob URLs.
  - `FIX-04` identity comparison (`targetInvoice === invoice` at `assets/js/invoices.js:993`) isolates historical PDF previews from `invoice:draft` even on ID collision, shows `Generating...`, and falls back to `printInvoiceCleanly()`.
  - `StudioDB` provides `ensureReady()` concurrent recovery, delete tombstones, transactional RPCs, and live `#headerCloudStatus` / `#persistNote` status indicators (`assets/js/db.js:215-238`).
  - Invoice Studio disables inputs via `setFormHydrating(true/false)` during initial cloud hydration (`assets/js/invoices.js:1152-1160`).
- **WARNING — Missing In-Flight Disabled States on Tracker Mutations:** `projectForm` submit (`assets/js/tracker-app.js:69-125`), `submitModalPayment` (`assets/js/tracker-modals.js:350-387`), `winAddPayment` (`assets/js/tracker-modals.js:568-600`), `quickSettleProject` (`assets/js/tracker-modals.js:602-616`), `executeDelete`/`executeReset` (`assets/js/tracker-modals.js:707-736`), and `#mergeBtn`/`#replaceBtn` (`assets/js/tracker-io.js:316-358`) do not disable trigger buttons while awaiting async `StudioDB` writes, risking duplicate payment entries or double-submits on slow connections.
- **WARNING — Blocking Browser `alert()` / `confirm()` in Invoice Studio:** `assets/js/invoices.js:570,580,655,663,666,701,849` uses native `alert()` and `confirm()`, and line `704` reloads immediately after alerting on partial cloud sync failure instead of offering non-blocking toast/modal feedback.
- **WARNING — Semantic Disabled State on PDF Export & Initial Tracker Loading Skeleton:**
  - `exportInvoiceAsPDF()` (`assets/js/invoices.js:988-991`) sets `btnEl.style.pointerEvents = 'none'` without setting `btnEl.disabled = true` / `aria-busy="true"`, leaving keyboard activation visually un-disabled.
  - `bootTracker()` (`assets/js/tracker-app.js:555-603`) renders empty state before `await loadProjects()` resolves when local cache is cold, rather than showing a loading indicator while initial cloud fetch is in flight.
  - Minor architectural note: `assets/js/tracker-modals.js:319-334` and `assets/js/tracker-io.js:316,337` still assign single-slot `.onclick` properties in JS rather than delegated listeners.

---

## Files Audited

- `tracker.html`
- `invoices.html`
- `assets/css/tracker.css`
- `assets/css/invoices.css`
- `assets/js/tracker-state.js`
- `assets/js/tracker-render.js`
- `assets/js/tracker-modals.js`
- `assets/js/tracker-io.js`
- `assets/js/tracker-app.js`
- `assets/js/invoices.js`
- `assets/js/db.js`
