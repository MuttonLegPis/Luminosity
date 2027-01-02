# Luminosity — Studio Project Log & Financial Suite (v0.1.5-alpha)

Luminosity is a studio operations suite for **Luminav Films**: a project and financial ledger tracker, an A4 PDF invoice generator, Web Push reminders, and an admin-provisioned multi-user login. It is a static, zero-build front end served by Vercel, with serverless functions in `api/` and Supabase PostgreSQL for storage.

## Routes

| Route | Serves | Notes |
|-------|--------|-------|
| `/` | `index.html` | Public Luminav Films "Coming Soon" landing page with a Studio Portal link |
| `/luminosity` | `luminosity/index.html` | Studio portal login (also `/luminosity/login`) |
| `/luminosity/tracker` | `luminosity/tracker.html` | Project and financial ledger tracker |
| `/luminosity/invoices` | `luminosity/invoices.html` | Invoice studio with PDF export |
| `/admin` | `admin.html` | User-provisioning console at the site root. It is not linked from the landing page |
| `/api/*` | `api/` | Vercel serverless functions |
| `/special/*` | external | Rewrite to an external GitHub Pages site |
| `/tracker`, `/invoices` | redirect | Permanent redirects to `/luminosity/tracker` and `/luminosity/invoices`; the legacy `.html` variants also redirect |

## Directory Structure

```text
index.html            Root landing page
admin.html            Admin user-provisioning console
api/
  admin/              session.js, users.js (admin auth & provisioning)
  auth/               login.js, logout.js, session.js
  push/               dispatch.js, preferences.js, subscriptions.js, test.js
  _lib/               admin-session.js, auth.js, lockout.js, push.js, push-dispatch.js
  config.js           Public Supabase config endpoint
luminosity/
  index.html          Portal login
  tracker.html        Tracker
  invoices.html       Invoices
  manifest.webmanifest
  sw.js               Service worker (push)
  images/  scripts/  styles/
database/schema.sql   Idempotent Supabase schema
tests/                core/, invoices/, tracker/, admin/, auth/, push/, site/, e2e/, _paths.cjs
playwright.config.cjs Playwright E2E configuration (desktop + mobile Chromium)
vercel.json           Routing, headers, cron
package.json
```

## Multi-User Auth & RLS

- Accounts are **provisioned by an admin only**. The `/admin` console signs in via `api/admin/session.js` (an `HttpOnly; SameSite=Strict` cookie derived from `ADMIN_SECRET_KEY`) and manages users — including password resets via the Supabase Auth Admin API — through `api/admin/users.js`.
- Users sign in through `api/auth/login.js` with Supabase-backed failed-attempt lockout (`api/_lib/lockout.js`). `api/auth/session.js` validates the session and `api/auth/logout.js` ends it.
- Every row carries a `user_id`. Supabase Row Level Security (RLS) policies in `database/schema.sql` restrict each user to their own projects, clients and invoices, so anonymous database access is closed.
- The front end enforces strict `script-src 'self'` CSP with self-hosted vendor libraries under `luminosity/scripts/vendor/`, zero inline scripts, responsive `<= 768px` mobile layouts, and CSS-only loading states (`luminosity/styles/loading.css`).

## Web Push & Vercel Cron

- Push notifications use the `web-push` dependency and VAPID keys. Clients subscribe via `api/push/subscriptions.js` and set preferences via `api/push/preferences.js`. `api/push/test.js` sends a test notification.
- Vercel Cron calls `/api/push/dispatch` on the schedule `0 8 * * *` (defined in `vercel.json`). The endpoint requires an `Authorization: Bearer <CRON_SECRET>` header.
- The service worker lives at `luminosity/sw.js` and is served with a `Service-Worker-Allowed: /luminosity/` header.

## Environment Variables

Set these in Vercel (Project Settings → Environment Variables) or in your local environment. Never commit real values.

| Name | Purpose |
|------|---------|
| `SUPABASE_URL` | Supabase project URL (alias: `NEXT_PUBLIC_SUPABASE_URL`) |
| `SUPABASE_ANON_KEY` | Supabase anon public key (alias: `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only service role key for admin and push functions |
| `ADMIN_SECRET_KEY` | Secret that authorizes `/admin` user provisioning |
| `VAPID_PUBLIC_KEY` | Web Push VAPID public key |
| `VAPID_PRIVATE_KEY` | Web Push VAPID private key |
| `VAPID_SUBJECT` | VAPID contact subject (a `mailto:` or https URL) |
| `CRON_SECRET` | Bearer secret that protects the cron dispatch endpoint |

## Database Setup

1. Open the Supabase SQL Editor for your project.
2. Run `database/schema.sql`.
3. The script is idempotent. Re-run it after updates, including to redeploy the `replace_invoice_kv` function.

## Local Development

```bash
npm install
npx serve .
```

A static server serves the pages only. Use `vercel dev` to exercise the `api/` routes locally.

## Vercel Deployment

- Deploy as a static site plus serverless functions (`vercel.json` sets `outputDirectory` to `.`, with no build command).
- Configure the environment variables above.
- The cron job in `vercel.json` is registered automatically on deploy.
- `.vercelignore` excludes `.planning`, `database`, `tests`, `backups`, `README.md`, `LICENSE` and local env files from the deployment.

## Testing

```bash
npm test              # runs every suite
npm run test:push     # Web Push tests
npm run test:site     # landing page and README accuracy tests
npm run test:e2e      # Playwright E2E suite (desktop + mobile Chromium)
npm run test:e2e:headed # Playwright E2E suite with visible browser window
```

The Playwright E2E suite under `tests/e2e/` runs completely offline against a local static server (`tests/e2e/server.cjs`) applying `vercel.json` CSP headers with mocked `/api/*` and Supabase endpoints (`tests/e2e/mocks.cjs`, `tests/e2e/fixtures.cjs`, `tests/e2e/smoke.spec.cjs`, `tests/e2e/mobile.spec.cjs`). It is configured via `playwright.config.cjs` and kept separate from the browser-free `npm test` unit suite.

## License

See `LICENSE`.
