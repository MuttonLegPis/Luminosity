# Deferred Items — Phase 11

- [2026-12-30, found during 11-01 close-out] `state.update-progress` skipped with warning: STATE.md names milestone "v0.1.3" but ROADMAP.md has no milestone headings, so the phase-scoped progress bar could not be recomputed. Pre-existing inconsistency, not caused by plan 11-01 (plan-level progress was recorded by `state.advance-plan`: current plan 2/6, completed_plans 1). Suggested fix per the tool hint: set `milestone: null` in STATE.md or add a "v0.1.3" heading above the phases in ROADMAP.md. Left unfixed (out of scope); decide at the next milestone boundary.
