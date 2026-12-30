---
phase: "11"
slug: "backup-purge-test-safety-net-module-splits"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-30"
---

# Phase 11 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| local repository -> GitHub | Rewritten history leaves the machine by force-push | git history (client business data in old commits) |
| repository history -> anyone with read access | Client business data in old commits | client business data |
| developer machine -> git and deploy | Secret and client files must not cross | secrets, client data |
| page -> service worker | Worker must never intercept requests | page traffic |
| stored and typed data -> invoice and tracker DOM | Text is interpolated into HTML | client data, invoice text |
| browser -> /api/admin/users | Admin secret is the only gate | admin secret |
| browser -> /api/auth/* | Untrusted credentials and tokens | credentials, tokens |
| browser cache -> Supabase | Per-user sync and deletes | per-user project data |
| shared device -> push subscription | One user's alerts must not reach another | push subscriptions, alerts |
| admin page scripts -> admin secret | Any same-origin script shares the page | admin secret |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-11-01 | Information Disclosure | branch and tag history | high | mitigate | Rewrite all refs; proved by path and by blob sha on a fresh clone (11-01) | closed |
| T-11-02 | Denial of Service | local backup files and uncommitted work | high | mitigate | Hash-verified copy and restorable bundle first; scratch-repo rewrite via CAS update-ref, no checkout (11-01) | closed |
| T-11-03 | Tampering | refs on origin | high | mitigate | Explicit refspecs, --force-with-lease with expected shas, --atomic, ls-remote preflight (11-01) | closed |
| T-11-04 | Repudiation | irreversible push without consent | high | mitigate | blocking-human gate showing the exact commands; user authorized with verbatim "push" (11-01) | closed |
| T-11-05 | Information Disclosure | local-only branches | high | mitigate | Six named refspecs; fresh clone asserts the exact branch set (11-01) | closed |
| T-11-06 | Information Disclosure | pull refs, forks, clones, old deployments, safety folder | high | transfer | GitHub Support request written outside the repo; UAT Test 6 confirmed residual-exposure closure before publishing (11-01) | closed |
| T-11-07 | Information Disclosure | logs, commits, SUMMARY | medium | mitigate | Names, sizes and hashes only; old shas kept out of committed files (11-01) | closed |
| T-11-SC | Tampering | package installs | high | mitigate | No package installs in this phase; package.json diff is test scripts only, no dependency change (all plans) | closed |
| T-11-08 | Information Disclosure | ignore files and tracked file list | high | mitigate | tests/site/hygiene.test.cjs pins tracked files, git ignore source and .vercelignore (11-02) | closed |
| T-11-09 | Tampering | luminosity/sw.js | medium | mitigate | tests/push/sw.test.cjs pins the exact five-listener set; bans caches/onfetch at word boundaries (11-02) | closed |
| T-11-10 | Information Disclosure | test fixtures | high | mitigate | Invented values only; UAT Test 8 scan confirmed synthetic fixtures across the test tree (11-02) | closed |
| T-11-11 | Tampering | HTML escaping and CSV formula guard | medium | mitigate | tests/invoices pins escaping and the CSV formula prefix so a split cannot drop them (11-03) | closed |
| T-11-12 | Information Disclosure | test fixtures | high | mitigate | Invented values only; UAT Test 8 scan confirmed synthetic fixtures (11-03) | closed |
| T-11-13 | Elevation of Privilege | admin secret check | high | mitigate | tests/admin pins the 401 before any upstream call for every method (11-04) | closed |
| T-11-14 | Information Disclosure | test env values | medium | mitigate | Fake values only; real env restored and never printed (11-04) | closed |
| T-11-15 | Tampering | sync and tombstone state split across files | high | mitigate | Shared namespace properties; unchanged characterization tests; bare-name check (11-05) | closed |
| T-11-16 | Information Disclosure | shared-device isolation and logout cleanup | high | mitigate | Moved verbatim; existing push client tests unchanged (11-05) | closed |
| T-11-17 | Elevation of Privilege | helper namespaces on window | low | accept | Same-origin scripts already hold the same session and client (11-05) | closed |
| T-11-18 | Information Disclosure | admin secret after split | high | mitigate | Closure-private let in luminosity/scripts/admin/state.js with a setter only; no getter on the namespace (11-06) | closed |
| T-11-19 | Information Disclosure | secret in sessionStorage | medium | accept | Unchanged behaviour; replaced by a cookie session in Phase 13 (SECR-02) (11-06) | closed |
| T-11-20 | Tampering | escaping helpers moved between files | medium | mitigate | Moved verbatim; escaping tests from 11-03 and 11-04 unchanged (11-06) | closed |
| T-11-21 | Denial of Service | missing or misordered script tag | medium | mitigate | tests/site script-order and file-existence tests; UAT Test 5 verified the styled page (11-06) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-11-01 | T-11-17 | Same-origin scripts already hold the same session and client data; helper namespaces on window add no new exposure | User (phase plan disposition) | 2026-12-30 |
| R-11-02 | T-11-19 | sessionStorage secret is unchanged pre-split behaviour; the cookie-session replacement lands in Phase 13 (SECR-02) | User (phase plan disposition) | 2026-12-30 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-30 | 22 | 22 | 0 | gsd-secure-phase (orchestrator, L1 short-circuit: threats_open 0, register authored at plan time, ASVS L1) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-30