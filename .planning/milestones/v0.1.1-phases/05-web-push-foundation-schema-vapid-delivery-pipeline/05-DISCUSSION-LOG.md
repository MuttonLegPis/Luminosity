# Phase 5: Web Push Foundation, Schema & VAPID Delivery Pipeline - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-23
**Phase:** 5-Web Push Foundation, Schema & VAPID Delivery Pipeline
**Areas discussed:** PWA Manifest & Notification Identity, Logout & Shared-Device Cleanup, VAPID Server Runtime & Config, Subscription Drift & Background Rotation

---

## PWA Manifest & Notification Identity

### Q1: PWA `start_url`
| Option | Description | Selected |
|--------|-------------|----------|
| `/tracker` (Recommended) | Lands directly in Project Tracker when a session is active; `LuminosityAuth.requireSession()` redirects to `/` when logged out | ✓ |
| `/` (Studio Portal) | Always opens login portal first (note `index.html` clears tab session on load) | |
| You decide | Agent discretion | |

**User's choice:** `/tracker`
**Notes:** Sets `start_url: "/tracker"`, `scope: "/"`, `display: "standalone"`.

### Q2: PWA & Notification Icons
| Option | Description | Selected |
|--------|-------------|----------|
| Derive sized PNGs from `assets/images/logo-dark.png` (Recommended) | Resize existing 2084×2084 logo into 192/512/180 PNGs + badge | |
| Create a new minimal "L" monogram icon set | Fresh square dark-theme icons separate from `logo-dark.png` | ✓ |
| You decide | Agent discretion | |

**User's choice:** Create a new minimal "L" monogram icon set
**Notes:** Generate fresh dark-theme "L" monogram icons (`192x192`, `512x512`, `180x180` apple-touch-icon, plus monochrome badge).

### Q3: Privacy-Safe Notification Title & Body Copy
| Option | Description | Selected |
|--------|-------------|----------|
| Alert type as title, project title + status in body (Recommended) | e.g., Title `Shoot Reminder` / Body `Summer Lookbook — due in 2 days` | ✓ |
| Project title as title, generic status in body | e.g., Title `Summer Lookbook` / Body `Shoot or delivery reminder` | |
| Brand-prefixed title | e.g., Title `Luminosity · Shoot Reminder` / Body `Summer Lookbook — due in 2 days` | |

**User's choice:** Alert type as title, project title + status in body
**Notes:** Zero client PII or raw amounts by default, strictly under 4 KB.

### Q4: Push TTL
| Option | Description | Selected |
|--------|-------------|----------|
| 12 hours (Recommended) | Covers same-day offline periods without stacking previous day's reminders | |
| 24 hours | Matches daily cadence exactly | ✓ |
| 6 hours | Strict same-morning/afternoon freshness | |

**User's choice:** 24 hours (`86400s`)
**Notes:** Gives offline devices a full day to receive daily alerts before expiration.

---

## Logout & Shared-Device Cleanup

### Q1: Explicit Logout vs Automatic Session Expiry
| Option | Description | Selected |
|--------|-------------|----------|
| Explicit Log Out + disabled account (`403`) only (Recommended) | Preserves subscription on routine `401` expiry and tab close so closed-app push keeps working | ✓ |
| Every `logout()` call, including `401` token expiry | Forces unsubscribe on any auth failure | |
| Explicit Log Out button only | Leaves local browser subscription even on `403` | |

**User's choice:** Explicit Log Out + disabled account (`403`) only
**Notes:** Matches tab-close `sessionStorage` behavior while ensuring explicit logout and disabled accounts revoke device push.

### Q2: Offline / Network-Error Logout Behavior
| Option | Description | Selected |
|--------|-------------|----------|
| Best-effort server delete (~3s timeout) before `/api/auth/logout`, always unsubscribe locally and finish logout (Recommended) | Never blocks logout; browser invalidates endpoint and `404`/`410` auto-prunes stale server row | ✓ |
| Block logout and show a retry prompt | Require server deletion before finishing local logout | |
| You decide | Agent discretion | |

**User's choice:** Best-effort server delete (~3s timeout) before `/api/auth/logout`, always unsubscribe locally and finish logout
**Notes:** Delete request must fire while Bearer JWT is still valid (before `/api/auth/logout`).

### Q3: Shared-Browser Account Switching
| Option | Description | Selected |
|--------|-------------|----------|
| Unsubscribe previous user's local browser subscription immediately on User B's login/boot (Recommended) | Track last subscribed `user_id` in browser-level `localStorage`; auto-unsubscribe foreign endpoint, leave User B opted-out | ✓ |
| Leave it untouched until User B opts in | User A's alerts could still arrive on shared device | |
| Automatically transfer subscription to User B on login | Silently opt User B into push | |

**User's choice:** Unsubscribe previous user's local browser subscription immediately on User B's login/boot
**Notes:** Prevents cross-user notification leakage on shared devices even if User A closed the tab without clicking Log Out.

### Q4: Database Endpoint Uniqueness
| Option | Description | Selected |
|--------|-------------|----------|
| Unique per `(user_id, endpoint)` with `auth.uid() = user_id` RLS + server-side cleanup of stale cross-user duplicates on register (Recommended) | Matches composite key conventions in `supabase-schema.sql` while preventing duplicate cross-user delivery | ✓ |
| Global `UNIQUE(endpoint)` only | Enforces global uniqueness strictly in Postgres | |
| You decide | Agent discretion | |

**User's choice:** Unique per `(user_id, endpoint)` with `auth.uid() = user_id` RLS + server-side cleanup of stale cross-user duplicates on register
**Notes:** Preserves strict per-user RLS while cleanly reassigning endpoints on shared browsers.

---

## VAPID Server Runtime & Config

### Q1: Web Push Library vs Zero-Dependency Node `crypto`
| Option | Description | Selected |
|--------|-------------|----------|
| Add a minimal `package.json` with `web-push` (Recommended) | Battle-tested RFC 8291/8292 across Apple/FCM/Mozilla; remove `"installCommand": null` in `vercel.json`; frontend stays zero-build static | ✓ |
| Zero-dependency pure Node.js `crypto` implementation | No `package.json`; custom ECDH/HKDF/AES-128-GCM/ES256 | |
| You decide | Agent discretion | |

**User's choice:** Add a minimal `package.json` with `web-push`
**Notes:** Frontend remains 100% zero-build static HTML/CSS/JS; Vercel installs server dependencies.

### Q2: VAPID Config & Missing Env Var Behavior
| Option | Description | Selected |
|--------|-------------|----------|
| Include `vapidPublicKey` & `pushConfigured` in `GET /api/config` with graceful degradation (Recommended) | One boot round-trip; `200` with `pushConfigured: false` when env vars absent; push endpoints return `503` | ✓ |
| Dedicated `GET /api/push/config` endpoint | Separate fetch for VAPID public key | |
| Require `VAPID_*` env vars in `GET /api/config` | Return `500` on `/api/config` if VAPID keys are missing | |

**User's choice:** Include `vapidPublicKey` & `pushConfigured` in `GET /api/config` with graceful degradation
**Notes:** Env vars `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

### Q3: Subscription API Boundary
| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated Vercel serverless endpoint (`/api/push/subscriptions` — `GET` / `POST` / `DELETE`) (Recommended) | Verifies Bearer JWT + `studio_profiles.is_active`, validates keys, cleans up cross-user stale endpoint rows alongside RLS | ✓ |
| Direct Supabase PostgREST queries from `assets/js/db.js` | Direct browser queries under RLS | |
| You decide | Agent discretion | |

**User's choice:** Dedicated Vercel serverless endpoint (`/api/push/subscriptions` — `GET` / `POST` / `DELETE`)
**Notes:** Keeps push logic centralized and cleanly handles cross-user endpoint cleanup.

### Q4: `public.push_subscriptions` Metadata Columns
| Option | Description | Selected |
|--------|-------------|----------|
| Include lightweight device & delivery diagnostics columns now (Recommended) | Add `user_agent`, `last_seen_at`, `last_success_at`, `last_error` up front | |
| Minimal schema only (`user_id`, `endpoint`, `p256dh`, `auth`, timestamps) | Keep table lean; add diagnostic columns only when needed later | ✓ |
| You decide | Agent discretion | |

**User's choice:** Minimal schema only (`user_id`, `endpoint`, `p256dh`, `auth`, `created_at`, `updated_at`)
**Notes:** Lean table; additive columns remain easy to add in v1.x if `PUSH-05` is built.

---

## Subscription Drift & Background Rotation

### Q1: `pushsubscriptionchange` Without JWT in Service Worker
| Option | Description | Selected |
|--------|-------------|----------|
| Re-subscribe locally and sync via open tab `postMessage` or next app open (Recommended) | Uses previous `applicationServerKey`; notifies open windows immediately; zero extra credentials in IndexedDB | ✓ |
| Store a per-device opaque rotation token in IndexedDB | Direct background POST to rotation endpoint | |
| You decide | Agent discretion | |

**User's choice:** Re-subscribe locally and sync via open tab `postMessage` or next app open
**Notes:** Keeps all auth credentials strictly inside `sessionStorage`.

### Q2: Reconciliation Policy on Boot / Tray Open
| Option | Description | Selected |
|--------|-------------|----------|
| Silently auto-re-register active local subscription with server (Recommended) | Heals rotated/missing server rows transparently; surfaces reconnect/error state only on failure or dropped local subscription | ✓ |
| Never auto-re-register silently | Always show disconnected state and require manual toggle | |
| You decide | Agent discretion | |

**User's choice:** Silently auto-re-register active local subscription with server
**Notes:** Only applies when local subscription belongs to the current user (per browser-level owner marker).

### Q3: Service Worker Caching Policy
| Option | Description | Selected |
|--------|-------------|----------|
| Strictly push-focused — no `fetch` interception (Recommended) | No stale static asset cache bugs on Vercel; meets all Web Push / iOS PWA requirements | ✓ |
| Add offline static asset caching (Cache Storage + `fetch` handler) | Cache HTML/CSS/JS offline | |
| You decide | Agent discretion | |

**User's choice:** Strictly push-focused — no `fetch` interception
**Notes:** Cleanest deployment behavior for static multi-page app.

### Q4: Service Worker Registration & Activation Lifecycle
| Option | Description | Selected |
|--------|-------------|----------|
| Register `/sw.js` on authenticated app pages (`tracker.html`, `invoices.html`) with immediate activation (`skipWaiting()` + `clients.claim()`) (Recommended) | Links `manifest.webmanifest` on all user-facing pages (`index.html`, `tracker.html`, `invoices.html`) | ✓ |
| Register `/sw.js` on all pages including `index.html` with `skipWaiting()` + `clients.claim()` | Registers pre-login too | |
| Wait for all tabs to close before activating updates | No `skipWaiting()` | |

**User's choice:** Register `/sw.js` on authenticated app pages (`tracker.html`, `invoices.html`) with immediate activation (`skipWaiting()` + `clients.claim()`)
**Notes:** Keeps Portal and Admin lightweight while supporting Home Screen install from Portal or Tracker.

---

## the agent's Discretion

- Visual design of the minimal dark-theme "L" monogram icons and monochrome badge matching Luminosity's theme.
- Internal helper decomposition under `api/_lib/` and `assets/js/push.js`.
- Exact caching/content-type headers for `/sw.js` and `/manifest.webmanifest` in `vercel.json`.

## Deferred Ideas

None — discussion stayed within Phase 5 scope.
