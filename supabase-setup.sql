-- Ehsan KGS Hardware — Supabase setup (run this whole file once, top to bottom,
-- in Supabase Dashboard > SQL Editor, role: postgres). Safe to re-run.
reset role;

create extension if not exists pgcrypto;

-- Schema access for the API roles. Without USAGE on public, PostgREST
-- reports: permission denied for table profiles (and every other table).
grant usage on schema public to anon, authenticated, service_role;

-- ============ Profiles / roles ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'sales_operator'
    check (role in ('admin','manager','accountant','sales_operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Table grants immediately (not only at the end of the file), so a partial
-- run can never leave profiles unreadable: RLS policies do not replace
-- table-level GRANTs, and missing grants = "permission denied for table".
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- PORTAL STYLE: there is NO public signup in the app (login only).
-- The FIRST account is created directly in Supabase Dashboard >
-- Authentication > Users and becomes admin. After that, the Admin creates
-- every new account inside the app: Settings & Radar > Users & Roles >
-- Create New Account (server API route, SUPABASE_SERVICE_ROLE_KEY env).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email,''),
    coalesce(new.raw_user_meta_data->>'full_name',''),
    case when not exists (select 1 from public.profiles) then 'admin' else 'sales_operator' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for Auth users that were created BEFORE this SQL ran
-- (oldest account becomes admin if no admin exists yet).
insert into public.profiles (id, email, full_name, role)
select u.id, coalesce(u.email,''), coalesce(u.raw_user_meta_data->>'full_name',''),
  case when not exists (select 1 from public.profiles where role='admin')
        and u.id = (select id from auth.users order by created_at limit 1)
       then 'admin' else 'sales_operator' end
from auth.users u
on conflict (id) do nothing;

create or replace function public.current_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

-- Helper functions run inside RLS policies as the authenticated role, so
-- that role needs EXECUTE. handle_new_user is trigger-only (security
-- definer, owned by postgres) and must not be callable by API roles.
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.current_role() to authenticated, service_role;
grant execute on function public.is_active_user() to authenticated, service_role;

-- ============ Business tables ============
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  unit text not null default 'pcs',
  opening_qty numeric not null default 0,
  min_qty numeric not null default 0,
  buy_price numeric not null default 0,
  sell_price numeric not null default 0,
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  entry_date date,
  party text not null default '',
  product_id uuid references public.products(id) on delete set null,
  qty numeric not null default 0,
  rate numeric not null default 0,
  paid numeric not null default 0,
  due_date date,
  cheque_date date,
  note text not null default '',
  invoice_no text not null default '',
  address text not null default '',
  sale_type text not null default '',
  previous_balance numeric not null default 0,
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  entry_date date,
  vendor text not null default '',
  product_id uuid references public.products(id) on delete set null,
  qty numeric not null default 0,
  rate numeric not null default 0,
  paid numeric not null default 0,
  due_date date,
  cheque_date date,
  note text not null default '',
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.receivables (
  id uuid primary key default gen_random_uuid(),
  entry_date date,
  party text not null default '',
  amount numeric not null default 0,
  received numeric not null default 0,
  due_date date,
  cheque_date date,
  note text not null default '',
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payables (
  id uuid primary key default gen_random_uuid(),
  entry_date date,
  vendor text not null default '',
  amount numeric not null default 0,
  paid numeric not null default 0,
  due_date date,
  cheque_date date,
  note text not null default '',
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  role text not null default '',
  phone text not null default '',
  salary numeric not null default 0,
  advance numeric not null default 0,
  join_date date,
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ Party ledgers (customers / vendors) ============
-- One row per customer/vendor. Sales, purchases, receivables and payables
-- join the ledger by party name; manual debit/credit entries join by id.
create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  party_type text not null default 'customer'
    check (party_type in ('customer','vendor','both')),
  phone text not null default '',
  address text not null default '',
  opening_balance numeric not null default 0 check (opening_balance >= 0),
  opening_type text not null default 'debit'
    check (opening_type in ('debit','credit')),
  opening_date date,
  note text not null default '',
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.parties to authenticated;
grant all on public.parties to service_role;
create unique index if not exists parties_name_unique_idx
  on public.parties (lower(btrim(name))) where btrim(name) <> '';

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  entry_date date,
  description text not null default '',
  debit numeric not null default 0 check (debit >= 0),
  credit numeric not null default 0 check (credit >= 0),
  note text not null default '',
  client_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (debit > 0 or credit > 0)
);
grant select, insert, update, delete on public.ledger_entries to authenticated;
grant all on public.ledger_entries to service_role;
create index if not exists ledger_entries_party_idx on public.ledger_entries(party_id, entry_date);

-- Backfill parties from names already used in sales/purchases/receivables/
-- payables, so every existing customer/vendor gets a ledger immediately.
insert into public.parties (name, party_type, address, opening_type, client_key)
select
  max(name),
  case when bool_or(is_customer) and bool_or(is_vendor) then 'both'
       when bool_or(is_vendor) then 'vendor' else 'customer' end,
  coalesce(max(address), ''),
  case when bool_or(is_vendor) and not bool_or(is_customer) then 'credit' else 'debit' end,
  'parties:auto:' || lower(btrim(max(name)))
from (
  select party as name, true as is_customer, false as is_vendor, address from public.sales
  union all select party, true, false, '' from public.receivables
  union all select vendor, false, true, '' from public.purchases
  union all select vendor, false, true, '' from public.payables
) names
where btrim(name) <> ''
group by lower(btrim(name))
on conflict do nothing;

create table if not exists public.business_settings (
  id int primary key check (id = 1),
  business_name text not null default 'Ehsan KGS Hardware',
  owner text not null default '',
  phone text not null default '0554808273',
  address text not null default 'Gujranwala',
  updated_at timestamptz not null default now()
);

insert into public.business_settings (id) values (1) on conflict (id) do nothing;

create index if not exists sales_entry_date_idx on public.sales(entry_date);
create index if not exists sales_invoice_no_idx on public.sales(invoice_no);
create index if not exists purchases_entry_date_idx on public.purchases(entry_date);
create index if not exists receivables_due_idx on public.receivables(due_date);
create index if not exists payables_due_idx on public.payables(due_date);

grant select, insert, update, delete on
  public.products, public.parties, public.ledger_entries, public.sales,
  public.purchases, public.receivables, public.payables, public.employees,
  public.business_settings
  to authenticated;
grant all on
  public.products, public.parties, public.ledger_entries, public.sales,
  public.purchases, public.receivables, public.payables, public.employees,
  public.business_settings
  to service_role;

-- ============ Row Level Security ============
-- NOTE (permanent rule): Edit + Delete on every entry for every role.
-- All four roles can insert/update/delete business entries. Role limits are
-- only on profiles/settings administration and which screens the app shows.
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.purchases enable row level security;
alter table public.receivables enable row level security;
alter table public.payables enable row level security;
alter table public.employees enable row level security;
alter table public.parties enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.business_settings enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role() = 'admin');
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

do $$
declare t text;
begin
  foreach t in array array['products','parties','ledger_entries','sales','purchases','receivables','payables','employees']
  loop
    execute format('drop policy if exists %I_all on public.%I', t, t);
    execute format(
      'create policy %I_all on public.%I for all to authenticated using (public.is_active_user()) with check (public.is_active_user())',
      t, t);
  end loop;
end $$;

drop policy if exists settings_select on public.business_settings;
create policy settings_select on public.business_settings for select to authenticated
  using (public.is_active_user());
drop policy if exists settings_write on public.business_settings;
create policy settings_write on public.business_settings for all to authenticated
  using (public.current_role() in ('admin','manager'))
  with check (public.current_role() in ('admin','manager'));

-- ============ Grants, repeated at the end (RLS does not replace grants) ==
-- If you previously hit "permission denied for table profiles", re-running
-- this whole updated file fixes it: these grants are what was missing.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on
  public.profiles, public.products, public.parties, public.ledger_entries,
  public.sales, public.purchases, public.receivables, public.payables,
  public.employees, public.business_settings
  to authenticated;
grant all on
  public.profiles, public.products, public.parties, public.ledger_entries,
  public.sales, public.purchases, public.receivables, public.payables,
  public.employees, public.business_settings
  to service_role;
grant execute on function public.current_role() to authenticated, service_role;
grant execute on function public.is_active_user() to authenticated, service_role;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Make PostgREST pick up the new grants/policies immediately.
notify pgrst, 'reload schema';

-- ============ After running this file ============
-- 1. Turn OFF public signup: Authentication > Sign In / Providers (or
--    Settings) > disable "Allow new users to sign up". The app is login-only.
-- 2. Authentication > Users > Add user: create the ADMIN account FIRST
--    (email + password, tick Auto Confirm User). First account = admin.
-- 3. Login to the app as Admin > Settings & Radar > Users & Roles >
--    Create New Account: create Manager / Accountant / Sales Operator
--    accounts there (name, email, password, role). Edit name/role,
--    deactivate, send password reset, or delete access from the same list.
-- 4. Put NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and
--    SUPABASE_SERVICE_ROLE_KEY in Vercel env. The service_role key is a
--    SERVER-ONLY secret: no NEXT_PUBLIC_ prefix, never in browser code.
