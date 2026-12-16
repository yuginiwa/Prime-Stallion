-- Prime Stallion Cash Flow Monitoring System — v2 Workflow Migration
-- Incremental, non-destructive upgrade on top of 001_cashflow_schema.sql.
-- Adds: project_accounts, wallet_requests, transaction_drafts, open_items,
-- item_settlements, project_change_orders, project_memberships, distinct clearing
-- and expected dates, idempotent submission keys, and atomic settlement RPC.

begin;

-- ============================================================================
-- 1. EXTEND EXISTING TABLES (NON-DESTRUCTIVE)
-- ============================================================================

alter table public.accounts
  add column if not exists dedicated_project_id uuid references public.cf_projects (id) on delete set null,
  add column if not exists custodian text not null default '' check (char_length(custodian) <= 120);

alter table public.transactions
  add column if not exists expected_date date,
  add column if not exists cleared_date date,
  add column if not exists submission_key text check (submission_key is null or char_length(submission_key) <= 120),
  add column if not exists replaces_transaction_id uuid references public.transactions (id) on delete set null,
  add column if not exists is_capital_or_financing boolean not null default false;

-- Backfill cleared_date for existing cleared postings so historical reports stay consistent
update public.transactions
set cleared_date = txn_date
where status = 'cleared' and cleared_date is null;

-- Enforce idempotent submission retries per user (A10, A14)
create unique index if not exists idx_transactions_idempotency
  on public.transactions (created_by, submission_key)
  where submission_key is not null;

create index if not exists idx_transactions_cleared_date
  on public.transactions (cleared_date desc)
  where status = 'cleared';

create index if not exists idx_transactions_expected_date
  on public.transactions (expected_date)
  where status = 'pending';

-- Expand audit_logs allowed action types safely
alter table public.audit_logs drop constraint if exists audit_logs_action_check;
alter table public.audit_logs add constraint audit_logs_action_check
  check (action in (
    'create', 'update', 'clear', 'void', 'export', 'role_change',
    'account_change', 'project_change', 'wallet_request',
    'settlement', 'retention_release', 'reschedule', 'change_order'
  ));

-- Prevent archiving an account that still holds a non-zero cleared balance or unresolved pending entries (A11)
create or replace function public.cf_guard_account_archive()
returns trigger
language plpgsql
as $$
declare
  bal bigint;
  pending_cnt integer;
begin
  if old.is_archived = false and new.is_archived = true then
    select new.opening_balance_cents
      + coalesce(sum(case
          when status = 'cleared' and txn_type = 'inflow' and account_id = new.id then amount_cents
          when status = 'cleared' and txn_type = 'outflow' and account_id = new.id then -amount_cents
          when status = 'cleared' and txn_type = 'transfer' and account_id = new.id then -amount_cents
          when status = 'cleared' and txn_type = 'transfer' and counterpart_account_id = new.id then amount_cents
          else 0
        end), 0)
    into bal
    from public.transactions
    where account_id = new.id or counterpart_account_id = new.id;

    select count(*)
    into pending_cnt
    from public.transactions
    where status = 'pending' and (account_id = new.id or counterpart_account_id = new.id);

    if bal <> 0 then
      raise exception 'Cannot archive an account with a non-zero cleared balance (current centavos: %).', bal;
    end if;
    if pending_cnt > 0 then
      raise exception 'Cannot archive an account with % unresolved pending movement(s).', pending_cnt;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_account_archive on public.accounts;
create trigger trg_guard_account_archive
before update on public.accounts
for each row execute function public.cf_guard_account_archive();

-- ============================================================================
-- 2. PROJECT <-> ACCOUNT LINKS & WALLET SETUP REQUESTS
-- ============================================================================

create table if not exists public.project_accounts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.cf_projects (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete restrict,
  is_default_collection boolean not null default false,
  is_default_expense boolean not null default false,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (project_id, account_id)
);

create index if not exists idx_project_accounts_project on public.project_accounts (project_id);

create table if not exists public.wallet_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.cf_projects (id) on delete cascade,
  requested_by uuid not null references public.user_profiles (id),
  wallet_name text not null check (char_length(trim(wallet_name)) between 2 and 120),
  custodian text not null default '' check (char_length(custodian) <= 120),
  fund_from_account_id uuid references public.accounts (id) on delete set null,
  proposed_transfer_cents bigint not null default 0 check (proposed_transfer_cents >= 0 and proposed_transfer_cents <= 9000000000000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_by uuid references public.user_profiles (id),
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  decision_at timestamptz,
  created_account_id uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_requests_status on public.wallet_requests (status, created_at desc);

-- ============================================================================
-- 3. DRAFT ENTRIES (ISOLATED FROM POSTED LEDGER)
-- ============================================================================

create table if not exists public.transaction_drafts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.user_profiles (id) on delete cascade,
  title text not null default 'Untitled draft' check (char_length(title) <= 160),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_transaction_drafts_updated on public.transaction_drafts;
create trigger trg_transaction_drafts_updated before update on public.transaction_drafts
for each row execute function public.cf_touch_updated_at();

-- ============================================================================
-- 4. OPEN ITEMS (BILLINGS, SUPPLIER BILLS, COMMITMENTS) & PARTIAL SETTLEMENTS
-- ============================================================================

create table if not exists public.open_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.cf_projects (id) on delete restrict,
  direction text not null check (direction in ('receivable', 'payable')),
  item_kind text not null check (item_kind in ('billing', 'supplier_bill', 'commitment', 'payroll', 'other')),
  title text not null check (char_length(trim(title)) between 2 and 200),
  counterparty text not null default '' check (char_length(counterparty) <= 160),
  reference_no text not null default '' check (char_length(reference_no) <= 80),
  gross_amount_cents bigint not null check (gross_amount_cents > 0 and gross_amount_cents <= 9000000000000),
  retention_withheld_cents bigint not null default 0 check (retention_withheld_cents >= 0 and retention_withheld_cents <= gross_amount_cents),
  retention_released_cents bigint not null default 0 check (retention_released_cents >= 0 and retention_released_cents <= retention_withheld_cents),
  due_date date not null,
  expected_date date,
  is_cancelled boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_open_items_project on public.open_items (project_id);
create index if not exists idx_open_items_due on public.open_items (due_date) where is_cancelled = false;

drop trigger if exists trg_open_items_updated on public.open_items;
create trigger trg_open_items_updated before update on public.open_items
for each row execute function public.cf_touch_updated_at();

create table if not exists public.item_settlements (
  id uuid primary key default gen_random_uuid(),
  open_item_id uuid not null references public.open_items (id) on delete restrict,
  transaction_id uuid not null references public.transactions (id) on delete restrict,
  allocated_cents bigint not null check (allocated_cents > 0 and allocated_cents <= 9000000000000),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (open_item_id, transaction_id)
);

create index if not exists idx_item_settlements_item on public.item_settlements (open_item_id);
create index if not exists idx_item_settlements_txn on public.item_settlements (transaction_id);

-- Atomic settlement RPC: locks open_item FOR UPDATE to prevent concurrent over-allocation
create or replace function public.cf_allocate_settlement(
  p_open_item_id uuid,
  p_transaction_id uuid,
  p_allocated_cents bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_txn record;
  v_already_settled bigint;
  v_txn_allocated bigint;
  v_net_collectible bigint;
  v_settlement_id uuid;
begin
  if not public.cf_can_encode() then
    raise exception 'Insufficient permissions to record a settlement.';
  end if;

  if p_allocated_cents is null or p_allocated_cents <= 0 then
    raise exception 'Allocated settlement amount must be positive.';
  end if;

  select * into v_item
  from public.open_items
  where id = p_open_item_id and is_cancelled = false
  for update;

  if not found then
    raise exception 'Open item not found or cancelled.';
  end if;

  select * into v_txn
  from public.transactions
  where id = p_transaction_id and status = 'cleared'
  for update;

  if not found then
    raise exception 'Only cleared transactions can settle an open item.';
  end if;

  if (v_item.direction = 'receivable' and v_txn.txn_type <> 'inflow')
     or (v_item.direction = 'payable' and v_txn.txn_type <> 'outflow') then
    raise exception 'Transaction direction does not match open item direction.';
  end if;

  v_net_collectible := v_item.gross_amount_cents - (v_item.retention_withheld_cents - v_item.retention_released_cents);

  select coalesce(sum(s.allocated_cents), 0)
  into v_already_settled
  from public.item_settlements s
  join public.transactions t on t.id = s.transaction_id
  where s.open_item_id = p_open_item_id
    and t.status = 'cleared';

  if v_already_settled + p_allocated_cents > v_net_collectible then
    raise exception 'Settlement exceeds remaining unpaid balance on this item.';
  end if;

  select coalesce(sum(s.allocated_cents), 0)
  into v_txn_allocated
  from public.item_settlements s
  where s.transaction_id = p_transaction_id;

  if v_txn_allocated + p_allocated_cents > v_txn.amount_cents then
    raise exception 'Allocation exceeds unallocated payment amount.';
  end if;

  insert into public.item_settlements (open_item_id, transaction_id, allocated_cents, created_by)
  values (p_open_item_id, p_transaction_id, p_allocated_cents, auth.uid())
  returning id into v_settlement_id;

  insert into public.audit_logs (actor_id, action, entity_table, entity_id, after_data)
  values (
    auth.uid(),
    'settlement',
    'item_settlements',
    v_settlement_id::text,
    jsonb_build_object(
      'open_item_id', p_open_item_id,
      'transaction_id', p_transaction_id,
      'allocated_cents', p_allocated_cents
    )
  );

  return v_settlement_id;
end;
$$;

-- ============================================================================
-- 5. CHANGE ORDERS & OPTIONAL EXPLICIT PROJECT MEMBERSHIPS
-- ============================================================================

create table if not exists public.project_change_orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.cf_projects (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 200),
  contract_delta_cents bigint not null default 0,
  budget_delta_cents bigint not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_by uuid references public.user_profiles (id),
  approved_at timestamptz,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.project_memberships (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.cf_projects (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

-- ============================================================================
-- 6. ROW-LEVEL SECURITY FOR ALL NEW TABLES
-- ============================================================================

revoke all on public.project_accounts, public.wallet_requests, public.transaction_drafts,
  public.open_items, public.item_settlements, public.project_change_orders, public.project_memberships from anon;

alter table public.project_accounts enable row level security;
alter table public.wallet_requests enable row level security;
alter table public.transaction_drafts enable row level security;
alter table public.open_items enable row level security;
alter table public.item_settlements enable row level security;
alter table public.project_change_orders enable row level security;
alter table public.project_memberships enable row level security;

-- project_accounts
drop policy if exists "project_accounts_select_active" on public.project_accounts;
create policy "project_accounts_select_active" on public.project_accounts
for select to authenticated using (public.cf_is_active_member());

drop policy if exists "project_accounts_write_encode" on public.project_accounts;
create policy "project_accounts_write_encode" on public.project_accounts
for all to authenticated using (public.cf_can_encode()) with check (public.cf_can_encode());

-- wallet_requests
drop policy if exists "wallet_requests_select_active" on public.wallet_requests;
create policy "wallet_requests_select_active" on public.wallet_requests
for select to authenticated using (public.cf_is_admin() or requested_by = auth.uid());

drop policy if exists "wallet_requests_insert_encode" on public.wallet_requests;
create policy "wallet_requests_insert_encode" on public.wallet_requests
for insert to authenticated with check (public.cf_can_encode() and requested_by = auth.uid() and status = 'pending');

drop policy if exists "wallet_requests_update_admin" on public.wallet_requests;
create policy "wallet_requests_update_admin" on public.wallet_requests
for update to authenticated using (public.cf_is_admin()) with check (public.cf_is_admin());

-- transaction_drafts (private per user)
drop policy if exists "drafts_own_all" on public.transaction_drafts;
create policy "drafts_own_all" on public.transaction_drafts
for all to authenticated
using (public.cf_can_encode() and created_by = auth.uid())
with check (public.cf_can_encode() and created_by = auth.uid());

-- open_items
drop policy if exists "open_items_select_active" on public.open_items;
create policy "open_items_select_active" on public.open_items
for select to authenticated using (public.cf_is_active_member());

drop policy if exists "open_items_insert_encode" on public.open_items;
create policy "open_items_insert_encode" on public.open_items
for insert to authenticated with check (public.cf_can_encode() and created_by = auth.uid());

drop policy if exists "open_items_update_encode" on public.open_items;
create policy "open_items_update_encode" on public.open_items
for update to authenticated using (public.cf_can_encode()) with check (public.cf_can_encode());

-- item_settlements
drop policy if exists "settlements_select_active" on public.item_settlements;
create policy "settlements_select_active" on public.item_settlements
for select to authenticated using (public.cf_is_active_member());

drop policy if exists "settlements_insert_encode" on public.item_settlements;
create policy "settlements_insert_encode" on public.item_settlements
for insert to authenticated with check (public.cf_can_encode() and created_by = auth.uid());

-- project_change_orders
drop policy if exists "change_orders_select_active" on public.project_change_orders;
create policy "change_orders_select_active" on public.project_change_orders
for select to authenticated using (public.cf_is_active_member());

drop policy if exists "change_orders_insert_encode" on public.project_change_orders;
create policy "change_orders_insert_encode" on public.project_change_orders
for insert to authenticated with check (public.cf_can_encode() and created_by = auth.uid());

drop policy if exists "change_orders_update_admin" on public.project_change_orders;
create policy "change_orders_update_admin" on public.project_change_orders
for update to authenticated using (public.cf_is_admin()) with check (public.cf_is_admin());

-- project_memberships
drop policy if exists "memberships_select_self_or_admin" on public.project_memberships;
create policy "memberships_select_self_or_admin" on public.project_memberships
for select to authenticated using (user_id = auth.uid() or public.cf_is_admin());

drop policy if exists "memberships_write_admin" on public.project_memberships;
create policy "memberships_write_admin" on public.project_memberships
for all to authenticated using (public.cf_is_admin()) with check (public.cf_is_admin());

commit;
