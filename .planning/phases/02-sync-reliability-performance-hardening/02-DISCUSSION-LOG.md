# Phase 2: Sync Reliability, Performance & Hardening - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 2-Sync Reliability, Performance & Hardening
**Areas discussed:** All reversible technical decisions (auto-decided)

---

## Decided autonomously

[auto] [Prior Implementations] — Q: "How should already-shipped FIX-02..FIX-11 and SEC-01 be handled in Phase 2?" → Selected: "Verify and test all FIX-02..FIX-11 and SEC-01 behaviors end-to-end against Phase 1 user_id RLS and user-namespaced cache architecture, fixing any regressions found" (reversible technical — decided autonomously: verification and regression tests only)
[auto] [Event Delegation (SEC-02)] — Q: "How should inline onclick interpolation XSS be eliminated?" → Selected: "Replace dynamic and static onclick attributes in tracker.html, assets/js/tracker-{render,modals,io,app}.js, and invoices.html with escapeHTML-escaped data-action / data-project-id / data-payment-id / data-status attributes and delegated click listeners, while retaining window.* helpers" (reversible technical — decided autonomously: pure internal DOM event-binding refactor)
[auto] [CSV Formula Safety (SEC-03)] — Q: "How should CSV formula injection be neutralized across Tracker and Invoice Studio?" → Selected: "Prefix leading single quote on any string CSV cell matching /^[\\s\\u0000-\\u001f]*[=+\\-@\\t\\r]/ in csvSafeCell() across assets/js/tracker-io.js and assets/js/invoices.js while leaving finite numeric cells intact" (reversible technical — decided autonomously: single pure cell-formatting helper per CSV exporter)
[auto] [CSP Inline Scripts] — Q: "Should vercel.json drop unsafe-inline in Phase 2?" → Selected: "Keep vercel.json CSP as configured in Phase 1 until inline script blocks in index.html, admin.html, and head guards are externalized, while SEC-02 removes all inline onclick interpolation vectors" (reversible technical — decided autonomously: declarative header config in vercel.json)

## the agent's Discretion

Exact `data-*` attribute naming, delegated listener attachment points, and verification harness details.

## Deferred Ideas

None.
