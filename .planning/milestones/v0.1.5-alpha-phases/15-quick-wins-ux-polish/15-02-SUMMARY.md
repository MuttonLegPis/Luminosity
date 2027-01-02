---
phase: 15-quick-wins-ux-polish
plan: 02
subsystem: admin-console
tags: [admin, password-reset, validation, ux, tests, admn-01, admn-02]
requires: []
provides:
  - Confirm New Password field (#resetConfirmPassword) and visibility toggle (#toggleResetConfirmPassBtn) in admin reset modal
  - Client-side mismatch validation with inline error, aria-invalid marking, dual clear-on-input, and modal state reset
  - WCAG AA dark-surface error contrast (#f87171) and vertical spacing on #resetPasswordForm
  - Expanded API and client unit test coverage for ADMN-01 and ADMN-02
affects:
  - admin.html
  - luminosity/styles/admin.css
  - luminosity/scripts/admin/state.js
  - luminosity/scripts/admin/users.js
  - luminosity/scripts/admin/app.js
  - tests/admin/users-api.test.cjs
  - tests/admin/console.test.cjs
key-files:
  created: []
  modified:
    - admin.html
    - luminosity/styles/admin.css
    - luminosity/scripts/admin/state.js
    - luminosity/scripts/admin/users.js
    - luminosity/scripts/admin/app.js
    - tests/admin/users-api.test.cjs
    - tests/admin/console.test.cjs
decisions:
  - Left api/admin/users.js untouched per D-07; existing PATCH handler already gates on cookie auth, UUID, string length >= 8, and 404 lookup.
  - Updated password-only 404 API test assertion to verify two lookup GET calls and zero write calls (matching Promise.all/sequential lookup behavior in api/admin/users.js).
status: complete
completed: 2027-01-02
coverage:
  - deliverable: "Confirm New Password field (#resetConfirmPassword) and visibility toggle (#toggleResetConfirmPassBtn) in admin reset modal"
    covered: true
    verification: "pass"
  - deliverable: "Mismatch validation, dual clear-on-input, error retention, and modal close reset in admin console scripts"
    covered: true
    verification: "pass"
  - deliverable: "WCAG AA error contrast and form spacing in luminosity/styles/admin.css with zero inline styles/scripts in admin.html"
    covered: true
    verification: "pass"
  - deliverable: "Expanded unit tests in tests/admin/users-api.test.cjs and tests/admin/console.test.cjs"
    covered: true
    verification: "pass"
---

# Phase 15 Plan 02: Admin Password Reset Modal Polish Summary

Added a Confirm New Password input with its own visibility toggle, mismatch validation, dual clear-on-input, WCAG AA dark-surface error contrast, and expanded API/client unit tests while keeping `api/admin/users.js` untouched and `admin.html` strictly free of inline styles, scripts, and event handlers.

## Changes Made

1. **[admin.html](file:///D:/Codespace/Luminosity/admin.html)**
   - Added `.input-wrapper` with `label[for="resetConfirmPassword"]`, `#resetConfirmPassword` (`type="password"`, `minlength="8"`, `autocomplete="new-password"`), and `#toggleResetConfirmPassBtn` (matching `#toggleResetPassBtn` SVG) inside `#resetPasswordForm`.
   - Moved `#resetPasswordError` below both `.input-wrapper` blocks so it reports both length and mismatch errors cleanly.
   - Zero inline `<script>`, zero `on*=` handlers, zero `style="..."` attributes, zero `<style>` tags.

2. **[luminosity/styles/admin.css](file:///D:/Codespace/Luminosity/luminosity/styles/admin.css)**
   - Added `#resetPasswordForm { display: flex; flex-direction: column; gap: 16px; }`.
   - Added `#resetPasswordError { color: #f87171; }` for WCAG AA contrast against dark modal surface `#1c1a17`.

3. **[luminosity/scripts/admin/state.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/state.js)**
   - Registered `resetConfirmPassword` and `toggleResetConfirmPassBtn` in `N.dom`.

4. **[luminosity/scripts/admin/users.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/users.js)**
   - Updated `closeAllModals()` to clear `N.dom.resetConfirmPassword.value`, reset its `type` to `'password'`, reset `N.dom.toggleResetConfirmPassBtn` (`aria-label`, `aria-pressed`, `title`, `innerHTML` back to `N.EYE_OPEN_SVG`), and pass `[N.dom.resetNewPassword, N.dom.resetConfirmPassword]` to `N.clearAlert(N.dom.resetPasswordError, ...)`.

5. **[luminosity/scripts/admin/app.js](file:///D:/Codespace/Luminosity/luminosity/scripts/admin/app.js)**
   - Wired `N.wirePasswordToggle(N.dom.toggleResetConfirmPassBtn, N.dom.resetConfirmPassword, 'Show confirm password', 'Hide confirm password')`.
   - Added `clearResetPasswordError()` helper and attached it to `input` on both `resetNewPassword` and `resetConfirmPassword`.
   - Added confirm-password mismatch check in `resetPasswordForm` `submit` handler after length check; on mismatch shows `'Passwords do not match. Re-enter both fields so they match and try again.'` on `resetConfirmPassword`, preserves both inputs, and returns without calling `PATCH`.
   - Replaced single-input `N.clearAlert` before `PATCH` with `clearResetPasswordError()`.

6. **[tests/admin/users-api.test.cjs](file:///D:/Codespace/Luminosity/tests/admin/users-api.test.cjs)**
   - Added test: `PATCH rejects non-string password values with 400 and zero upstream calls` (`12345678`, `null`, `{}`).
   - Added test: `PATCH returns 404 for a password-only reset when the auth user is missing`.

7. **[tests/admin/console.test.cjs](file:///D:/Codespace/Luminosity/tests/admin/console.test.cjs)**
   - Updated the two existing reset password submit tests to populate `resetConfirmPassword.value = 'newpassword1'`.
   - Added 5 new tests:
     - `reset password rejects mismatched passwords without sending PATCH and preserves both inputs`
     - `typing in either reset password field clears the error and aria-invalid on both fields`
     - `reset password rejects short password without sending PATCH and preserves input`
     - `reset password recoverable API error keeps modal open, preserves inputs, and restores button`
     - `closing reset password modal clears both fields and resets both visibility toggles`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed assertion count in password-only 404 API test**
- **Found during:** Task 3 verification
- **Issue:** Asserting `spy.calls.length === 1` failed because `api/admin/users.js` performs both the auth user lookup and the studio profile lookup `GET` calls before returning `404` (observed `2`).
- **Fix:** Updated the test to assert `spy.calls.every(c => c.method === 'GET')` and `spy.calls.length === 2` while keeping `api/admin/users.js` untouched.
- **Files modified:** `tests/admin/users-api.test.cjs`

## Verification

Command:
```powershell
node --test tests/admin/users-api.test.cjs tests/admin/console.test.cjs tests/site/script-order.test.cjs tests/site/hygiene.test.cjs
```

Result:
- `tests`: 66
- `pass`: 66
- `fail`: 0
- `duration_ms`: 519.1638

Git staging/commits intentionally skipped per orchestrator instruction (parallel Wave 1 executor running in the same working tree).

## Self-Check: PASSED
