-- =========================================================================
-- LUMINOSITY STUDIO SUITE — MULTI-TENANT SUPABASE SCHEMA & STRICT RLS
-- =========================================================================
-- Run this entire script in your Supabase Project's "SQL Editor"
-- Dashboard: https://supabase.com/dashboard/project/_/sql
-- =========================================================================

-- 1. STUDIO PROFILES (Admin-provisioned Studio User ID handles)
create table if not exists public.studio_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    studio_user_id text unique not null,
    display_name text not null default '',
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);

create index if not exists idx_studio_profiles_studio_user_id on public.studio_profiles(studio_user_id);
create index if not exists idx_studio_profiles_created_at on public.studio_profiles(created_at desc, studio_user_id asc);

-- 2. CLIENTS TABLE
create table if not exists public.clients (
    id text not null,                                    -- e.g. 'cli_muefn48ntvpef'
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    name text not null,                                  -- Client full name
    company text default '',                             -- Studio / Company / Agency
    email text default '',                               -- Contact email
    phone text default '',                               -- Contact phone
    notes text default '',                               -- Billing address & notes
    created_at bigint default (extract(epoch from now()) * 1000)::bigint,
    updated_at bigint default (extract(epoch from now()) * 1000)::bigint,
    primary key (user_id, id)
);

alter table public.clients add column if not exists user_id uuid references auth.users(id) on delete cascade;

create index if not exists idx_clients_user_id on public.clients(user_id);
create index if not exists idx_clients_name on public.clients(name);
create index if not exists idx_clients_updated_at on public.clients(updated_at desc);

-- 3. PROJECTS TABLE
create table if not exists public.projects (
    id text not null,                                    -- e.g. 'prj_muefn48ntvpef'
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    client_id text default '',                           -- Optional linked client ID (cli_*)
    title text not null,                                 -- Project / Shoot title
    start_date text default '',                          -- YYYY-MM-DD
    pending_date text default '',                        -- Date the project became Pending
    end_date text default '',                            -- YYYY-MM-DD
    deliverables text default '',                        -- Scope / Deliverables
    payment numeric default 0,                           -- Agreed fee / Total quotation
    expenses numeric default 0,                          -- Total expenses sum
    expense_items jsonb default '[]'::jsonb,             -- Itemized expenses [{ title, amount }]
    status text default 'pending',                       -- 'pending' | 'ongoing' | 'upcoming' | 'completed'
    payment_records jsonb default '[]'::jsonb,           -- Installments [{ id, amount, date, method, note, createdAt }]
    created_at bigint default (extract(epoch from now()) * 1000)::bigint,
    updated_at bigint default (extract(epoch from now()) * 1000)::bigint,
    primary key (user_id, id)
);

alter table public.projects add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.projects add column if not exists client_id text default '';
alter table public.projects add column if not exists pending_date text default '';

create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_projects_created_at on public.projects(created_at desc);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);
create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_client_id on public.projects(user_id, client_id);

-- 4. INVOICES TABLE
create table if not exists public.invoices (
    id text not null,                                    -- e.g. 'JUL0171' or 'AUG0113'
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    client_id text default '',                           -- Optional linked client ID (cli_*)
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
    updated_at timestamptz default now(),
    primary key (user_id, id)
);

alter table public.invoices add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.invoices add column if not exists client_id text default '';

create index if not exists idx_invoices_saved_at on public.invoices(saved_at desc);
create index if not exists idx_invoices_user_id on public.invoices(user_id);
create index if not exists idx_invoices_client_id on public.invoices(user_id, client_id);

-- 4. STUDIO KEY-VALUE STORE
-- Stores studio branding settings, sequence counters, and drafts per user
create table if not exists public.studio_kv (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    key text not null,                                   -- e.g. 'settings', 'seq:2026-08', 'invoice:draft'
    value text not null,                                 -- JSON string or scalar string
    updated_at timestamptz default now(),
    primary key (user_id, key)
);

alter table public.studio_kv add column if not exists user_id uuid references auth.users(id) on delete cascade;

create index if not exists idx_studio_kv_user_id on public.studio_kv(user_id);

-- 4b. WEB PUSH SUBSCRIPTIONS TABLE
-- Stores per-user multi-device Web Push endpoints and encryption keys
create table if not exists public.push_subscriptions (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    endpoint text not null,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user_id on public.push_subscriptions(user_id);
create index if not exists idx_push_subscriptions_endpoint on public.push_subscriptions(endpoint);

alter table public.push_subscriptions
    drop constraint if exists chk_push_subscriptions_endpoint_https,
    add constraint chk_push_subscriptions_endpoint_https
        check (
            char_length(endpoint) <= 2048
            and endpoint !~ '[[:cntrl:][:space:]]'
            and endpoint ~ '^https://([^/\s@:?#.]+\.)+[^/\s@:?#.]+\.?(:443)?(/|\?|#|$)'
            and endpoint !~* '^https://((localhost|[^/?#:\s]*\.(localhost|local|internal|home\.arpa)|\d{1,3}(\.\d{1,3}){3})\.?(:443)?(/|\?|#|$)|\[)'
        );

alter table public.push_subscriptions
    drop constraint if exists chk_push_subscriptions_p256dh_format,
    add constraint chk_push_subscriptions_p256dh_format
        check (char_length(p256dh) between 16 and 256 and p256dh ~ '^[A-Za-z0-9_-]+={0,2}$');

alter table public.push_subscriptions
    drop constraint if exists chk_push_subscriptions_auth_format,
    add constraint chk_push_subscriptions_auth_format
        check (char_length(auth) between 8 and 128 and auth ~ '^[A-Za-z0-9_-]+={0,2}$');

-- =========================================================================
-- 5. BOOTSTRAP BACKFILL, NOT NULL ENFORCEMENT & COMPOSITE PK MIGRATION
-- =========================================================================
do $$
declare
    v_owner_id uuid;
    v_owner_email text;
    v_owner_handle text;
    v_owner_display text;
    v_clients_nulls bigint;
    v_projects_nulls bigint;
    v_invoices_nulls bigint;
    v_kv_nulls bigint;
    v_pk_name text;
    v_pk_cols text[];
begin
    select
        id,
        email,
        nullif(trim(coalesce(raw_user_meta_data->>'studio_user_id', '')), ''),
        coalesce(raw_user_meta_data->>'display_name', '')
    into v_owner_id, v_owner_email, v_owner_handle, v_owner_display
    from auth.users
    order by created_at asc
    limit 1;

    if v_owner_id is not null then
        update public.clients set user_id = v_owner_id where user_id is null;
        update public.projects set user_id = v_owner_id where user_id is null;
        update public.invoices set user_id = v_owner_id where user_id is null;
        update public.studio_kv set user_id = v_owner_id where user_id is null;

        if v_owner_handle is null then
            v_owner_handle := lower(regexp_replace(split_part(coalesce(v_owner_email, 'owner'), '@', 1), '[^a-z0-9_-]+', '-', 'g'));
            v_owner_handle := trim(both '-_' from v_owner_handle);
            if length(v_owner_handle) < 2 then
                v_owner_handle := 'owner';
            end if;
        end if;

        insert into public.studio_profiles (user_id, studio_user_id, display_name, is_active)
        values (v_owner_id, v_owner_handle, coalesce(v_owner_display, ''), true)
        on conflict (user_id) do nothing;
    end if;

    execute 'alter table public.clients alter column user_id set default auth.uid()';
    execute 'alter table public.projects alter column user_id set default auth.uid()';
    execute 'alter table public.invoices alter column user_id set default auth.uid()';
    execute 'alter table public.studio_kv alter column user_id set default auth.uid()';

    select count(*) into v_clients_nulls from public.clients where user_id is null;
    select count(*) into v_projects_nulls from public.projects where user_id is null;
    select count(*) into v_invoices_nulls from public.invoices where user_id is null;
    select count(*) into v_kv_nulls from public.studio_kv where user_id is null;

    if v_clients_nulls = 0 then
        execute 'alter table public.clients alter column user_id set not null';

        v_pk_name := null;
        v_pk_cols := null;
        select
            c.conname,
            array_agg(a.attname::text order by u.ord)
        into v_pk_name, v_pk_cols
        from pg_constraint c
        join lateral unnest(c.conkey) with ordinality as u(attnum, ord) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
        where c.conrelid = 'public.clients'::regclass
          and c.contype = 'p'
        group by c.conname;

        if v_pk_name is null then
            execute 'alter table public.clients add primary key (user_id, id)';
        elsif v_pk_cols is distinct from array['user_id', 'id'] then
            execute format('alter table public.clients drop constraint %I', v_pk_name);
            execute 'alter table public.clients add primary key (user_id, id)';
        end if;
    else
        raise notice 'public.clients has % unowned row(s) with user_id IS NULL because no auth.users account exists yet. Create a bootstrap user in Supabase Auth and re-run database/schema.sql to enforce NOT NULL and composite PK (user_id, id).', v_clients_nulls;
    end if;

    if v_projects_nulls = 0 then
        execute 'alter table public.projects alter column user_id set not null';

        v_pk_name := null;
        v_pk_cols := null;
        select
            c.conname,
            array_agg(a.attname::text order by u.ord)
        into v_pk_name, v_pk_cols
        from pg_constraint c
        join lateral unnest(c.conkey) with ordinality as u(attnum, ord) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
        where c.conrelid = 'public.projects'::regclass
          and c.contype = 'p'
        group by c.conname;

        if v_pk_name is null then
            execute 'alter table public.projects add primary key (user_id, id)';
        elsif v_pk_cols is distinct from array['user_id', 'id'] then
            execute format('alter table public.projects drop constraint %I', v_pk_name);
            execute 'alter table public.projects add primary key (user_id, id)';
        end if;
    else
        raise notice 'public.projects has % unowned row(s) with user_id IS NULL because no auth.users account exists yet. Create a bootstrap user in Supabase Auth and re-run database/schema.sql to enforce NOT NULL and composite PK (user_id, id).', v_projects_nulls;
    end if;

    if v_invoices_nulls = 0 then
        execute 'alter table public.invoices alter column user_id set not null';

        v_pk_name := null;
        v_pk_cols := null;
        select
            c.conname,
            array_agg(a.attname::text order by u.ord)
        into v_pk_name, v_pk_cols
        from pg_constraint c
        join lateral unnest(c.conkey) with ordinality as u(attnum, ord) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
        where c.conrelid = 'public.invoices'::regclass
          and c.contype = 'p'
        group by c.conname;

        if v_pk_name is null then
            execute 'alter table public.invoices add primary key (user_id, id)';
        elsif v_pk_cols is distinct from array['user_id', 'id'] then
            execute format('alter table public.invoices drop constraint %I', v_pk_name);
            execute 'alter table public.invoices add primary key (user_id, id)';
        end if;
    else
        raise notice 'public.invoices has % unowned row(s) with user_id IS NULL because no auth.users account exists yet. Create a bootstrap user in Supabase Auth and re-run database/schema.sql to enforce NOT NULL and composite PK (user_id, id).', v_invoices_nulls;
    end if;

    if v_kv_nulls = 0 then
        execute 'alter table public.studio_kv alter column user_id set not null';

        v_pk_name := null;
        v_pk_cols := null;

        select
            c.conname,
            array_agg(a.attname::text order by u.ord)
        into v_pk_name, v_pk_cols
        from pg_constraint c
        join lateral unnest(c.conkey) with ordinality as u(attnum, ord) on true
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
        where c.conrelid = 'public.studio_kv'::regclass
          and c.contype = 'p'
        group by c.conname;

        if v_pk_name is null then
            execute 'alter table public.studio_kv add primary key (user_id, key)';
        elsif v_pk_cols is distinct from array['user_id', 'key'] then
            execute format('alter table public.studio_kv drop constraint %I', v_pk_name);
            execute 'alter table public.studio_kv add primary key (user_id, key)';
        end if;
    else
        raise notice 'public.studio_kv has % unowned row(s) with user_id IS NULL because no auth.users account exists yet. Create a bootstrap user in Supabase Auth and re-run database/schema.sql to enforce NOT NULL and composite PK (user_id, key).', v_kv_nulls;
    end if;
end $$;

-- =========================================================================
-- 6. TABLE GRANTS & ANON PRIVILEGE REVOCATION
-- =========================================================================
revoke all on schema public from public;
grant usage on schema public to authenticated, service_role;

revoke all on table public.clients from anon, public;
revoke all on table public.projects from anon, public;
revoke all on table public.invoices from anon, public;
revoke all on table public.studio_kv from anon, public;
revoke all on table public.studio_profiles from anon, public;
revoke all on table public.push_subscriptions from anon, public;

revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from anon, public;

alter default privileges in schema public revoke all on tables from anon, public;
alter default privileges in schema public revoke all on sequences from anon, public;
alter default privileges in schema public revoke all on functions from anon, public;

grant select, insert, update, delete on table public.clients to authenticated;
grant select, insert, update, delete on table public.projects to authenticated;
grant select, insert, update, delete on table public.invoices to authenticated;
grant select, insert, update, delete on table public.studio_kv to authenticated;
grant select on table public.studio_profiles to authenticated;
revoke insert, update on table public.push_subscriptions from authenticated;
grant select, delete on table public.push_subscriptions to authenticated;

grant all privileges on table public.clients to service_role;
grant all privileges on table public.projects to service_role;
grant all privileges on table public.invoices to service_role;
grant all privileges on table public.studio_kv to service_role;
grant all privileges on table public.studio_profiles to service_role;
grant all privileges on table public.push_subscriptions to service_role;

-- =========================================================================
-- 7. STRICT PER-USER ROW LEVEL SECURITY (RLS) POLICIES
-- =========================================================================
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.invoices enable row level security;
alter table public.studio_kv enable row level security;
alter table public.studio_profiles enable row level security;
alter table public.push_subscriptions enable row level security;

-- Drop any legacy permissive policies and prior named policies
drop policy if exists "Allow all operations for anon" on public.clients;
drop policy if exists "Allow all operations for anon" on public.projects;
drop policy if exists "Allow all operations for anon" on public.invoices;
drop policy if exists "Allow all operations for anon" on public.studio_kv;
drop policy if exists "Allow all access" on public.clients;
drop policy if exists "Allow all access" on public.projects;
drop policy if exists "Allow all access" on public.invoices;
drop policy if exists "Allow all access" on public.studio_kv;
drop policy if exists "Users manage own clients" on public.clients;
drop policy if exists "Users manage own projects" on public.projects;
drop policy if exists "Users manage own invoices" on public.invoices;
drop policy if exists "Users manage own studio_kv" on public.studio_kv;
drop policy if exists "Users read own profile" on public.studio_profiles;
drop policy if exists "Users manage own push_subscriptions" on public.push_subscriptions;

create policy "Users manage own clients" on public.clients
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users manage own projects" on public.projects
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users manage own invoices" on public.invoices
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users manage own studio_kv" on public.studio_kv
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users read own profile" on public.studio_profiles
    for select to authenticated
    using (auth.uid() = user_id);

create policy "Users manage own push_subscriptions" on public.push_subscriptions
    for all to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- =========================================================================
-- 8. REALTIME REPLICATION (Instant multi-device live sync)
-- =========================================================================
do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and tablename = 'clients'
    ) then
        alter publication supabase_realtime add table public.clients;
    end if;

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
-- 9. USER-SCOPED TRANSACTIONAL RPCS & ATOMIC SEQUENCE HELPERS
-- =========================================================================

-- Atomically increment (or initialize to 1) a user-scoped monthly invoice sequence key
create or replace function public.next_invoice_seq(p_seq_key text)
returns integer
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_seq integer;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    insert into public.studio_kv (user_id, key, value, updated_at)
    values (v_uid, p_seq_key, '1', now())
    on conflict (user_id, key) do update set
        value = (
            coalesce(nullif(regexp_replace(public.studio_kv.value, '[^0-9]', '', 'g'), ''), '0')::integer + 1
        )::text,
        updated_at = now()
    returning value::integer into v_seq;

    return v_seq;
end;
$$;

-- Atomically clear all rows owned by the authenticated user from public.clients
create or replace function public.clear_all_clients()
returns void
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    delete from public.clients where user_id = v_uid;
end;
$$;

-- Atomically replace all rows owned by the authenticated user in public.clients
create or replace function public.replace_all_clients(p_clients jsonb)
returns integer
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_rows jsonb := coalesce(p_clients, '[]'::jsonb);
    v_count integer := 0;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    delete from public.clients
    where user_id = v_uid
      and id not in (
        select r.id
        from jsonb_to_recordset(v_rows) as r(id text)
        where r.id is not null
    );

    insert into public.clients (
        id, user_id, name, company, email, phone, notes, created_at, updated_at
    )
    select
        r.id,
        v_uid,
        coalesce(r.name, ''),
        coalesce(r.company, ''),
        coalesce(r.email, ''),
        coalesce(r.phone, ''),
        coalesce(r.notes, ''),
        coalesce(r.created_at, (extract(epoch from now()) * 1000)::bigint),
        coalesce(r.updated_at, (extract(epoch from now()) * 1000)::bigint)
    from jsonb_to_recordset(v_rows) as r(
        id text,
        name text,
        company text,
        email text,
        phone text,
        notes text,
        created_at bigint,
        updated_at bigint
    )
    where r.id is not null
    on conflict (user_id, id) do update set
        name = excluded.name,
        company = excluded.company,
        email = excluded.email,
        phone = excluded.phone,
        notes = excluded.notes,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
    where public.clients.user_id = v_uid;

    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

-- Atomically clear all rows owned by the authenticated user from public.projects
create or replace function public.clear_all_projects()
returns void
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    delete from public.projects where user_id = v_uid;
end;
$$;

-- Atomically replace all rows owned by the authenticated user in public.projects
create or replace function public.replace_all_projects(p_projects jsonb)
returns integer
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_rows jsonb := coalesce(p_projects, '[]'::jsonb);
    v_count integer := 0;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    delete from public.projects
    where user_id = v_uid
      and id not in (
        select r.id
        from jsonb_to_recordset(v_rows) as r(id text)
        where r.id is not null
    );

    insert into public.projects (
        id, user_id, client_id, title, start_date, pending_date, end_date, deliverables,
        payment, expenses, expense_items, status,
        payment_records, created_at, updated_at
    )
    select
        r.id,
        v_uid,
        coalesce(r.client_id, ''),
        coalesce(r.title, ''),
        coalesce(r.start_date, ''),
        coalesce(r.pending_date, ''),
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
        client_id text,
        title text,
        start_date text,
        pending_date text,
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
    on conflict (user_id, id) do update set
        client_id = excluded.client_id,
        title = excluded.title,
        start_date = excluded.start_date,
        pending_date = excluded.pending_date,
        end_date = excluded.end_date,
        deliverables = excluded.deliverables,
        payment = excluded.payment,
        expenses = excluded.expenses,
        expense_items = excluded.expense_items,
        status = excluded.status,
        payment_records = excluded.payment_records,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
    where public.projects.user_id = v_uid;

    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

-- Atomically replace/upsert studio_kv and invoices rows owned by the authenticated user
create or replace function public.replace_invoice_kv(
    p_kv_rows jsonb,
    p_invoice_rows jsonb,
    p_replace_existing boolean default false
)
returns void
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_kv jsonb := coalesce(p_kv_rows, '[]'::jsonb);
    v_inv jsonb := coalesce(p_invoice_rows, '[]'::jsonb);
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    if coalesce(p_replace_existing, false) then
        delete from public.studio_kv where user_id = v_uid and key not in ('push:prefs', 'reminders:prefs');
        delete from public.invoices where user_id = v_uid;
    end if;

    insert into public.studio_kv (user_id, key, value, updated_at)
    select
        v_uid,
        r.key,
        coalesce(r.value, ''),
        coalesce(r.updated_at, now())
    from jsonb_to_recordset(v_kv) as r(
        key text,
        value text,
        updated_at timestamptz
    )
    where r.key is not null
      and r.key not in ('push:prefs', 'reminders:prefs')
    on conflict (user_id, key) do update set
        value = excluded.value,
        updated_at = excluded.updated_at;

    insert into public.invoices (
        id, user_id, client_id, date, bill_name, bill_company, bill_phone, bill_email,
        project, items, discount, advance, total, saved_at, updated_at
    )
    select
        r.id,
        v_uid,
        coalesce(r.client_id, ''),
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
        client_id text,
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
    on conflict (user_id, id) do update set
        client_id = excluded.client_id,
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
        updated_at = now()
    where public.invoices.user_id = v_uid;
end;
$$;

-- Atomically upsert a user-scoped studio_kv entry and optional normalized invoice row
create or replace function public.upsert_invoice_kv(
    p_key text,
    p_value text,
    p_invoice jsonb default null
)
returns void
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    insert into public.studio_kv (user_id, key, value, updated_at)
    values (v_uid, p_key, coalesce(p_value, ''), now())
    on conflict (user_id, key) do update set
        value = excluded.value,
        updated_at = excluded.updated_at;

    if p_invoice is not null and nullif(p_invoice->>'id', '') is not null then
        insert into public.invoices (
            id, user_id, client_id, date, bill_name, bill_company, bill_phone, bill_email,
            project, items, discount, advance, total, saved_at, updated_at
        )
        values (
            p_invoice->>'id',
            v_uid,
            coalesce(p_invoice->>'client_id', ''),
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
        on conflict (user_id, id) do update set
            client_id = excluded.client_id,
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
            updated_at = now()
        where public.invoices.user_id = v_uid;
    end if;
end;
$$;

-- Atomically delete a user-scoped studio_kv entry and optional normalized invoice row
create or replace function public.delete_invoice_kv(
    p_key text,
    p_invoice_id text default null
)
returns void
language plpgsql
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    delete from public.studio_kv where user_id = v_uid and key = p_key;
    if p_invoice_id is not null and p_invoice_id <> '' then
        delete from public.invoices where user_id = v_uid and id = p_invoice_id;
    end if;
end;
$$;

revoke all on function public.next_invoice_seq(text) from anon, public;
revoke all on function public.clear_all_clients() from anon, public;
revoke all on function public.replace_all_clients(jsonb) from anon, public;
revoke all on function public.clear_all_projects() from anon, public;
revoke all on function public.replace_all_projects(jsonb) from anon, public;
revoke all on function public.replace_invoice_kv(jsonb, jsonb, boolean) from anon, public;
revoke all on function public.upsert_invoice_kv(text, text, jsonb) from anon, public;
revoke all on function public.delete_invoice_kv(text, text) from anon, public;

grant execute on function public.next_invoice_seq(text) to authenticated, service_role;
grant execute on function public.clear_all_clients() to authenticated, service_role;
grant execute on function public.replace_all_clients(jsonb) to authenticated, service_role;
grant execute on function public.clear_all_projects() to authenticated, service_role;
grant execute on function public.replace_all_projects(jsonb) to authenticated, service_role;
grant execute on function public.replace_invoice_kv(jsonb, jsonb, boolean) to authenticated, service_role;
grant execute on function public.upsert_invoice_kv(text, text, jsonb) to authenticated, service_role;
grant execute on function public.delete_invoice_kv(text, text) to authenticated, service_role;

-- =========================================================================
-- 10. WEB PUSH DAILY DISPATCH IDEMPOTENCY LOG (Service-role only)
-- =========================================================================
create table if not exists public.push_dispatch_log (
    user_id uuid not null references auth.users(id) on delete cascade,
    project_id text not null,
    alert_type text not null,
    local_date text not null,
    created_at timestamptz not null default now(),
    primary key (user_id, project_id, alert_type, local_date)
);

alter table public.push_dispatch_log
    drop constraint if exists chk_push_dispatch_log_alert_type,
    add constraint chk_push_dispatch_log_alert_type
        check (alert_type in ('shoot', 'payment'));

alter table public.push_dispatch_log
    drop constraint if exists chk_push_dispatch_log_local_date,
    add constraint chk_push_dispatch_log_local_date
        check (local_date ~ '^\d{4}-\d{2}-\d{2}$');

create index if not exists idx_push_dispatch_log_user_date
    on public.push_dispatch_log(user_id, local_date);

revoke all on table public.push_dispatch_log from anon, public, authenticated;
grant all privileges on table public.push_dispatch_log to service_role;

alter table public.push_dispatch_log enable row level security;

-- =========================================================================
-- 11. AUTHENTICATION LOCKOUT THROTTLING (Service-role only)
-- =========================================================================
create table if not exists public.auth_lockouts (
    lock_key text primary key,
    failed_attempts integer not null default 0,
    first_failed_at timestamptz not null default now(),
    locked_until timestamptz,
    updated_at timestamptz not null default now()
);

drop index if exists public.idx_auth_lockouts_locked_until;
create index if not exists idx_auth_lockouts_updated_at
    on public.auth_lockouts(updated_at);

revoke all on table public.auth_lockouts from anon, public, authenticated;
grant all privileges on table public.auth_lockouts to service_role;

alter table public.auth_lockouts enable row level security;

create or replace function public.record_auth_failure(
    p_lock_key text,
    p_max_attempts integer default 5,
    p_window_seconds integer default 900,
    p_lockout_seconds integer default 900
)
returns table (
    failed_attempts integer,
    locked_until timestamptz,
    retry_after_seconds integer
)
language plpgsql
set search_path = public
as $$
declare
    v_now timestamptz := now();
    v_row public.auth_lockouts%rowtype;
begin
    insert into public.auth_lockouts (lock_key, failed_attempts, first_failed_at, locked_until, updated_at)
    values (
        p_lock_key,
        1,
        v_now,
        case when p_max_attempts <= 1 then v_now + make_interval(secs => p_lockout_seconds) else null end,
        v_now
    )
    on conflict (lock_key) do update set
        failed_attempts = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.failed_attempts
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then 1
            else public.auth_lockouts.failed_attempts + 1
        end,
        first_failed_at = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.first_failed_at
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then v_now
            else public.auth_lockouts.first_failed_at
        end,
        locked_until = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.locked_until
            when (
                case
                    when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                         or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                        then 1
                    else public.auth_lockouts.failed_attempts + 1
                end
            ) >= p_max_attempts
                then v_now + make_interval(secs => p_lockout_seconds)
            else null
        end,
        updated_at = v_now
    returning * into v_row;

    return query select
        v_row.failed_attempts,
        v_row.locked_until,
        case
            when v_row.locked_until is not null and v_row.locked_until > v_now
                then ceil(extract(epoch from (v_row.locked_until - v_now)))::integer
            else 0
        end;
end;
$$;

revoke all on function public.record_auth_failure(text, integer, integer, integer) from anon, public, authenticated;
grant execute on function public.record_auth_failure(text, integer, integer, integer) to service_role;

create or replace function public.reserve_auth_attempt(
    p_lock_key text,
    p_max_attempts integer default 5,
    p_window_seconds integer default 900,
    p_lockout_seconds integer default 900
)
returns table (
    failed_attempts integer,
    allowed boolean,
    locked_until timestamptz,
    retry_after_seconds integer
)
language plpgsql
set search_path = public
as $$
declare
    v_now timestamptz := now();
    v_row public.auth_lockouts%rowtype;
    v_was_locked boolean := false;
begin
    select (l.locked_until is not null and l.locked_until > v_now)
    into v_was_locked
    from public.auth_lockouts l
    where l.lock_key = p_lock_key
    for update;

    if coalesce(v_was_locked, false) then
        select * into v_row
        from public.auth_lockouts l
        where l.lock_key = p_lock_key;

        return query select
            v_row.failed_attempts,
            false,
            v_row.locked_until,
            greatest(1, ceil(extract(epoch from (v_row.locked_until - v_now)))::integer);
        return;
    end if;

    insert into public.auth_lockouts (lock_key, failed_attempts, first_failed_at, locked_until, updated_at)
    values (
        p_lock_key,
        1,
        v_now,
        case when p_max_attempts <= 1 then v_now + make_interval(secs => p_lockout_seconds) else null end,
        v_now
    )
    on conflict (lock_key) do update set
        failed_attempts = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.failed_attempts
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then 1
            else public.auth_lockouts.failed_attempts + 1
        end,
        first_failed_at = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.first_failed_at
            when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                 or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                then v_now
            else public.auth_lockouts.first_failed_at
        end,
        locked_until = case
            when public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until > v_now
                then public.auth_lockouts.locked_until
            when (
                case
                    when (public.auth_lockouts.locked_until is not null and public.auth_lockouts.locked_until <= v_now)
                         or public.auth_lockouts.first_failed_at < v_now - make_interval(secs => p_window_seconds)
                        then 1
                    else public.auth_lockouts.failed_attempts + 1
                end
            ) >= p_max_attempts
                then v_now + make_interval(secs => p_lockout_seconds)
            else null
        end,
        updated_at = v_now
    returning * into v_row;

    return query select
        v_row.failed_attempts,
        true,
        v_row.locked_until,
        case
            when v_row.locked_until is not null and v_row.locked_until > v_now
                then ceil(extract(epoch from (v_row.locked_until - v_now)))::integer
            else 0
        end;
end;
$$;

revoke all on function public.reserve_auth_attempt(text, integer, integer, integer) from anon, public, authenticated;
grant execute on function public.reserve_auth_attempt(text, integer, integer, integer) to service_role;

create or replace function public.prune_stale_auth_lockouts(
    p_max_age_seconds integer default 86400
)
returns integer
language plpgsql
set search_path = public
as $$
declare
    v_deleted integer := 0;
begin
    delete from public.auth_lockouts
    where updated_at < now() - make_interval(secs => greatest(60, coalesce(p_max_age_seconds, 86400)))
      and (locked_until is null or locked_until <= now());
    get diagnostics v_deleted = row_count;
    return v_deleted;
end;
$$;

revoke all on function public.prune_stale_auth_lockouts(integer) from anon, public, authenticated;
grant execute on function public.prune_stale_auth_lockouts(integer) to service_role;
