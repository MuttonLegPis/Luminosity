---
phase: quick-batch
plan: 270102-iex
subsystem: ui
tags: [css, design-tokens, invoices, admin, cleanup]
status: complete
commit: pending-coordinator-commit
completed: 2027-01-02
requires: []
provides:
  - Zero inline style= attributes in luminosity/invoices.html
  - Tokenized colors and loaded font references in luminosity/styles/invoices.css
  - Tokenized off-palette colors in luminosity/styles/admin.css
affects:
  - luminosity/invoices.html
  - luminosity/styles/invoices.css
  - luminosity/styles/admin.css
key-files:
  created: []
  modified:
    - luminosity/invoices.html
    - luminosity/styles/invoices.css
    - luminosity/styles/admin.css
decisions:
  - Replaced unloaded 'Fraunces', serif with already-loaded 'Plus Jakarta Sans', 'Outfit', sans-serif in invoices.css
  - Added --link: #3d63c9 to :root in invoices.css for both invoice link rules
  - Mapped off-palette danger/error/success/surface hex literals in invoices.css and admin.css to existing :root tokens
---

# Quick Batch 270102-iex: BUG-07 UI Token & Inline-Style Cleanup Summary

Removed all 25 inline `style=` attributes from `luminosity/invoices.html`, replaced the unloaded `'Fraunces'` font reference with `'Plus Jakarta Sans', 'Outfit', sans-serif`, and tokenized off-palette hex literals in `luminosity/styles/invoices.css` and `luminosity/styles/admin.css`.

## Accomplishments

- **Task 1 (`luminosity/invoices.html`, `luminosity/styles/invoices.css`):**
  - Added `--link: #3d63c9;` to `:root` and updated `.company-block a` and `.party-col a` to use `var(--link)`.
  - Replaced both `'Fraunces', serif` declarations (`.section-title`, `.db-id`) with `'Plus Jakarta Sans', 'Outfit', sans-serif`.
  - Replaced `#f5222d` in `.cloud-status-dot.error` and `.invoice-toast.is-error` with `var(--danger)`, and updated `.cloud-status-dot.error` `box-shadow` to `rgba(192, 85, 74, 0.7)`.
  - Added semantic classes (`.is-hidden`, `.brand-identity`, `.brand-controls`, `.btn-logout`, `.id-input-group`, `.input-uppercase`, `.btn-regen-id`, `.logo-controls-row`, `.logo-preview-thumb`, `.logo-controls-actions`, `.btn-upload-logo`, `.btn-remove-logo`, `.settings-save-status`, `.btn-danger-outline`, `.sidebar-db-card`, `.sidebar-db-count`, `.sidebar-db-total`, `.sidebar-db-desc`, `.btn-file-label`), `#stageDatabaseView { display: none; }`, and updated `.persist-note` + `.persist-note .cloud-status-dot`.
  - Removed all 25 inline `style=` attributes from `luminosity/invoices.html` while preserving all IDs, `data-*`, `aria-*`, and script ordering.
- **Task 2 (`luminosity/styles/admin.css`):**
  - Replaced `#141210` with `var(--bg-primary)` in `.portal-input`.
  - Replaced `#ef4444` with `var(--danger)` and `rgba(239, 68, 68, 0.18)` with `rgba(192, 85, 74, 0.18)` in `.portal-input.is-error`.
  - Replaced `#f87171` in `.input-error` and `#fca5a5` in `.btn-danger` with `var(--danger)`.
  - Replaced `#86efac` in `.badge-chip.success` with `var(--status-completed)`.

## Deviations from Plan

None - plan executed exactly as written.

## Verification

- Static check passed: zero `style=` attributes or hex literals (`#252220`, `#4a453d`, `#d9a463`, `#c0554a`) in `luminosity/invoices.html`; zero `Fraunces` or `#f5222d` in `luminosity/styles/invoices.css`; `--link: #3d63c9` defined; zero `#ef4444`, `#f87171`, `#fca5a5`, `#86efac`, `#141210`, or `rgba(239, 68, 68, ...)` in `luminosity/styles/admin.css`.
- `npm test` exited with code `0` (all suites passing, including `test:push`, `test:site`, `test:core`, `test:invoices`, `test:tracker`, `test:admin`, and `test:auth`).

## Commits

- `pending-coordinator-commit` (edits left unstaged in working tree per parallel coordinator protocol)

## Self-Check: PASSED
