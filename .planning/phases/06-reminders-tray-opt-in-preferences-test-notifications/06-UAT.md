---
status: testing
phase: 06-reminders-tray-opt-in-preferences-test-notifications
source: [06-VERIFICATION.md]
started: 2026-12-24T03:58:00Z
updated: 2026-12-24T03:58:00Z
---

## Current Test

number: 1
name: Real Two-Device Push Delivery via Send Test Notification
expected: |
  Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in #remindersTray on both, then click "Send Test Notification" on one device. Button disables with spinner while in flight, resolves with "Sent to 2 devices", and a real OS notification (Test Notification — "Luminosity notifications are working") arrives on both devices even if both per-type toggles are OFF.
awaiting: user response

## Tests

### 1. Real Two-Device Push Delivery via Send Test Notification
expected: Log into the same studio account on two devices (e.g., desktop Chrome + mobile PWA), enable "Device notifications" in #remindersTray on both, then click "Send Test Notification" on one device. Button disables with spinner while in flight, resolves with "Sent to 2 devices", and a real OS notification (Test Notification — "Luminosity notifications are working") arrives on both devices even if both per-type toggles are OFF.
result: [pending]

### 2. Real iOS Safari Non-Standalone vs Home Screen PWA Flow
expected: Open /tracker in regular iOS Safari (16.4+, not installed) and open the Reminders tray; then add Luminosity to the Home Screen, reopen from the Home Screen icon, and enable "Device notifications". Regular Safari shows the bell dot and Home Screen install guidance ("Share > Add to Home Screen") with toggle disabled; after installing and reopening, the toggle is enabled and grants push notifications on tap.
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
