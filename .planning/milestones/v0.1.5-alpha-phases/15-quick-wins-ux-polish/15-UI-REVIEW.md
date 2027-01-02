# Phase 15 — UI Review

**Audited:** 2027-01-02
**Baseline:** `15-UI-SPEC.md` (approved 2027-01-02)
**Screenshots:** not captured (no dev server on localhost:3000, 5173, or 8080 — code-only audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Reset Password & incomplete handoff copy match contract verbatim; `textContent` swaps replace labels instead of keeping width stable |
| 2. Visuals | 3/4 | Clean CSS-only loading primitives; `.skeleton-cell` lacks `gap` and `luminosity/index.html` loads `loading.css` after `mobile.css` |
| 3. Color | 2/4 | `#resetPasswordError` (`#f87171`) passes AA (6.28:1), but `.db-table-wrap` misses `.loading-surface-light` and mobile `#btnExportPdf` spinner is `#f5f2eb` on `#d9a463` (1.99:1) |
| 4. Typography | 4/4 | Reuses existing font families, sizes, and weights verbatim; minor skeleton height delta (`10/12/16px` vs `12/14/20px`) |
| 5. Spacing | 3/4 | `#resetPasswordForm` uses clean `gap: 16px` (zero inline styles); `.skeleton-cell` is missing `gap: 12px` |
| 6. Experience Design | 2/4 | `loading.css` has full `prefers-reduced-motion` static fallbacks and strong ARIA semantics, but `fetchUsersList()` `catch` leaves skeletons stuck and mobile `admin` grid lacks `.skeleton-row td` span |

**Overall: 17/24**

---

## Top 3 Priority Fixes

1. **[BLOCKER] Clear admin table skeletons on network error (`luminosity/scripts/admin/users.js:126-129`)** — If `GET /api/admin/users` throws a network error, `fetchUsersList()` shows a toast and stops the top progress bar, but never calls `renderUsersTable()` (unlike the `!resp.ok` branch at line 119). Users see 3 permanent skeleton rows. — **Fix:** Call `renderUsersTable();` inside the `catch (_)` block before `return false;`.
2. **[BLOCKER] Fix surface-aware contrast on Invoice Database skeletons & mobile `#btnExportPdf` spinner (`luminosity/invoices.html:167`, `luminosity/styles/loading.css:184-188`)** — On desktop, `.db-table-wrap` has white `var(--paper)` background without `.loading-surface-light`, rendering dark-mode white-tinted skeletons nearly invisible. On mobile (`<= 900px`), `.stage-toolbar .btn-dark` (`#btnExportPdf`) switches to gold `#d9a463`, but `loading.css` only overrides spinner ink for `.btn-primary.is-loading` and `.portal-btn.is-loading`, leaving `#f5f2eb` on `#d9a463` (1.99:1). — **Fix:** Add `.loading-surface-light` to `.db-table-wrap` (or include `.db-table-wrap` in the `loading.css` light-surface selector list), and add `.stage-toolbar .btn-dark.is-loading::after` to the dark-ink spinner rule (`#12100e` on `#d9a463` = 8.53:1).
3. **[WARNING] Add `gap: 12px` to `.skeleton-cell`, full-width span on mobile admin `.skeleton-row td`, and fix `loading.css` load order in `luminosity/index.html`** — Without `gap`, the 3 admin skeleton bars touch as a single solid block; on `<= 768px`, `mobile.css:1996` only spans `.table-loading-cell` (removed class), so `.skeleton-row td` collapses into column 1; `luminosity/index.html:512-513` loads `loading.css` after `mobile.css`. — **Fix:** Add `gap: 12px;` to `.skeleton-row .skeleton-cell` in `loading.css:89-93`, replace/extend `.table-loading-cell` with `.skeleton-row td { grid-column: 1 / -1; }` in `mobile.css:1996`, and move `loading.css` above `mobile.css` in `luminosity/index.html`.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)
- **PASS:** `admin.html:236-263` & `luminosity/scripts/admin/app.js:196-210` — `Confirm New Password`, `Update Password`, `N.PASSWORD_MIN_ERROR`, and mismatch message (`Passwords do not match. Re-enter both fields so they match and try again.`) match `15-UI-SPEC.md` verbatim.
- **PASS:** `luminosity/scripts/invoices/app.js:385-393` — Incomplete handoff warning (`Project imported with missing details (${missingDetails.join(', ')}). Review before exporting.`) matches contract verbatim.
- **WARNING:** `luminosity/scripts/admin/app.js:33,98,215,256,314` & `luminosity/scripts/invoices/export.js:21` — Mutating `btn.textContent` (`'Unlocking...'`, `'Creating...'`, `'Updating...'`, `'Deleting...'`, `'Restoring...'`, `'Generating...'`) while `.is-loading` applies `color: transparent !important` alters button width during loading instead of preserving exact width as specified in `15-UI-SPEC.md`. Set `aria-label` (e.g. `aria-label="Updating password"`) if screen-reader status text is desired while keeping visible text intact.

### Pillar 2: Visuals (3/4)
- **PASS:** `admin.html` has zero inline `style="..."` attributes, zero `<style>` tags, and zero inline `<script>` / `on*=` handlers.
- **PASS:** `#resetConfirmPassword` uses identical `.input-wrapper`, `.input-field-box`, `.portal-input--with-toggle`, and eye SVG toggle markup as `#resetNewPassword`.
- **WARNING:** `luminosity/styles/loading.css:89-93` — `.skeleton-row .skeleton-cell` sets `display: inline-flex; align-items: center; width: 100%;` with no `gap`, causing the 3 `.skeleton-line` elements in `admin.html:167-190` and `users.js:46-54` to touch edge-to-edge.
- **WARNING:** `luminosity/index.html:512-513` — Stylesheet order loads `mobile.css` before `loading.css`, reversing the contract order (`main` → `loading.css` → `mobile.css`) followed by `admin.html`, `tracker.html`, and `invoices.html`.

### Pillar 3: Color (2/4)
Exact WCAG contrast calculations:
- `#f5f2eb` on `#1c1a17`: **15.53:1** (AAA — primary dark-surface text)
- `#d9a463` on `#1c1a17`: **7.81:1** (AAA — accent on dark)
- `#12100e` on `#d9a463`: **8.53:1** (AAA — primary gold button spinner ink)
- `#f87171` on `#1c1a17`: **6.28:1** (AA — `#resetPasswordError` in `admin.css:191`)
- `#1c1c1c` on `#ffffff`: **17.04:1** (AAA — light-surface spinner head)
- `#e9e5db` on `#1c1a17`: **13.80:1** (AAA — `.invoice-toast`)
- `#f5f2eb` on `#d9a463`: **1.99:1** (**FAIL** — mobile `#btnExportPdf` spinner)
- `#c0554a` on `#1c1a17`: **3.84:1** (below AA 4.5:1 — `--danger` text in `#adminGateError`, `#createUserError`)

Findings:
- **BLOCKER:** `luminosity/invoices.html:167-182` & `luminosity/styles/loading.css:17-25` — `.db-table-wrap` renders on white `var(--paper)` on desktop without `.loading-surface-light`, so skeleton rows in `#dbTableBody` (`data.js:343-355`) inherit dark-mode translucent white tokens and nearly vanish on white.
- **BLOCKER:** `luminosity/styles/loading.css:184-188` vs `luminosity/styles/invoices.css:1457-1460` — Mobile `.stage-toolbar .btn-dark` (`#btnExportPdf`) switches to `background: var(--accent)` (`#d9a463`), but lacks dark-ink spinner override, yielding **1.99:1** contrast.
- **WARNING:** `luminosity/styles/admin.css:182` — `#adminGateError` and `#createUserError` still use `color: var(--danger)` (`#c0554a`, **3.84:1** on `#1c1a17`); consider aligning them with `#f87171` (**6.28:1**) like `#resetPasswordError`.

### Pillar 4: Typography (4/4)
- **PASS:** Uses `Plus Jakarta Sans` / `Inter` for body and headings, `JetBrains Mono` for labels, errors, and tabular data.
- **PASS:** Matches declared scale (`14px/400/1.5` body, `12px/700/1.4` label, `20px/700/1.2` heading, `30px/700/1.2` display).
- **Note (informational):** `.skeleton-line` heights are `10px / 12px / 16px` (`loading.css:62-79`) vs `12px / 14px / 20px` in `15-UI-SPEC.md` (non-text visual placeholders).

### Pillar 5: Spacing (3/4)
- **PASS:** `#resetPasswordForm` uses `display: flex; flex-direction: column; gap: 16px;` (`admin.css:190`) with zero inline margins.
- **PASS:** Top progress bar is `3px` height at `z-index: 300`; `.skeleton-card` uses `16px` padding; `.table` uses `12px 16px` / `14px 16px` cells.
- **WARNING:** `luminosity/styles/loading.css:89-93` — `.skeleton-row .skeleton-cell` lacks `gap: 12px;`.
- **WARNING:** `luminosity/styles/loading.css:98` — `.skeleton-card` uses `gap: 10px` (UI-SPEC calls for `8px`, multiples of 4).

### Pillar 6: Experience Design (2/4)
- **PASS (`prefers-reduced-motion`):** `luminosity/styles/loading.css:195-239` disables every Phase 15 infinite animation (`luminShimmer`, `luminProgress`, `luminSpin`) and transition, replacing them with static border/bar/dotted-ring fallbacks.
- **PASS (Accessibility):** `#adminProgressBar`, `#trackerProgressBar`, and `#invoiceProgressBar` carry `role="progressbar" aria-label="Loading"` with `aria-hidden` toggled dynamically; `aria-busy` toggled on active wrappers/forms/body; decorative skeleton rows carry `aria-hidden="true"`; `#resetPasswordError` has `role="alert" aria-live="polite"`; `#toastContainer` and `#invoiceStatusNotice` have `aria-live="polite"`.
- **PASS (Reset Password & Handoff):** Clear-on-input fires for both `#resetNewPassword` and `#resetConfirmPassword`, inputs remain intact on validation failure, modal resets both fields and `type="password"` on open/close, and `Escape` closes the modal. `AUTO-02` incomplete handoff warning is non-blocking and merges with offline notice.
- **PASS (Deterministic clearing on Tracker & Invoices):** `tracker/app.js` clears `setTrackerLoading(false)` in `finally` for submit, boot, and focus sync; `invoices/app.js`, `export.js`, and `form.js` clear `.is-loading`, `aria-busy`, and `#invoiceProgressBar` in `finally`; `data.js:renderDatabaseView()` handles empty, filtered-empty, and `catch` error states.
- **BLOCKER:** `luminosity/scripts/admin/users.js:126-129` — `fetchUsersList()` `catch (_)` does not call `renderUsersTable()`, leaving 3 `.skeleton-row` rows stuck in `#usersTableBody` after a network failure.
- **WARNING:** `luminosity/styles/mobile.css:1996` — Mobile admin grid styles `.table-loading-cell { grid-column: 1 / -1; }` instead of `.skeleton-row td { grid-column: 1 / -1; }`, forcing skeleton rows into column 1 on `<= 768px`.
- **WARNING:** `luminosity/scripts/portal/app.js:97-102` — Sets inline `loginBtn.style.opacity = '0.85'; loginBtn.style.pointerEvents = 'none';` alongside `.is-loading`, overriding the `prefers-reduced-motion` opacity (`0.78`).
- **WARNING (pre-existing, outside Phase 15 scope):** `luminosity/styles/admin.css:89-99` (`.aperture-ring`, `.aperture-ring-outer`) and `luminosity/index.html:72-192` (`.ambient-glow-*`, `.aperture-ring*`, `.status-dot`) retain infinite decorative animations without `@media (prefers-reduced-motion: reduce)` rules; `portal/app.js` runs `requestAnimationFrame(animateAmbient)` continuously.

---

## Files Audited

- `luminosity/styles/loading.css`
- `luminosity/styles/admin.css`
- `luminosity/styles/invoices.css` (targeted button/table/toast/mobile selectors)
- `luminosity/styles/mobile.css` (targeted loading/toast/admin grid selectors)
- `luminosity/styles/tracker.css` (targeted button/reduced-motion selectors)
- `admin.html`
- `luminosity/scripts/admin/state.js`
- `luminosity/scripts/admin/users.js`
- `luminosity/scripts/admin/app.js`
- `luminosity/index.html`
- `luminosity/scripts/portal/app.js`
- `luminosity/tracker.html` (header/loading markup)
- `luminosity/scripts/tracker/app.js`
- `luminosity/invoices.html` (header/table/action buttons)
- `luminosity/scripts/invoices/app.js`
- `luminosity/scripts/invoices/export.js`
- `luminosity/scripts/invoices/form.js`
- `luminosity/scripts/invoices/data.js`
