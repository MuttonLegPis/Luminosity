# Phase 6: Reminders Tray Opt-In, Preferences & Test Notifications - Discussion Log

> Audit trail only. Not consumed by downstream agents.

**Date:** 2026-12-24
**Phase:** 06-reminders-tray-opt-in-preferences-test-notifications
**Areas discussed:** Tray layout (user selected area 1 only)

| Question | Options | Selected |
|----------|---------|----------|
| Where do controls sit in tray? | Top section / bottom collapsible / settings popover / you decide | Top section above reminder list |
| Arrangement of master, per-type toggles, test | Nested-when-ON / always visible disabled / per-type always usable | Nested-when-ON, test at bottom |
| Nudge for non-enabled users | Bell dot + tray hint / none / dismissible banner | Bell dot + one-line tray hint |
| Enabling feedback | Optimistic toggle + spinner / stays off with text / you decide | Optimistic toggle + spinner, revert with inline error |

**Not discussed (planner discretion):** State guidance, Preferences storage & timezone, Test notification behavior.

## Deferred Ideas
- Real two-device closed-app push verification (05-UAT Test 2)
