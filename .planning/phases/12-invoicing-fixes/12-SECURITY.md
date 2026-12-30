---
phase: "12"
slug: "invoicing-fixes"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-30"
---

# Phase 12 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register authored at plan time (12-01/02/03-PLAN.md). Verified at ASVS L1 (grep-depth); no auditor agent was spawned. The SUMMARY files carry no Threat Flags.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| browser to Supabase | project rows, including the new date, cross into a multi-tenant database | project records per user |
| backup file to app | imported project objects may carry any pendingDate value | untrusted file content |
| stored history and backup files to app | history entries, ids and seq values are read back and drive numbering | invoice history |
| browser storage to Invoice Studio | the staged payload is read and applied to the invoice form | client contact details, fees |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|----------|-------------|-----------------------|--------|
| T-12-01 | Denial of service | project upserts against a table without pending_date | high | mitigate | `upsertProjectRows` retries without the column (`scripts/core/db/projects.js`); `tests/core/db.test.cjs` covers saveProject, saveProjects and the replaceAllProjects table fallback | closed |
| T-12-02 | Elevation of privilege | replace_all_projects function change | high | mitigate | `database/schema.sql`: `auth.uid()` check and scoping kept, `public.projects.user_id = v_uid` conflict filter, no `security definer`, grants unchanged | closed |
| T-12-03 | Tampering | pendingDate from an imported backup | low | accept | AR-12-01 | closed |
| T-12-04 | Tampering | saved invoice replaced by a colliding id | high | mitigate | `saveChain` serializes saves; an id already in history is regenerated (`scripts/invoices/data.js`); generator skips existing ids (`scripts/invoices/state.js`); invoice tests pass | closed |
| T-12-05 | Tampering | crafted seq or id in an imported history entry | low | mitigate | `Number.isSafeInteger` filter; old-ID read bounded to `\d{2,3}` (`scripts/invoices/state.js`) | closed |
| T-12-06 | Spoofing | guessable invoice id from Math.random | low | accept | AR-12-02 | closed |
| T-12-07 | Tampering | crafted or damaged staged payload | medium | mitigate | object + string-title shape check (`scripts/invoices/app.js`); rendering through `escapeHtml`, `textContent` and input values (`scripts/invoices/form.js`) | closed |
| T-12-08 | Information disclosure | handoff error messages | low | mitigate | fixed message text, no payload contents (`scripts/invoices/app.js`) | closed |
| T-12-09 | Denial of service | corrupt payload repeating on every load | medium | mitigate | `clearIncomingProjectStaging` clears both stores (`scripts/invoices/app.js`) | closed |
| T-12-10 | Tampering | logo fallback markup | low | mitigate | `renderLogoImage` uses `createElement`/`textContent`; `isSafeLogoDataUrl` unchanged (`scripts/invoices/state.js`) | closed |
| T-12-SC | Tampering | npm/pip/cargo installs | low | accept | AR-12-03 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

Script paths are under `luminosity/`.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-12-01 | T-12-03 | same handling as startDate: used only as date text, no HTML sink added | 12-01-PLAN.md threat model | 2026-12-30 |
| AR-12-02 | T-12-06 | ids are document numbers, not access tokens | 12-02-PLAN.md threat model | 2026-12-30 |
| AR-12-03 | T-12-SC | the phase installs no package (no package.json change in the phase diff) | 12-01/02/03-PLAN.md threat models | 2026-12-30 |

---

## Related Non-Security Findings

Open in `12-REVIEW-DISPOSITION.md`, outside this register and not counted above:

- **WR-02:** on a database where `schema.sql` was not re-run, the old `replace_all_projects` RPC silently drops `pending_date` on import/restore.
- **WR-01:** switching invoices while a print/PDF save is pending can export the wrong invoice.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 11 | 11 | 0 | /gsd-secure-phase (orchestrator, L1) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30
