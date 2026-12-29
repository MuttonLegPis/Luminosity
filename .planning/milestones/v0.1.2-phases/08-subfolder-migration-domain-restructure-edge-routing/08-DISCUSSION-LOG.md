# Phase 8: Subfolder Migration, Domain Restructure & Edge Routing - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-24
**Phase:** 08-subfolder-migration-domain-restructure-edge-routing
**Areas discussed:** Canonical Portal URL & Legacy Redirects, Script & Test File Naming, Interim Root `/` State (Between Phase 8 and Phase 10), Root Support Files & Admin Link Target

---

## Canonical Portal URL & Legacy Redirects

### Question 1: PWA-safe login redirect target (`auth.js` `PORTAL_URL`)

| Option | Description | Selected |
|--------|-------------|----------|
| `/luminosity/login` | Rewrites cleanly to `/luminosity/index.html`; guaranteed strictly inside `scope: "/luminosity/"` on iOS Safari & Chrome standalone PWAs | ✓ |
| `/luminosity/` | Trailing-slash directory URL; risk of `cleanUrls` stripping slash outside `/luminosity/` scope on iOS standalone PWAs | |
| You decide | Let planning/verification pick the safest in-scope target | |

**User's choice:** `/luminosity/login`
**Notes:** `/luminosity` and `/luminosity/` still rewrite to `/luminosity/index.html` for direct browser visits.

### Question 2: Legacy redirect status codes (`/tracker`, `/tracker.html`, `/invoices`, `/invoices.html`)

| Option | Description | Selected |
|--------|-------------|----------|
| `permanent: true` (`308`) right away | Clean SEO/bookmark migration with automatic query-string preservation; verify on Vercel Preview before merging | ✓ |
| `permanent: false` (`307`) first | Avoids aggressive browser redirect caching during initial rollout | |
| You decide | Let planning choose based on rollout safety | |

**User's choice:** `permanent: true` (`308`) right away
**Notes:** Flagged as `costly` reversibility so Preview `curl -I` verification happens prior to production merge.

---

## Script & Test File Naming

### Question 1: File naming inside domain-organized folders

| Option | Description | Selected |
|--------|-------------|----------|
| Drop redundant folder prefixes | Clean names (`tracker/app.js`, `invoices/app.js`, `push/client.js`, `push/tray-state.js`, `tests/push/*.test.cjs`, `database/schema.sql`) | ✓ |
| Keep original filenames | Retain `tracker-app.js`, `push-sw.test.cjs`, etc. inside the new folders | |
| You decide | Let planning choose the cleanest naming | |

**User's choice:** Drop redundant folder prefixes

### Question 2: Portal HTML filename inside `luminosity/`

| Option | Description | Selected |
|--------|-------------|----------|
| Keep `luminosity/index.html` | Standard static directory entry point; `/luminosity`, `/luminosity/`, and `/luminosity/login` rewrite to it | ✓ |
| Rename to `luminosity/login.html` | Explicit filename; requires rewrites for `/luminosity` and `/luminosity/` | |

**User's choice:** Keep `luminosity/index.html`

---

## Interim Root `/` State (Between Phase 8 and Phase 10)

### Question 1: What root `index.html` should serve during Phase 8

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal static placeholder at `/` linking to `/luminosity` | Clean obsidian stub returning `200 OK` with zero Luminosity JS/manifest until Phase 10 replaces it | ✓ |
| Temporary client/meta redirect to `/luminosity` | Redirects `/` straight to `/luminosity` until Phase 10 | |
| You decide | Let planning pick the cleanest interim stub | |

**User's choice:** Minimal static placeholder at `/` linking to `/luminosity`

---

## Root Support Files & Admin Link Target

### Question 1: `backups/` & `.vercelignore` updates

| Option | Description | Selected |
|--------|-------------|----------|
| Keep `backups/` at root and tighten `.vercelignore` | Remove `builds` and `supabase-schema.sql`; add `database`, `.agents`, and `graphify-out` | ✓ |
| Minimal `.vercelignore` update only | Only remove `builds` and replace `supabase-schema.sql` with `database` | |
| You decide | Let planning clean up `.vercelignore` safely | |

**User's choice:** Keep `backups/` at root and tighten `.vercelignore`

### Question 2: `admin.html` structure & back-to-studio link

| Option | Description | Selected |
|--------|-------------|----------|
| Keep `admin.html` self-contained at root; update only logo and navigation links | Point logo to `/luminosity/images/logo-dark.png` and back-to-portal link to `/luminosity` | ✓ |
| Extract `admin.html`'s inline CSS/JS into separate files | Move styles/scripts into an `admin/` assets folder | |
| You decide | Let planning choose the cleanest structure | |

**User's choice:** Keep `admin.html` self-contained at root; update only logo and navigation links

---

## the agent's Discretion

- Optional shared `tests/_paths.cjs` helper for restructured test paths
- Exact minimal styling of the Phase 8 interim root `index.html` stub
- Plan breakdown and wave ordering for executing the migration

## Deferred Ideas

None — discussion stayed within Phase 8 scope.
