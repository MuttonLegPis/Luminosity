---
phase: 12
review: 12-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "Post-await re-read of `N.invoice` races with invoice switching (wrong PDF, false notice)"
  - id: WR-02
    severity: warning
    disposition: open
    title: "`replace_all_projects` RPC silently drops `pending_date` on stale-schema deployments"
  - id: IN-01
    severity: info
    disposition: open
    title: "Handoff date falls back to UTC \"today\" while the phase's stamping uses local today"
  - id: IN-02
    severity: info
    disposition: open
    title: "INV-05 comment promises more than the code delivers for mixed corrupt/valid staging"
open: 4
total: 4
recorded: 2026-12-30T12:09:57.371Z
---

# Phase 12: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
