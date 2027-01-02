---
phase: 12-invoicing-fixes
reviewed: 2026-12-30T12:07:57Z
depth: standard
files_reviewed: 15
files_reviewed_list:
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
findings:
  critical: 0
  warning: 2
  info: 2
  total: 4
  necessity: 0
status: issues_found
---

# Phase 12: Code Review Report

**Reviewed:** 2026-12-30T12:07:57Z
**Depth:** standard
**Files Reviewed:** 15
**Status:** issues_found

## Summary

Adversarial standard-depth review of the 15 files changed between `ba4416de` and HEAD (Phase 12: pendingDate handoff, D-02/D-03/D-04/D-05/D-11 invoice-save semantics, INV-01/INV-02/INV-05 fixes, stale-schema `pending_date` defense, plus the three test files that pin the new behavior). All diffs were read in full and traced against callers, the pinned tests, and the schema.

The phase is largely solid: `saveChain` correctly serializes saves and captures the invoice at call time; `invoiceContent` covers every field of the invoice object (logo/terms live in `N.settings`, client `notes` never enters an invoice); `getHistoryIndex` guards the null/parse cases; `csvSafeCell` neutralizes formula injection; `renderPreview`/`renderDatabaseView` escape all interpolated fields; `isSafeLogoDataUrl` + `mergeSettingsFromJson` sanitize the logo; `nextInvoiceSeq` is NaN-safe on every path; `generateInvoiceId`'s collision loop terminates (existingIds is finite, each seqNum yields a distinct candidate); every status→pending transition in the tracker (form submit in `tracker/app.js`, quick toggle in `tracker/render.js`) stamps `pendingDate`, and the D-04/D-05 semantics match the pinned tests. `loadProjects` uses `select('*')`, so a stale schema cannot break reads, and the realtime handler now passes `prior` correctly.

Two WARNINGs remain: a post-await re-read of `N.invoice` in the print/PDF/save handlers races with invoice switching (wrong PDF and false notice), and the stale-schema defense is incomplete — the `replace_all_projects` RPC path silently drops `pending_date` on databases that have not re-run `schema.sql`, the exact scenario the table-path retry was written for. Two Info items note a pinned UTC-date fallback and a comment that over-promises. No necessity findings: the stale-schema retry and the dual-store staging logic defend states that are genuinely reachable in this stack (manual `schema.sql` application, quota-exhausted storage). Test files were reviewed for reliability only; no issues found there.

## Warnings

### WR-01: Post-await re-read of `N.invoice` races with invoice switching (wrong PDF, false notice)

**File:** `luminosity/scripts/invoices/export.js:271-281` (also `luminosity/scripts/invoices/form.js:326-333`)
**Issue:** `saveCurrentInvoiceToHistory` captures the invoice at call time (`data.js:207`), so the history write itself is safe. But the handlers re-read `N.invoice` *after* the await: `startNewInvoice` (`export.js:155`) and `duplicateInvoiceById` (`data.js:386`) both **reassign** `N.invoice`, and during the await (a cloud round-trip on `storeSet`) those buttons are not disabled — only `btnSaveInvoice` is. If the user clicks New Invoice (or Duplicate) while a print/PDF/save is pending: `if (N.invoice.id !== idBefore)` compares the *new* invoice's id and shows a false "Saved as #…" notice; `exportInvoiceAsPDF(N.invoice, e.target)` then generates the PDF of the fresh empty invoice instead of the one just saved; and in `form.js:327` `newId` picks up the replacement invoice's id, producing the same false D-03 label. The saved register entry is correct, but the user receives a wrong exported artifact and a wrong status message.
**Fix:** Capture the invoice once and use the captured reference everywhere after the await:

```js
// export.js — btnPrint / btnExportPdf handlers
const inv = N.invoice;
const idBefore = inv.id;
await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true });
if (inv.id !== idBefore) N.showInvoiceNotice('Saved as #' + inv.id);
// PDF handler:
await exportInvoiceAsPDF(inv, e.target);   // isSame=false path already swaps/restores N.invoice
```

and in `form.js`, read `const newId = String(inv.id || '').trim()` from a captured `const inv = N.invoice` taken before the `await`.

### WR-02: `replace_all_projects` RPC silently drops `pending_date` on stale-schema deployments

**File:** `luminosity/scripts/core/db/projects.js:448` (RPC call) with `database/schema.sql:582-634`
**Issue:** The phase adds a stale-schema defense for the *table* upsert path — `upsertProjectRows` retries with `pending_date` stripped on `PGRST204`/`42703` (`projects.js:97-120`), and its shortcut comment explicitly targets "projects tables that have not re-run schema.sql yet". The *RPC* path has no equivalent defense: on a database where `schema.sql` has not been re-run, the deployed (old) `replace_all_projects` body still exists, so the call succeeds — its `jsonb_to_recordset` record definition lacks `pending_date`, and `jsonb_to_recordset` silently ignores keys not in the record definition. The insert proceeds and `pending_date` is never written, with no error for the client to react to. This hits the user-facing import/restore flows that call `replaceAllProjects` (`luminosity/scripts/invoices/data.js:159` backup import, `luminosity/scripts/tracker/io.js:419` tracker restore). The importing device masks the loss via the `prior` fallback in `mapDbToProject` (`projects.js:65`), but any other device — or the next `loadProjects` on a cleared local cache — loses `pendingDate`, degrading the INV-01 handoff date.
**Fix:** Probe the column before trusting the RPC, and fall back to the already-defended table path (which has the strip retry) when the probe fails:

```js
const { error: colErr } = await state.client.from('projects')
  .select('pending_date').eq('user_id', state.userId).limit(1);
if (colErr && isMissingPendingDateColumn(colErr)) {
  // stale schema: use the select-then-delete-then-upsert table path (upsertProjectRows retries)
} else {
  const { error: rpcErr } = await state.client.rpc('replace_all_projects', { p_projects: dbRows });
  ...
}
```

Alternatively (cheaper), document in `12-USER-SETUP.md` that `schema.sql` must be re-run before any import, and treat the RPC result as unverified until then.

## Info

### IN-01: Handoff date falls back to UTC "today" while the phase's stamping uses local today

**File:** `luminosity/scripts/tracker/modals.js:82`
**Issue:** `date: p.pendingDate || start || new Date().toISOString().slice(0, 10)` — the last-resort fallback uses the UTC date, while the same phase stamps `pendingDate` with `getLocalTodayISO()` (`tracker/state.js:721`, exported on `T` via `tracker/app.js`). For timezones ahead of UTC (the app bills in ₹; IST is UTC+5:30), local 00:00–05:29 yields *yesterday's* UTC date, and at a month boundary the wrong month key also shifts the invoice's seq counter (`invoices/app.js:265-266`). Only reachable when a project has neither `pendingDate` (never Pending) nor a start date. Note this behavior is **pinned** by `tests/tracker/handoff.test.cjs:314` ("missing start date falls back to today (UTC)"), so it is a known choice rather than an oversight — flagged because it is inconsistent with the local-today semantics the phase just introduced two fields up in the same payload.
**Fix:** If local-today is the intent: `date: p.pendingDate || start || T.getLocalTodayISO()` and update the pinned assertion in `handoff.test.cjs:314`. If UTC is truly intended, add a one-line comment saying so.

### IN-02: INV-05 comment promises more than the code delivers for mixed corrupt/valid staging

**File:** `luminosity/scripts/invoices/app.js:253-256`
**Issue:** The comment says "report every unreadable handoff and clear the corrupt copies", but the guard `if (!incomingProject && corruptStaging)` only reports when *no* valid payload exists. When one copy is valid and the sibling is corrupt (`app.js:244-251`), `corruptStaging` is true yet no notice is shown and the corrupt copy is not cleared at handoff time — it is only removed later when a draft commits (`app.js:63`). The silent behavior is deliberately pinned (`tests/invoices/app.test.cjs:1118` "a corrupt copy never hides a valid one … no error notice shows"), so the code is right and the comment overstates.
**Fix:** Reword the comment to match the pinned behavior, e.g. "report unreadable handoffs when no valid copy exists; a corrupt sibling is cleared with the next draft commit."

---

_Reviewed: 2026-12-30T12:07:57Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_