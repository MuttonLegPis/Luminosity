---
phase: 05-web-push-foundation-schema-vapid-delivery-pipeline
plan: 01
subsystem: api
tags: [web-push, vapid, supabase, rls, vercel, serverless, node-test]

# Dependency graph
requires:
  - phase: 01-auth-multi-user-isolation
    provides: Supabase Auth Bearer JWT session flow, studio_profiles.is_active enforcement, and multi-tenant RLS conventions
provides:
  - Root package.json and package-lock.json declaring CommonJS-compatible web-push@^3.6.7 for Vercel serverless functions
  - Idempotent public.push_subscriptions DDL, composite PK (user_id, endpoint), indexes, grants, and strict auth.uid() = user_id RLS in supabase-schema.sql
  - Shared serverless auth & PostgREST helper module (api/_lib/auth.js)
  - VAPID config loader, privacy-safe < 4 KB notification payload builder, TTL 86400s multi-device fan-out sender, and 404/410 stale endpoint pruner (api/_lib/push.js)
  - Authenticated GET/POST/DELETE /api/push/subscriptions endpoint with cross-user stale endpoint cleanup
  - Extended GET /api/config returning vapidPublicKey and pushConfigured with graceful 200 degradation
  - Updated vercel.json enabling serverless npm install and /sw.js + /manifest.webmanifest headers
  - 16-test automated backend push pipeline verification suite (tests/push-pipeline.test.cjs)
affects:
  - 05-02-PLAN.md (PWA manifest, dark-theme icons, and root sw.js)
  - 05-03-PLAN.md (Client push subscription lifecycle, logout cleanup, and boot/tray reconciliation)
  - Phase 06 (Reminders tray opt-in controls and Send Test Notification endpoint)
  - Phase 07 (Daily scheduled Vercel cron dispatcher)

# Actuals (#2632, #3968)
actuals:
  tokens: 16044
  tasks: 3
  commits: 2
plan_head_before: 255b0e2ef645912ff590ebe43c352417c02bee1c
plan_head_after: 38f5f0a2924ac9b586415a4cfde2b8da5031afb0

# Tech tracking
tech-stack:
  added: [web-push@^3.6.7]
  patterns:
    - Shared CommonJS serverless helpers under api/_lib/ (not exposed as public HTTP routes)
    - Per-call VAPID details passed to web-push.sendNotification with TTL 86400s and Promise.allSettled per-device isolation
    - Cross-user stale endpoint DELETE before composite-key (user_id, endpoint) PostgREST upsert
    - Privacy-safe payload whitelist enforcing < 4096 UTF-8 bytes and relative URL sanitization
    - Graceful missing-VAPID degradation (200 pushConfigured: false on /api/config, 503 on /api/push/*)

key-files:
  created:
    - package.json
    - package-lock.json
    - api/_lib/auth.js
    - api/_lib/push.js
    - api/push/subscriptions.js
    - tests/push-pipeline.test.cjs
    - .planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md
  modified:
    - supabase-schema.sql
    - api/config.js
    - vercel.json
    - .gitignore
    - .vercelignore

key-decisions:
  - "Pinned web-push to ^3.6.7 (3.x CommonJS line) without package.json type:module so existing api/*.js Vercel functions remain CommonJS-compatible"
  - "Passed vapidDetails per sendNotification call rather than mutating global web-push state so concurrent serverless invocations remain isolated"
  - "Allowed optional req._fetchImpl injection alongside standard global fetch so serverless handlers are deterministically unit-testable with zero extra test dependencies"

patterns-established:
  - "api/_lib/auth.js: Centralized Bearer JWT verification against /auth/v1/user + studio_profiles.is_active check reusable across /api/push/* endpoints"
  - "api/_lib/push.js: Single source of truth for VAPID config, subscription validation, D-04 privacy-safe payloads, and Promise.allSettled multi-device fan-out + 404/410 pruning"
  - "tests/push-*.test.cjs: Built-in node:test suites excluded from Vercel deployment via .vercelignore"

requirements-completed:
  - PUSH-02
  - PUSH-03
  - PUSH-04

coverage:
  - id: D1
    description: "Human-verified web-push@^3.6.7 supply-chain legitimacy gate and CommonJS package manifest"
    requirement: "PUSH-03"
    verification:
      - kind: manual_procedural
        ref: "Task 1 checkpoint:human-verify (approved by user for web-push@^3.6.7)"
        status: pass
      - kind: unit
        ref: "node -e \"require('web-push').generateVAPIDKeys()\""
        status: pass
    human_judgment: false
  - id: D2
    description: "Idempotent public.push_subscriptions schema with composite PK (user_id, endpoint), indexes, anon revocation, and auth.uid() = user_id RLS"
    requirement: "PUSH-02"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#supabase-schema.sql defines public.push_subscriptions with minimal columns, composite PK, RLS, and no realtime publication"
        status: pass
    human_judgment: false
  - id: D3
    description: "Authenticated GET/POST/DELETE /api/push/subscriptions with 503 missing-VAPID guard, 401/403 auth+active enforcement, HTTPS/base64url validation, cross-user stale-endpoint cleanup, and composite-key upsert"
    requirement: "PUSH-02"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#/api/push/subscriptions returns 503 when VAPID env vars are unset"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#POST /api/push/subscriptions deletes stale cross-user rows BEFORE idempotent composite-key upsert"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#GET /api/push/subscriptions queries in deterministic created_at.asc,endpoint.asc order and reports registered state"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#DELETE /api/push/subscriptions supports query string and JSON body and scopes deletion to authenticated user"
        status: pass
    human_judgment: false
  - id: D4
    description: "Multi-device VAPID fan-out delivery via api/_lib/push.js with TTL 86400s, Promise.allSettled failure isolation, zero-subscription handling, and automatic 404/410 pruning"
    requirement: "PUSH-03"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#sendPushToUser handles zero subscriptions cleanly without throwing"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#sendPushToUser passes default TTL 86400 and per-call vapidDetails to webPushClient.sendNotification"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#sendPushToUser fans out across 4 devices in deterministic order, isolates failures, and prunes 404/410 only"
        status: pass
    human_judgment: false
  - id: D5
    description: "Privacy-safe < 4 KB notification payload builder stripping client PII and financial amounts and sanitizing relative URLs"
    requirement: "PUSH-04"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#buildNotificationPayload formats D-04 titles/bodies, strips PII & financial amounts, sanitizes URLs, and enforces < 4096 bytes"
        status: pass
    human_judgment: false
  - id: D6
    description: "GET /api/config VAPID public status with graceful 200 degradation and vercel.json serverless install + /sw.js and /manifest.webmanifest headers"
    requirement: "PUSH-03"
    verification:
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#GET /api/config returns 200 with pushConfigured: false when VAPID env vars are absent"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#GET /api/config returns 200 with vapidPublicKey and pushConfigured: true without leaking private key or subject"
        status: pass
      - kind: unit
        ref: "tests/push-pipeline.test.cjs#vercel.json omits installCommand, preserves static build settings, and sets /sw.js and /manifest.webmanifest headers"
        status: pass
    human_judgment: false

# Metrics
duration: 4min
completed: 2026-12-23
status: complete
---

# Phase 05 Plan 01: Backend Web Push Foundation Summary

**RLS-protected `public.push_subscriptions` schema, authenticated `/api/push/subscriptions` CRUD with cross-user stale-endpoint cleanup, VAPID multi-device fan-out (`web-push@^3.6.7`, TTL 86400s, `404`/`410` auto-pruning, `< 4 KB` privacy-safe payloads), graceful `/api/config` VAPID exposure, and 16 passing Node unit tests**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-23T10:16:01Z
- **Completed:** 2026-12-23T10:19:32Z
- **Tasks:** 3 (Task 1 human legitimacy checkpoint approved + Tasks 2–3 executed)
- **Files modified:** 12 (including generated `05-USER-SETUP.md`)

## Accomplishments
- Verified and installed `web-push@^3.6.7` in root `package.json` / `package-lock.json` (zero vulnerabilities, CommonJS-compatible) after explicit human package-legitimacy approval (`T-05-SC`).
- Added idempotent `public.push_subscriptions` DDL (`user_id`, `endpoint`, `p256dh`, `auth`, `created_at`, `updated_at`), composite PK `(user_id, endpoint)`, indexes, anon/public revocation, `authenticated`/`service_role` grants, and strict `auth.uid() = user_id` RLS in `supabase-schema.sql`.
- Built shared serverless auth helper (`api/_lib/auth.js`), VAPID fan-out delivery & privacy-safe payload service (`api/_lib/push.js`), and authenticated `GET`/`POST`/`DELETE /api/push/subscriptions` (`api/push/subscriptions.js`).
- Extended `GET /api/config` with `vapidPublicKey` and `pushConfigured` (graceful `200` degradation without leaking `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT`), updated `vercel.json` for serverless npm install plus `/sw.js` and `/manifest.webmanifest` headers, updated `.gitignore` / `.vercelignore`, and verified all 16 tests in `tests/push-pipeline.test.cjs`.

## Task Commits

Each task was committed atomically:

1. **Task 1: Verify npm package legitimacy for web-push before install** - N/A (`checkpoint:human-verify` approved by user)
2. **Task 2: End-to-end server push subscription and VAPID fan-out vertical slice** - `cecda43` (feat)
3. **Task 3: Extend /api/config, update Vercel build/headers, and add automated pipeline test suite** - `38f5f0a` (feat)

## Files Created/Modified
- `package.json` - Minimal root manifest pinning CommonJS-compatible `web-push@^3.6.7` and `test:push` script
- `package-lock.json` - Deterministic npm lockfile for `web-push@^3.6.7`
- `supabase-schema.sql` - Added idempotent `public.push_subscriptions` table, indexes, grants, anon revocation, and `auth.uid() = user_id` RLS policy
- `api/_lib/auth.js` - Shared Bearer JWT verification, `studio_profiles.is_active` enforcement, 64 KB-capped JSON reader, and PostgREST header helpers
- `api/_lib/push.js` - VAPID env loader, HTTPS/base64url subscription validator, privacy-safe `< 4 KB` payload builder, deterministic listing, `404`/`410` pruner, and `Promise.allSettled` TTL 86400s fan-out sender
- `api/push/subscriptions.js` - Authenticated `GET`/`POST`/`DELETE` subscription endpoint with `503` missing-VAPID guard and cross-user stale-endpoint cleanup
- `api/config.js` - Extended `200` JSON payload with `vapidPublicKey` and `pushConfigured`
- `vercel.json` - Removed `"installCommand": null` and added `/sw.js` and `/manifest.webmanifest` header rules
- `.gitignore` - Added `node_modules/`
- `.vercelignore` - Excluded `tests` from Vercel deployments
- `tests/push-pipeline.test.cjs` - 16 automated `node:test` tests verifying `/api/config`, `/api/push/subscriptions`, `api/_lib/push.js`, `supabase-schema.sql`, and `vercel.json`
- `.planning/phases/05-web-push-foundation-schema-vapid-delivery-pipeline/05-USER-SETUP.md` - Manual Supabase SQL and Vercel VAPID env setup checklist

## Decisions Made
- Pinned `web-push` to `^3.6.7` (CommonJS 3.x line) without setting `"type": "module"` in `package.json` so all existing `api/*.js` Vercel functions keep CommonJS `require()`/`module.exports` compatibility.
- Passed `vapidDetails` per `sendNotification` call inside `api/_lib/push.js` rather than calling global `webPush.setVapidDetails(...)` to avoid mutating module-level state across concurrent serverless invocations.
- Supported optional `req._fetchImpl` / `options.fetchImpl` injection in `api/_lib/auth.js`, `api/_lib/push.js`, and `api/push/subscriptions.js` so the entire backend pipeline is verified with built-in `node:test` and zero devDependencies.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

**External services require manual configuration.** See [05-USER-SETUP.md](./05-USER-SETUP.md) for:
- Running updated `supabase-schema.sql` in the Supabase SQL Editor to create `public.push_subscriptions` and RLS
- Generating VAPID keys via `npx web-push generate-vapid-keys` and adding `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` to Vercel Project Settings

## Next Phase Readiness
- Server-side Web Push schema, subscription CRUD API, VAPID fan-out delivery pipeline, and public `/api/config` contract are complete and verified.
- Ready for Plan `05-02` (Web App Manifest, dark-theme "L" monogram icon set, and push-only `/sw.js`) and Plan `05-03` (client `window.LuminosityPush` lifecycle, logout cleanup, and shared-device/boot reconciliation).

## Self-Check: PASSED
- Verified all 11 repository files (`package.json`, `package-lock.json`, `supabase-schema.sql`, `api/_lib/auth.js`, `api/_lib/push.js`, `api/push/subscriptions.js`, `api/config.js`, `vercel.json`, `.gitignore`, `.vercelignore`, `tests/push-pipeline.test.cjs`) and `05-USER-SETUP.md` exist on disk.
- Verified commits `cecda43` and `38f5f0a` are ancestors of `HEAD`.
- Verified `node --test tests/push-pipeline.test.cjs` and `npm run test:push` exit 0 with 16/16 passing tests and 0 failures/skips.
- Verified `node_modules/` is ignored by git and zero stubs or undocumented threat surfaces exist.

---
*Phase: 05-web-push-foundation-schema-vapid-delivery-pipeline*
*Completed: 2026-12-23*
