# Phase 05: User Setup Required

**Phase:** 05-web-push-foundation-schema-vapid-delivery-pipeline
**Status:** Incomplete
**Generated:** 2026-12-23

Complete these external service steps so live Web Push registration and delivery work in production. Until `VAPID_*` environment variables are set, `GET /api/config` degrades gracefully (`pushConfigured: false`, HTTP `200`) so Login, Tracker, and Invoices continue working normally while `/api/push/*` endpoints return HTTP `503`.

---

## 1. Supabase — Provision `public.push_subscriptions` Table & Strict RLS

**Why:** Create `public.push_subscriptions` with composite primary key `(user_id, endpoint)`, indexes (`idx_push_subscriptions_user_id`, `idx_push_subscriptions_endpoint`), hardened `CHECK` constraints (`chk_push_subscriptions_endpoint_https`, `chk_push_subscriptions_p256dh_format`, `chk_push_subscriptions_auth_format`), anon/public privilege revocation, revoked direct `authenticated` `INSERT`/`UPDATE` grants (so all subscription writes must pass through `/api/push/subscriptions`), `service_role` full privileges, and strict `auth.uid() = user_id` Row-Level Security.

### Dashboard Steps
1. Open **Supabase Dashboard → SQL Editor**.
2. Paste and run the updated `supabase-schema.sql` from this repository (idempotent — safe to re-run against an existing database to apply the hardened `CHECK` constraints and revoke direct `authenticated` `INSERT`/`UPDATE` grants).

### Verification
Run in Supabase SQL Editor:
```sql
select table_name, row_security
from information_schema.tables
where table_schema = 'public' and table_name = 'push_subscriptions';

select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'push_subscriptions';

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.push_subscriptions'::regclass
  and conname like 'chk_push_subscriptions_%'
order by conname;
```
Expected: `public.push_subscriptions` exists with RLS enabled, policy `"Users manage own push_subscriptions"` checking `(auth.uid() = user_id)`, all three `chk_push_subscriptions_%` constraints present, and direct `authenticated` writes restricted to `SELECT`/`DELETE` only.

---

## 2. Vercel — Configure VAPID Keypair & Subject Environment Variables

**Why:** Supply the server-side VAPID keypair and contact URI to Vercel serverless functions without hardcoding secrets in source control.

### Generate Keypair (Run Once Locally)
```bash
npx web-push generate-vapid-keys
```

### Environment Variables to Add
Add the following in **Vercel Project Settings → Environment Variables** (for Production and Preview environments as needed):

| Variable | Value / Source | Exposure |
|----------|----------------|----------|
| `VAPID_PUBLIC_KEY` | Public key output from `npx web-push generate-vapid-keys` | Returned publicly via `GET /api/config` |
| `VAPID_PRIVATE_KEY` | Private key output from `npx web-push generate-vapid-keys` | Server-only secret (never exposed) |
| `VAPID_SUBJECT` | Contact URI such as `mailto:studio@yourdomain.com` | Server-only VAPID claim (never exposed) |

### Verification
After redeploying on Vercel:
```bash
curl -sS https://<your-domain>/api/config
```
Expected JSON contains `"configured": true`, `"pushConfigured": true`, and `"vapidPublicKey": "<your-public-key>"`, with no private key or subject present.
