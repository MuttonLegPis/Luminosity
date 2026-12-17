# Phase 1 — UI Review

**Audited:** 2026-12-17
**Baseline:** `.planning/phases/01-multi-user-auth-data-isolation-security-foundation/01-UI-SPEC.md` (approved 2026-12-16)
**Screenshots:** not captured (no dev server on localhost:3000, 5173 or 8080 — code-only audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Contract strings match across API/UI, but `admin.html:539` renders literal markdown backticks in helper copy |
| 2. Visuals | 3/4 | Strong focal points and `44px` icon hit targets, but `--text-muted` labels fail WCAG AA (`3.78:1`) and buttons lack `:focus-visible` rings |
| 3. Color | 3/4 | 60/30/10 obsidian palette and `#d9a463` accent restraint hold, but `index.html` and `admin.html` hardcode undeclared hex literals |
| 4. Typography | 2/4 | `admin.html` keeps `400`/`700` weights, but `index.html` breaks both weight (`800`) and size (`11px`, `15px`) contracts |
| 5. Spacing | 2/4 | `admin.html` uses clean multiples and mobile padding, but `index.html` locks `overflow: hidden` without responsive breakpoints and uses off-grid spacing |
| 6. Experience Design | 2/4 | Auth guards and double-submit locks work, but `admin.html` leaves the table stuck on `"Loading studio accounts..."` on network error and lacks modal focus trapping |

**Overall: 15/24**

---

## Top 3 Priority Fixes

1. **Fix stuck `"Loading studio accounts..."` table state on network failure (`admin.html:840-863`)** — If `fetch('/api/admin/users')` throws a network error during `Refresh List` or post-mutation refresh, the `catch` block shows a toast without restoring the table, leaving users staring at `"Loading studio accounts..."` — Call `renderUsersTable()` (or render an error row with a retry action) inside the `catch` block at `admin.html:857-859` to match the `!resp.ok` handler at `admin.html:851`.
2. **Prevent mobile/short-viewport clipping on the login portal (`index.html:40-47, 72-93`)** — `html, body { height: 100%; overflow: hidden; }` and `.login-card { padding: 48px 42px 34px; overflow: hidden; }` with no `@media` rules clip the submit button and footer on short landscape screens, small viewports, or when `#loginError` wraps a multi-line alert — Change `html, body` to `min-height: 100%; overflow-x: hidden; overflow-y: auto;`, `.portal-wrapper` to `min-height: 100vh;`, and add `@media (max-width: 680px) { .login-card { padding: 36px 24px 28px; } }` matching `admin.html:434-439`.
3. **Remove literal markdown backticks in helper copy and fix sub-4.5:1 muted text contrast (`admin.html:539`, `index.html:180,252,304`, `tracker.html:50`)** — Users see raw backticks (`` `a-z`, `0-9`, `-`, `_` ``) under the Create Studio User form, and `--text-muted` (`#7a7568`) on `#1c1a17` (`3.78:1`) / `#141210` (`4.07:1`) fails WCAG AA `4.5:1` for `11px–12px` text — Replace backticks in `admin.html:539` with plain text or `<code>` tags, and update `.input-label` (`index.html:180`), `.portal-provision-note` (`index.html:252`), and `#logoutBtn` (`tracker.html:50`) to `var(--text-secondary)` (`#a39c8d`, `6.36:1` on `#1c1a17`).

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)
- **Contract Compliance (PASS):** All primary CTAs (`ENTER STUDIO PORTAL` at `index.html:484`, `UNLOCK ADMIN CONSOLE` at `admin.html:472`, `Create Studio User` at `admin.html:540`), empty-state copy (`No studio users provisioned yet` + explanatory body at `admin.html:575-576`), loading states (`VERIFYING...` at `index.html:605`, `Unlocking...` at `admin.html:961`, `Creating...` at `admin.html:1017`, `Loading studio accounts...` at `admin.html:565,791`), modal actions (`Keep Current Password` / `Update Password` at `admin.html:608-609`, `Keep User` / `Confirm Delete` at `admin.html:626-627`), no-registration note (`Accounts are provisioned by your studio administrator.` at `index.html:488`), and API/validation error strings (`api/auth/login.js:100`, `api/admin/users.js:7,79`, `admin.html:641,914`) match `01-UI-SPEC.md`. Zero generic labels (`Submit`, `Click Here`, `OK`, `Cancel`) appear in `index.html` or `admin.html`.
- **WARNING — Literal markdown backticks in UI text (`admin.html:539`):** `<span class="section-caption">Lowercase handle: 2-32 chars (`a-z`, `0-9`, `-`, `_`).</span>` renders raw backtick characters directly to administrators. Replace with `<code>` elements or plain text.
- **WARNING — Hardcoded uppercase button text vs CSS transform (`index.html:484`, `admin.html:472`):** DOM `textContent` uses `ENTER STUDIO PORTAL` and `UNLOCK ADMIN CONSOLE` instead of `Enter Studio Portal` / `Unlock Admin Console` styled via `text-transform: uppercase`, creating inconsistency with `Create Studio User` and `Update Password` (and risking screen-reader acronym spelling).
- **WARNING — Undeclared client validation copy (`index.html:664,668`, `admin.html:1004,1211`):** `index.html` renders `'Enter your Studio User ID and password.'` and `'Enter your password to continue.'` for empty submissions, and `admin.html:1211` renders `'Restoring...'` on session auto-restore; clear and helpful, though omitted from `01-UI-SPEC.md`.

### Pillar 2: Visuals (3/4)
- **Visual Hierarchy & Focal Points (PASS):** `index.html` centers a `440px` glassmorphic `.login-card` anchored by the rotating gold aperture mark and full-width amber CTA; `admin.html` places `Create Studio User` above `Provisioned Users` with a sticky `.header`. All 6 Phase 1 icon-only controls (`#togglePassBtn` at `index.html:476`; `#toggleAdminKeyBtn`, `#toggleCreatePassBtn`, `#toggleResetPassBtn`, `#closeResetModalBtn`, `#closeDeleteModalBtn` at `admin.html:465,529,590,600,620`) pair inline 16px SVGs with `aria-label`, `title`, and `44px x 44px` hit boxes. `tracker.html:49` and `invoices.html:171` integrate `#activeUserChip` and `#logoutBtn` without cluttering existing layouts.
- **WARNING — WCAG AA contrast failure on muted text (`index.html:180,252,304`, `tracker.html:50`, `admin.html:281`):** `--text-muted` (`#7a7568`) yields `3.78:1` on `#1c1a17` (`index.html` `.input-label`, `.portal-provision-note`, `.portal-copyright`), `4.07:1` on `#141210` (`tracker.html:50` `#logoutBtn`), and `3.50:1` on `#23211e` (`admin.html:281` `.badge-chip.muted`). All are below `4.5:1` for `11px–12px` text (unlike `admin.html:148`, which correctly uses `--text-secondary` `#a39c8d` at `6.36:1`).
- **WARNING — Missing `:focus-visible` styling on interactive buttons (`index.html:214-227,258-289`, `admin.html:175-188,201-223,257-272,400-407`):** Only `.portal-input:focus` applies the `--accent` focus ring. Password toggles, primary CTAs, table action buttons, and modal close buttons lack custom `:focus-visible` styles.
- **WARNING — Initial empty pill paint (`tracker.html:49`):** `<span id="activeUserChip" class="badge-chip" ...></span>` renders an empty bordered accent pill before `assets/js/tracker-app.js:441` runs `hydrateActiveUserChip()` and sets `display: none` when empty; add `style="display:none;"` initially in HTML.
- **WARNING — Icon stroke divergence (`index.html:485`):** `#loginBtnArrow` uses `stroke-width="2.5"` without `stroke-linecap="round" stroke-linejoin="round"`, diverging from the `24x24` `stroke-width="2"` icon contract in `01-UI-SPEC.md:24`.

### Pillar 3: Color (3/4)
- **Palette & Accent Distribution (PASS):** Dominant `#12100e` (`--bg-primary`), secondary `#1c1a17`/`#252220` (`--bg-surface`), and `#d9a463` (`--accent`) maintain the 60/30/10 split across `index.html`, `admin.html`, `tracker.html`, and `invoices.html`. Accent token/hex references are restrained to primary CTAs, input focus rings, brand badges/hairlines, and active status/count chips (17 references in `index.html`, 22 in `admin.html`, 8 in `tracker.html`, 3 in `invoices.html`).
- **WARNING — Hardcoded state colors outside CSS custom properties (`index.html:205-206,234,291-294,397`, `admin.html:165-166,195,268,280`):**
  - `index.html:291-294` `.portal-btn.authenticating` hardcodes `#86efac`, `#22c55e`, `#15803d`, `#0c2010` instead of `01-UI-SPEC.md`'s `--status-completed` (`#68bb76`).
  - `index.html:205,234` and `admin.html:165,195,268,280` hardcode `#ef4444`, `#f87171`, `#fca5a5`, `#86efac` instead of `:root` variables.
- **WARNING — Inline color overrides on workspace controls (`tracker.html:49-50`, `invoices.html:171`):** `#activeUserChip`, `tracker.html` `#logoutBtn`, and `invoices.html` `#logoutBtn` use inline `style="..."` color/border overrides instead of dedicated CSS classes in `assets/css/tracker.css` and `assets/css/invoices.css`.

### Pillar 4: Typography (2/4)
- **Font Pairing (PASS in `admin.html`, PARTIAL in `index.html`):** `admin.html:9` imports only `Plus Jakarta Sans` (`400;700`) and `JetBrains Mono` (`400;700`), strictly honoring the 2-weight contract.
- **WARNING — Weight & font-family bloat in `index.html` (`index.html:13,148-153,267`):** `index.html:267` `.portal-btn` sets `font-weight: 800` (violating the strict `400`/`700` two-weight rule), `.portal-subtitle` (`index.html:148-153`) omits `font-weight: 700`, and `index.html:13` loads 5 font families (`Plus Jakarta Sans`, `Outfit`, `Urbanist`, `Inter`, `JetBrains Mono`) across weights `300–900`.
- **WARNING — Off-scale font sizes (`index.html:149,160,268,303,391`, `admin.html:258,354`, `invoices.html:171`):** `01-UI-SPEC.md:50-55` declares 4 sizes (`12px`, `14px`, `20px`, `30px`). `index.html` introduces `11px` (`.portal-subtitle`, `.status-pill`, `.portal-copyright`, `.hud-rec-tag`) and `15px` (`.portal-btn`); `admin.html` introduces `13px` (`.btn`, `.user-created`); `invoices.html:171` sets inline `11px` on `#logoutBtn`.

### Pillar 5: Spacing (2/4)
- **44px Touch Targets & Table Overflow (PASS):** `#togglePassBtn` (`index.html:217`), `#toggleAdminKeyBtn`, `#toggleCreatePassBtn`, `#toggleResetPassBtn` (`admin.html:178`), and `.modal-close` (`admin.html:401`) all enforce `min-width: 44px; min-height: 44px`. `admin.html:319-329` wraps `.table` (`min-width: 720px`) inside `.table-wrapper` (`overflow-x: auto`) with `body { overflow-x: hidden; }` and `@media (max-width: 680px)` rules (`admin.html:434-439`).
- **WARNING — Mobile / short-viewport clipping in `index.html` (`index.html:40-47,72-93`):** `html, body` sets `height: 100%; overflow: hidden;` and `.portal-wrapper` sets `height: 100vh; padding: 24px;` with no `@media` breakpoint. On `375x812` mobile or short landscape viewports—especially when `#loginError` wraps—`42px` horizontal card padding squeezes inputs to `243px` and `overflow: hidden` prevents vertical scrolling.
- **WARNING — Off-grid spacing values (not multiples of 4):** `01-UI-SPEC.md:31` requires multiples of `4px` only, but `index.html` uses `42px`, `34px` (`line 85`), `22px` (`line 102`), `18px` (`line 300`), `15px` (`line 260`), `10px` (`line 186`), `7px` (`line 156`); `admin.html` uses `14px` (`lines 203,339,414`), `10px` (`line 413`), `6px` (`line 270`), `5px` (`line 251`); and `invoices.html:171` uses `padding: 4px 9px` on `#logoutBtn`.

### Pillar 6: Experience Design (2/4)
- **State & Security Coverage (PASS):** In-flight submit guards (`VERIFYING...`, `Unlocking...`, `Creating...`, `Updating...`, `Deleting...`, `#logoutBtn` disabled guard), `Delete Studio User` confirmation modal (`admin.html:616-630`), empty state (`admin.html:571-577`), `Escape`/backdrop modal dismissal (`admin.html:1188-1203`), and pre-paint `LuminosityAuth.requireSession()` + `ensureUserCacheIsolation()` (`tracker-app.js:438-440`, `invoices.js:1131-1133`) are implemented cleanly.
- **WARNING — Stuck loading row on network error (`admin.html:840-863`):** `fetchUsersList()` calls `renderLoadingRow()` before `try`, replacing `#usersTableBody` with `'Loading studio accounts...'`. When `apiRequest('GET')` throws, the `catch` block (`admin.html:857-859`) only triggers a toast and returns `false` without calling `renderUsersTable()` or rendering an error state, leaving the table stuck on `"Loading studio accounts..."`.
- **WARNING — Missing modal focus trap & focus restoration (`admin.html:583-630,901-918,1179-1203`):** `#resetPasswordModalOverlay` and `#deleteUserModalOverlay` set initial focus on open, but `Tab` escapes behind the backdrop into the background console and `closeAllModals()` does not return focus to the triggering row action button.
- **WARNING — Full-table loading wipe on row actions (`admin.html:943,1043,1170`):** Every create, status toggle, or delete invokes `fetchUsersList()` -> `renderLoadingRow()`, flashing the entire table away to `'Loading studio accounts...'` rather than updating rows smoothly or disabling only the active row.

---

## Files Audited
- `index.html`
- `admin.html`
- `tracker.html`
- `invoices.html`
- `assets/css/tracker.css`
- `assets/css/invoices.css`
- `assets/js/auth.js`
- `assets/js/tracker-app.js`
- `assets/js/invoices.js`
- `api/auth/login.js`
- `api/admin/users.js`
