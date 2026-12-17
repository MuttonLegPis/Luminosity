---
phase: "02"
slug: "sync-reliability-performance-hardening"
status: secured
asvs_level: 1
block_on: high
threats_open: 0
reviewed_at: "2026-12-17T05:10:38Z"
---

# Phase 2: Security Audit Report

**Phase:** 02 — Sync Reliability, Performance & Hardening
**Verdict:** `SECURED`
**ASVS Level:** 1
**Block On:** `high`
**Threats Open:** `0` (`6/6` mitigate threats CLOSED; `1` low-severity `accept` risk `T-02-SC` logged below)

## Threat Verification

| Threat ID | Category | Severity | Disposition | Status | Evidence |
|-----------|----------|----------|-------------|--------|----------|
| T-02-01 | Tampering | high | mitigate | CLOSED | Zero inline `onclick=` HTML attributes across `tracker.html`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`; `escapeHTML()` applied to all `data-project-id`/`data-payment-id`/`data-picker-id`, date, and expense sinks; delegated `closest('[data-action]')` click handlers (`tracker-app.js`) |
| T-02-02 | Tampering | high | mitigate | CLOSED | `CSV_FORMULA_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/` and `csvSafeCell()` (`assets/js/tracker-io.js`) applied to every CSV header and cell in `exportProjectsCsv()`, preserving finite numbers and revoking Blob URL |
| T-02-03 | Denial of Service | medium | mitigate | CLOSED | `toggleStatusNavbar()` uses `document.getElementById('statusNav_' + id)` (`assets/js/tracker-render.js`) and `togglePayProjectDetails()` uses dataset matching (`assets/js/tracker-modals.js`) instead of CSS selector interpolation |
| T-02-04 | Tampering | high | mitigate | CLOSED | `#leftTrackerStrip` bound via `addEventListener` (`assets/js/invoices.js`, zero `onclick=` in `invoices.html`); `isSafeLogoDataUrl()` allowlists base64 `png`/`jpeg`/`jpg`/`webp`, `renderLogoImage()` assigns `img.src` via DOM API, and `CR-01` `escapeHtml()` wraps currency/qty/price HTML sinks |
| T-02-05 | Tampering | high | mitigate | CLOSED | `CSV_FORMULA_RE` and `csvSafeCell()` (`assets/js/invoices.js`) applied to every CSV header and cell in `exportInvoicesCsv()`, leaving finite numbers unprefixed and revoking Blob URL |
| T-02-06 | Repudiation / Integrity | medium | mitigate | CLOSED | `exportInvoiceAsPDF()` enforces `targetInvoice === invoice` for `suppressDraftAutosave` isolation and `isExportingPdf` concurrency lock; `StudioDB` flushes delete tombstones before cloud pull and calls `auth.uid()`-guarded transactional RPCs in `supabase-schema.sql` |
| T-02-SC | Tampering | low | accept | CLOSED (Accepted) | Zero `package.json` or new packages added in Phase 2; existing CDN scripts remain pinned with SHA-384 SRI and `crossorigin="anonymous"` |

## Accepted Risks Log

| Threat ID | Risk | Severity | Justification |
|-----------|------|----------|---------------|
| T-02-SC | Build-time package manager supply chain (`npm`/`pip`/`cargo`) | low | Zero-build static repository (`package.json` absent); Phase 2 introduces zero new third-party dependencies. Existing CDN scripts (`@supabase/supabase-js@2.120.1` in `tracker.html` & `invoices.html`, `html2pdf.js@0.10.1` fallback in `invoices.html`) remain pinned with SHA-384 SRI and `crossorigin="anonymous"`, and primary `html2pdf.bundle.min.js` is vendored locally. |

## Unregistered Flags

None.
