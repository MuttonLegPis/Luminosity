---
phase: 261216-lkf
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - tracker.html
  - assets/css/tracker.css
  - assets/js/tracker-state.js
  - assets/js/tracker-render.js
  - assets/js/tracker-modals.js
  - assets/js/tracker-io.js
  - assets/js/tracker-app.js
autonomous: true
requirements:
  - TECH-DEBT-MONOLITHIC-TRACKER
estimate:
  tokens: 45000
  raw_tokens: 45000
  tasks: 3
  confidence: low
must_haves:
  truths:
    - "tracker.html loads external assets/css/tracker.css and contains zero inline <style> blocks"
    - "tracker.html loads modular IIFE scripts in strict order (auth.js -> @supabase/supabase-js@2 -> db.js -> tracker-state.js -> tracker-render.js -> tracker-modals.js -> tracker-io.js -> tracker-app.js) with no bundler or ES module syntax"
    - "All 27 global window.* event handlers referenced by static HTML and dynamic templates remain defined and functional"
    - "Pure financial and date helper functions in assets/js/tracker-state.js can be parsed and evaluated cleanly without bundler compilation"
    - "All existing DOM IDs, CSS rules, @media print styles, localStorage/StudioDB persistence, and Realtime listeners behave identically"
  artifacts:
    - path: "assets/css/tracker.css"
      provides: "Extracted Project Tracker styles, animations, responsive rules, and print styles"
      contains: "--bg-primary"
    - path: "assets/js/tracker-state.js"
      provides: "Shared constants, mutable TrackerApp state, DOM refs, pure financial/date helpers, StudioDB wrappers, and toast helper"
      contains: "window.TrackerApp"
    - path: "assets/js/tracker-render.js"
      provides: "Table, grid, completed drawer, analytics SVG pie chart, KPI cards, header badge, and status picker renderers"
      contains: "renderAll"
    - path: "assets/js/tracker-modals.js"
      provides: "Droplet project form modal, payment ledger modal, receivables window, printable summary modal, delete/reset confirmations, and invoice handoff"
      contains: "openPaymentRecorder"
    - path: "assets/js/tracker-io.js"
      provides: "Unified JSON backup export/import (merge/replace) and financial CSV export"
      contains: "exportProjectsCsv"
    - path: "assets/js/tracker-app.js"
      provides: "Form submit, sort/filter/search/view bindings, keyboard shortcuts, cloud Realtime/focus listeners, and bootTracker initialization"
      contains: "bootTracker"
    - path: "tracker.html"
      provides: "Clean HTML markup linking assets/css/tracker.css and ordered tracker JS modules"
      contains: "assets/js/tracker-app.js"
  key_links:
    - from: "tracker.html"
      to: "assets/css/tracker.css"
      via: "<link rel=\"stylesheet\" href=\"assets/css/tracker.css\"> in <head>"
      pattern: "assets/css/tracker\\.css"
    - from: "tracker.html"
      to: "assets/js/tracker-state.js"
      via: "Ordered <script src=\"assets/js/tracker-*.js\"> tags at bottom of <body> after assets/js/db.js"
      pattern: "assets/js/tracker-state\\.js"
    - from: "assets/js/tracker-render.js"
      to: "assets/js/tracker-state.js"
      via: "Shared window.TrackerApp namespace"
      pattern: "window\\.TrackerApp"
    - from: "assets/js/tracker-modals.js"
      to: "assets/js/tracker-state.js"
      via: "Shared window.TrackerApp namespace and window.StudioDB"
      pattern: "window\\.TrackerApp"
    - from: "assets/js/tracker-app.js"
      to: "assets/js/tracker-io.js"
      via: "Calls TrackerApp.io.bindEvents() and boots tracker"
      pattern: "TrackerApp\\.io"
---

<objective>
Refactor the monolithic 3,724-line `tracker.html` file into clean HTML markup backed by `assets/css/tracker.css` and cohesive, zero-build vanilla JS IIFE modules under `assets/js/`.

Purpose: Eliminates the "Monolithic `tracker.html` File" tech debt item in `.planning/codebase/CONCERNS.md` by matching the modular architecture already used by `invoices.html` (`assets/css/invoices.css` + `assets/js/invoices.js`), isolating financial helpers for future testing, and making tracker UI/modals/IO maintainable without changing runtime behavior.
Output: `assets/css/tracker.css`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`, and a streamlined `tracker.html`.
</objective>

<execution_context>
@~/.gemini/antigravity/gsd-core/workflows/execute-plan.md
@~/.gemini/antigravity/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@GEMINI.md
@.planning/codebase/CONCERNS.md
@.planning/codebase/CONVENTIONS.md
@invoices.html
@assets/css/invoices.css
@assets/js/invoices.js
@tracker.html
</context>

<tasks>

<task type="auto">
  <name>Task 1: Extract inline CSS from tracker.html into assets/css/tracker.css</name>
  <files>assets/css/tracker.css, tracker.html</files>
  <read_first>
    - tracker.html (lines 1-1095 for `<head>` and `<style>...</style>`)
    - invoices.html (lines 1-30 for stylesheet link placement conventions)
    - assets/css/invoices.css (lines 1-30 for CSS formatting conventions)
  </read_first>
  <action>
Extract all CSS rules currently inside `<style>...</style>` in `tracker.html` (lines 15-1088) verbatim into `assets/css/tracker.css` (without `<style>` / `</style>` wrapper tags), preserving every `:root` custom property, animation `@keyframes`, responsive media query, and `@media print` rule identically.
In `tracker.html`, replace the inline `<style>...</style>` block with `<link rel="stylesheet" href="assets/css/tracker.css">` in the exact same `<head>` position (after the Google Fonts `<link>`, before `@supabase/supabase-js@2` and `assets/js/db.js`). Do not alter any class names, CSS variable names, or DOM element IDs.
  </action>
  <verify>
    <automated>node -e '
const fs = require("fs");
const css = fs.readFileSync("assets/css/tracker.css", "utf8");
const html = fs.readFileSync("tracker.html", "utf8");
if (!css.includes(":root") || !css.includes("@media print")) throw new Error("tracker.css missing expected rules");
if (/<\/?style\b/i.test(css)) throw new Error("tracker.css contains style tags");
const styleCount = (html.match(/<style\b/gi) || []).length;
const linkCount = (html.match(/href="assets\/css\/tracker\.css"/g) || []).length;
if (styleCount !== 0) throw new Error("Expected 0 <style> tags in tracker.html, got " + styleCount);
if (linkCount !== 1) throw new Error("Expected 1 tracker.css link in tracker.html, got " + linkCount);
console.log("CSS extraction OK:", css.split("\n").length, "lines");
'</automated>
  </verify>
  <done>`assets/css/tracker.css` contains all extracted styles, `tracker.html` links `assets/css/tracker.css` with zero inline `<style>` tags [HEAD=1 EXPECT=0], and `auth.js` -> fonts -> `tracker.css` -> `@supabase/supabase-js@2` -> `db.js` order is preserved.</done>
</task>

<task type="auto">
  <name>Task 2: Extract state, rendering, and modals into modular tracker JS IIFEs</name>
  <files>assets/js/tracker-state.js, assets/js/tracker-render.js, assets/js/tracker-modals.js</files>
  <read_first>
    - tracker.html (lines 1721-3163 for inline script constants, state, helpers, renderers, and modals)
    - assets/js/db.js (for `window.StudioDB` integration contract)
    - .planning/codebase/CONVENTIONS.md (IIFE, naming, error-handling, and escaping rules)
  </read_first>
  <action>
Split the first three logical subsystems from `tracker.html` lines 1721-3163 into zero-build vanilla JS IIFE files using `'use strict';`, 2-space indentation, single quotes, semicolons, and NO ES module `import`/`export` syntax:

1. `assets/js/tracker-state.js`:
   - Wrap in `(function (window) { 'use strict'; ... })(window);` and attach `window.TrackerApp`.
   - Include constants (`STORAGE_KEY`, `LEGACY_KEY`, `STATUS`, `PAYMENT_METHODS`, `ICONS`, `FILTER_META`, `VIEW_TOGGLE_ICONS`), DOM query helpers (`$`, `$$`) plus lazy/boot-safe DOM element reference cache (`dom` getter or `initDom()`), and mutable `state` object (`projects`, `currentView`, `lastListView`, `hasManualViewSelection`, `showCompletedProjects`, `currentFilter`, `searchQuery`, `editingId`, `activePaymentProjectId`, `activeInvoiceProjectId`, `payWindowFilter`, `payWindowSearch`, `expandedPayProjectIds`, `sortColumn`, `sortDirection`).
   - Guard `window` / `document` queries in initial state/DOM setup (e.g., `typeof document !== 'undefined'`) so pure helpers (`uid`, `payUid`, `escapeHTML`, `fmtMoney`, `fmtDateSingle`, `fmtDateRange`, `getProjectExpensesTotal`, `getProjectDates`, `getProjectPaidTotal`, `getProjectRemaining`, `isCompletedAndPaid`, `compareProjectsByIdOrder`) can also be evaluated safely in headless Node tests.
   - Include `getDefaultViewForOrientation`, `splitVisibleAndCompleted`, `buildProjectSeqMap`, `getProjectSeq`, `getFilteredProjects`, `loadProjects`, `saveProjects`, and `showToast` on `window.TrackerApp`.

2. `assets/js/tracker-render.js`:
   - Wrap in `(function (window) { 'use strict'; ... })(window);`, reading `const T = window.TrackerApp;`.
   - Implement and expose on `T.render`: `renderStatusPickerHTML`, `renderProjectTableRow`, `renderProjectGridCard`, `updateCompletedDrawerSection`, `renderTable`, `renderGrid`, `buildPieSlicePath`, `setPieHighlight`, `renderStatusPieChart`, `renderStats`, `updateHeaderBadge`, `syncStatusFilterUI`, `closeStatusFilterDropdown`, `syncActiveViewUI`, `renderAll` (also alias `T.renderAll = renderAll`).
   - Preserve exact `escapeHTML` escaping on all user-supplied fields (`p.title`, `p.deliverables`, `i.title`, `r.method`, `r.note`).
   - Export inline-HTML globals: `window.toggleCompletedProjects`, `window.toggleExpenseAccordion`, `window.toggleStatusNavbar`, `window.updateProjectStatus`.

3. `assets/js/tracker-modals.js`:
   - Wrap in `(function (window) { 'use strict'; ... })(window);`, reading `const T = window.TrackerApp;`.
   - Implement and expose on `T.modals`: `triggerDropletSplash`, `openDropletModal`, `closeDropletModal`, `addExpenseItemRow`, `getModalExpenseItems`, `updateModalCalculations`, `getModalStatus`, `setModalStatus`, `renderPaymentsModal`, `closeAllModalsInternal`.
   - Export all 23 modal/handoff globals on `window`: `window.slideTransitionToInvoice`, `window.openInInvoiceGenerator`, `window.openCurrentInInvoiceGenerator`, `window.openNewProjectModal`, `window.openEditProject`, `window.duplicateProject`, `window.addPresetExpense`, `window.openPaymentRecorder`, `window.closePaymentLedger`, `window.submitModalPayment`, `window.deletePaymentRecord`, `window.togglePayProjectDetails`, `window.winAddPayment`, `window.quickSettleProject`, `window.winDeletePay`, `window.openPaymentsModal`, `window.closePaymentsModal`, `window.openInvoiceSummary`, `window.closeInvoiceModal`, `window.confirmDeleteProject`, `window.executeDelete`, `window.executeReset`, `window.closeAllModals`.
  </action>
  <verify>
    <automated>node --check assets/js/tracker-state.js && node --check assets/js/tracker-render.js && node --check assets/js/tracker-modals.js && node -e '
const fs = require("fs");
for (const f of ["assets/js/tracker-state.js", "assets/js/tracker-render.js", "assets/js/tracker-modals.js"]) {
  const src = fs.readFileSync(f, "utf8");
  if (/\b(import|export)\s+/m.test(src)) throw new Error("ES module syntax found in " + f);
}
console.log("State, render, modals syntax & IIFE checks passed");
'</automated>
  </verify>
  <done>All three modules pass `node --check`, contain zero ES module `import`/`export` statements, expose `window.TrackerApp` and all 27 `window.*` inline handlers, and preserve `escapeHTML` sanitization and `StudioDB` calls.</done>
</task>

<task type="auto">
  <name>Task 3: Extract data IO and app bootstrap, wire tracker.html, and verify parity</name>
  <files>assets/js/tracker-io.js, assets/js/tracker-app.js, tracker.html</files>
  <read_first>
    - tracker.html (lines 3164-3724 for form submit, event bindings, Unified Data & CSV Hub, keyboard shortcuts, and `bootTracker`)
    - assets/js/tracker-state.js
    - assets/js/tracker-render.js
    - assets/js/tracker-modals.js
  </read_first>
  <action>
Extract the remaining inline JS from `tracker.html` lines 3164-3722 into two cohesive IIFE modules and wire all five scripts into `tracker.html`:

1. `assets/js/tracker-io.js`:
   - Wrap in `(function (window) { 'use strict'; ... })(window);`, reading `const T = window.TrackerApp;`.
   - Implement `getInvoiceDatabaseBackup`, `getInvoiceCountFromBackup`, `restoreInvoiceDatabase`, and attach `T.io = { getInvoiceDatabaseBackup, getInvoiceCountFromBackup, restoreInvoiceDatabase, bindEvents }`.
   - Inside `bindEvents()`, bind `#exportBtn` (JSON studio backup export), `#exportCsvBtn` (CSV financial report export), `#importBtn` (`fileInput.click()`), and `fileInput` `change` listener (merge/replace confirmation dialog via `confirmModalOverlay`). Preserve exact JSON payload schema (`app: 'luminosity-studio-suite'`, `version: 6`) and CSV output format.

2. `assets/js/tracker-app.js`:
   - Wrap in `(function (window) { 'use strict'; ... })(window);`, reading `const T = window.TrackerApp;`.
   - Bind `projectForm` `submit`, `modalStartDate`/`modalEndDate`/`modalClearDatesBtn` listeners, `fabBtn`/`#modalCloseBtn`/`#modalCancelBtn`/`#addExpenseItemBtn`/`paymentInput`/`.status-opt`, `.data-table th.sortable`, `#viewToggleBtn`, `#analyticsBtn`, `orientationMql`/`resize`/`orientationchange`, `#statusFilterBtn`/`.status-filter-option`, `#payWindowFilterGroup`/`winSearchInput`, `searchInput`/`searchClearBtn`, `filterStart`/`filterEnd`/`#clearDatesBtn`/`button[data-range-preset]`, `window` listeners (`studio:db-status`, `studio:remote-project-change`, `focus`), `#dataBtn`, `#shortcutsBtn`, `#paymentsOverviewBtn`, `#resetBtn`, outside-click popup dismissal, global `keydown` (`Escape`, `/`, `?`, `1`, `2`, `3`, `n`/`N`), and overlay backdrop click-to-close listeners.
   - Call `T.io.bindEvents()`, define `bootTracker()`, call `T.render.syncActiveViewUI()`, and invoke `bootTracker()`.

3. Update `tracker.html`:
   - Remove the monolithic inline `<script>...</script>` (lines 1721-3722) at the bottom of `<body>` and replace it with the exact ordered script tags right before `</body>`:
     - `<script src="assets/js/tracker-state.js"></script>`
     - `<script src="assets/js/tracker-render.js"></script>`
     - `<script src="assets/js/tracker-modals.js"></script>`
     - `<script src="assets/js/tracker-io.js"></script>`
     - `<script src="assets/js/tracker-app.js"></script>`
   - Keep `<script src="assets/js/auth.js"></script>` + `LuminosityAuth.requireSession()` first in `<head>`, and keep `@supabase/supabase-js@2` + `assets/js/db.js` in `<head>` before `<body>`.

4. Verify full parity across `tracker.html` and all extracted files:
   - Syntax check all 5 `assets/js/tracker-*.js` files with `node --check`.
   - Confirm `tracker.html` has 0 `<style>` tags, 1 `tracker.css` link, exactly 1 inline `<script>` (`requireSession()`), ordered `tracker-*.js` `<script>` tags, and every `window.<fn>` referenced in HTML or JS `onclick` attributes is defined across `assets/js/tracker-*.js`.
   - Run a headless Node `vm` smoke test on `assets/js/tracker-state.js` verifying `fmtMoney`, `getProjectExpensesTotal`, `getProjectPaidTotal`, `getProjectRemaining`, and `isCompletedAndPaid` produce expected results.
  </action>
  <verify>
    <automated>node --check assets/js/tracker-state.js && node --check assets/js/tracker-render.js && node --check assets/js/tracker-modals.js && node --check assets/js/tracker-io.js && node --check assets/js/tracker-app.js && node -e '
const fs = require("fs");
const vm = require("vm");
const html = fs.readFileSync("tracker.html", "utf8");
const inlineScripts = (html.match(/<script(?:\s[^>]*)?>[\s\S]*?<\/script>/gi) || []).filter(s => !/\ssrc=/i.test(s.split(">")[0]));
if (inlineScripts.length !== 1 || !inlineScripts[0].includes("requireSession")) {
  throw new Error("Expected exactly 1 inline script (requireSession), got " + inlineScripts.length);
}
const expectedOrder = [
  "assets/js/auth.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
  "assets/js/db.js",
  "assets/js/tracker-state.js",
  "assets/js/tracker-render.js",
  "assets/js/tracker-modals.js",
  "assets/js/tracker-io.js",
  "assets/js/tracker-app.js"
];
let lastIdx = -1;
for (const src of expectedOrder) {
  const idx = html.indexOf("src=\"" + src + "\"");
  if (idx === -1 || idx <= lastIdx) throw new Error("Script order invalid at " + src);
  lastIdx = idx;
}
const combinedJs = expectedOrder.slice(3).map(f => fs.readFileSync(f, "utf8")).join("\n");
const requiredGlobals = [
  "toggleCompletedProjects", "toggleExpenseAccordion", "toggleStatusNavbar", "updateProjectStatus",
  "slideTransitionToInvoice", "openInInvoiceGenerator", "openCurrentInInvoiceGenerator",
  "openNewProjectModal", "openEditProject", "duplicateProject", "addPresetExpense",
  "openPaymentRecorder", "closePaymentLedger", "submitModalPayment", "deletePaymentRecord",
  "togglePayProjectDetails", "winAddPayment", "quickSettleProject", "winDeletePay",
  "openPaymentsModal", "closePaymentsModal", "openInvoiceSummary", "closeInvoiceModal",
  "confirmDeleteProject", "executeDelete", "executeReset", "closeAllModals"
];
for (const fn of requiredGlobals) {
  if (!combinedJs.includes("window." + fn)) throw new Error("Missing global window." + fn);
}
const sandbox = { window: {}, Date, Math, Array, Object, Set, Map, Number, String, Boolean, JSON };
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync("assets/js/tracker-state.js", "utf8"), sandbox);
const T = sandbox.window.TrackerApp;
if (!T) throw new Error("TrackerApp not initialized");
const sample = { payment: 10000, status: "completed", expenseItems: [{ title: "Gear", amount: 2500 }], paymentRecords: [{ amount: 6000 }, { amount: 4000 }] };
if (T.getProjectExpensesTotal(sample) !== 2500) throw new Error("Expense calc failed");
if (T.getProjectPaidTotal(sample) !== 10000) throw new Error("Paid calc failed");
if (T.getProjectRemaining(sample) !== 0) throw new Error("Remaining calc failed");
if (T.isCompletedAndPaid(sample) !== true) throw new Error("isCompletedAndPaid failed");
console.log("All 5 tracker JS modules, HTML wiring, 27 window.* globals, and pure helper checks PASSED");
'</automated>
  </verify>
  <done>`tracker.html` contains zero inline `<style>` tags [HEAD=1 EXPECT=0], 1 inline `<script>` (`requireSession`) [HEAD=2 EXPECT=1], all 5 `assets/js/tracker-*.js` modules pass `node --check`, all 27 `window.*` handlers exist, and `tracker-state.js` pure helper smoke checks pass.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Browser session / `<head>` guard | Unauthenticated tab access to `tracker.html` must remain blocked before CSS/data/UI scripts execute |
| User-controlled project fields -> DOM `innerHTML` | Stored or imported `title`, `deliverables`, `expenseItems[].title`, `paymentRecords[].method/note` rendered into table/grid/modals |
| Imported JSON backup -> browser storage & `StudioDB` | Untrusted JSON uploaded via `#fileInput` parsed and merged/replaced into `projects` and `invoiceApp:*` |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261216-01 | Spoofing / Elevation | `tracker.html` `<head>` script ordering | high | mitigate | Keep `<script src="assets/js/auth.js"></script>` and `window.LuminosityAuth.requireSession()` as the first `<head>` scripts before `tracker.css`, `db.js`, and `tracker-*.js` |
| T-261216-02 | Tampering (XSS) | `assets/js/tracker-render.js`, `assets/js/tracker-modals.js` | high | mitigate | Preserve `escapeHTML(...)` around all user-supplied text fields inside template literals during extraction; introduce no `eval` or new unsanitized sinks |
| T-261216-03 | Tampering / DoS | `assets/js/tracker-io.js` JSON backup import | medium | mitigate | Preserve `try/catch` around `JSON.parse` and structural validation (`hasProjects` / `hasInvoices`) so malformed files fail safely via `showToast` |
</threat_model>

<verification>
1. `node --check` passes on all 5 extracted files (`assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`).
2. `tracker.html` has zero `<style>` tags, 1 `href="assets/css/tracker.css"` link, exactly 1 inline `<script>` (`LuminosityAuth.requireSession()`), and strict script load order `auth.js` -> `@supabase/supabase-js@2` -> `db.js` -> `tracker-state.js` -> `tracker-render.js` -> `tracker-modals.js` -> `tracker-io.js` -> `tracker-app.js`.
3. All 27 `window.*` handlers referenced by HTML and dynamic templates are exported and reachable.
4. `tracker-state.js` pure financial helpers evaluate cleanly in Node `vm` without requiring a bundler or DOM.
</verification>

<success_criteria>
- `tracker.html` shrinks from 3,724 lines of mixed CSS/HTML/JS to clean HTML markup + external asset links matching `invoices.html`.
- `assets/css/tracker.css` contains all extracted styles verbatim.
- `assets/js/tracker-{state,render,modals,io,app}.js` follow the project's `'use strict'` IIFE conventions with zero ES module `import`/`export` syntax.
- All automated syntax, parity, script-order, and pure-helper checks pass with zero errors.
</success_criteria>

<output>
After completion, create `.planning/quick/261216-lkf-fix-monolithic-tracker-html-file-tech-de/261216-lkf-SUMMARY.md` summarizing extracted files, line counts, and verification results.
</output>
