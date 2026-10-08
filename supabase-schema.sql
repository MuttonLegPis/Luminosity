-- =========================================================================
-- LUMINOSITY STUDIO SUITE — SUPABASE DATABASE SCHEMA & PERMISSIONS FIX
-- =========================================================================
-- Run this entire script in your Supabase Project's "SQL Editor"
-- Dashboard: https://supabase.com/dashboard/project/_/sql
-- =========================================================================

-- 1. PROJECTS TABLE
create table if not exists public.projects (
    id text primary key,                                 -- e.g. 'prj_muefn48ntvpef'
    title text not null,                                 -- Project / Shoot title
    start_date text default '',                          -- YYYY-MM-DD
    end_date text default '',                            -- YYYY-MM-DD
    deliverables text default '',                        -- Scope / Deliverables
    payment numeric default 0,                           -- Agreed fee / Total quotation
    expenses numeric default 0,                          -- Total expenses sum
    expense_items jsonb default '[]'::jsonb,             -- Itemized expenses [{ title, amount }]
    status text default 'pending',                       -- 'pending' | 'ongoing' | 'upcoming' | 'completed'
    payment_records jsonb default '[]'::jsonb,           -- Installments [{ id, amount, date, method, note, createdAt }]
    created_at bigint default (extract(epoch from now()) * 1000)::bigint,
    updated_at bigint default (extract(epoch from now()) * 1000)::bigint
);

-- Indexes for fast ordering and filtering
create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);

-- 2. INVOICES TABLE
create table if not exists public.invoices (
    id text primary key,                                 -- e.g. 'JUL0171' or 'AUG0113'
    date text not null,                                  -- YYYY-MM-DD
    bill_name text default '',                           -- Client recipient name
    bill_company text default '',                        -- Client company / organization
    bill_phone text default '',
    bill_email text default '',
    project text default '',                             -- Project scope description
    items jsonb default '[]'::jsonb,                     -- Array of line items [{ key, description, qty, price }]
    discount numeric default 0,
    advance numeric default 0,
    total numeric default 0,
    saved_at bigint default (extract(epoch from now()) * 1000)::bigint,
    updated_at timestamptz default now()
);

create index if not exists idx_invoices_saved_at on public.invoices(saved_at desc);

-- 3. STUDIO KEY-VALUE STORE
-- Stores studio branding settings, sequence counters, and drafts
create table if not exists public.studio_kv (
    key text primary key,                                -- e.g. 'settings', 'seq:2026-08', 'invoice:draft'
    value text not null,                                 -- JSON string or scalar string
    updated_at timestamptz default now()
);

-- =========================================================================
-- 4. TABLE GRANTS & ROLE PERMISSIONS (Resolves "permission denied")
-- =========================================================================
grant usage on schema public to anon, authenticated, service_role;

grant all privileges on table public.projects to anon, authenticated, service_role;
grant all privileges on table public.invoices to anon, authenticated, service_role;
grant all privileges on table public.studio_kv to anon, authenticated, service_role;

grant all privileges on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- =========================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- =========================================================================
alter table public.projects enable row level security;
alter table public.invoices enable row level security;
alter table public.studio_kv enable row level security;

-- Drop any conflicting older policies
drop policy if exists "Allow all operations for anon" on public.projects;
drop policy if exists "Allow all operations for anon" on public.invoices;
drop policy if exists "Allow all operations for anon" on public.studio_kv;
drop policy if exists "Allow all access" on public.projects;
drop policy if exists "Allow all access" on public.invoices;
drop policy if exists "Allow all access" on public.studio_kv;

-- Create permissive policies for both anon (public) and authenticated roles
create policy "Allow all access" on public.projects
    for all to public using (true) with check (true);

create policy "Allow all access" on public.invoices
    for all to public using (true) with check (true);

create policy "Allow all access" on public.studio_kv
    for all to public using (true) with check (true);

-- =========================================================================
-- 6. REALTIME REPLICATION (Instant multi-device live sync)
-- =========================================================================
do $$
begin
    if not exists (
        select 1 from pg_publication_tables 
        where pubname = 'supabase_realtime' and tablename = 'projects'
    ) then
        alter publication supabase_realtime add table public.projects;
    end if;

    if not exists (
        select 1 from pg_publication_tables 
        where pubname = 'supabase_realtime' and tablename = 'invoices'
    ) then
        alter publication supabase_realtime add table public.invoices;
    end if;

    if not exists (
        select 1 from pg_publication_tables 
        where pubname = 'supabase_realtime' and tablename = 'studio_kv'
    ) then
        alter publication supabase_realtime add table public.studio_kv;
    end if;
end $$;
