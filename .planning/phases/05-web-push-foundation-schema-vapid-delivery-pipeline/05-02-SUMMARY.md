---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 02
subsystem: pwa-service-worker
tags: [pwa, manifest, icons, service-worker, web-push, ios-standalone, node-test]

requires: []
provides:
  - "Standalone Web App Manifest (manifest.webmanifest) with start_url '/tracker', scope '/', display 'standalone', and dark obsidian theme colors"
  - "Dedicated dark-theme 'L' monogram PNG icon set (192x192, 512x512, opaque 180x180 apple-touch-icon) and 72x72 monochrome notification badge"
  - "Root push-only Service Worker (sw.js) handling install, activate, push, notificationclick, and pushsubscriptionchange with zero fetch interception and zero IndexedDB/Cache usage"
  - "Automated Node VM ServiceWorkerGlobalScope test suite (tests/push-sw.test.cjs)"
affects:
  - 05-03-client-push-integration
  - 06-push-preferences-tray-ui
  - 07-scheduled-dispatch-deep-link

actuals:
  tokens: 6375
  tasks: 2
  commits: 2
plan_head_before: 7d350814dfb3808929a6cf85618a9cf5dcf80044
plan_head_after: 0d055803ebcece7cdaff807555349b224e68cfd5

tech-stack:
  added: []
  patterns:
    - "Push-only root Service Worker wrapped in 'use strict' IIFE with immediate skipWaiting/clients.claim and zero fetch listeners"
    - "Relative-path URL and local icon path sanitization inside sw.js preventing open-redirect or external asset loading"
    - "Node vm ServiceWorkerGlobalScope harness verifying event.waitUntil wrapping and forbidding IndexedDB/Cache API access"

key-files:
  created:
    - manifest.webmanifest
    - assets/images/icons/icon-192.png
    - assets/images/icons/icon-512.png
    - assets/images/icons/apple-touch-icon-180.png
    - assets/images/icons/badge-72.png
    - sw.js
    - tests/push-sw.test.cjs
  modified: []

key-decisions:
  - "Generate dedicated obsidian/gold 'L' monogram PNG icons with >=25% safe-zone padding and 100% opaque alpha for apple-touch-icon/PWA icons plus a transparent white 72x72 notification badge using zero-dependency Node stdlib zlib PNG encoding, keeping assets/images/logo-dark.png untouched"
  - "Sanitize notification data.url to single-leading-slash relative paths (/^\\/(?!\\/|\\\\)/) and restrict notification icons to /assets/images/icons/* inside sw.js to block open redirects and external resource injection"
  - "Handle pushsubscriptionchange by locally re-subscribing with oldSubscription.options.applicationServerKey and broadcasting luminosity:push-subscription-changed to open windows without storing credentials in IndexedDB"

patterns-established:
  - "Service Worker -> Window message protocol: luminosity:push-subscription-changed and luminosity:notification-click"
  - "Root /sw.js remains strictly push-focused with zero fetch caching so Luminosity keeps direct network/localStorage semantics"

requirements-completed:
  - PUSH-01
  - PUSH-04

coverage:
  - id: pwa-manifest
    description: "Standalone Web App Manifest configured for /tracker start_url, / scope, dark obsidian theme, and dark-theme 'L' monogram icons"
    requirement: PUSH-04
    verification:
      - kind: automated-test
        ref: "node --test tests/push-sw.test.cjs"
        status: passed
    human_judgment: false
  - id: pwa-monogram-icons
    description: "Dedicated dark-theme 'L' monogram PNG icons (192x192, 512x512, opaque 180x180 apple-touch-icon) and 72x72 monochrome badge"
    requirement: PUSH-04
    verification:
      - kind: automated-test
        ref: "node --test tests/push-sw.test.cjs"
        status: passed
    human_judgment: false
  - id: root-push-service-worker
    description: "Root push-only sw.js handling install, activate, push, notificationclick, and pushsubscriptionchange with zero fetch listeners and strict URL sanitization"
    requirement: PUSH-01
    verification:
      - kind: automated-test
        ref: "node --test tests/push-sw.test.cjs"
        status: passed
    human_judgment: true
    rationale: "Live closed-app OS notification delivery and iOS Home Screen standalone push registration require deployed HTTPS + configured VAPID environment variables on real devices (exercised in Phase 6)."

duration: 3min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 02: PWA Manifest, Monogram Icons & Push-Only Service Worker Summary

**Standalone dark-theme PWA manifest, dedicated "L" monogram PNG icon/badge set, and root push-only `sw.js` with strict URL sanitization and automated Node VM test coverage.**

## Performance

- **Duration:** 3 min (189s)
- **Started:** 2026-12-23T10:21:23Z
- **Completed:** 2026-12-23T10:24:32Z
- **Tasks:** 2
- **Files created:** 7
- **Files modified:** 0

## Accomplishments

- Generated Luminosity's dedicated minimal dark-theme obsidian & warm gold "L" monogram PNG assets (`icon-192.png`, `icon-512.png`, opaque `apple-touch-icon-180.png`) and 72x72 monochrome white-on-transparent status-bar `badge-72.png` with 4x4 supersampled antialiasing, leaving `assets/images/logo-dark.png` untouched.
- Authored root `manifest.webmanifest` configured for standalone PWA launch (`start_url: "/tracker"`, `scope: "/"`, `display: "standalone"`, `background_color: "#12100e"`, `theme_color: "#12100e"`) enabling iOS Home Screen Web Push and Android installability.
- Implemented root push-only `sw.js` handling `install` (`skipWaiting`), `activate` (`clients.claim` inside `waitUntil`), `push` (`registration.showNotification` strictly inside `event.waitUntil` with safe fallback copy and relative URL/icon sanitization), `notificationclick` (closes notification, focuses/messages/navigates existing same-origin Tracker tab or opens `/tracker`), and `pushsubscriptionchange` (re-subscribes locally using `applicationServerKey` and broadcasts `luminosity:push-subscription-changed` to open windows with zero IndexedDB credential storage and zero `fetch` interception).
- Built a 9-test automated Node `vm` `ServiceWorkerGlobalScope` test suite (`tests/push-sw.test.cjs`) verifying all SW handlers, threat mitigations (T-05-07, T-05-08, T-05-09), manifest metadata, and PNG IHDR/zlib/alpha invariants.

## Task Commits

Each task was committed atomically:

1. **Task 1: Generate dark-theme "L" monogram icon set and Web App Manifest** - `3e9b869` (`feat`)
2. **Task 2: Create root push-only Service Worker (sw.js) and automated SW test suite** - `0d05580` (`feat`)

## Files Created/Modified

- `manifest.webmanifest` — Standalone PWA Web App Manifest with `/tracker` start URL, `/` scope, dark obsidian theme colors, and `any`/`maskable` icon entries.
- `assets/images/icons/icon-192.png` — 192x192 opaque obsidian & gold "L" monogram PWA and notification icon.
- `assets/images/icons/icon-512.png` — 512x512 opaque obsidian & gold "L" monogram icon with >=25% safe-zone padding for maskable/splash usage.
- `assets/images/icons/apple-touch-icon-180.png` — 180x180 fully opaque (`alpha = 255`) iOS Home Screen icon.
- `assets/images/icons/badge-72.png` — 72x72 monochrome white-on-transparent "L" notification status-bar badge.
- `sw.js` — Root-scoped push-only Service Worker implementing `install`, `activate`, `push`, `notificationclick`, and `pushsubscriptionchange`.
- `tests/push-sw.test.cjs` — Automated Node `vm` ServiceWorkerGlobalScope test suite (9/9 passing).

## Decisions Made

- Used zero-dependency Node built-in `zlib.deflateSync` + CRC32 with 4x4 supersampled SDF rendering to generate crisp antialiased obsidian/gold "L" monogram PNGs without introducing any image build dependency or leftover generator script.
- Added backslash blocking (`/^\/(?!\/|\\)/`) alongside double-slash blocking in `sanitizeRelativeUrl()` and restricted `icon` overrides to `/assets/images/icons/*` to harden `sw.js` against open-redirect and external-asset tampering (T-05-07).
- Normalized objects returned across the Node `vm` boundary via `JSON.parse(JSON.stringify(...))` in `tests/push-sw.test.cjs` so `node:assert/strict` validates both value equality and structured-clone/JSON serializability of `postMessage` and notification `data` payloads.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- Initial test run of `tests/push-sw.test.cjs` hit Node `vm` cross-realm prototype mismatches under `assert/strict` `deepStrictEqual` on objects created inside the VM sandbox (`data` and `postMessage` payloads); resolved immediately by adding a `clonePlain` JSON round-trip helper in the test file and re-verifying all 9 tests pass.

## User Setup Required

None for this plan (live closed-app and iOS Home Screen delivery will be verified end-to-end once VAPID environment variables are configured and Phase 6 Send Test Notification UI is wired).

## Next Phase Readiness

- Plan `05-03` can now wire `manifest.webmanifest` and Apple Home Screen icon/meta tags into `index.html`, `tracker.html`, and `invoices.html`, register `/sw.js` on authenticated pages, and listen for `luminosity:push-subscription-changed` messages in `assets/js/push.js`.
- Phase 7 can listen for `luminosity:notification-click` messages in Tracker to highlight/open the targeted project when an existing tab is focused.

## Self-Check: PASSED

- All 7 created files verified present on disk (`manifest.webmanifest`, `assets/images/icons/{icon-192,icon-512,apple-touch-icon-180,badge-72}.png`, `sw.js`, `tests/push-sw.test.cjs`).
- Both task commits (`3e9b869`, `0d05580`) verified as ancestors of `HEAD` on branch `v0.1.0-alpha`.
- `node --check sw.js` and `node --test tests/push-sw.test.cjs` passed (9/9 passing, 0 failed, 0 skipped).
- `assets/images/logo-dark.png` verified untouched.
