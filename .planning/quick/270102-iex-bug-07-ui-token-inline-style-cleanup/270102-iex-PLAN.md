---
phase: quick-batch
plan: 270102-iex
type: execute
wave: 1
depends_on: []
files_modified:
  - luminosity/invoices.html
  - luminosity/styles/invoices.css
  - luminosity/styles/admin.css
autonomous: true
---

<objective>
Resolve BUG-07 (UI token & inline-style cleanup) across the Invoice Studio and Admin Console stylesheets and markup: extract all inline `style=` attributes from `luminosity/invoices.html` into classes/ID rules in `luminosity/styles/invoices.css`, replace the unloaded `'Fraunces'` font reference with the already-loaded `'Plus Jakarta Sans'`, tokenize off-palette hex literals in `luminosity/styles/invoices.css` and `luminosity/styles/admin.css`, and confirm `npm test` passes.

Purpose: Eliminate duplicated literal hex colors, inline markup styles (blocking future CSP hardening), and the broken `'Fraunces'` font fallback identified in the Phase 11 and Phase 12 UI reviews.
Output: Clean, tokenized `luminosity/invoices.html`, `luminosity/styles/invoices.css`, and `luminosity/styles/admin.css` with zero behavior or test regressions.
</objective>

<context>
@D:/Codespace/Luminosity/.planning/STATE.md
@D:/Codespace/Luminosity/.planning/phases/11-backup-purge-test-safety-net-module-splits/11-UI-REVIEW.md
@D:/Codespace/Luminosity/.planning/phases/12-invoicing-fixes/12-UI-REVIEW.md
@D:/Codespace/Luminosity/luminosity/invoices.html
@D:/Codespace/Luminosity/luminosity/styles/invoices.css
@D:/Codespace/Luminosity/luminosity/styles/admin.css
</context>

<tasks>

<task type="auto">
  <name>Task 1: Extract inline style= attributes from invoices.html and clean font/color tokens in invoices.css</name>
  <files>luminosity/invoices.html, luminosity/styles/invoices.css</files>
  <action>
1. In `luminosity/styles/invoices.css`:
   - Add `--link: #3d63c9;` to `:root` (lines 1-18).
   - Replace both `'Fraunces', serif` declarations (`.section-title` at line 474 and `.db-id` at line 1138) with `'Plus Jakarta Sans', 'Outfit', sans-serif` (already loaded by `luminosity/invoices.html:24`, matching `.brand-name`, `.invoice-id-chip`, `.invoice-title`, and `.db-empty-title` — no extra Google Font request needed).
   - Replace `#3d63c9` in `.company-block a` (line 831) and `.party-col a` (line 927) with `var(--link)`.
   - Replace `#f5222d` in `.cloud-status-dot.error` (line 1515) with `var(--danger)` and update its `box-shadow` (line 1516) from `rgba(245, 34, 45, 0.7)` to `rgba(192, 85, 74, 0.7)` to match `--danger: #c0554a`.
   - Replace `#f5222d` in `.invoice-toast.is-error` (line 1541) with `var(--danger)`.
   - Add rules/classes covering every inline `style=` attribute extracted from `luminosity/invoices.html`, using existing `:root` tokens (`var(--sidebar-bg-2)`, `var(--field-border)`, `var(--accent)`, `var(--danger)`, `var(--sidebar-text)`, `var(--sidebar-text-dim)`):
     - `.is-hidden` (`display: none;`) — used for `#btnNewInvoiceMain`, `#btnExportBackup2`, `#logoFileInput`, `#backupFileInput`.
     - `#stageDatabaseView` (`display: none;`) — initial hidden state; JS (`export.js:297`) still toggles `dbView.style.display = showDb ? 'block' : 'none'` and checks `=== 'block'`, so this remains 100% compatible.
     - `.brand-identity` (`display: flex; align-items: center; gap: 12px;`) and `.brand-controls` (`display: flex; align-items: center; gap: 6px; margin-left: auto;`).
     - `.btn-logout` (`font-size: 11px; padding: 4px 9px; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; color: var(--sidebar-text-dim); display: inline-flex; align-items: center; gap: 4px; cursor: pointer;`).
     - `.id-input-group` (`display: flex; gap: 6px;`), `.input-uppercase` (`text-transform: uppercase;`), `.btn-regen-id` (`padding: 9px 10px; display: inline-flex; align-items: center; justify-content: center;`).
     - `.logo-controls-row` (`display: flex; align-items: center; gap: 12px; margin-bottom: 14px;`), `.logo-preview-thumb` (`width: 48px; height: 48px; border-radius: 8px; background: var(--sidebar-bg-2); border: 1px solid var(--field-border); display: flex; align-items: center; justify-content: center; color: var(--accent); font-weight: 700;`), `.logo-controls-actions` (`display: flex; flex-direction: column; gap: 6px;`), `.btn-upload-logo` (`font-size: 11.5px; padding: 5px 10px; cursor: pointer; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px; display: inline-block; text-align: center;`), `.btn-remove-logo` (`font-size: 11.5px; padding: 3px 8px; color: var(--danger);`).
     - `.settings-save-status` (`font-size: 11.5px; color: var(--accent); margin-bottom: 10px;`).
     - `.btn-danger-outline` (`color: var(--danger);`).
     - `.sidebar-db-card` (`background: var(--sidebar-bg-2); border: 1px solid var(--field-border); border-radius: 8px; padding: 12px 14px; margin-bottom: 14px;`), `.sidebar-db-count` (`font-size: 14px; font-weight: 700; color: var(--sidebar-text);`), `.sidebar-db-total` (`font-size: 12px; color: var(--accent); margin-top: 2px;`), `.sidebar-db-desc` (`font-size: 12.5px; color: var(--sidebar-text-dim); margin: 0 0 16px; line-height: 1.5;`).
     - `.btn-file-label` (`cursor: pointer; text-align: center;`).
     - Update the existing `.persist-note` rule (around line 638) to include the inline layout overrides (`margin-top: auto; padding: 14px 22px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 10.5px; color: var(--sidebar-text-dim); display: flex; align-items: center; gap: 6px;`), and add `.persist-note .cloud-status-dot` (`width: 7px; height: 7px;`).

2. In `luminosity/invoices.html`:
   - Remove all 25 inline `style=` attributes (lines 160, 188, 197, 205, 261, 262, 264, 288, 317, 318, 321, 322, 324, 326, 340, 345, 354, 355, 356, 359, 367, 368, 370, 377, 378) and apply the corresponding classes above.
   - Preserve every DOM `id`, `data-*` attribute, `aria-*` attribute, `type`, `accept`, `title`, and existing class name so no JS hooks or tests break (in particular, keep `#stageDatabaseView`, `#logoutBtn`, `#invoiceIdInput`, `#btnRegenId`, `#btnNewInvoiceMain`, `#settingsLogoPreview`, `#logoFileInput`, `#btnRemoveLogo`, `#settingsSaveStatus`, `#btnResetAll`, `#sidebarDbCount`, `#sidebarDbTotal`, `#btnExportBackup2`, `#backupFileInput`, `#persistNote`, `#invoiceCloudDot`).
   - Do not modify any `<script>` tags or their ordering (`tests/site/script-order.test.cjs` and `tests/push/client.test.cjs` enforce script order).
  </action>
  <verify>
    <automated>node -e "const fs=require('fs'); const html=fs.readFileSync('luminosity/invoices.html','utf8'); const css=fs.readFileSync('luminosity/styles/invoices.css','utf8'); if(/style=/.test(html)) throw new Error('inline style remains in invoices.html'); if(/Fraunces/i.test(css)) throw new Error('Fraunces remains in invoices.css'); if(/#f5222d/i.test(css)) throw new Error('#f5222d remains in invoices.css'); if(!/--link:\s*#3d63c9/i.test(css)) throw new Error('--link token missing'); console.log('invoices cleanup OK');"</automated>
  </verify>
  <done>Zero `style=` attributes remain in `luminosity/invoices.html`; `'Fraunces'` is replaced with `'Plus Jakarta Sans', 'Outfit', sans-serif`; `#f5222d` uses `var(--danger)`; `#3d63c9` uses `var(--link)`; and no `#252220`/`#4a453d`/`#d9a463`/`#c0554a` literals appear in `invoices.html`.</done>
</task>

<task type="auto">
  <name>Task 2: Replace off-palette hex literals in admin.css with existing :root tokens and run npm test</name>
  <files>luminosity/styles/admin.css</files>
  <action>
In `luminosity/styles/admin.css`, replace the off-palette hex literals with the file's existing `:root` tokens (defined at lines 1-27):
- Line 147 (`.portal-input`): `background: #141210;` -> `background: var(--bg-primary);`
- Line 160 (`.portal-input.is-error`): `border-color: #ef4444;` -> `border-color: var(--danger);`
- Line 161 (`.portal-input.is-error`): `box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.18);` -> `box-shadow: 0 0 0 3px rgba(192, 85, 74, 0.18);` (matches `--danger: #c0554a`)
- Line 190 (`.input-error`): `color: #f87171;` -> `color: var(--danger);`
- Line 263 (`.btn-danger`): `color: #fca5a5;` -> `color: var(--danger);`
- Line 275 (`.badge-chip.success`): `color: #86efac;` -> `color: var(--status-completed);`

Keep `.btn-danger:hover:not(:disabled)` (`color: #fff;`) and the `:root` definitions untouched. Do not modify `admin.html` or any JS files.

After editing, run `npm test` to verify all existing test suites pass.
  </action>
  <verify>
    <automated>node -e "const fs=require('fs'); const css=fs.readFileSync('luminosity/styles/admin.css','utf8'); const bad=/#ef4444|#f87171|#fca5a5|#86efac|#141210|rgba\(239,\s*68,\s*68/i; if(bad.test(css)) throw new Error('off-palette literal remains in admin.css: '+css.match(bad)[0]); console.log('admin.css cleanup OK');"; if ($LASTEXITCODE -eq 0) { npm test }</automated>
  </verify>
  <done>Zero occurrences of `#ef4444`, `#f87171`, `#fca5a5`, `#86efac`, `#141210`, or `rgba(239, 68, 68, ...)` remain in `luminosity/styles/admin.css`, and `npm test` exits 0 with all suites passing.</done>
</task>

</tasks>

<verification>
- Verify zero `style=` attributes remain in `luminosity/invoices.html`.
- Verify zero `Fraunces` or `#f5222d` references remain in `luminosity/styles/invoices.css`, and `--link` token is defined and used for both link rules.
- Verify zero `#ef4444`, `#f87171`, `#fca5a5`, `#86efac`, `#141210` references remain in `luminosity/styles/admin.css`.
- Verify `npm test` passes completely (exit 0).
</verification>

<success_criteria>
- All inline `style=` attributes removed from `luminosity/invoices.html` and moved to semantic rules in `luminosity/styles/invoices.css`.
- `'Fraunces'` replaced with `'Plus Jakarta Sans', 'Outfit', sans-serif` in `luminosity/styles/invoices.css`.
- Off-palette colors in both `luminosity/styles/invoices.css` and `luminosity/styles/admin.css` replaced with `:root` tokens.
- `npm test` passes with zero failures.
</success_criteria>

<output>
Create `D:/Codespace/Luminosity/.planning/quick/270102-iex-bug-07-ui-token-inline-style-cleanup/270102-iex-SUMMARY.md` when done.
</output>
