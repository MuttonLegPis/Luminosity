---
status: resolved
trigger: "Too many scroll bars, two on right and one on bottom on the invoice page"
created: 2026-12-26T03:23:00+05:30
updated: 2026-12-26T03:31:00+05:30
---

## Current Focus

hypothesis: Confirmed and resolved.
test: Verified via automated checks (syntax, 133 tests, 12 layout contract checks) and user confirmation on http://localhost:3000/luminosity/invoices.
expecting: N/A — resolved.
next_action: none (session resolved and archived)

## Symptoms

expected: |
  1. No outer scrollbars at all (no outer vertical or horizontal scrollbars on the page/viewport).
  2. Keep the PDF preview self-contained without needing a scrollbar.
  3. For the inner scrollable section(s) (e.g., sidebar/controls/stage), keep the section scrollable, but without the scrollbar visible (hidden scrollbars via CSS).
actual: Too many scrollbars — two vertical scrollbars on the right and one horizontal scrollbar on the bottom on the invoice page.
errors: none (layout/overflow/scrollbar visual issue)
reproduction: Immediately on opening the invoice page (Editor / A4 preview view).
started: Has always been like this.

## Eliminated

(none — all three causes were directly confirmed in CSS and JS)

## Evidence

- timestamp: 2026-12-26T03:24:00+05:30
  checked: luminosity/styles/invoices.css lines 24-39, 173-184, 244-252, 309-313, 667-755
  found: |
    1. html/body had no overflow: hidden or height: 100%, and .shell used `grid-template-columns: 1fr 410px; min-height: 100vh;` without `minmax(0, 1fr)` or `min-width: 0` on `.stage`. Because `.sheet` has `width: 900px` + `.stage` horizontal padding `56px` = `956px`, plus `.sidebar` `410px` = `1366px`, any desktop viewport narrower than 1366px (e.g. 1280px or 1080p Windows at 150% DPI scaling) overflowed horizontally -> bottom horizontal scrollbar.
    2. With the horizontal scrollbar present on Windows browsers, `100vh` (on `.stage` and `.sidebar`) includes the horizontal scrollbar height (~17px), making `.shell` taller than the visible viewport -> outer vertical scrollbar on the far right next to `.tab-panels`'s own `overflow-y: auto` vertical scrollbar (producing two vertical scrollbars on the right).
    3. `.sheet` rendered unscaled at `900px` wide (~1050–1273px tall) on desktop because `updateMobileSheetScale()` in `luminosity/scripts/invoices/app.js` only scaled when `vw <= 900`, forcing `.stage` to scroll vertically too.
    4. `.tab-panels`, `.stage`, and `.db-table-wrap` had no CSS scrollbar-hiding rules (`scrollbar-width: none`, `-ms-overflow-style: none`, `::-webkit-scrollbar { display: none; }`).
  implication: Explains all 3 reported scrollbars and all 3 expected behaviors.

- timestamp: 2026-12-26T03:27:00+05:30
  checked: node --check luminosity/scripts/invoices/app.js, npm test, and 12 CSS/JS contract assertions
  found: Syntax check passed; all 133 existing tests (118 push + 15 site) passed; all 12 layout/scaling contract checks passed.
  implication: Fix is syntactically valid, regression-free, and preserves mobile (<=900px), @media print, and html2pdf export neutralization.

- timestamp: 2026-12-26T03:31:00+05:30
  checked: Human visual verification on http://localhost:3000/luminosity/invoices
  found: User confirmed the fix works properly with no outer scrollbars, self-contained A4 PDF preview, and smoothly scrollable inner sections with hidden scrollbars.
  implication: Fix verified end-to-end.

## Resolution

root_cause: "Three compounding layout issues on desktop: (1) `.shell` used `grid-template-columns: 1fr 410px` without `minmax(0, 1fr)`/`min-width: 0` or viewport `overflow: hidden`, causing `.sheet` (900px) + `.stage` padding + `.sidebar` (410px) = 1366px to trigger a bottom horizontal scrollbar on viewports < 1366px, which in turn made `100vh` children overflow vertically and spawn an outer right scrollbar next to `.tab-panels`; (2) `.sheet` was only scaled on mobile (`vw <= 900`), leaving the desktop A4 preview taller than the viewport and needing a scrollbar; (3) inner scrollable containers (`.tab-panels`, `.stage`, `.db-table-wrap`) had no CSS rules hiding their scrollbars."
fix: "Locked desktop `html, body` and `.shell` to viewport height with `overflow: hidden` and `minmax(0, 1fr) 410px` (`height: 100%`, `min-width: 0`, `min-height: 0` on `.stage` and `.sidebar`); converted `#stageInvoiceView` into a full-height flex column with `.sheet-wrap` (`flex: 1; min-height: 0; overflow: hidden`) and extended `updateMobileSheetScale()` in `luminosity/scripts/invoices/app.js` to scale `#sheet` via `--sheet-scale` to fit both available width and height on desktop (re-running on resize, tab switch, preview render, and `document.fonts.ready`, while staying neutralized for `html2pdf` export and `@media print`); hid scrollbars visually via `scrollbar-width: none`, `-ms-overflow-style: none`, and `::-webkit-scrollbar { display: none; }` on `.tab-panels`, `.stage`, and `.db-table-wrap` while preserving smooth scrolling; restored normal flow in `@media (max-width: 900px)` and `@media print`."
verification: "Verified JS syntax (`node --check`), full test suite (`npm test`: 118 push + 15 site tests passing), 12 CSS/JS contract checks, and user confirmation on http://localhost:3000/luminosity/invoices."
files_changed:
  - luminosity/styles/invoices.css
  - luminosity/scripts/invoices/app.js
