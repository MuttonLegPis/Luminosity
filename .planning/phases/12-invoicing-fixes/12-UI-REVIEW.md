# Phase 12 — UI Review

**Audited:** 2026-12-30
**Baseline:** Abstract 6-pillar standards (no UI-SPEC.md exists for this phase)
**Screenshots:** not captured (no dev server on localhost:3000/5173/8080 — all probes returned 000; code-only audit)
**Interaction captures:** off (workflow.ui_interaction_capture is false)

**Scope note:** Phase 12 is a static, zero-build front end (plain HTML/CSS/JS — no React/Tailwind/shadcn, no `src/`, no `components.json`). Audit methods were adapted accordingly: string literals in `luminosity/scripts/**` and `luminosity/invoices.html`, CSS custom properties and rules in `luminosity/styles/invoices.css` / `tracker.css`. Registry safety audit skipped (shadcn not initialized). All interaction findings below are code-derived; no post-interaction captures exist.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Contract handoff strings implemented verbatim, but "Saved Locally" is shown on total save failure and the PDF fallback blames "mobile browser" regardless of device |
| 2. Visuals | 3/4 | Clear sheet-first hierarchy and every icon-only button has an aria-label; the sticky notice's dismiss button has no hover/focus feedback and uses a float-based layout |
| 3. Color | 2/4 | Token palette exists and accent is disciplined (24 uses), but 69 hardcoded hex values drift from tokens — two competing reds (#f5222d vs --danger #c0554a) and an off-palette link blue |
| 4. Typography | 2/4 | 14 distinct font sizes and 4 weights exceed the abstract ceiling; 'Fraunces' is referenced in CSS but never loaded by invoices.html, so section titles silently fall back to generic serif |
| 5. Spacing | 2/4 | No spacing scale — near-duplicate one-off values (9px 11px / 9px 12px / 9px 14px), negative margins, and inline style attributes duplicating spacing on two controls |
| 6. Experience Design | 3/4 | Hydration gating, serialized saves, collision-safe IDs and destructive confirms are all present; but a failed save reads as success ("Saved Locally") with no error notice, and print/PDF saves have no catch |

**Overall: 15/24**

---

## Top 3 Priority Fixes

1. **Total save failure is mislabeled as success** — A user whose cloud sync AND local storage both fail (the exact "storage unavailable or full" scenario Phase 12-03 was built for) sees the button flash "Saved Locally" and believes the invoice is saved; it is not, and no error notice appears. `writeInvoiceToHistory` returns only `savedOk` (`data.js:294-302` — `savedLocally` is computed but discarded), and `form.js:332` maps any `false` to "Saved Locally". **Fix:** return a three-state result (`'saved' | 'savedLocally' | 'failed'`) from `writeInvoiceToHistory`; on `'failed'`, flash "Not saved" and call `showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error')`. Also wrap the two `await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true })` calls in `export.js:272,279` in try/catch so a throwing save cannot silently block Print/Export PDF.
2. **'Fraunces' is referenced but never loaded** — `invoices.css:474` (.section-title) and `invoices.css:1138` (.db-id) declare `font-family: 'Fraunces', serif`, but the Google Fonts link in `invoices.html:26` loads only Plus Jakarta Sans, Outfit, Inter, Urbanist and JetBrains Mono. Sidebar section titles and the database ID column render in a generic fallback serif, diverging from the intended typography on every page load. **Fix:** add `family=Fraunces:opsz,wght@9..144,600` to the fonts URL in `invoices.html:26`, or switch both rules to the already-loaded Plus Jakarta Sans.
3. **Error red and link blue drift from the token palette** — The toast/cloud-dot error red is hardcoded `#f5222d` (`invoices.css:1515,1541`) while the declared danger token is `--danger: #c0554a` (`invoices.css:14`) — two different reds in one system; invoice-sheet links use off-palette `#3d63c9` (`invoices.css:831,927`); and `invoices.html:323,331` re-declare token values inline (`#252220`, `#4a453d`, `#d9a463`, `#c0554a`). **Fix:** use `var(--danger)` for `#f5222d` occurrences (or retune the token if the brighter red is intentional — pick one), move the link blue to a `--link` token, and replace the two inline style blocks with classes.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4) — WARNING

**What the contract strings required (from 12-CONTEXT/PLAN) and what shipped:**

- ✅ `scripts/tracker/modals.js:64` — "That project no longer exists. Nothing was sent to Invoice Studio." (missing-project handoff toast)
- ✅ `scripts/tracker/modals.js:104` — "Could not send the project to Invoice Studio: browser storage is unavailable or full." (double-store failure toast)
- ✅ `scripts/invoices/app.js:257-261` — "The project sent from the Tracker could not be read, so nothing was imported. Send it again from the Tracker." (sticky corrupt-handoff notice, `variant: 'error'`, `sticky: true`)
- ✅ `scripts/invoices/form.js:333` + `export.js:273,280` — "Saved as #<id>" confirmation when a save reassigns the id (D-03)
- ✅ Destructive confirms are specific, not generic: "This clears saved defaults, invoice history and month counters. Continue?" (`form.js:515`), "This resets the stored counter for this month…" (`form.js:528`)
- ✅ Empty states are specific with guidance: "No saved invoices yet" + "Use the Controls panel to create and save your first invoice for PDF export or CSV reporting." (`data.js:345`); search-empty variant at `data.js:343`; preview placeholders "Add your company details in Defaults" / "Add client details" / "Add project details" (`form.js:80,91,99`)
- ✅ Button labels are task-specific, no generic "Submit"/"Click Here" found: "Save invoice to database" (`invoices.html:291`), "Save defaults" (`:348`), "Reset invoice counter" (`:349`), "Export all to CSV" (`:369`), "Print instead" (`:106`)

**Findings:**

- **WARNING — misleading success label on failure path.** `form.js:332`: `let label = ok ? 'Saved' : 'Saved Locally';` — `ok` is `savedOk` (cloud write succeeded), so *any* false, including total failure, renders as "Saved Locally". The copy promises storage that may not exist. (Same root cause as Priority Fix 1.)
- **WARNING — wrong attribution in PDF fallback.** `export.js:101`: "PDF export failed in mobile browser. Opening print dialog instead." The html2pdf failure path (`export.js:99-109`) is device-independent; on desktop this copy tells the user something untrue. Suggest "PDF export failed in this browser. Opening the print dialog instead."
- **Minor — native dialogs break the notice system.** `data.js:133` (`alert("That file doesn't look like a valid backup.")`) and `data.js:185` (cloud-sync-failure alert) use native `alert()` while the rest of the app uses styled toasts/notices. The copy itself is fine; the channel is inconsistent and unstyled.

### Pillar 2: Visuals (3/4) — WARNING

Code-only audit (no screenshots captured), so hierarchy claims are inferred from CSS structure.

- ✅ Clear focal point: the invoice sheet (`.logo-box` 96×96, `.invoice-title` 32px/800, letter-spacing 5px — `invoices.css:807-814,842-854`) dominates the stage; the 410px sidebar form is secondary (`invoices.css:38-44`).
- ✅ Every icon-only button is paired with a label: `#btnRegenId` has both `title` and `aria-label="Regenerate invoice number"` (`invoices.html:268`); line-item remove buttons have `title="Remove item"` + `aria-label="Remove line item"` (`form.js:22`); the sticky notice's close button gets `aria-label="Dismiss notice"` (`form.js:412`).
- ✅ The corrupt-handoff notice meets the 12-03 spec: `role="status" aria-live="polite"` on `#invoiceStatusNotice` (`invoices.html:80`), sticky variant keeps the button until dismissed (`form.js:407-415`), close button ≥32×32 desktop / 44×44 under 900px (`invoices.css:1549-1574`), and it is excluded from print and PDF output (`invoices.css:1440-1448`, `export.js:81,84`).
- **WARNING — no hover/focus feedback on `.toast-close`.** `invoices.css:1549-1562` sets `background: none; border: none; color: inherit` with no `:hover` or `:focus-visible` rule. Every other interactive element in the file gets a gold focus ring (`invoices.css:255-261`) or accent border (`invoices.css:431-434`); this button gets neither, so keyboard and mouse users get no confirmation the dismiss target is active.
- **Minor — float-based dismiss layout.** The close button is `prepend`ed then `float: right` with negative margins (`form.js:415`, `invoices.css:1550-1551`). It works, but text wraps around a floated node inside a `role="status"` live region — a flex row (`display:flex; gap`) on `.invoice-toast` would be sturdier and keeps the button out of the text flow.
- **Minor — sticky notice can be silently replaced.** Any later `showInvoiceNotice` call overwrites `textContent` and drops the close button (`form.js:399-400`), so a corrupt-handoff notice disappears without the user dismissing it if, say, they save an invoice meanwhile. Arguably acceptable (the condition is resolved), but it contradicts "stays until dismissed".

### Pillar 3: Color (2/4) — WARNING

- ✅ A declared token palette exists (`invoices.css:1-18`): `--ink`, `--paper`, `--app-bg`, `--sidebar-bg`, `--accent: #d9a463`, `--accent-dark`, `--danger: #c0554a`, `--field-bg`, `--field-border`, etc.
- ✅ Accent discipline: `var(--accent)` appears 24× — primary buttons, focus rings (`invoices.css:260`), input focus border (`:433`), warning toast border (`:1544`), logo "L" glyph (`:628,863`), ID chip accents. Rough 60/30/10 intent holds structurally (light stage ≈60, dark sidebar ≈30, gold accent ≈10), though distribution could not be verified visually (no screenshots).
- **WARNING — two competing reds.** Error states hardcode `#f5222d` (`invoices.css:1515` cloud-status dot, `:1541` `.invoice-toast.is-error`) while the token is `--danger: #c0554a` (`invoices.css:14`, also inlined at `invoices.html:331`). The same semantic meaning ("error/danger") renders in two visibly different reds depending on surface.
- **WARNING — off-palette blue.** Invoice-sheet links use `#3d63c9` (`invoices.css:831,927`) — a blue that exists nowhere in the token palette or the rest of the app.
- **WARNING — 69 hardcoded hex values** in `invoices.css`. Many are defensible (print-sheet ink `#1c1c1c`/`#3d3d3d` must stay fixed for print stability; `#12100e` theme-color), but `invoices.html:323` inlines `background:#252220;border:1px solid #4a453d;color:#d9a463` and `invoices.html:331` inlines `color:#c0554a` — exact token values re-declared as literals in markup, which will drift the moment a token changes.
- Note: hardcoded-color and 60/30/10 checks are class/property-level only; without screenshots the rendered distribution is unverified.

### Pillar 4: Typography (2/4) — WARNING

Distribution measured across `invoices.css`:

- **Sizes (14 distinct):** 11, 11.5, 12, 12.5, 12.8, 13, 13.5, 14, 15, 16, 18, 20, 32, 34 px. Abstract standard flags >4; this is 3.5× that. Worse, five sizes sit inside a 1.5px band (12 / 12.5 / 12.8 / 13 / 13.5 — `invoices.css:818,826,921,421` etc.), which reads as drift rather than hierarchy.
- **Weights (4):** 500, 600, 700, 800. Abstract standard flags >2; 800 is used only on `.invoice-title` and `.logo-box .mono` (`invoices.css:809,865`), so collapsing to 700 would lose almost nothing.
- **Families:** 5 loaded via Google Fonts (`invoices.html:26`: Plus Jakarta Sans, Outfit, Inter, Urbanist, JetBrains Mono) plus a 6th referenced but **not loaded**: `'Fraunces', serif` at `invoices.css:474` (.section-title) and `invoices.css:1138` (.db-id). On the invoices page Fraunces never resolves — both surfaces render in the browser's default serif. (tracker.css uses Fraunces too, but that is a separate document; it does not load it here either.)
- ✅ Role assignment where fonts do load is coherent: Inter for body/fields, Plus Jakarta Sans for display/headings, JetBrains Mono for monospace contexts.
- **Minor — inline font declarations:** `invoices.html:331` sets `font-size:11.5px` inline on the Remove-logo button; `invoices.html:323` sets `font-weight:700` inline.

### Pillar 5: Spacing (2/4) — WARNING

- ✅ Some clusters are consistent: toast padding `12px 16px` (`invoices.css:1529`), field padding `9px 11px` (`:419,442`), border radii tokenized (`--radius: 10px`, plus deliberate 8/12/999px).
- **WARNING — no scale, many one-offs.** Distinct spacing declarations include `5px`, `7px 4px`, `9px 11px`, `9px 12px`, `9px 14px`, `10px 22px 18px`, `14px 22px 0`, `26px 0 12px`, `46px 56px 40px`, `40px 50px !important`, `34px`, `44px`, `48px 16px`. The 9px-family triplet (11/12/14) in adjacent sidebar controls is the clearest sign of hand-tuned rather than scaled values.
- **WARNING — negative margins as layout:** `-1px` bottom margin on `.company-block .company-name` (`invoices.css:827`) and `-2px -4px 0 8px` on `.toast-close` (`invoices.css:1551`) — optical nudges that will drift with font changes.
- **Minor — inline spacing:** `invoices.html:331` (`padding:3px 8px`) and `invoices.html:323` (sizing inline) bypass any shared value; the 48px settings preview is sized purely by inline style while the sheet logo box is sized by class (`invoices.css:842-844`) — two mechanisms for one concept.
- Print block uses `!important` spacing (`invoices.css:1425-1430,1450-1456`) — acceptable for print isolation, noted for completeness.

### Pillar 6: Experience Design (3/4) — WARNING

Code-derived only (interaction capture off; no post-interaction states captured).

**Strengths (verified in code):**

- ✅ Hydration gate: every invoice/settings control plus Print/Export PDF is disabled until cloud hydration settles (`app.js:29-37,142,345-350`) — prevents saving against unhydrated state.
- ✅ Save integrity: page-level `saveChain` serializes overlapping saves so two saves cannot clobber the index (`data.js:200-212`); the invoice object is snapshotted before queueing so switching invoices mid-save cannot write the wrong invoice (`data.js:205-208`); id collisions regenerate before any write and sync the visible input (`data.js:253-262`); unchanged reprints keep their id via the `invoiceContent` fingerprint (`data.js:214-252`, `export.js:272,279`).
- ✅ Re-entry guards: `isExportingPdf` blocks double PDF export with "Generating..." feedback (`export.js:15-23`); save button disabled during save with `finally` re-enable (`form.js:324-337`); `flashButton` remembers the original label once so double-flashes cannot freeze flashed text (`form.js:544-551`).
- ✅ Destructive actions confirmed: reset-all (`form.js:515`), counter reset (`form.js:528`), backup import (`data.js:136`). CSV cells are formula-injection guarded (`data.js:445-447`).
- ✅ Non-silent handoff (12-03 core): shape-gated `readStaged` treats non-object/array-without-title/parse-error as corrupt (`app.js:229-241`), clears both stores (`app.js:253-256`, `app.js:39-51`), and shows the sticky error notice; tracker side toasts on both failure modes (`modals.js:61-66,104`).
- ✅ Empty-logo fallback: `renderLogoImage` validates the data URL and renders the "L" box otherwise (`state.js:252-273`), applied to sheet, settings preview (`form.js:356-357`) and print/PDF via the same DOM.

**Findings:**

- **WARNING (Priority Fix 1) — failed save is silent and mislabeled.** `writeInvoiceToHistory` computes `savedLocally` but returns only `savedOk` (`data.js:294-302`); `form.js:332` shows "Saved Locally" for any false result, including when both cloud and local writes fail. No error notice is shown anywhere on the save path (`form.js:314-338` has `try/finally`, no `catch`, no notice call). A user in a storage-full browser is told their invoice is saved when it is not.
- **WARNING — print/PDF saves are unguarded.** `export.js:272,279` `await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true })` with no try/catch: if the save rejects (e.g., `StudioDB.storeSet` throwing — `state.js:65-67` propagates), Print/Export PDF aborts with zero feedback.
- **Minor — sticky notice overwritten** by any subsequent notice (see Visuals): `form.js:394-421` resets timer and content unconditionally.
- **Minor — notice auto-dismiss timer is fixed at 5500ms** (`form.js:419`) regardless of message length; the corrupt-handoff copy is long, but it is sticky, so the risk is limited to mid-length warnings like the staged-draft ones (`app.js:328-333`).
- **Minor — PDF button uses `pointerEvents: 'none'`** (`export.js:22`) rather than `disabled`/`aria-busy`; keyboard re-entry is caught by the `isExportingPdf` guard, but assistive tech gets no busy signal.

---

## Files Audited

- `luminosity/invoices.html`
- `luminosity/scripts/invoices/app.js`
- `luminosity/scripts/invoices/form.js`
- `luminosity/scripts/invoices/state.js`
- `luminosity/scripts/invoices/data.js`
- `luminosity/scripts/invoices/export.js`
- `luminosity/scripts/tracker/modals.js`
- `luminosity/styles/invoices.css`
- `luminosity/styles/tracker.css` (toast/error variants, cross-check only)
- `.planning/phases/12-invoicing-fixes/12-01..03 PLAN/SUMMARY.md`, `12-CONTEXT.md` (contract strings and intent)