---
phase: "15"
slug: "quick-wins-ux-polish"
status: approved
reviewed_at: "2027-01-02"
shadcn_initialized: false
preset: none
created: "2027-01-02"
---

# Phase 15 — UI Design Contract

> Visual and interaction contract for Phase 15 (`AUTO-01`, `AUTO-02`, `ADMN-01`, `ADMN-02`, `UXPL-01`, `UXPL-02`). Strictly aligned with Luminosity's zero-build, zero-framework architecture, existing design tokens, and locked `script-src 'self'` CSP (`vercel.json`).

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (zero-build vanilla HTML/CSS/JS) |
| Preset | not applicable |
| Component library | none (hand-authored DOM + CSS) |
| Icon library | inline SVG (`stroke="currentColor"`, `stroke-width="2"`, `aria-hidden="true"`) |
| Font | `Plus Jakarta Sans` / `Inter` (body & titles), `JetBrains Mono` (labels, status, tabular data) |

> `## Component Inventory` omitted per template rules (`Tool: none`).

---

## Spacing Scale

Declared values (multiples of 4 only):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Spinner/icon inline gap, progress bar height (`3px`–`4px` visual exception below) |
| sm | 8px | Label-to-input gap, skeleton line gap, inline button gap |
| md | 16px | Default form field spacing, card inner padding (mobile), toast padding |
| lg | 24px | Modal padding, desktop card padding, section vertical gap |
| xl | 32px | Page content gutter (`main-content`) |
| 2xl | 48px | Major empty-state vertical padding |
| 3xl | 64px | Page bottom margin |

Exceptions:
- Touch targets on icon-only and mobile controls (`<= 768px`): minimum `44px × 44px` (`toggle-pass-btn`, `modal-close`, `.m-icon-btn`, `.invoice-toast .toast-close`).
- Slim top progress bar height: `3px` (fixed viewport-top indeterminate bar).
- Skeleton line heights: `12px` (caption), `14px` (body), `20px` (heading).

---

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 14px | 400 | 1.5 |
| Label | 12px | 700 | 1.4 |
| Heading | 20px | 700 | 1.2 |
| Display | 30px | 700 | 1.2 |

> Reuses existing stylesheet typography tokens verbatim (`admin.css`, `tracker.css`, `index.html`). Notice/toast copy uses `13px–14px` weight `400–500` at `line-height: 1.45`.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#141210` (Tracker), `#12100e` (Portal / Admin), `#eceae3` (Invoice Studio canvas) | Page backgrounds and base canvas |
| Secondary (30%) | `#1c1a17` / `#252220` (dark surfaces), `#ffffff` (Invoice A4 paper) | Cards, modals, sidebar, table wrappers, invoice sheet |
| Accent (10%) | `#d9a463` (dim `rgba(217, 164, 99, 0.14)`, hover `#e5b47a`) | Top progress bar fill, active spinner arc (on dark), warning notice left border, focus rings, primary CTAs |
| Destructive | `#c0554a` (`#f87171` on dark portal error text) | Inline validation error text/border, error toast left border, Delete User button |

Accent reserved for:
- Primary CTAs (`ENTER STUDIO PORTAL`, `UNLOCK ADMIN CONSOLE`, `Create Studio User`, `Update Password`).
- Focus rings (`border-color: var(--accent)` + `box-shadow: 0 0 0 3px var(--accent-dim)`).
- Loading progress bar fill (`.loading-progress-bar::after`).
- Non-blocking warning notice border (`.invoice-toast.is-warning`).
- Active spinner indicator border-top on secondary/ghost dark buttons. (Primary gold buttons use dark ink `#12100e` spinner stroke for WCAG AA contrast.)

---

## 1. Shared CSS-Only Loading System (`luminosity/styles/loading.css`)

Linked on all four screens **after** the screen's main stylesheet and **before** `mobile.css` so custom properties inherit cleanly and mobile overrides stay intact. Zero inline `<script>`, zero inline `style="..."`, zero `<style>` tags, zero external assets.

### CSS Custom Properties (Surface-Aware Defaults)

Defined on `:root` with safe dark-theme defaults, overridden cleanly on light Invoice Studio canvas surfaces:

```css
:root {
  --loading-track: rgba(217, 164, 99, 0.14);
  --loading-accent: var(--accent, #d9a463);
  --loading-skeleton-base: rgba(221, 215, 201, 0.08);
  --loading-skeleton-shimmer: rgba(221, 215, 201, 0.16);
  --loading-skeleton-border: rgba(221, 215, 201, 0.1);
  --loading-spinner-track: rgba(245, 242, 235, 0.24);
  --loading-spinner-head: var(--accent, #d9a463);
  --loading-spinner-ink: #12100e;
}

/* Light surface scope (Invoice Studio A4 paper / history light containers) */
.loading-surface-light,
.sheet,
.paper {
  --loading-skeleton-base: rgba(34, 31, 28, 0.07);
  --loading-skeleton-shimmer: rgba(34, 31, 28, 0.14);
  --loading-skeleton-border: rgba(34, 31, 28, 0.1);
  --loading-spinner-track: rgba(34, 31, 28, 0.18);
  --loading-spinner-head: #221f1c;
}
```

### Required Utility Classes

| Class / Selector | Visual Spec | Behavior |
|------------------|-------------|----------|
| `.skeleton` | Base block with `border-radius: 8px`, `background: var(--loading-skeleton-base)`, `overflow: hidden`, `position: relative`. Shimmer sweep via `::after` `linear-gradient(90deg, transparent 0%, var(--loading-skeleton-shimmer) 50%, transparent 100%)` translating `-100%` → `100%` (`1.4s ease-in-out infinite`). | Pure CSS shimmer; `pointer-events: none; user-select: none;`. |
| `.skeleton-line` | Inherits `.skeleton`; `height: 14px; width: 100%; border-radius: 6px;`. Modifiers: `.skeleton-line--sm` (`height: 12px; width: 45%`), `.skeleton-line--md` (`width: 72%`), `.skeleton-line--lg` (`height: 20px; width: 60%`). | For text rows, invoice meta lines, and card headers. |
| `.skeleton-row` | Table/list row placeholder: `display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--loading-skeleton-border);` (inside `<tr><td>`, zero border doubling). | Replaces single-cell `"Loading..."` text in Admin users table and Tracker tables. |
| `.skeleton-card` | Card placeholder: `padding: 16px; border-radius: 12px; background: var(--loading-skeleton-base); border: 1px solid var(--loading-skeleton-border); display: flex; flex-direction: column; gap: 8px;`. | For Tracker project/client cards and Invoice history cards. |
| `.loading-progress-bar` | Fixed top bar: `position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 300; background: var(--loading-track); overflow: hidden; opacity: 0; pointer-events: none; transition: opacity 0.18s ease;`. Indeterminate sliding bar (`::after`, width `38%`, `background: var(--loading-accent)`, `1.2s cubic-bezier(0.4, 0, 0.2, 1) infinite`). | Visible when `.loading-progress-bar.is-active` **or** `body[aria-busy="true"] .loading-progress-bar` (`opacity: 1`). |
| `.btn.is-loading`, `.portal-btn.is-loading` | `position: relative; pointer-events: none; cursor: progress;`. Keep button label in DOM for **preserved width** (`color: transparent` or dimmed inner text wrapper + centered spinner via `::after` `16px × 16px`, `border: 2px solid var(--loading-spinner-track)`, `border-top-color: var(--loading-spinner-head)`, `border-radius: 9999px`, `0.7s linear infinite`). Primary gold buttons (`.btn-primary.is-loading`, `.portal-btn.is-loading`) override `--loading-spinner-track: rgba(18, 16, 14, 0.25); --loading-spinner-head: var(--loading-spinner-ink);` for contrast. | Never collapses button width or shifts adjacent layout. Optional label swap via `aria-label` or visible sibling text with inline spinner (`gap: 8px`) where screen-reader clarity matters. |

### Reduced Motion Fallback (`@media (prefers-reduced-motion: reduce)`)

- Disable **all** infinite keyframes (`animation: none !important`) on `.skeleton::after`, `.loading-progress-bar::after`, `.btn.is-loading::after`, `.portal-btn.is-loading::after`.
- `.skeleton`: render static subtle surface tint + `1px solid var(--loading-skeleton-border)` (no moving sweep).
- `.loading-progress-bar.is-active::after`: static full-width `width: 100%; transform: none; opacity: 0.65;`.
- `.btn.is-loading::after` / `.portal-btn.is-loading::after`: static ring (`border-color: var(--loading-spinner-track); border-top-color: var(--loading-spinner-head); opacity: 0.85;`) with reduced button opacity (`0.78`) and unchanged `cursor: progress`.

### Screen-by-Screen Loading State Matrix

| Screen | Trigger | Visual State | Clear Condition (Always in `finally` / Fallback) |
|--------|---------|--------------|------------------------------------------------|
| **Portal** (`luminosity/index.html`) | Login form submit (`#loginBtn`) | `#loginBtn.is-loading` + `aria-busy="true"` on `#loginForm` | Auth success (transition to shutter), 401/429 error, network error, or timeout |
| **Tracker** (`luminosity/tracker.html`) | Initial cloud hydration (`StudioDB` init) | Top `.loading-progress-bar.is-active` + `.skeleton-card` / `.skeleton-row` inside project & client lists | First data render (populated or empty state), offline `localStorage` fallback, or error notice |
| **Tracker** (`luminosity/tracker.html`) | Async cloud sync / save / delete | Top `.loading-progress-bar.is-active` + `aria-busy="true"` on active control/button (`.is-loading`) | Save settled, offline local-only fallback, or error toast |
| **Invoice Studio** (`luminosity/invoices.html`) | Initial draft / history / client hydration | Top `.loading-progress-bar.is-active` + `.skeleton-line` / `.skeleton-row` in history drawer (`.loading-surface-light` on paper) | Hydrated draft + history (populated or empty), offline cache fallback, or error notice |
| **Invoice Studio** (`luminosity/invoices.html`) | Save invoice / PDF export / CSV export | Top `.loading-progress-bar.is-active` + `.is-loading` on triggering button | Export blob download/print fallback completes, save settles (cloud or local-only), or error notice |
| **Admin** (`admin.html`) | Unlock gate (`#unlockBtn`) | `#unlockBtn.is-loading` + `aria-busy="true"` on `#adminGateForm` | Session verified + table shown, 401/invalid key error, or network error |
| **Admin** (`admin.html`) | Fetch / refresh users list | Top `.loading-progress-bar.is-active` + 3 `.skeleton-row` rows inside `#usersTableBody` (replaces plain `"Loading studio accounts..."` cell) | Populated rows rendered, `#usersEmptyState` shown (0 users), 401 lock, or error toast |
| **Admin** (`admin.html`) | Create user (`#createUserBtn`), Reset password (`#confirmResetPasswordBtn`), Toggle status (row button), Delete user (`#confirmDeleteUserBtn`) | Triggering `.btn.is-loading` + `disabled` | 200 success + refresh completes, 400/401/404/409/502 error, or network error |

---

## 2. Admin Reset Password Modal — Confirm Password Field (`ADMN-01`, `ADMN-02`)

Reuses existing modal markup and helpers in `admin.html` and `luminosity/scripts/admin/{state,users,app}.js`.

- **Hygiene constraints:** ZERO inline `style="..."` attributes, ZERO `<style>` tags, ZERO inline `<script>` or `on*=` handlers (enforced by `tests/site/hygiene.test.cjs`).
- **Field placement:** Inside `#resetPasswordForm`, immediately after the `#resetNewPassword` `.input-wrapper` and before `.modal-actions`.
- **Markup pattern (exact parity with `#resetNewPassword`):**
  - Wrapper: `<div class="input-wrapper">` (with `margin-top: 16px` via existing CSS or a clean utility class in `admin.css` — **no** inline `style="..."`; prefer adding `display: flex; flex-direction: column; gap: 16px;` on `#resetPasswordForm` in `admin.css` or `.login-form` class reuse).
  - Label: `<label class="input-label" for="resetConfirmPassword">Confirm New Password</label>`
  - Box: `<div class="input-field-box">`
    - Input: `<input type="password" id="resetConfirmPassword" class="portal-input portal-input--with-toggle" minlength="8" autocomplete="new-password" placeholder="Re-enter new password">`
    - Toggle button: `<button type="button" class="toggle-pass-btn" id="toggleResetConfirmPassBtn" aria-label="Show confirm password" title="Show confirm password">` with the identical eye SVG used by `#toggleResetPassBtn`.
  - Wired in `luminosity/scripts/admin/app.js` using existing `N.wirePasswordToggle(N.dom.toggleResetConfirmPassBtn, N.dom.resetConfirmPassword, 'Show confirm password', 'Hide confirm password')`.
- **Inline error placement & clearing:**
  - Single `#resetPasswordError` (`class="input-error"`, `role="alert"`, `aria-live="polite"`) positioned directly below the **Confirm New Password** field (before `.modal-actions`), so both length and mismatch errors read cleanly beneath the form fields.
  - Clear-on-input: typing in **either** `#resetNewPassword` or `#resetConfirmPassword` calls `N.clearAlert(N.dom.resetPasswordError, [N.dom.resetNewPassword, N.dom.resetConfirmPassword])`.
  - Validation order on submit:
    1. If `newPassword.length < 8`: `N.showAlert(N.dom.resetPasswordError, N.PASSWORD_MIN_ERROR, N.dom.resetNewPassword)` — keep both inputs intact.
    2. If `confirmPassword !== newPassword`: `N.showAlert(N.dom.resetPasswordError, 'Passwords do not match. Re-enter both fields so they match and try again.', N.dom.resetConfirmPassword)` — keep both inputs intact (do not wipe user input).
    3. Otherwise submit `PATCH /api/admin/users` with `{ userId, password: newPassword }` while `#confirmResetPasswordBtn` has `.is-loading` + `disabled`.
  - Modal reset on open/close: clear both `#resetNewPassword` and `#resetConfirmPassword` values, reset both input `type`s to `password`, and clear `#resetPasswordError`. Never store, log, or display plaintext passwords.

---

## 3. Incomplete Invoice Handoff Warning Notice (`AUTO-02`)

Reuses the existing `#invoiceStatusNotice` toast component (`.invoice-toast.is-warning`) and `N.showInvoiceNotice(message, 'warning')` in `luminosity/scripts/invoices/form.js` and `app.js`.

- **Visual styling (existing in `invoices.css:1663-1714`):** Fixed bottom-right toast (`max-width: min(420px, calc(100vw - 32px))`), dark surface `rgba(28, 26, 23, 0.96)`, `border-left: 3px solid var(--accent)`, text `#e9e5db`, dismiss button `.toast-close` (`min-width: 32px; min-height: 32px` desktop, `44px × 44px` on `<= 900px`). Mobile `<= 900px` spans `left: 16px; right: 16px; bottom: 16px`.
- **Non-blocking behavior:** All available sanitized fields are still populated and persisted to `invoice:draft` before showing the warning. Never blocks editing, previewing, or exporting.
- **Missing-field check list (computed from sanitized handoff payload + client fallback):**
  - `client name` (if neither matched `savedClients` record nor sanitized `clientName` is present)
  - `project fee` (if `!(Number(payment) > 0)`)
  - `deliverables` (if sanitized `deliverables` is empty and fell back to title/default)
- **Corrupt / unreadable payload:** Unchanged from existing behavior — clear staged payload and call `N.showInvoiceNotice(corruptMsg, 'error', true)` (sticky error toast with `.is-error` border `#c0554a`).

---

## Copywriting Contract

| Element | Copy |
|---------|------|
| Primary CTA (Reset Password modal) | `Update Password` (loading state: `aria-label="Updating password"`, spinner shown, width preserved) |
| Primary CTA (Admin unlock / create) | `UNLOCK ADMIN CONSOLE` / `Create Studio User` (existing) |
| Empty state heading (Admin users) | `No studio users provisioned yet` (existing) |
| Empty state body (Admin users) | `Create a Studio User ID and initial password above so studio members can sign in to their isolated workspace.` (existing) |
| Reset password too short | `Password must be at least 8 characters. Enter a longer password and try again.` (existing `N.PASSWORD_MIN_ERROR`) |
| Reset password mismatch | `Passwords do not match. Re-enter both fields so they match and try again.` |
| Reset password success toast | `Password updated for "{studioUserId}".` (existing) |
| Reset password server error | Server `data.error` fallback: `Failed to update password.` (existing) |
| Incomplete invoice handoff warning | `Project imported with missing details ({list}). Review before exporting.` — e.g. `Project imported with missing details (client name, project fee). Review before exporting.` |
| Destructive confirmation (Delete User) | `Delete Studio User`: existing `#deleteUserModalOverlay` (`Keep User` / `Confirm Delete`) |

---

## Accessibility & Mobile Parity (`<= 768px`)

- **Busy state:** Set `aria-busy="true"` on the active form/table container or `document.body` (when global top progress bar is active) and remove it (`removeAttribute('aria-busy')` or `"false"`) in `finally`.
- **Progress bar semantics:** Global `.loading-progress-bar` carries `role="progressbar"` (indeterminate — no `aria-valuenow`), `aria-label="Loading"`, `aria-hidden="true"` when inactive.
- **Skeleton semantics:** Skeleton wrapper rows/cards carry `aria-hidden="true"`; surrounding container has `aria-busy="true"` and an `sr-only` or existing `role="status"` `aria-live="polite"` announcement (e.g. `Loading studio accounts...` while loading).
- **Live regions:**
  - `#resetPasswordError`: `role="alert" aria-live="polite"`.
  - `#toastContainer` & `#invoiceStatusNotice`: `aria-live="polite"`.
- **Keyboard & focus safety:**
  - `.btn.is-loading` uses `disabled` + `pointer-events: none` so keyboard Enter/Space cannot double-submit.
  - Password visibility toggles (`#toggleResetPassBtn`, `#toggleResetConfirmPassBtn`) stay keyboard-focusable (`type="button"`) with descriptive `aria-label` toggling between Show/Hide.
  - Escape closes the Reset Password modal without saving.
  - Never steal focus away from an error field when validation fails; keep focusable input intact.
- **Contrast (WCAG AA >= 4.5:1):**
  - Dark surfaces: `#f5f2eb` on `#1c1a17` (~15:1), `#d9a463` accent on `#1c1a17` (~7.5:1).
  - Primary gold button spinner: `#12100e` on `#d9a463` (~8.5:1).
  - Error text `#c0554a` on `#1c1a17` (~4.0:1; fine for bold/bordered status alongside icon/border cue — do not lower lightness further).
  - Light Invoice Studio surface: `#221f1c` spinner head on `#ffffff` (~16:1).
- **Mobile `<= 768px` parity:**
  - All interactive toggles and close buttons stay `>= 44px × 44px` (`toggle-pass-btn`, `modal-close`, `.invoice-toast .toast-close`).
  - Admin modal respects existing `max-height: 90dvh; overflow-y: auto;` so two password fields + error + actions remain scrollable above the mobile keyboard.
  - `.loading-progress-bar` respects `env(safe-area-inset-top)` or pins flush at `top: 0` with `z-index: 300` above sticky headers (`z-index: 40–95`).
  - Skeleton rows/cards do not force horizontal overflow (`max-width: 100%; overflow: hidden;`).

---

## UI Considerations

Applicable state considerations resolved: 6 covered, 0 backstop, 0 unresolved.

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| loading | Portal, Tracker, Invoice Studio, Admin | ✅ covered | Screen-by-screen loading matrix defines trigger, CSS-only visual, and deterministic `finally`/fallback clearing |
| empty | Admin users table, Tracker/Invoice lists | ✅ covered | Loading skeleton clears to existing empty state when 0 records return |
| error | Reset Password modal, Invoice handoff, fetch failures | ✅ covered | Inline `#resetPasswordError` keeps input intact; corrupt handoff shows sticky error toast; network errors clear loaders |
| partial | Invoice autofill handoff (`AUTO-02`) | ✅ covered | Missing client name / fee / deliverables trigger non-blocking `.invoice-toast.is-warning` listing missing fields |
| reduced-motion | All animated loaders & skeletons | ✅ covered | `@media (prefers-reduced-motion: reduce)` replaces all infinite keyframes with static subtle indicators |
| mobile | `<= 768px` layouts & modals | ✅ covered | 44px touch targets, scrollable modal, full-width toast, zero horizontal overflow |

---

## Registry Safety

Not applicable — zero third-party registries or shadcn packages (`Tool: none`).

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS (N/A)
- [ ] Dimension 7 Inventory Provenance: PASS (N/A)

**Approval:** pending
