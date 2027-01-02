# Phase 12: Invoicing Fixes - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-30
**Phase:** 12-Invoicing Fixes
**Areas discussed:** Invoice ID display & save collision, Pending-day recording, Empty logo "L" box, Handoff error reporting

---

## Invoice ID display & save collision

### Question 1: `#` prefix handling

| Option | Description | Selected |
|--------|-------------|----------|
| Keep `#` as a display-only prefix | Store `DEC4072`, display `#DEC4072` on the A4 sheet and Database table (matches current layout and existing invoices) | ✓ |
| Drop `#` everywhere | Store and display `DEC4072` without `#` on the A4 sheet, Database table, and dialogs | |
| You decide | Match whichever is cleanest and most consistent | |

**User's choice:** Keep `#` as a display-only prefix.

### Question 2: Save collision behavior (loaded invoice vs. new colliding invoice)

| Option | Description | Selected |
|--------|-------------|----------|
| Update in-place when loaded from history; regenerate on collision for new/handoff/duplicated invoices | Editing a loaded invoice keeps its ID, while any new invoice colliding with history gets a fresh ID on save | |
| Always regenerate if ID is in history | Saving never overwrites an existing history entry (every save creates a distinct ID) | ✓ |
| Ask before overwriting | If saving a colliding ID, prompt whether to update the existing invoice or generate a new ID | |

**User's choice:** Always regenerate if ID is in history — saving never overwrites an existing history entry.

### Question 3: Feedback when ID is regenerated on save

| Option | Description | Selected |
|--------|-------------|----------|
| Update the form & preview silently to the new ID and show it in the save confirmation | e.g. `"Saved as #DEC4085"` | ✓ |
| Update the form & preview silently with the normal "Saved" flash | Standard flash only | |
| You decide | Pick the clearest feedback pattern | |

**User's choice:** Update the form & preview silently to the new ID and show it in the save confirmation (e.g. `"Saved as #DEC4085"`).

---

## Pending-day recording

### Question 1: Stamping on creation as Pending vs. transition only

| Option | Description | Selected |
|--------|-------------|----------|
| Stamp today both when created as Pending AND when changed into Pending | Every project that enters Pending (at creation or later) gets that day recorded | ✓ |
| Stamp today ONLY on a status transition into Pending | Projects created directly as Pending leave it blank and fall back to startDate until transitioned | |
| You decide | Pick whichever fits typical studio workflow best | |

**User's choice:** Stamp today both when created as Pending AND when changed into Pending.

### Question 2: Behavior when leaving Pending

| Option | Description | Selected |
|--------|-------------|----------|
| Keep the recorded Pending date after leaving Pending | Moving to Completed keeps the last Pending day for "Official Invoice"; re-entering Pending later updates it to the new day | ✓ |
| Clear the Pending date when leaving Pending | Only projects currently in Pending use it; other statuses fall back to startDate | |
| You decide | Pick the most predictable behavior | |

**User's choice:** Keep the recorded Pending date after leaving Pending.

### Question 3: Visibility in Tracker UI

| Option | Description | Selected |
|--------|-------------|----------|
| Purely automatic (hidden in Tracker form) | Stamped in the background on Pending entry; users can still adjust the invoice date on the Invoice Studio page if needed | ✓ |
| Show as read-only metadata in Tracker | Display when it became Pending, but not editable in Tracker | |
| Editable date field in Project modal | Let users manually override the Pending date inside Tracker | |

**User's choice:** Purely automatic (hidden in Tracker form).

---

## Empty logo "L" box

### Question 1: Letter displayed in fallback box

| Option | Description | Selected |
|--------|-------------|----------|
| Always show literal "L" | Regardless of Company Name, no-logo always renders the Luminosity "L" monogram box (matches INV-02 literally) | ✓ |
| Derive initials from Company Name | Use the existing `initials(companyName)` helper (shows "L" when blank, or e.g. "LF" for "Luminav Films") | |
| You decide | Pick whichever is cleaner | |

**User's choice:** Always show literal `"L"`.

### Question 2: Styling of fallback box

| Option | Description | Selected |
|--------|-------------|----------|
| Reuse existing `.logo-box .mono` & `.logo-preview-box .mono` styles | Dark obsidian rounded box with gold bold "L" (already defined in `invoices.css`, renders cleanly in html2pdf without external image loading) | ✓ |
| Light/monochrome outline box | White background with dark border and dark "L" for ink-saving print/PDF | |
| You decide | Match existing Luminosity design tokens | |

**User's choice:** Reuse existing `.logo-box .mono` & `.logo-preview-box .mono` styles.

---

## Handoff error reporting

### Question 1: Failed staging on Tracker

| Option | Description | Selected |
|--------|-------------|----------|
| Error toast via Tracker's existing `showToast` | Stay on Tracker and show a clear error toast | ✓ |
| Browser `alert()` dialog | Blocking modal alert before staying on Tracker | |
| You decide | Use the standard Tracker feedback pattern | |

**User's choice:** Error toast via Tracker's existing `showToast`.

### Question 2: Malformed payload on Invoice Studio

| Option | Description | Selected |
|--------|-------------|----------|
| Dismissible error banner/notice + clear corrupt payload & fall back to normal boot | Report the failed handoff clearly in Invoice Studio, remove the corrupt staged data so reloads don't repeat the error, and load the saved draft or fresh invoice | ✓ |
| Brief auto-dismissing toast + clear corrupt payload & fall back to normal boot | Transient toast | |
| You decide | Pick the clearest non-blocking error pattern for Invoice Studio | |

**User's choice:** Dismissible error banner/notice + clear corrupt payload & fall back to normal boot.

---

## the agent's Discretion

- Legacy vs. new invoice ID disambiguation when reading the highest monthly sequence (`INV-04`).
- Supabase `pending_date` column migration & graceful fallback in `database/schema.sql` and `core/db/projects.js`.
- Exact copy and styling of the Invoice Studio dismissible error banner.

## Deferred Ideas

None — discussion stayed within phase scope.
