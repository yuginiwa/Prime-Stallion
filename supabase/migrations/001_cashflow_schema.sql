-- Prime Stallion Cash Flow Monitoring System — PostgreSQL Schema & Security Policies
-- Apply in Supabase SQL Editor (Project Region recommended: Singapore ap-southeast-1)
-- All monetary amounts are stored as exact integer centavos (BIGINT: 100 = PHP 1.00).

begin;

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. CORE TABLES
-- ============================================================================

create table if not exists public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  email text not null unique,
  role text not null default 'viewer' check (role in ('admin', 'encoder', 'viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 120),
  account_type text not null check (account_type in ('bank', 'ewallet', 'cash', 'retention')),
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9]{4}$'),
  opening_balance_cents bigint not null default 0,
  opening_date date not null default current_date,
  is_archived boolean not null default false,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cf_projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 2 and 32),
  name text not null check (char_length(trim(name)) between 2 and 160),
  portfolio_slug text check (portfolio_slug is null or char_length(trim(portfolio_slug)) <= 100),
  client_name text not null default '' check (char_length(client_name) <= 160),
  location text not null default '' check (char_length(location) <= 160),
  project_type text not null check (project_type in ('build', 'renovate', 'commercial', 'develop', 'landscape', 'overhead')),
  status text not null default 'active' check (status in ('active', 'completed', 'on_hold')),
  contract_amount_cents bigint not null default 0 check (contract_amount_cents >= 0),
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  retention_pct numeric(5, 2) not null default 0 check (retention_pct >= 0 and retention_pct <= 50),
  start_date date,
  target_end_date date,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  kind text not null check (kind in ('inflow', 'outflow')),
  cost_group text not null check (cost_group in ('revenue', 'direct_project', 'overhead', 'tax_gov')),
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  unique (name, kind)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  txn_date date not null,
  due_date date,
  txn_type text not null check (txn_type in ('inflow', 'outflow', 'transfer')),
  status text not null default 'cleared' check (status in ('cleared', 'pending', 'void')),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 9000000000000),
  account_id uuid not null references public.accounts (id) on delete restrict,
  counterpart_account_id uuid references public.accounts (id) on delete restrict,
  project_id uuid references public.cf_projects (id) on delete restrict,
  category_id uuid references public.categories (id) on delete restrict,
  payment_method text not null default 'bank_transfer' check (payment_method in ('cash', 'bank_transfer', 'check_pdc', 'gcash', 'other')),
  reference_no text not null default '' check (char_length(reference_no) <= 80),
  counterparty text not null default '' check (char_length(counterparty) <= 160),
  description text not null check (char_length(trim(description)) between 2 and 500),
  receipt_path text check (receipt_path is null or char_length(receipt_path) <= 260),
  void_reason text check (void_reason is null or char_length(trim(void_reason)) <= 300),
  created_by uuid not null references public.user_profiles (id),
  voided_by uuid references public.user_profiles (id),
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_transfer_counterpart check (
    (txn_type = 'transfer' and counterpart_account_id is not null and counterpart_account_id <> account_id and category_id is null)
    or
    (txn_type in ('inflow', 'outflow') and counterpart_account_id is null and category_id is not null)
  ),
  constraint chk_void_reason check (
    status <> 'void' or (void_reason is not null and char_length(trim(void_reason)) >= 3)
  )
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.user_profiles (id),
  action text not null check (action in ('create', 'update', 'clear', 'void', 'export', 'role_change', 'account_change', 'project_change')),
  entity_table text not null check (char_length(entity_table) <= 64),
  entity_id text not null check (char_length(entity_id) <= 80),
  before_data jsonb,
  after_data jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_transactions_date on public.transactions (txn_date desc, created_at desc);
create index if not exists idx_transactions_status_due on public.transactions (status, due_date);
create index if not exists idx_transactions_project on public.transactions (project_id) where project_id is not null;
create index if not exists idx_transactions_account on public.transactions (account_id);
create index if not exists idx_transactions_counterpart on public.transactions (counterpart_account_id) where counterpart_account_id is not null;
create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc);

-- ============================================================================
-- 3. HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

create or replace function public.cf_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated on public.user_profiles;
create trigger trg_user_profiles_updated before update on public.user_profiles
for each row execute function public.cf_touch_updated_at();

drop trigger if exists trg_accounts_updated on public.accounts;
create trigger trg_accounts_updated before update on public.accounts
for each row execute function public.cf_touch_updated_at();

drop trigger if exists trg_cf_projects_updated on public.cf_projects;
create trigger trg_cf_projects_updated before update on public.cf_projects
for each row execute function public.cf_touch_updated_at();

drop trigger if exists trg_transactions_updated on public.transactions;
create trigger trg_transactions_updated before update on public.transactions
for each row execute function public.cf_touch_updated_at();

-- Prevent direct hard-deletion of transactions to guarantee financial audit integrity
create or replace function public.cf_prevent_txn_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Transactions cannot be deleted. Mark the entry as void with a void_reason instead.';
end;
$$;

drop trigger if exists trg_prevent_txn_delete on public.transactions;
create trigger trg_prevent_txn_delete before delete on public.transactions
for each row execute function public.cf_prevent_txn_delete();

-- Automatically mirror invited auth.users into user_profiles
create or replace function public.cf_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  default_name text;
begin
  default_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'Team Member'), '@', 1)
  );
  insert into public.user_profiles (id, full_name, email, role, is_active)
  values (new.id, default_name, lower(coalesce(new.email, '')), 'viewer', true)
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.cf_handle_new_user();

-- Automatic immutable audit trail for transactions
create or replace function public.cf_audit_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  act text;
begin
  if tg_op = 'INSERT' then
    act := 'create';
    insert into public.audit_logs (actor_id, action, entity_table, entity_id, before_data, after_data)
    values (coalesce(auth.uid(), new.created_by), act, 'transactions', new.id::text, null, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status <> 'void' and new.status = 'void' then
      act := 'void';
    elsif old.status = 'pending' and new.status = 'cleared' then
      act := 'clear';
    else
      act := 'update';
    end if;
    insert into public.audit_logs (actor_id, action, entity_table, entity_id, before_data, after_data)
    values (coalesce(auth.uid(), new.voided_by, new.created_by), act, 'transactions', new.id::text, to_jsonb(old), to_jsonb(new));
    return new;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_audit_transactions on public.transactions;
create trigger trg_audit_transactions
after insert or update on public.transactions
for each row execute function public.cf_audit_transaction();

-- Role helper functions for RLS (SECURITY DEFINER avoids recursive RLS evaluation)
create or replace function public.cf_is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and is_active = true
  );
$$;

create or replace function public.cf_current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.user_profiles
  where id = auth.uid() and is_active = true
  limit 1;
$$;

create or replace function public.cf_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.cf_current_role() = 'admin';
$$;

create or replace function public.cf_can_encode()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.cf_current_role() in ('admin', 'encoder');
$$;

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (DEFAULT DENY FOR ANON)
-- ============================================================================

revoke all on public.user_profiles, public.accounts, public.cf_projects, public.categories, public.transactions, public.audit_logs from anon;

alter table public.user_profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.cf_projects enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.audit_logs enable row level security;

-- user_profiles: users can read themselves; admins can read & update all
drop policy if exists "profiles_select_self_or_admin" on public.user_profiles;
create policy "profiles_select_self_or_admin" on public.user_profiles
for select to authenticated
using (id = auth.uid() or public.cf_is_admin());

drop policy if exists "profiles_update_admin_only" on public.user_profiles;
create policy "profiles_update_admin_only" on public.user_profiles
for update to authenticated
using (public.cf_is_admin())
with check (public.cf_is_admin());

-- accounts: all active members can view; only admins can insert/update
drop policy if exists "accounts_select_active" on public.accounts;
create policy "accounts_select_active" on public.accounts
for select to authenticated
using (public.cf_is_active_member());

drop policy if exists "accounts_write_admin" on public.accounts;
create policy "accounts_write_admin" on public.accounts
for all to authenticated
using (public.cf_is_admin())
with check (public.cf_is_admin());

-- cf_projects: active members read; admins & encoders create/update
drop policy if exists "projects_select_active" on public.cf_projects;
create policy "projects_select_active" on public.cf_projects
for select to authenticated
using (public.cf_is_active_member());

drop policy if exists "projects_insert_encode" on public.cf_projects;
create policy "projects_insert_encode" on public.cf_projects
for insert to authenticated
with check (public.cf_can_encode());

drop policy if exists "projects_update_admin" on public.cf_projects;
create policy "projects_update_admin" on public.cf_projects
for update to authenticated
using (public.cf_is_admin())
with check (public.cf_is_admin());

-- categories: active members read; admins manage
drop policy if exists "categories_select_active" on public.categories;
create policy "categories_select_active" on public.categories
for select to authenticated
using (public.cf_is_active_member());

drop policy if exists "categories_write_admin" on public.categories;
create policy "categories_write_admin" on public.categories
for all to authenticated
using (public.cf_is_admin())
with check (public.cf_is_admin());

-- transactions: active members read; admins & encoders insert;
-- encoders may clear their own pending entries or update pending; only admins may void or edit cleared entries.
drop policy if exists "txns_select_active" on public.transactions;
create policy "txns_select_active" on public.transactions
for select to authenticated
using (public.cf_is_active_member());

drop policy if exists "txns_insert_encode" on public.transactions;
create policy "txns_insert_encode" on public.transactions
for insert to authenticated
with check (
  public.cf_can_encode()
  and created_by = auth.uid()
  and status in ('cleared', 'pending')
);

drop policy if exists "txns_update_admin" on public.transactions;
create policy "txns_update_admin" on public.transactions
for update to authenticated
using (public.cf_is_admin())
with check (public.cf_is_admin());

drop policy if exists "txns_update_encoder_pending" on public.transactions;
create policy "txns_update_encoder_pending" on public.transactions
for update to authenticated
using (
  public.cf_current_role() = 'encoder'
  and created_by = auth.uid()
  and status = 'pending'
)
with check (
  public.cf_current_role() = 'encoder'
  and created_by = auth.uid()
  and status in ('pending', 'cleared')
);

-- audit_logs: admins read; active members may append export/account/project events; ZERO update/delete!
drop policy if exists "audit_select_admin" on public.audit_logs;
create policy "audit_select_admin" on public.audit_logs
for select to authenticated
using (public.cf_is_admin());

drop policy if exists "audit_insert_active" on public.audit_logs;
create policy "audit_insert_active" on public.audit_logs
for insert to authenticated
with check (public.cf_is_active_member() and actor_id = auth.uid());

-- ============================================================================
-- 5. PRIVATE RECEIPT STORAGE BUCKET
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cashflow-receipts',
  'cashflow-receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

drop policy if exists "receipts_select_active" on storage.objects;
create policy "receipts_select_active" on storage.objects
for select to authenticated
using (bucket_id = 'cashflow-receipts' and public.cf_is_active_member());

drop policy if exists "receipts_insert_encode" on storage.objects;
create policy "receipts_insert_encode" on storage.objects
for insert to authenticated
with check (bucket_id = 'cashflow-receipts' and public.cf_can_encode());

drop policy if exists "receipts_delete_admin" on storage.objects;
create policy "receipts_delete_admin" on storage.objects
for delete to authenticated
using (bucket_id = 'cashflow-receipts' and public.cf_is_admin());

-- ============================================================================
-- 6. SEED DEFAULT CONSTRUCTION CATEGORIES & OVERHEAD COST CENTER
-- ============================================================================

insert into public.categories (name, kind, cost_group, sort_order) values
  ('Client Downpayment', 'inflow', 'revenue', 10),
  ('Progress Billing', 'inflow', 'revenue', 20),
  ('Change Order / Variation', 'inflow', 'revenue', 30),
  ('Retention Release', 'inflow', 'revenue', 40),
  ('Owner Capital Injection', 'inflow', 'revenue', 50),
  ('Other Inflow', 'inflow', 'revenue', 60),
  ('Materials & Hardware', 'outflow', 'direct_project', 110),
  ('Site Labor & Payroll', 'outflow', 'direct_project', 120),
  ('Subcontractor Progress Payment', 'outflow', 'direct_project', 130),
  ('Equipment Rental & Fuel', 'outflow', 'direct_project', 140),
  ('Delivery & Hauling', 'outflow', 'direct_project', 150),
  ('Permits, HOA Bonds & Plans', 'outflow', 'direct_project', 160),
  ('Admin & Engineering Salaries', 'outflow', 'overhead', 210),
  ('Office Rent & Utilities', 'outflow', 'overhead', 220),
  ('Tools & Equipment Purchase', 'outflow', 'overhead', 230),
  ('Marketing & Site Visits', 'outflow', 'overhead', 240),
  ('Professional & Accounting Fees', 'outflow', 'overhead', 250),
  ('BIR Taxes & Filings', 'outflow', 'tax_gov', 310),
  ('SSS / PhilHealth / Pag-IBIG', 'outflow', 'tax_gov', 320)
on conflict (name, kind) do nothing;

insert into public.cf_projects (code, name, client_name, location, project_type, status, contract_amount_cents, budget_cents, retention_pct)
values (
  'PS-OVERHEAD',
  'Company Overhead & Operations',
  'Prime Stallion Internal',
  'Dasmariñas, Cavite',
  'overhead',
  'active',
  0,
  0,
  0
)
on conflict (code) do nothing;

commit;
