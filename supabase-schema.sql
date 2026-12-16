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

-- =========================================================================
-- 7. TRANSACTIONAL RPCS & ATOMIC SEQUENCE HELPERS (FIX-07, FIX-10)
-- =========================================================================

-- Atomically increment (or initialize to 1) a monthly invoice sequence key
create or replace function public.next_invoice_seq(p_seq_key text)
returns integer
language plpgsql
as $$
declare
    v_seq integer;
begin
    insert into public.studio_kv (key, value, updated_at)
    values (p_seq_key, '1', now())
    on conflict (key) do update set
        value = (
            coalesce(nullif(regexp_replace(public.studio_kv.value, '[^0-9]', '', 'g'), ''), '0')::integer + 1
        )::text,
        updated_at = now()
    returning value::integer into v_seq;

    return v_seq;
end;
$$;

-- Atomically clear all rows from public.projects
create or replace function public.clear_all_projects()
returns void
language plpgsql
as $$
begin
    delete from public.projects;
end;
$$;

-- Atomically replace all rows in public.projects within a single transaction
create or replace function public.replace_all_projects(p_projects jsonb)
returns integer
language plpgsql
as $$
declare
    v_rows jsonb := coalesce(p_projects, '[]'::jsonb);
    v_count integer := 0;
begin
    delete from public.projects
    where id not in (
        select r.id
        from jsonb_to_recordset(v_rows) as r(id text)
        where r.id is not null
    );

    insert into public.projects (
        id, title, start_date, end_date, deliverables,
        payment, expenses, expense_items, status,
        payment_records, created_at, updated_at
    )
    select
        r.id,
        coalesce(r.title, ''),
        coalesce(r.start_date, ''),
        coalesce(r.end_date, ''),
        coalesce(r.deliverables, ''),
        coalesce(r.payment, 0),
        coalesce(r.expenses, 0),
        coalesce(r.expense_items, '[]'::jsonb),
        coalesce(r.status, 'pending'),
        coalesce(r.payment_records, '[]'::jsonb),
        coalesce(r.created_at, (extract(epoch from now()) * 1000)::bigint),
        coalesce(r.updated_at, (extract(epoch from now()) * 1000)::bigint)
    from jsonb_to_recordset(v_rows) as r(
        id text,
        title text,
        start_date text,
        end_date text,
        deliverables text,
        payment numeric,
        expenses numeric,
        expense_items jsonb,
        status text,
        payment_records jsonb,
        created_at bigint,
        updated_at bigint
    )
    where r.id is not null
    on conflict (id) do update set
        title = excluded.title,
        start_date = excluded.start_date,
        end_date = excluded.end_date,
        deliverables = excluded.deliverables,
        payment = excluded.payment,
        expenses = excluded.expenses,
        expense_items = excluded.expense_items,
        status = excluded.status,
        payment_records = excluded.payment_records,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at;

    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

-- Atomically replace/upsert studio_kv and invoices rows within a single transaction
create or replace function public.replace_invoice_kv(
    p_kv_rows jsonb,
    p_invoice_rows jsonb,
    p_replace_existing boolean default false
)
returns void
language plpgsql
as $$
declare
    v_kv jsonb := coalesce(p_kv_rows, '[]'::jsonb);
    v_inv jsonb := coalesce(p_invoice_rows, '[]'::jsonb);
begin
    if coalesce(p_replace_existing, false) then
        delete from public.studio_kv;
        delete from public.invoices;
    end if;

    insert into public.studio_kv (key, value, updated_at)
    select
        r.key,
        coalesce(r.value, ''),
        coalesce(r.updated_at, now())
    from jsonb_to_recordset(v_kv) as r(
        key text,
        value text,
        updated_at timestamptz
    )
    where r.key is not null
    on conflict (key) do update set
        value = excluded.value,
        updated_at = excluded.updated_at;

    insert into public.invoices (
        id, date, bill_name, bill_company, bill_phone, bill_email,
        project, items, discount, advance, total, saved_at, updated_at
    )
    select
        r.id,
        coalesce(r.date, ''),
        coalesce(r.bill_name, ''),
        coalesce(r.bill_company, ''),
        coalesce(r.bill_phone, ''),
        coalesce(r.bill_email, ''),
        coalesce(r.project, ''),
        coalesce(r.items, '[]'::jsonb),
        coalesce(r.discount, 0),
        coalesce(r.advance, 0),
        coalesce(r.total, 0),
        coalesce(r.saved_at, (extract(epoch from now()) * 1000)::bigint),
        now()
    from jsonb_to_recordset(v_inv) as r(
        id text,
        date text,
        bill_name text,
        bill_company text,
        bill_phone text,
        bill_email text,
        project text,
        items jsonb,
        discount numeric,
        advance numeric,
        total numeric,
        saved_at bigint
    )
    where r.id is not null
    on conflict (id) do update set
        date = excluded.date,
        bill_name = excluded.bill_name,
        bill_company = excluded.bill_company,
        bill_phone = excluded.bill_phone,
        bill_email = excluded.bill_email,
        project = excluded.project,
        items = excluded.items,
        discount = excluded.discount,
        advance = excluded.advance,
        total = excluded.total,
        saved_at = excluded.saved_at,
        updated_at = now();
end;
$$;

-- Atomically upsert a studio_kv entry and optional normalized invoice row
create or replace function public.upsert_invoice_kv(
    p_key text,
    p_value text,
    p_invoice jsonb default null
)
returns void
language plpgsql
as $$
begin
    insert into public.studio_kv (key, value, updated_at)
    values (p_key, coalesce(p_value, ''), now())
    on conflict (key) do update set
        value = excluded.value,
        updated_at = excluded.updated_at;

    if p_invoice is not null and nullif(p_invoice->>'id', '') is not null then
        insert into public.invoices (
            id, date, bill_name, bill_company, bill_phone, bill_email,
            project, items, discount, advance, total, saved_at, updated_at
        )
        values (
            p_invoice->>'id',
            coalesce(p_invoice->>'date', ''),
            coalesce(p_invoice->>'bill_name', ''),
            coalesce(p_invoice->>'bill_company', ''),
            coalesce(p_invoice->>'bill_phone', ''),
            coalesce(p_invoice->>'bill_email', ''),
            coalesce(p_invoice->>'project', ''),
            coalesce(p_invoice->'items', '[]'::jsonb),
            coalesce((p_invoice->>'discount')::numeric, 0),
            coalesce((p_invoice->>'advance')::numeric, 0),
            coalesce((p_invoice->>'total')::numeric, 0),
            coalesce((p_invoice->>'saved_at')::bigint, (extract(epoch from now()) * 1000)::bigint),
            now()
        )
        on conflict (id) do update set
            date = excluded.date,
            bill_name = excluded.bill_name,
            bill_company = excluded.bill_company,
            bill_phone = excluded.bill_phone,
            bill_email = excluded.bill_email,
            project = excluded.project,
            items = excluded.items,
            discount = excluded.discount,
            advance = excluded.advance,
            total = excluded.total,
            saved_at = excluded.saved_at,
            updated_at = now();
    end if;
end;
$$;

-- Atomically delete a studio_kv entry and optional normalized invoice row
create or replace function public.delete_invoice_kv(
    p_key text,
    p_invoice_id text default null
)
returns void
language plpgsql
as $$
begin
    delete from public.studio_kv where key = p_key;
    if p_invoice_id is not null and p_invoice_id <> '' then
        delete from public.invoices where id = p_invoice_id;
    end if;
end;
$$;

grant execute on function public.next_invoice_seq(text) to anon, authenticated, service_role;
grant execute on function public.clear_all_projects() to anon, authenticated, service_role;
grant execute on function public.replace_all_projects(jsonb) to anon, authenticated, service_role;
grant execute on function public.replace_invoice_kv(jsonb, jsonb, boolean) to anon, authenticated, service_role;
grant execute on function public.upsert_invoice_kv(text, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.delete_invoice_kv(text, text) to anon, authenticated, service_role;
