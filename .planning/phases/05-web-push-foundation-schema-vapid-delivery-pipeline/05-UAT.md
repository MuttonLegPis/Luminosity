---
status: testing
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
source: [05-VERIFICATION.md]
started: 2026-12-23T17:33:00Z
updated: 2026-12-23T17:33:00Z
---

## Current Test

number: 1
name: External Supabase Schema & Vercel VAPID Provisioning
expected: |
  public.push_subscriptions exists with strict auth.uid() = user_id RLS, updated host-boundary-anchored CHECK constraints, and revoked direct authenticated writes; /api/config exposes public VAPID metadata cleanly; /sw.js serves with Cache-Control: no-cache, no-store, must-revalidate.
awaiting: user response

## Tests

### 1. External Supabase Schema & Vercel VAPID Provisioning
test: Apply updated supabase-schema.sql in the Supabase SQL Editor, generate VAPID keys via `npx web-push generate-vapid-keys`, configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT in Vercel Project Settings, and deploy. Verify GET /api/config returns 200 with pushConfigured: true and vapidPublicKey (zero private key/subject fields), verify pg_constraint shows all three chk_push_subscriptions_% constraints, and confirm an authenticated user cannot read/delete another user's rows or directly INSERT/UPDATE public.push_subscriptions.
expected: public.push_subscriptions exists with strict auth.uid() = user_id RLS, updated host-boundary-anchored CHECK constraints, and revoked direct authenticated writes; /api/config exposes public VAPID metadata cleanly; /sw.js serves with Cache-Control: no-cache, no-store, must-revalidate.
result: [pending]

### 2. Real-Browser Service Worker, Closed-App Push Delivery & Multi-Device Fan-Out
test: On HTTPS deployment, sign in across two browsers/devices (e.g., Desktop Chrome + Mobile Android/iOS Home Screen PWA), enable push subscription, close all Luminosity tabs completely, and dispatch a push via sendPushToUser (or Phase 6 Send Test Notification). Click Log Out on Device 1 and confirm Device 1 stops receiving pushes while Device 2 continues receiving them.
expected: OS notification displays with dark-theme 'L' monogram icon/badge and privacy-safe copy while all tabs are closed; tapping focuses or opens /tracker; logging out of Device 1 removes only Device 1's subscription.
result: [pending]

### 3. iOS Safari Home Screen Standalone Install & Monogram Icon Visual Check
test: Open deployed Luminosity on iOS Safari, tap Share -> Add to Home Screen, verify the opaque apple-touch-icon-180.png dark obsidian/gold 'L' monogram renders cleanly without black transparency artifacts, launch in standalone mode (start_url: /tracker), and verify LuminosityPush.isIosNeedsInstall() transitions from true (in Safari tab) to false (in Home Screen PWA).
expected: Standalone launch opens /tracker with #12100e chrome and enables Web Push capability on iOS 16.4+.
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
