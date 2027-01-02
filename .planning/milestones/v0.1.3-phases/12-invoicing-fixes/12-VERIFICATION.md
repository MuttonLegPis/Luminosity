---
phase: 12-invoicing-fixes
verified: 2026-12-30T12:30:00Z
status: passed
score: 16/16 must-haves verified
covered_files:
  - .planning/phases/12-invoicing-fixes/12-01-PLAN.md
  - .planning/phases/12-invoicing-fixes/12-01-SUMMARY.md
  - .planning/phases/12-invoicing-fixes/12-02-PLAN.md
  - .planning/phases/12-invoicing-fixes/12-02-SUMMARY.md
  - .planning/phases/12-invoicing-fixes/12-03-PLAN.md
  - .planning/phases/12-invoicing-fixes/12-03-SUMMARY.md
  - database/schema.sql
  - luminosity/scripts/core/db.js
  - luminosity/scripts/core/db/projects.js
  - luminosity/scripts/invoices/app.js
  - luminosity/scripts/invoices/data.js
  - luminosity/scripts/invoices/export.js
  - luminosity/scripts/invoices/form.js
  - luminosity/scripts/invoices/state.js
  - luminosity/scripts/tracker/app.js
  - luminosity/scripts/tracker/modals.js
  - luminosity/scripts/tracker/render.js
  - luminosity/styles/invoices.css
  - tests/core/db.test.cjs
  - tests/invoices/app.test.cjs
  - tests/tracker/handoff.test.cjs
covered_digest: "v5:sha256:504fce2d143c21053a34341adf5cc0c2843cfae83a685c1fb0588b5ee4560a3d"
behavior_unverified: 0
overrides_applied: 0
decision_coverage: { honored: 11, total: 11, not_honored: [] }
human_verification:
  - test: "Re-run database/schema.sql in the Supabase SQL Editor, then set a project to Pending on one device and reload the Tracker on another"
    expected: "The pending_date column exists and the recorded Pending day syncs across devices; the invoice date is the Pending day"
    why_human: "External service (live Supabase project); the executor cannot create a live database column. Documented in 12-USER-SETUP.md"
  - test: "In the browser, set both localStorage and sessionStorage incoming_project keys to broken text, open Invoice Studio, dismiss the notice with the close button and with the keyboard, then reload"
    expected: "The error notice appears once, is dismissible, does not auto-hide, and no notice shows after reload (stores were cleared)"
    why_human: "Real-browser DOM/timer behavior and keyboard accessibility are not exercised by the vm-based unit tests"
  - test: "With no logo, and again after Remove logo: open the A4 sheet preview, the Defaults settings preview and an exported PDF"
    expected: "All three show the dark box with a centred, unclipped gold 'L' — never the app's brand image or company initials"
    why_human: "Visual rendering (glyph centring, clipping, colour) and the html2pdf capture are not observable in vm tests"
  - test: "Trigger the corrupt-handoff sticky notice and inspect the close button; resize below 900px"
    expected: "Close button is right-floated, at least 32x32px on desktop and 44x44px under the max-width 900px toast block"
    why_human: "CSS presentation is not covered by vm tests (12-03 SUMMARY coverage D4)"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): project saves are not blocked and the recorded Pending date is not erased when the live database lacks pending_date"
    expected: "upsertProjectRows retries once without the column (tests/core/db.test.cjs L938-1032); mapDbToProject(row, prior) keeps the cached day on pull (L1037) and realtime (L1082)"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): no already-saved invoice date is ever changed"
    expected: "Handoff only dates newly generated invoices (modals.js L82); writeInvoiceToHistory never rewrites an existing entry; tests/invoices/app.test.cjs L654 asserts existing entries stay byte-identical"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): saving never overwrites, renames or drops an existing history entry"
    expected: "Collision regenerates a fresh id and keeps the old entry (data.js L253-262); tests assert distinct ids after two saves (L715, L757)"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): an unchanged invoice reprinted is not counted twice in billed totals"
    expected: "reuseUnchanged returns true without writing when the content fingerprint matches (data.js L245-252); test L785 asserts one entry and the same id after two prints"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): discarding a corrupt handoff never deletes or overwrites the saved draft or invoice history"
    expected: "The corrupt path only clears the two staging keys and shows the notice (app.js L253-262); test L1147 asserts the seeded draft is restored unchanged"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
  - test: "Prohibition confirmation (judgment tier, non-authoritative verdict: SATISFIED): no app brand image or company initials appear as a studio invoice logo when none is uploaded"
    expected: "renderLogoImage appends a literal 'L' span, never initials() (state.js L257-272); unsafe data URLs are rejected (L252-255, L279-281); tests L919, L954, L971"
    why_human: "Judgment-tier prohibition — human review recommended per ADR-550 D4"
---

# Phase 12: Invoicing Fixes Verification Report

**Phase Goal:** Invoices carry the right date, logo and ID, and a broken handoff is never silent
**Verified:** 2026-12-30T12:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

Roadmap success criteria (5) merged with plan must-have truths (deduplicated where a plan truth restates a roadmap SC).

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | "Official Invoice" dates the invoice to the day the project last became Pending, or to the start date if no day was recorded, and saved invoices keep their dates (SC1, INV-01) | ✓ VERIFIED | modals.js L82 `date: p.pendingDate \|\| start \|\| <today fallback>`; handoff test "stages pendingDate over startDate as the invoice date" (handoff.test.cjs L276) passes in the green full-suite run; saved entries untouched — "saving under a fresh id leaves existing history entries byte-identical" (app.test.cjs L654) |
| 2 | Today's local date is recorded when a project is created as Pending and each time it moves into Pending; re-saving an already Pending project keeps the earlier day (D-04) | ✓ VERIFIED | render.js L527 stamps inside the `p.status !== st` guard; app.js L103+L116 `becamePending` stamped after assign, L136 new-project path; `getLocalTodayISO` destructured from T in both files (not `toISOString`); tests L177, L501, L516 pass |
| 3 | Moving a project out of Pending keeps the recorded day (D-05) | ✓ VERIFIED | No code path assigns or deletes `pendingDate` outside the three stamp sites (grep: only render.js L527, app.js L116/L136); test "stamps the Pending day, keeps it when leaving, replaces it on re-entry" (L177) passes |
| 4 | The Tracker project form has no Pending date input or display (D-06) | ✓ VERIFIED | `luminosity/tracker.html` is absent from the phase diff `2b551bee..HEAD`; grep of tracker.html finds only status filters/buttons — no pending-date field |
| 5 | Against a live projects table without pending_date, project saves still succeed and a locally recorded day survives a cloud reload and a realtime update | ✓ VERIFIED | `upsertProjectRows` retries once on PGRST204/42703 naming pending_date, at all three upsert sites (projects.js L113-120, L220, L383, L463); cloud pull builds a prior Map by id (L307-314); db.js realtime passes the cached project as prior (L254-256); db tests L938-1103 (retry on all three paths, non-retry on other errors, pull/realtime preservation, non-empty cloud value wins) pass |
| 6 | With no uploaded logo, an unsafe logo, or after Remove logo, the sheet, the Defaults preview and the exported PDF show the "L" box, whatever the company name (SC2, INV-02, D-07, D-08) | ✓ VERIFIED | renderLogoImage clears the container, keeps img for safe data URLs, else appends `span.mono` with the literal 'L' — not `initials()` (state.js L257-272); both containers pre-hold `span.mono` (invoices.html L122, L323-324); `#settingsLogoPreview .mono { font-size: 20px }` (invoices.css L870); tests L919, L954, L971 pass. Visual quality of the glyph and the PDF capture are routed to human verification |
| 7 | Rendering the logo again leaves exactly one child in the box, and the last call decides what is shown (INV-02) | ✓ VERIFIED | `container.textContent = ''` before a single append makes extra children structurally impossible (state.js L259-271); the Remove-logo test re-renders after hydration (img → span) and asserts the visible child is SPAN.mono 'L' in both containers (app.test.cjs L954-969) |
| 8 | New invoice IDs are month + random lead digit(s) + 2-digit sequence + random tail digit: DEC4072 below sequence 100, DEC481002 from 100; existing IDs unchanged (SC3, INV-03) | ✓ VERIFIED | state.js L207-220: lead is one digit below 100, two zero-padded from 100, seq padded to 2, tail one digit; 10 attempts per sequence then next sequence, an existing id is never returned; tests assert exact ids `${mon}4075`, `${mon}4995`, `${mon}421005` under stubbed randomness (app.test.cjs L577, L590) and pass |
| 9 | Existing IDs are not changed; IDs are stored without '#' and shown with '#' on the sheet, in the Database table and in the delete confirmation (D-01) | ✓ VERIFIED | form.js L86 `#metaId` = '#' + id; data.js L350 Database table `#${escapeHtml(item.id)}`; L408 confirm `Delete invoice #${id}?`; stored ids bare — writeInvoiceToHistory trims (data.js L238-240); test L496-497 asserts stored id has no '#' and sheet shows '#' + id |
| 10 | The next number is above the highest found in the cloud counter and in this month's history; an old-style ID is never read with the new digit positions; only whole numbers count, missing/non-numeric ignored (SC4, INV-04) | ✓ VERIFIED | state.js L184-206: history scan counts `seq` only when `seqMonth === monKey`, old-style regex `^MON(\d{2,3})\d{2}$` month-scoped via `dateIso`, `Number.isSafeInteger` guard; `seqNum <= highestSeq → highestSeq + 1`; bumped sequence stored (L221); tests L577 (seq 6 → 07, counter 7), L606 (old id → 13), L621 (new-format seq 7 → 8, not 41), L637 (unsafe integers ignored) pass |
| 11 | Save on an ID already in history gives a new ID and keeps the old entry, so saving twice gives two distinct IDs (D-02, INV-04) | ✓ VERIFIED | writeInvoiceToHistory regenerates via `N.generateInvoiceId(inv.date, inv)` before writing and updates `#invoiceIdInput` + `renderPreview` when live (data.js L253-262); the old same-id filter is gone; tests L715 (hand-typed collision replaced with visible new id), L738 (cloud-refused → 'Saved Locally' with regenerated id), L757 pass |
| 12 | After a new ID is assigned, the ID field, sheet and chip show it and the confirmation reads 'Saved as #' plus the ID (D-03) | ✓ VERIFIED | form.js L324-337: button disabled during save, re-enabled in `finally`, label 'Saved'/'Saved Locally' + ' as #' + new id when changed; `flashButton` stores the original label in `dataset.label` once and restores after 1400ms (L544-550); tests L715, L769 (label returns after two flashes within 1400ms) pass |
| 13 | Print and Export PDF of an invoice identical to its saved copy keep its ID and add no history entry; an edited one is saved under a new ID (D-11) | ✓ VERIFIED | export.js L267-282: both handlers pass `{ reuseUnchanged: true }` and show 'Saved as #' only when the id changed; data.js L245-252 content-fingerprint check via `invoiceContent` (fixed key order, id/idSeq/item-keys excluded); tests L785 (two prints → one entry, same id), L801 (edit → new id + notice), L818 (loaded invoice exports under its own id), L853 (print queued behind save → one entry) pass |
| 14 | Saves that overlap on one page run one after another, so no two history entries share an ID (INV-04) | ✓ VERIFIED | `saveChain` serializes calls and captures `N.invoice` at call time; rejections swallowed so one failed save cannot block later ones (data.js L202-212); test L757 (two clicks before the first finishes add one entry) passes |
| 15 | If a project cannot be staged (both stores unavailable/full, or the project is gone), the user stays on the Tracker and sees an error toast; if either store accepts the payload, the handoff proceeds (SC5, INV-05, D-09) | ✓ VERIFIED | modals.js L63-66 unknown project → error toast + return; L87-106 per-store try blocks with a `staged` flag, double failure → error toast + return before `slideTransitionToInvoice()`; `title` always a string (L75); payload still 13 keys (L229 test); tests L324 (unknown id: toast, no 360ms timer), L348 (both throw: stays put), L362 (one throw: session copy + navigates) pass |
| 16 | A staged payload that is not valid JSON or not a project object shows a dismissible error notice, is removed from both stores, and the page boots from the saved draft or a fresh invoice; a valid copy in one store is still used when the other is corrupt (SC5, INV-05, D-10) | ✓ VERIFIED | app.js L231-241 `readStaged`: null → absent, parse in try/catch, only a non-null non-array object with string `title` counts ('' is corrupt); newer `stagedAt` wins between valid copies (L245-251); only when no valid copy exists: `clearIncomingProjectStaging` + sticky notice (L253-262); draft/history untouched; form.js L394-421 sticky mode skips the 5500ms timer and prepends a `button.toast-close` (aria-label 'Dismiss notice') whose click hides the notice; CSS ≥32x32, 44x44 under 900px (invoices.css L1549-1574); tests L1094 (six corrupt shapes reported/cleared/boot), L1118 (valid copy never hidden), L1130 (sticky + close button), L1147 (seeded draft restored) pass |

**Score:** 16/16 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `luminosity/scripts/core/db/projects.js` | pendingDate mapping + missing-column upsert retry | ✓ VERIFIED | `pending_date` in mapDbToProject (L65) and mapProjectToDb (L80); `upsertProjectRows` (L113) with PGRST204/42703 retry; used at all three upsert sites; `// shortcut:` comment documents the retry's sunset |
| `database/schema.sql` | projects.pending_date column + replace_all_projects support | ✓ VERIFIED | Column (L47), idempotent alter (L62), replace_all_projects insert column (L583), `coalesce(r.pending_date, '')` (L593), recordset (L608), conflict update (L624); test L1106 reads the file and asserts the alter + function body |
| `luminosity/scripts/invoices/state.js` | new ID format + history-aware sequence | ✓ VERIFIED | `generateInvoiceId(isoDate, target)` (L167-224) with `seqMonth`-scoped history scan, safe-integer guard, 10-attempt collision loop, `idSeq` assignment |
| `luminosity/scripts/invoices/data.js` | collision regeneration, serialized saves, unchanged-copy check | ✓ VERIFIED | `saveChain` (L202), `invoiceContent` (L218), `writeInvoiceToHistory` with `reuseUnchanged` (L237-303), seq/seqMonth copied only when `idSeq.id === inv.id` (L276-279) |
| `luminosity/scripts/invoices/app.js` | staged payload validation and reporting | ✓ VERIFIED | `readStaged` shape gate (L231-241), corrupt-only clear + sticky notice (L253-262) |
| `luminosity/scripts/invoices/state.js` | literal L fallback in renderLogoImage | ✓ VERIFIED | `span.mono` textContent 'L' (L266-271); `mono` class present |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| tracker/render.js | tracker/modals.js | `project.pendingDate` set by updateProjectStatus, read by openInInvoiceGenerator as the payload date | WIRED | render.js L527 sets; modals.js L82 reads `p.pendingDate \|\| start \|\| fallback`; handoff test L276 exercises the link end to end |
| core/db.js | core/db/projects.js | `mapDbToProject(row, cached row)` on realtime updates | WIRED | db.js L254-256 reads the cache, finds prior by id, passes it; realtime test L1082 asserts preservation |
| invoices/state.js | invoices/data.js | `invoice.idSeq` set by generateInvoiceId, copied to the history entry as seq/seqMonth | WIRED | state.js L222 sets `inv.idSeq`; data.js L276-278 copies when ids match; `duplicateInvoiceById` passes `dup` as target (data.js L385) |
| invoices/export.js | invoices/data.js | `saveCurrentInvoiceToHistory` with `reuseUnchanged` | WIRED | export.js L272, L279 pass `{ reuseUnchanged: true }`; notice shown only on id change |
| tracker/modals.js | invoices/app.js | `incoming_project` payload in localStorage + sessionStorage | WIRED | modals.js writes the scoped key (L91-95) and the plain session key (L100); app.js reads both via `N.getScopedStorageKey` (L222-228); e2e handoff tests L1022, L1043 pass |
| invoices/app.js | invoices/form.js | `showInvoiceNotice` with the sticky flag | WIRED | app.js L257-261 calls `N.showInvoiceNotice(msg, 'error', true)`; form.js L394 implements sticky mode, exported L566 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| modals.js payload | `date` | `project.pendingDate` stamped by `getLocalTodayISO()` (device local day) → localStorage/sessionStorage → invoice boot | Yes — stamped value flows through the staged read into `N.invoice.date` (app.js L265) | ✓ FLOWING |
| projects.js cloud sync | `pendingDate` | Supabase `projects.pending_date` column; fallback to cached prior when the column is missing/empty | Yes — real upsert/select against `state.client.from('projects')`; retry path is the documented degradation | ✓ FLOWING |
| state.js ID generator | candidate id | `StudioDB.nextInvoiceSeq` (cloud) else `storeGet`/`storeSet` counter + `N.getHistoryIndex()` | Yes — real counter and history reads; `Math.random` is the intended entropy source for lead/tail digits | ✓ FLOWING |
| data.js history write | summary + `invoice:<id>` entries | live `N.invoice` captured at save time | Yes — writes through `N.storeSet` with local fallback (`ensureLocalStoreValue`) | ✓ FLOWING |
| state.js renderLogoImage | logo box child | `N.settings.logoDataUrl` from saved settings (validated by `isSafeLogoDataUrl`) | Yes — real stored value; the 'L' span is the intended fallback, not a placeholder | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full workspace suite (all 7 suites, once per verification) | `npm test` | exit 0; 308 tests / 7 suites / 0 fail (push 119, site 24, core 34, invoices 39, tracker 27, admin 41, auth 24) — matches the 12-03 SUMMARY claim of 308 | ✓ PASS |
| INV-01 stamping/keeping/re-entry | enumerated in tests/tracker/handoff.test.cjs L177, L501, L516; covered by the green run | pass lines present in suite output | ✓ PASS |
| INV-01 retry/preservation/realtime/schema | enumerated in tests/core/db.test.cjs L938-1106; covered by the green run | pass | ✓ PASS |
| INV-03/INV-04 id shapes, sequence bumps, collision, serialization | enumerated in tests/invoices/app.test.cjs L545-654, L715-769, L785-853; covered by the green run | pass | ✓ PASS |
| INV-05 tracker staging failures + invoice-page corrupt handling | enumerated in handoff.test.cjs L324-362, app.test.cjs L1094-1147; covered by the green run | pass | ✓ PASS |
| INV-02 L-box rendering | enumerated in app.test.cjs L919, L954, L971; covered by the green run | pass | ✓ PASS |

Per the single-run constraint, the full suite was run once and its saved output grepped; individual behaviors are proven by enumeration plus that green run rather than repeated filtered runs.

### Probe Execution

No probes declared in any PLAN and no `scripts/*/tests/probe-*.sh` in a tooling/migration phase — Step 7c not applicable.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| INV-01 | 12-01 | Pending day recorded (re-entry records the new day), used as the invoice date; saved invoices never rewritten; start-date fallback | ✓ SATISFIED | Truths 1-5; handoff + db tests green |
| INV-02 | 12-03 | No logo / after Remove logo: preview, settings preview and PDF show the "L" box | ✓ SATISFIED | Truths 6-7; renderLogoImage tests green; visual quality routed to human verification |
| INV-03 | 12-02 | MONXYYX ids: month + 1 random + 2-digit seq + 1 random (DEC4072); from 100 two leading digits (DEC481002); existing IDs unchanged | ✓ SATISFIED | Truths 8-9; exact-id tests green |
| INV-04 | 12-02 | Sequence continues from the highest in cloud + history; an ID already in history is regenerated on save | ✓ SATISFIED | Truths 10, 11, 14; numbering + collision + serialization tests green |
| INV-05 | 12-03 | Unstageable project keeps the user on the Tracker with an error; malformed payload reported on the invoice page | ✓ SATISFIED | Truths 15-16; staging + corrupt-handoff tests green |

All five requirement IDs from the PLAN frontmatter (12-01: INV-01; 12-02: INV-03, INV-04; 12-03: INV-05, INV-02) are accounted for. REQUIREMENTS.md maps exactly these five to Phase 12 — no orphaned requirements.

### Decision Coverage

All trackable CONTEXT.md decisions are honored by shipped artifacts. (Gate `check.decision-coverage-verify`: 11/11 honored — D-01…D-11 and the discretionary items; non-blocking, no drift.)

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No TBD/FIXME/XXX markers in any phase-modified file (scripts, tests, schema.sql, invoices.css) | — | None |
| — | — | `// shortcut:` comments (projects.js L97, state.js L194) are documented degradation paths with sunset conditions, not debt markers | ℹ️ Info | Acceptable per plan instructions |

### Test Quality Audit

| Test file | Linked reqs | Active | Skipped | Circular | Assertion level | Verdict |
|-----------|-------------|--------|---------|----------|-----------------|---------|
| tests/tracker/handoff.test.cjs | INV-01, INV-05 | 11 | 0 | none | Value + behavioral — exact date equality (L196-203), 13-key payload, no navigation timer on staging failure (L336, L358) | Sufficient |
| tests/core/db.test.cjs | INV-01 | 34 | 0 | none | Value — exact pendingDate preservation (L1055-1103), schema.sql body assertions (L1117-1118) | Sufficient |
| tests/invoices/app.test.cjs | INV-02, INV-03, INV-04, INV-05 | 39 | 0 | none | Value + behavioral — exact ids under stubbed randomness (L554), byte-identical history (L654), DOM child/tag assertions (L963-967), e2e save flows | Sufficient |

**Disabled tests on requirements:** 0 (precise scan for `test.skip`/`xit`/`todo`/`pending` found none; earlier substring hits were `pendingDate`/`timers.pending` false positives) → no BLOCKER
**Circular patterns detected:** 0 — no `writeFileSync`/`writeFile`/`fs.write` in any test file; no expected values generated by the system under test
**Insufficient assertions:** 0 — every requirement demanding value/behavioral proof (id shapes, byte-identical entries, stamp/keep/re-entry transitions, corrupt-store handling) carries value- or behavioral-level assertions

### Advisory Context (from the phase's own code review, 12-REVIEW-DISPOSITION.md)

Four findings are recorded `open` by the phase's review gate. None falsifies a must-have truth; they are surfaced here so the human checkpoint sees them:

- **WR-01 (warning):** export.js re-reads `N.invoice` after the save await, so switching invoices mid-save can produce a false 'Saved as #' notice or print the switched invoice. The history write itself is safe (data.js captures the invoice at call time), so no must-have fails; the display race is an edge case worth a follow-up.
- **WR-02 (warning):** on a deployment that has not re-run schema.sql, the *old* `replace_all_projects` RPC version drops `pending_date`. This is exactly the documented user-setup gap (human verification item 1) — the code side is complete and tested.
- **IN-01 (info):** the handoff's no-dates fallback is UTC today while stamping uses local today — the plan explicitly chose to leave the fallback unchanged (flagged assumption).
- **IN-02 (info):** a comment over-promises for mixed corrupt/valid staging; the code behavior (valid copy wins) is what the tests assert.

### Human Verification Required

1. **Supabase schema re-run + cross-device sync** — re-run `database/schema.sql` in the SQL Editor (instructions in 12-USER-SETUP.md), then confirm the Pending day syncs across devices. *Why human:* the live database column cannot be created by the executor; the app degrades safely until then (verified).
2. **Corrupt-handoff notice in a real browser** — broken staging text in both stores → notice appears, dismissible by click and keyboard, no notice after reload. *Why human:* real-browser DOM/timer behavior and keyboard accessibility.
3. **L-box visual rendering** — no logo and after Remove logo: A4 preview, Defaults preview and exported PDF show a centred, unclipped gold 'L'. *Why human:* visual quality and the html2pdf capture.
4. **Sticky notice close-button presentation** — placement and ≥32px (44px under 900px) tap targets. *Why human:* CSS presentation is outside vm tests (12-03 coverage D4).
5. **Six judgment-tier prohibitions** — each carries a non-authoritative SATISFIED verdict with code/test evidence above; per ADR-550 D4 they are listed for human confirmation and must not be read as a silent pass.

### Gaps Summary

No gaps. Every must-have truth is implemented, wired and exercised by a passing test in the single green full-suite run (308/308, exit 0). The phase goal — right date, right logo, right ID, and a handoff that is never silent — is achieved in code. What remains is human-only confirmation: the live Supabase column (documented user setup with a safe degradation until applied) and visual/real-browser checks that vm tests cannot cover.

---

_Verified: 2026-12-30T12:30:00Z_
_Verifier: the agent (gsd-verifier)_
