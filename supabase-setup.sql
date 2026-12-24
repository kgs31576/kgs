-- Ehsan KGS Hardware — Supabase setup (run this whole file once, top to bottom,
-- in Supabase Dashboard > SQL Editor, role: postgres). Safe to re-run.
reset role;

create extension if not exists pgcrypto;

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

-- First user to sign up becomes admin; later users default to sales_operator.
-- Admin then changes roles in Table Editor > profiles (or Settings in app data).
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

create or replace function public.current_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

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
  foreach t in array array['products','sales','purchases','receivables','payables','employees']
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

-- ============ Grants (RLS does not replace table grants) ============
grant select, insert, update, delete on
  public.profiles, public.products, public.sales, public.purchases,
  public.receivables, public.payables, public.employees, public.business_settings
  to authenticated;
grant execute on function public.current_role() to authenticated;
grant execute on function public.is_active_user() to authenticated;

-- ============ After running this file ============
-- 1. Authentication > Users: create the 4 users (or use Sign up in the app).
--    The FIRST user created automatically becomes admin.
-- 2. Set the other roles, e.g.:
--    update public.profiles set role='manager'    where email='manager@example.com';
--    update public.profiles set role='accountant' where email='accountant@example.com';
--    update public.profiles set role='sales_operator' where email='sales@example.com';
-- 3. Put NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel env.
