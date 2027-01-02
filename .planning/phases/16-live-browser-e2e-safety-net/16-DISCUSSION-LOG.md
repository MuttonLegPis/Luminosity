# Phase 16: Live Browser E2E Safety Net - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2027-01-02
**Phase:** 16-live-browser-e2e-safety-net
**Areas discussed:** Backend & data isolation, Browsers & viewports, Workflow & PDF assertion depth, Harness/CSP & repo layout

---

## All Selected Areas

| Area | Recommended Option | Selected |
|------|--------------------|----------|
| Backend & data isolation | Fully mocked local harness (API + Supabase routes), zero production data mutation | ✓ |
| Browsers & viewports | Chromium desktop (`1280×800`) + focused `390×844` mobile smoke pass | ✓ |
| Workflow & PDF assertion depth | Full `login → tracker → client → invoice → PDF export` + Phase 15 autofill/loading checks + landing/portal/admin smoke | ✓ |
| Harness, CSP & repo layout | Local server mirroring `vercel.json` CSP/rewrites, `tests/e2e/`, `playwright.config.cjs`, `npm run test:e2e` separate from `npm test`, `.gitignore`/`.vercelignore`/`README.md` updates | ✓ |

**User's choice:** "Choose recommended for all"
**Notes:** User opted to accept the recommended default for all 4 gray areas so Phase 16 can proceed autonomously through research, pattern mapping, planning, execution, verification, and audits.

---

## the agent's Discretion

- Exact helper file layout under `tests/e2e/`
- Exact `@playwright/test` version pin
- Offline font stubbing strategy
- Exact PDF download/blob verification helper

## Deferred Ideas

None — discussion stayed within phase scope.
