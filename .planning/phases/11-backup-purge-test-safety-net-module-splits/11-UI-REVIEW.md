# Phase 11 — UI Review

**Audited:** 2026-12-30
**Baseline:** Abstract 6-pillar standards (no UI-SPEC.md for this phase)
**Screenshots:** captured (9/9 — admin, invoices, tracker, portal at desktop 1440×900 / mobile 375×812, plus portal tablet 768×1024; `.planning/ui-reviews/11-20261230-130215/`). Root URL serves an unrelated "Luminav Films" coming-soon page, so captures target the Phase-11-touched surfaces: `/admin`, `/luminosity/`, `/luminosity/invoices`, `/luminosity/tracker`. All app surfaces redirect unauthenticated to the login gate, so authenticated views were audited from source.
**Interaction captures:** off (workflow.ui_interaction_capture is false)

**Scope note:** Phase 11 was purge/tests/verbatim module splits. Visual-audit surfaces per the SUMMARYs: `admin.html` + `luminosity/styles/admin.css` + `luminosity/scripts/admin/*` (11-06 full externalization), `luminosity/invoices.html` + `luminosity/scripts/invoices/*` (11-05/06 splits), `luminosity/tracker.html` + split db/push script tags (11-05), portal `luminosity/index.html`. Findings are attributed Phase-11-introduced vs pre-existing; pre-existing debt on touched surfaces is scored but not blamed on this phase.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Specific, action-oriented labels and guided empty states; one generic "Cancel" and the admin error string duplicated 6+ times |
| 2. Visuals | 3/4 | Centered focal gate, full aria-label coverage on icon buttons, responsive gates; invoices.html still carries 10+ inline `style=` attributes with hardcoded hex |
| 3. Color | 3/4 | Tokenized `:root` palette with restrained gold accent (60/30/10 holds), but ~10 off-palette literals (Tailwind reds/greens, `#141210`) escape the tokens on touched surfaces |
| 4. Typography | 3/4 | admin.css meets the ≤4-size/≤2-weight cap with clear sans/mono roles; invoices.css (14 sizes/4 weights) and tracker.css (20/5) sprawl is pre-existing debt on touched surfaces |
| 5. Spacing | 3/4 | Mostly consistent 8px rhythm in admin.css but no spacing tokens and one-off values (6px, 14px, 36px, 48px); ad-hoc inline padding in invoices.html |
| 6. Experience Design | 3/4 | Loading/disabled/error/empty/confirm coverage is comprehensive with ARIA; offline-save success affordance ("Saved Locally") misleads, and post-split end-to-end check is still PENDING |

**Overall: 18/24**

---

## Top 3 Priority Fixes

1. **Offline save shows success-styled feedback** — `flashButton('btnSaveInvoice', 'Saved Locally')` (`luminosity/scripts/invoices/form.js:327`, `:491`) and the handoff path navigate/warn on cloud failure (pinned INV-05, `11-03-SUMMARY.md:117-121`); a user whose cloud sync is down sees a green-style success flash and believes the invoice is safe. Fix: route the offline path through the existing notice variant (`form.js:385-397` already supports `is-warning`) with explicit "saved on this device only" copy instead of the success flash. (Pinned for Phase 12 — confirm Phase 12 owns it or pull it forward.)
2. **Off-palette color literals on touched surfaces** — admin.css error/success states use Tailwind literals (`border-color: #ef4444`, `color: #f87171`, `.btn-danger` `#fca5a5`, `.badge-chip.success` `#86efac`, `background: #141210`) while the same file's `:root` defines `--danger: #c0554a` and `--status-completed: #68bb76`; `invoices.html:210,323` inline `rgba(255,255,255,0.12)`, `#252220`, `#4a453d`, `#d9a463` duplicate token values as literals. Error states visually belong to a different palette than the rest of the console. Fix: swap literals to the existing tokens (admin.css), and extract the invoices.html inline styles to invoices.css classes.
3. **Inline `style=` sprawl in invoices.html (10+ attributes)** — `invoices.html:166,193,202,210,266,267,269,293,322,323` carry hardcoded hex/padding inline (e.g. `style="font-size:11px;padding:4px 9px;border:1px solid rgba(255,255,255,0.12);..."`). Bypasses the token system, is fragile across the split, and blocks Phase 13 CSP hardening on a surface Phase 11 already touched. Fix: move each inline style to an invoices.css class; tracker.html's inline styles are at least `var()`-based (`tracker.html:325-416`) and lower priority.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**Strengths (evidence):**
- Action-specific labels everywhere: `admin.html:44` "UNLOCK ADMIN CONSOLE", `:70` "Lock Console", `:112` "Create Studio User", `:121` "Refresh List", `:180-181` "Keep Current Password"/"Update Password", `:198-199` "Keep User"/"Confirm Delete"; `tracker/app.js:667-668` "Cancel"/"Yes, Clear Everything".
- Empty states carry guidance, not just "No data": `admin.html:147-148` "No studio users provisioned yet" + what-to-do description; `invoices/data.js:284` "No saved invoices yet" + "Use the Controls panel to create and save your first invoice…"; `:282` "No invoices match your search."; `form.js:80,91,99` context hints ("Add your company details in Defaults").
- Error copy is actionable: `push/subscription.js:261` gives Brave-specific recovery steps; `:267` explains AbortError; `index.html:759` login error names the actor ("Verify your credentials with a studio administrator").

**Findings:**
- **WARNING** — `tracker.html:670` uses a bare generic "Cancel" in the project modal; the only generic label found across all pages (grep for `>Submit|Click here|OK|Cancel|Save<`). Standard in modals, but the rest of the app's copy is more specific.
- **WARNING** — the admin error string `'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.'` is duplicated at 6+ sites (`scripts/admin/app.js:16,32,88,183,220,276`; `users.js:70,154`). User-facing consistency is fine, but any copy change must be edited in eight places; `state.js:17` already establishes the constant pattern (`PASSWORD_MIN_ERROR`) — promote this string there.
- Context (not a defect): portal footer reads "© 2026 Luminav Films" under the LUMINOSITY brand (screenshot `portal-desktop.png`) — presumably intentional company attribution; confirm intent.

### Pillar 2: Visuals (3/4)

**Strengths (evidence):**
- Clear focal point: centered gate card on admin and portal at all three viewports (`admin-desktop.png`, `admin-mobile.png`, `portal-tablet.png`); mobile cards scale to full width with margins, tablet centers.
- Icon-only buttons are labelled: every toggle/close/skull/bell button carries `aria-label` + `title` (`admin.html:37,101,162,172,192`; `invoices.html:84,89-92,203,207,268`; `tracker.html:244,250,256,264,320,332,431,578-579`). The sound toggle keeps `aria-pressed`, label, title, icon and `is-muted` class in sync (`core/audio.js:220-229`).
- Hierarchy through size/weight/caption tiers (`gate-title` → `gate-subtitle` → `input-label`; `section-title` → `section-caption`) and semantic landmarks (`<main>`, `<header>`, `aria-labelledby` on every card, `admin.html:19-20,77,118`).

**Findings:**
- **WARNING** — `invoices.html` still ships 10+ inline `style=` attributes (lines listed under Priority Fix 3) on a surface whose scripts Phase 11 split; visual rules live in three places (invoices.css, inline attrs, JS-generated `innerHTML` styles such as `tracker/io.js:363` and `tracker/app.js:663`). Pre-existing, but the split was the moment to consolidate.
- **WARNING** — admin console's authenticated layout (table on mobile, modal sizing) could not be visually verified: all app surfaces redirect to the login gate without credentials, and the post-split human check is PENDING (`11-06-SUMMARY.md:167-179`). Gates verified; console views verified only from source.

### Pillar 3: Color (3/4)

**Evidence:**
- `admin.css` defines a coherent 27-token `:root` palette (bg scale, gold accent family, text scale, status, danger, radii, fonts, easings) and uses `var(--…)` 110 times; screenshots confirm the 60/30/10 distribution — dark bg dominant, neutral text secondary, gold accent confined to CTAs, focus rings and subtitle text.
- **WARNING** — literals escape the tokens outside `:root` in admin.css: `border-color: #ef4444` + `color: #f87171` (input-error state), `.btn-danger` `#fca5a5`/`#fff`, `.badge-chip.success` `#86efac`, `background: #141210` (no token at all). These Tailwind reds/greens contradict `--danger: #c0554a` / `--status-completed: #68bb76`, so error/success chrome renders a second palette.
- **WARNING** — `invoices.html:210` (`rgba(255,255,255,0.12)` vs `--border-subtle`) and `:323` (`#252220`/`#4a453d`/`#d9a463` = three token values hardcoded inline) on a touched surface.
- Counter-evidence kept fair: tracker.html's inline status dots use `var(--status-*)` (`tracker.html:400-416`) — token-aware even inline.
- Attribution: admin.css literals pre-date the extraction (moved verbatim by design, `11-06-SUMMARY.md:105`), invoices.html literals untouched; scored as surface debt, not phase regression.

### Pillar 4: Typography (3/4)

**Evidence:**
- admin.css — the file Phase 11 created — meets the abstract cap: 4 distinct sizes (12/13/14/20px), 2 weights (400/700), two families with clear roles (Plus Jakarta Sans for UI, JetBrains Mono for labels/inputs/footer), loaded with `preconnect` + `display=swap` (`admin.html:7-9`).
- **WARNING** — touched-surface sprawl elsewhere: invoices.css uses 14 distinct sizes (11–34px, incl. half-pixel 11.5/12.5/12.8/13.5px) and 4 weights (500–800); tracker.css 20 sizes and 5 weights. Far beyond the ≤4-size/≤2-weight guideline. Pre-existing (neither CSS file was touched by Phase 11); flag as design-system debt for a later phase, not a Phase 11 regression.
- Monospace labels vs sans headings is a consistent, deliberate pairing across all four surfaces (screenshots).

### Pillar 5: Spacing (3/4)

**Evidence:**
- admin.css spacing sits mostly on an 8px rhythm (16px ×9, 8px ×6, 24px ×4, `12px 16px` ×3) and radii are tokenized (`--radius-sm/md/lg/full`).
- **WARNING** — no spacing tokens exist; raw values leak one-offs (`6px` ×2, `32px`, `36px 16px`, `48px 24px`, `14px 16px`) and every future edit can drift. A `--space-*` scale (or even a lint rule on the used set) would lock the rhythm.
- **WARNING** — invoices.html inline padding (`4px 9px` at `:210`, `9px 10px` at `:269`) bypasses any scale.
- No arbitrary bracket values anywhere (no Tailwind in this codebase); grep for `[…px]`/`[rem]` patterns empty.

### Pillar 6: Experience Design (3/4)

**Strengths (evidence):**
- Loading: table loading row (`users.js:15`), `loadingUsers` flag (`:65,85`), unlock button disabled + "Restoring..." during boot restore (`app.js:271-272`), push-toggle spinners with `role="status"` (`tracker.html:272,296`).
- In-flight disable on every admin mutation (`app.js:21,51,77,112,172,205,213,235,271,299`; `users.js:146,171`) — pinned by characterization tests.
- Error: `role="alert"` error divs + focus management via `showAlert`; boot-restore has distinct 401 / non-ok / throw branches with retry copy (`app.js:275-297`); toast container `aria-live="polite"` (`admin.html:205`); invoice notice `role="status"` (`invoices.html:80`) with `is-error`/`is-warning` variants (`form.js:390-392`).
- Empty + destructive confirmation: admin empty state; delete-user modal; wipe-db modal with danger copy (`tracker/app.js:659-672`); delete-client/project confirmations (`clients.js:264-277`, `modals.js:773-783`); Escape closes modals (`app.js:257-264`).

**Findings:**
- **WARNING** — offline-save affordance misleads: success-styled flash on a failed cloud save (`form.js:327,491` "Saved Locally"; pinned INV-05) and handoff navigation on throwing storage (`11-03-SUMMARY.md:119,121`). The notice system already has the right warning variant — the save path just doesn't use it.
- **WARNING** — redundant/conflicting ARIA on all three admin error divs: `role="alert"` together with `aria-live="polite"` (`admin.html:41,108,176`); `role="alert"` implies assertive, so the polite override is either ignored or contradictory. Drop one.
- **WARNING** — the phase's own end-to-end guarantee (zero behavior change after the splits) is still **PENDING** human verification (`11-06-SUMMARY.md:167-179`); until the user runs it, the post-split UX is proven only by the 278-test floor (re-verified green during this audit, `npm test` exit 0).

---

## Registry Safety

Skipped — `components.json` absent (shadcn not initialized); no third-party registries in play. Vendor bundles are pinned: Supabase CDN with SRI `integrity` on both app pages (`invoices.html:38`, `tracker.html:211`).

---

## Files Audited

- `.planning/phases/11-…/11-01…11-06-SUMMARY.md`, `11-01…11-06-PLAN.md`, `11-CONTEXT.md` (required reading)
- `admin.html` (211 lines, post-externalization)
- `luminosity/styles/admin.css` (token + literal + spacing analysis)
- `luminosity/scripts/admin/{state,users,app}.js` (loading/error/confirm/disabled flows, bootstrap)
- `luminosity/invoices.html` (script order, inline styles, notice ARIA)
- `luminosity/tracker.html` (script order, icon-button labels, inline styles)
- `luminosity/index.html` (login gate copy, sound-toggle labels, script tags)
- `luminosity/scripts/invoices/{form,data}.js` (empty states, notices, flash copy)
- `luminosity/scripts/tracker/{app,clients,modals,io}.js` (destructive confirmations, confirm-message copy)
- `luminosity/scripts/core/audio.js` (toggle ARIA sync)
- `luminosity/styles/invoices.css`, `luminosity/styles/tracker.css` (size/weight distribution)
- Screenshots: `.planning/ui-reviews/11-20261230-130215/{admin,invoices,tracker,portal}-{desktop,mobile,tablet}.png`
- `tests/` floor: `npm test` re-run, exit 0 (278 tests, 7 suites)