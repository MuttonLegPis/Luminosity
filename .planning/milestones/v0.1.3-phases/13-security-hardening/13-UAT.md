---
status: complete
phase: 13-security-hardening
source: 13-01-SUMMARY.md, 13-02-SUMMARY.md, 13-03-SUMMARY.md, 13-SECURITY.md
started: 2026-12-30T16:00:00Z
updated: 2026-12-30T16:00:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Admin HttpOnly cookie session & no browser-stored secret (SECR-02)
expected: Unlock once, reload stays signed in, no secret in sessionStorage/localStorage, Lock Console clears session and reload stays locked.
result: pass

### 2. Brute-force lockout throttling (SECR-03)
expected: After 5 consecutive failed logins (on `/luminosity/login` with a test Studio User ID) or 5 failed admin secret attempts (on `/admin`), the next attempt returns HTTP 429 with a 15-minute lockout message and `Retry-After` header.
result: pass

### 3. Strict CSP & zero inline scripts (SECR-04)
expected: Open Portal (`/luminosity`), Tracker (`/luminosity/tracker`), Invoice Studio (`/luminosity/invoices`), and Admin (`/admin`) with DevTools Console open. Every page works normally with zero CSP violation errors in the console.
result: pass

### 4. Self-hosted scripts & PDF export (SECR-05)
expected: In DevTools Network tab on Tracker and Invoice Studio, `supabase.min.js` and `html2pdf.bundle.min.js` load from your own domain (no `cdn.jsdelivr.net` or `cdnjs.cloudflare.com` requests). Exporting an A4 PDF invoice works cleanly.
result: pass

## Summary

total: 4
passed: 4
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none yet]
