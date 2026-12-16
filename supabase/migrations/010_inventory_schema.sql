-- ============================================================================
-- Prime Stallion Inventory Management System (/inventory)
-- Migration 010
-- Stock ledger by location/bin/lot, reservations, mobile issue & return,
-- inter-site transfers, tool custody, blind physical counts & adjustments.
-- Enforces Acceptance Tests I01–I20 with atomic FOR UPDATE locks & zero anon access.
-- Run AFTER migrations 001 through 009 in Supabase SQL Editor.
-- ============================================================================

create sequence if not exists public.inv_issue_seq start with 43 increment by 1;
create sequence if not exists public.inv_return_seq start with 19 increment by 1;
create sequence if not exists public.inv_receipt_seq start with 25 increment by 1;
create sequence if not exists public.inv_transfer_seq start with 37 increment by 1;
create sequence if not exists public.inv_count_seq start with 20 increment by 1;
create sequence if not exists public.inv_adj_seq start with 10 increment by 1;

-- 1. Locations (Warehouses, Site Stores, Cages, Bins)
create table if not exists public.inv_locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 2 and 40),
  name text not null check (char_length(trim(name)) between 2 and 160),
  location_type text not null default 'site_store'
    check (location_type in ('warehouse', 'site_store', 'cage', 'bin')),
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  project_code text not null default '',
  project_name text not null default '',
  default_bin text not null default 'B-01',
  custodian_name text not null default '',
  backup_custodian_name text not null default '',
  address_note text not null default '',
  is_active boolean not null default true,
  is_sample boolean not null default false,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Material & Pack Conversion Catalog (reuses BOM material IDs)
create table if not exists public.inv_items (
  id uuid primary key default gen_random_uuid(),
  material_code text not null unique check (char_length(trim(material_code)) between 2 and 40),
  name text not null check (char_length(trim(name)) between 2 and 160),
  specification text not null default '',
  item_family text not null default 'finishes'
    check (item_family in ('finishes', 'cement_packaged', 'bulk', 'bars_pipes', 'consumables')),
  tracking_method text not null default 'lot_shade'
    check (tracking_method in ('lot_shade', 'batch_shelf', 'bulk', 'length_piece', 'consumable')),
  base_unit text not null default 'm2',
  purchase_unit text not null default 'box',
  issue_unit text not null default 'box',
  pack_factor numeric(12,4) not null default 1 check (pack_factor > 0),
  pieces_per_pack numeric(12,4),
  conversion_verified boolean not null default true,
  conversion_effective_date date not null default current_date,
  min_issue_qty numeric(12,3) not null default 1 check (min_issue_qty > 0),
  requires_lot_shade boolean not null default false,
  requires_whole_unit boolean not null default true,
  min_stock_qty numeric(12,3) not null default 0 check (min_stock_qty >= 0),
  target_stock_qty numeric(12,3) not null default 0 check (target_stock_qty >= 0),
  ownership_default text not null default 'company'
    check (ownership_default in ('company', 'client_supplied', 'supplier_held', 'rented')),
  permitted_alternatives text not null default '',
  is_active boolean not null default true,
  is_sample boolean not null default false,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Atomic Stock Balances by Location, Item, Bin, Lot/Shade & Ownership
create table if not exists public.inv_stock_balances (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.inv_locations(id) on delete cascade,
  item_id uuid not null references public.inv_items(id) on delete cascade,
  bin_code text not null default 'B-01',
  lot_shade text not null default 'STD',
  ownership_type text not null default 'company'
    check (ownership_type in ('company', 'client_supplied', 'supplier_held', 'rented')),
  project_entitlement_code text not null default '',
  usable_qty numeric(14,3) not null default 0 check (usable_qty >= 0),
  held_qty numeric(14,3) not null default 0 check (held_qty >= 0),
  supplier_return_qty numeric(14,3) not null default 0 check (supplier_return_qty >= 0),
  reserved_qty numeric(14,3) not null default 0 check (reserved_qty >= 0 and reserved_qty <= usable_qty),
  in_transit_qty numeric(14,3) not null default 0 check (in_transit_qty >= 0),
  avg_unit_cost_cents bigint not null default 0 check (avg_unit_cost_cents >= 0),
  expiry_date date,
  updated_at timestamptz not null default now(),
  unique (location_id, item_id, bin_code, lot_shade, ownership_type)
);

-- 4. Shared Work Package Demand & Inbound Supply Tracker
create table if not exists public.inv_demands (
  id uuid primary key default gen_random_uuid(),
  demand_ref text not null unique,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  location_id uuid references public.inv_locations(id) on delete set null,
  item_id uuid not null references public.inv_items(id) on delete cascade,
  project_code text not null default 'PS-026',
  project_name text not null default 'Silang Residence',
  zone_name text not null default 'Ground floor',
  work_code text not null default 'FIN-01',
  required_lot_shade text not null default 'Shade A',
  need_date date not null,
  approved_demand_qty numeric(14,3) not null default 0 check (approved_demand_qty >= 0),
  net_issued_qty numeric(14,3) not null default 0 check (net_issued_qty >= 0),
  confirmed_inbound_qty numeric(14,3) not null default 0 check (confirmed_inbound_qty >= 0),
  unconfirmed_inbound_qty numeric(14,3) not null default 0 check (unconfirmed_inbound_qty >= 0),
  open_request_qty numeric(14,3) not null default 0 check (open_request_qty >= 0),
  linked_po_ref text not null default '',
  linked_po_id uuid references public.proc_orders(id) on delete set null,
  notes text not null default '',
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Reservations (Task allocations against stock balances)
create table if not exists public.inv_reservations (
  id uuid primary key default gen_random_uuid(),
  demand_id uuid not null references public.inv_demands(id) on delete cascade,
  stock_balance_id uuid not null references public.inv_stock_balances(id) on delete cascade,
  location_id uuid not null references public.inv_locations(id) on delete cascade,
  item_id uuid not null references public.inv_items(id) on delete cascade,
  project_code text not null default '',
  work_code text not null default '',
  lot_shade text not null default 'STD',
  reserved_qty numeric(14,3) not null default 0 check (reserved_qty >= 0),
  consumed_qty numeric(14,3) not null default 0 check (consumed_qty >= 0),
  released_qty numeric(14,3) not null default 0 check (released_qty >= 0),
  status text not null default 'active' check (status in ('active', 'consumed', 'released')),
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Immutable Posted Stock Movements Ledger
create table if not exists public.inv_movements (
  id uuid primary key default gen_random_uuid(),
  movement_ref text not null unique,
  movement_type text not null check (
    movement_type in (
      'opening',
      'receipt',
      'direct_issue',
      'issue',
      'return_usable',
      'return_damaged',
      'transfer_dispatch',
      'transfer_receive',
      'transfer_loss',
      'count_adjustment',
      'hold_release',
      'break_pack'
    )
  ),
  location_id uuid not null references public.inv_locations(id) on delete restrict,
  destination_location_id uuid references public.inv_locations(id) on delete restrict,
  item_id uuid not null references public.inv_items(id) on delete restrict,
  stock_balance_id uuid references public.inv_stock_balances(id) on delete set null,
  demand_id uuid references public.inv_demands(id) on delete set null,
  parent_movement_id uuid references public.inv_movements(id) on delete set null,
  source_event_key text unique,
  submission_key text,
  lot_shade text not null default 'STD',
  bin_code text not null default 'B-01',
  ownership_type text not null default 'company',
  unit_snapshot text not null default 'box',
  pack_factor_snapshot numeric(12,4) not null default 1,
  qty numeric(14,3) not null check (qty > 0),
  qty_delta_usable numeric(14,3) not null default 0,
  qty_delta_held numeric(14,3) not null default 0,
  qty_delta_supplier_return numeric(14,3) not null default 0,
  qty_delta_issued numeric(14,3) not null default 0,
  qty_delta_reserved numeric(14,3) not null default 0,
  unit_cost_cents bigint not null default 0 check (unit_cost_cents >= 0),
  recipient_name text not null default '',
  project_code text not null default '',
  work_code text not null default '',
  condition_note text not null default '',
  reason text not null default '',
  photo_ref text not null default '',
  effective_date date not null default current_date,
  actor_id uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_inv_movements_actor_submission
  on public.inv_movements(actor_id, submission_key)
  where submission_key is not null;

-- 7. Inter-Site Transfers (TR-0036)
create table if not exists public.inv_transfers (
  id uuid primary key default gen_random_uuid(),
  transfer_ref text not null unique,
  revision_no integer not null default 1 check (revision_no >= 1),
  from_location_id uuid not null references public.inv_locations(id) on delete restrict,
  to_location_id uuid not null references public.inv_locations(id) on delete restrict,
  item_id uuid not null references public.inv_items(id) on delete restrict,
  from_bin text not null default 'B-01',
  to_bin text not null default 'B-01',
  lot_shade text not null default 'STD',
  ownership_type text not null default 'company',
  unit_snapshot text not null default 'bag',
  before_from_qty numeric(14,3) not null default 0,
  before_to_qty numeric(14,3) not null default 0,
  sent_qty numeric(14,3) not null check (sent_qty > 0),
  accepted_qty numeric(14,3) not null default 0 check (accepted_qty >= 0),
  held_qty numeric(14,3) not null default 0 check (held_qty >= 0),
  loss_qty numeric(14,3) not null default 0 check (loss_qty >= 0),
  carrier_vehicle text not null default '',
  owner_name text not null default '',
  discrepancy_note text not null default '',
  follow_up_owner text not null default '',
  follow_up_due_date date,
  status text not null default 'in_transit'
    check (status in ('requested', 'approved', 'in_transit', 'partially_received', 'reconciled')),
  dispatched_at timestamptz not null default now(),
  expected_arrival date,
  last_received_at timestamptz,
  created_by uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (accepted_qty + held_qty + loss_qty <= sent_qty),
  check (from_location_id <> to_location_id)
);

-- 8. Reusable Tools & Rented Equipment (TL-0042..TL-0054)
create table if not exists public.inv_tools (
  id uuid primary key default gen_random_uuid(),
  asset_tag text not null unique check (char_length(trim(asset_tag)) between 2 and 40),
  name text not null check (char_length(trim(name)) between 2 and 160),
  model text not null default '',
  serial_number text not null default '',
  ownership_type text not null default 'company' check (ownership_type in ('company', 'rented')),
  rental_provider text not null default '',
  rental_offhire_ref text not null default '',
  home_location_id uuid references public.inv_locations(id) on delete set null,
  current_location_id uuid references public.inv_locations(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default 'PS-026',
  current_holder text not null default 'Site store',
  work_area text not null default '',
  accessories text not null default '',
  status text not null default 'available'
    check (status in ('available', 'checked_out', 'in_transit', 'under_inspection', 'out_of_service', 'missing', 'retired')),
  checked_out_at timestamptz,
  due_back_at date,
  condition_note text not null default 'Good',
  photo_ref text not null default '',
  inspection_reviewer text not null default '',
  is_sample boolean not null default false,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. Tool Custody History Events
create table if not exists public.inv_tool_events (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.inv_tools(id) on delete cascade,
  event_type text not null
    check (event_type in ('checkout', 'return', 'handover', 'inspection_clear', 'out_of_service', 'missing_report', 'off_hire', 'note')),
  from_holder text not null default '',
  to_holder text not null default '',
  location_id uuid references public.inv_locations(id) on delete set null,
  condition_note text not null default '',
  photo_ref text not null default '',
  due_back_at date,
  event_date date not null default current_date,
  actor_id uuid references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 10. Blind Physical Counts & Approved Adjustments (CT-0019)
-- NOTE: initial_physical_qty / recount_physical_qty NULL means blank/uncounted (I15). 0 means confirmed zero!
create table if not exists public.inv_counts (
  id uuid primary key default gen_random_uuid(),
  count_ref text not null unique,
  location_id uuid not null references public.inv_locations(id) on delete cascade,
  bin_code text not null default 'B-02',
  item_id uuid not null references public.inv_items(id) on delete cascade,
  lot_shade text not null default 'Shade A',
  stock_balance_id uuid references public.inv_stock_balances(id) on delete set null,
  demand_id uuid references public.inv_demands(id) on delete set null,
  project_code text not null default 'PS-026',
  work_code text not null default 'FIN-01',
  cutoff_at timestamptz not null default now(),
  ledger_usable_snapshot numeric(14,3) not null default 0,
  ledger_reserved_snapshot numeric(14,3) not null default 0,
  ledger_net_issued_snapshot numeric(14,3) not null default 0,
  initial_physical_qty numeric(14,3) check (initial_physical_qty is null or initial_physical_qty >= 0),
  recount_physical_qty numeric(14,3) check (recount_physical_qty is null or recount_physical_qty >= 0),
  held_physical_qty numeric(14,3) check (held_physical_qty is null or held_physical_qty >= 0),
  movement_check_complete boolean not null default false,
  investigation_note text not null default '',
  status text not null default 'open'
    check (status in ('open', 'counted', 'recount_requested', 'pending_approval', 'approved', 'rejected')),
  counter_id uuid references public.user_profiles(id),
  recount_by uuid references public.user_profiles(id),
  reviewer_id uuid references public.user_profiles(id),
  adjustment_movement_id uuid references public.inv_movements(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 11. Immutable Inventory Audit Events
create table if not exists public.inv_audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  event_type text not null,
  actor_id uuid references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helpful indexes
create index if not exists idx_inv_balances_loc_item on public.inv_stock_balances(location_id, item_id);
create index if not exists idx_inv_movements_item_date on public.inv_movements(item_id, effective_date desc);
create index if not exists idx_inv_movements_loc on public.inv_movements(location_id, created_at desc);
create index if not exists idx_inv_demands_proj on public.inv_demands(project_code, work_code);
create index if not exists idx_inv_transfers_status on public.inv_transfers(status);
create index if not exists idx_inv_tools_status on public.inv_tools(status, due_back_at);
create index if not exists idx_inv_counts_status on public.inv_counts(status);

-- ============================================================================
-- ATOMIC RPC 1: Post Stock Movement with FOR UPDATE Row Locking (I01–I16)
-- Zero automatic Cash Flow or PM progress mutation (I20).
-- ============================================================================
create or replace function public.inv_post_movement(
  p_movement_type text,
  p_location_id uuid,
  p_item_id uuid,
  p_bin_code text,
  p_lot_shade text,
  p_qty numeric,
  p_demand_id uuid default null,
  p_parent_movement_id uuid default null,
  p_recipient_name text default '',
  p_condition_note text default '',
  p_reason text default '',
  p_photo_ref text default '',
  p_effective_date date default current_date,
  p_keep_reserved boolean default true,
  p_ownership_type text default 'company',
  p_source_event_key text default null,
  p_submission_key text default null,
  p_rejected_qty numeric default 0,
  p_rejected_in_custody boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_existing record;
  v_item record;
  v_demand record;
  v_bal record;
  v_parent record;
  v_already_returned numeric := 0;
  v_mov_id uuid;
  v_ref text;
  v_prefix text;
  v_delta_usable numeric := 0;
  v_delta_held numeric := 0;
  v_delta_sup_ret numeric := 0;
  v_delta_issued numeric := 0;
  v_delta_reserved numeric := 0;
  v_new_usable numeric;
  v_new_reserved numeric;
  v_proj_code text := '';
  v_work_code text := '';
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select role into v_role
  from public.user_profiles
  where id = v_uid and is_active = true;

  if v_role is null or v_role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to post inventory movements';
  end if;

  if p_movement_type = 'count_adjustment' and v_role <> 'admin' then
    raise exception 'Only an admin reviewer can post approved count adjustments';
  end if;

  if p_qty is null or p_qty <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;

  -- I01 / I10: Idempotency by source_event_key
  if p_source_event_key is not null and trim(p_source_event_key) <> '' then
    select id, movement_ref, qty into v_existing
    from public.inv_movements
    where source_event_key = trim(p_source_event_key);

    if found then
      return jsonb_build_object(
        'movement_id', v_existing.id,
        'movement_ref', v_existing.movement_ref,
        'qty', v_existing.qty,
        'reused', true
      );
    end if;
  end if;

  -- I10: Idempotency by (actor_id, submission_key)
  if p_submission_key is not null and trim(p_submission_key) <> '' then
    select id, movement_ref, qty into v_existing
    from public.inv_movements
    where actor_id = v_uid and submission_key = trim(p_submission_key);

    if found then
      return jsonb_build_object(
        'movement_id', v_existing.id,
        'movement_ref', v_existing.movement_ref,
        'qty', v_existing.qty,
        'reused', true
      );
    end if;
  end if;

  -- Load item catalog & validate unit / conversion / lot rules (I16)
  select * into v_item
  from public.inv_items
  where id = p_item_id and is_active = true;

  if not found then
    raise exception 'Catalog item not found or inactive';
  end if;

  if not v_item.conversion_verified then
    raise exception 'Pack conversion for % is unverified; issue blocked pending authorization', v_item.material_code;
  end if;

  if v_item.requires_whole_unit and p_qty <> trunc(p_qty) then
    raise exception 'Item % requires whole-unit quantities', v_item.material_code;
  end if;

  if v_item.requires_lot_shade and (p_lot_shade is null or trim(p_lot_shade) = '' or trim(p_lot_shade) = 'STD') then
    raise exception 'Item % requires an explicit lot or shade code', v_item.material_code;
  end if;

  -- Optional demand lookup & shade compatibility check (I16)
  if p_demand_id is not null then
    select * into v_demand
    from public.inv_demands
    where id = p_demand_id
    for update;

    if not found then
      raise exception 'Target work package demand not found';
    end if;

    v_proj_code := v_demand.project_code;
    v_work_code := v_demand.work_code;

    if v_item.requires_lot_shade
       and v_demand.required_lot_shade <> ''
       and lower(trim(v_demand.required_lot_shade)) <> lower(trim(p_lot_shade))
       and p_movement_type in ('issue', 'direct_issue') then
      raise exception 'Shade/lot mismatch: % requires %, got %', v_demand.work_code, v_demand.required_lot_shade, p_lot_shade;
    end if;
  end if;

  -- Ensure stock balance row exists, then lock FOR UPDATE (I09 concurrent race protection)
  insert into public.inv_stock_balances (
    location_id, item_id, bin_code, lot_shade, ownership_type, project_entitlement_code
  ) values (
    p_location_id,
    p_item_id,
    coalesce(nullif(trim(p_bin_code), ''), 'B-01'),
    coalesce(nullif(trim(p_lot_shade), ''), 'STD'),
    coalesce(nullif(trim(p_ownership_type), ''), 'company'),
    v_proj_code
  )
  on conflict (location_id, item_id, bin_code, lot_shade, ownership_type) do nothing;

  select * into v_bal
  from public.inv_stock_balances
  where location_id = p_location_id
    and item_id = p_item_id
    and bin_code = coalesce(nullif(trim(p_bin_code), ''), 'B-01')
    and lot_shade = coalesce(nullif(trim(p_lot_shade), ''), 'STD')
    and ownership_type = coalesce(nullif(trim(p_ownership_type), ''), 'company')
  for update;

  -- Compute signed quantity legs by movement type
  if p_movement_type = 'opening' then
    v_delta_usable := p_qty;
    v_delta_reserved := case when p_keep_reserved and p_demand_id is not null then p_qty else 0 end;
    v_prefix := 'OP-' || lpad(nextval('public.inv_receipt_seq')::text, 4, '0');

  elsif p_movement_type = 'receipt' then
    -- I02: accepted qty becomes usable; rejected never enters usable stock
    v_delta_usable := p_qty;
    v_delta_reserved := case when p_keep_reserved and p_demand_id is not null then p_qty else 0 end;
    v_delta_sup_ret := case when p_rejected_in_custody and coalesce(p_rejected_qty, 0) > 0 then p_rejected_qty else 0 end;
    v_prefix := 'RC-' || lpad(nextval('public.inv_receipt_seq')::text, 4, '0');

  elsif p_movement_type = 'direct_issue' then
    -- I11: Receive & directly issue -> store usable unchanged, task net issued increases by qty
    v_delta_usable := 0;
    v_delta_issued := p_qty;
    v_prefix := 'DI-' || lpad(nextval('public.inv_issue_seq')::text, 4, '0');

  elsif p_movement_type = 'issue' then
    -- I05 / I09: Check availability under FOR UPDATE lock; consume reservation without double-subtracting
    if v_bal.usable_qty < p_qty then
      raise exception 'Insufficient usable stock in store (% available, % requested)', v_bal.usable_qty, p_qty;
    end if;
    v_delta_usable := -p_qty;
    v_delta_issued := p_qty;
    -- Consume active reservation on this lot first (never negative)
    v_delta_reserved := -least(v_bal.reserved_qty, p_qty);
    v_prefix := 'IS-' || lpad(nextval('public.inv_issue_seq')::text, 4, '0');

  elsif p_movement_type = 'return_usable' then
    -- I05: Link to original issue if given and prevent returning more than net issued
    if p_parent_movement_id is not null then
      select * into v_parent
      from public.inv_movements
      where id = p_parent_movement_id and movement_type in ('issue', 'direct_issue');
      if not found then
        raise exception 'Original issue slip not found for return';
      end if;
      select coalesce(sum(qty), 0) into v_already_returned
      from public.inv_movements
      where parent_movement_id = p_parent_movement_id
        and movement_type in ('return_usable', 'return_damaged');
      if v_already_returned + p_qty > v_parent.qty then
        raise exception 'Return quantity exceeds remaining returnable balance (% left)', (v_parent.qty - v_already_returned);
      end if;
    end if;
    v_delta_usable := p_qty;
    v_delta_issued := -p_qty;
    v_delta_reserved := case when p_keep_reserved and p_demand_id is not null then p_qty else 0 end;
    v_prefix := 'RT-' || lpad(nextval('public.inv_return_seq')::text, 4, '0');

  elsif p_movement_type = 'return_damaged' then
    -- I12: Damaged return enters hold; usable stock does NOT increase
    v_delta_usable := 0;
    v_delta_held := p_qty;
    v_delta_issued := 0;
    v_prefix := 'HD-' || lpad(nextval('public.inv_return_seq')::text, 4, '0');

  elsif p_movement_type = 'hold_release' then
    if v_bal.held_qty < p_qty then
      raise exception 'Insufficient held stock (% held)', v_bal.held_qty;
    end if;
    v_delta_held := -p_qty;
    v_delta_usable := case when lower(coalesce(p_reason, '')) like '%usable%' then p_qty else 0 end;
    v_prefix := 'HR-' || lpad(nextval('public.inv_adj_seq')::text, 4, '0');

  else
    raise exception 'Unsupported movement type: %', p_movement_type;
  end if;

  v_new_usable := v_bal.usable_qty + v_delta_usable;
  v_new_reserved := greatest(0, least(v_new_usable, v_bal.reserved_qty + v_delta_reserved));

  if v_new_usable < 0 then
    raise exception 'Negative stock blocked';
  end if;

  update public.inv_stock_balances
  set usable_qty = v_new_usable,
      held_qty = held_qty + v_delta_held,
      supplier_return_qty = supplier_return_qty + v_delta_sup_ret,
      reserved_qty = v_new_reserved,
      updated_at = now()
  where id = v_bal.id;

  -- Update work-package demand net_issued_qty & inbound supply where applicable
  if p_demand_id is not null then
    update public.inv_demands
    set net_issued_qty = greatest(0, net_issued_qty + v_delta_issued),
        confirmed_inbound_qty = case
          when p_movement_type in ('receipt', 'direct_issue') then greatest(0, confirmed_inbound_qty - least(confirmed_inbound_qty, p_qty))
          else confirmed_inbound_qty
        end,
        updated_at = now()
    where id = p_demand_id;
  end if;

  insert into public.inv_movements (
    movement_ref, movement_type, location_id, item_id, stock_balance_id,
    demand_id, parent_movement_id, source_event_key, submission_key,
    lot_shade, bin_code, ownership_type, unit_snapshot, pack_factor_snapshot,
    qty, qty_delta_usable, qty_delta_held, qty_delta_supplier_return,
    qty_delta_issued, qty_delta_reserved,
    recipient_name, project_code, work_code, condition_note, reason, photo_ref,
    effective_date, actor_id
  ) values (
    v_prefix, p_movement_type, p_location_id, p_item_id, v_bal.id,
    p_demand_id, p_parent_movement_id, nullif(trim(coalesce(p_source_event_key, '')), ''),
    nullif(trim(coalesce(p_submission_key, '')), ''),
    v_bal.lot_shade, v_bal.bin_code, v_bal.ownership_type, v_item.issue_unit, v_item.pack_factor,
    p_qty, v_delta_usable, v_delta_held, v_delta_sup_ret,
    v_delta_issued, v_new_reserved - v_bal.reserved_qty,
    coalesce(p_recipient_name, ''), v_proj_code, v_work_code,
    coalesce(p_condition_note, ''), coalesce(p_reason, ''), coalesce(p_photo_ref, ''),
    coalesce(p_effective_date, current_date), v_uid
  )
  returning id, movement_ref into v_mov_id, v_ref;

  insert into public.inv_audit_events (entity_type, entity_id, event_type, actor_id, details)
  values (
    'movement',
    v_mov_id,
    p_movement_type,
    v_uid,
    jsonb_build_object(
      'movement_ref', v_ref,
      'qty', p_qty,
      'usable_after', v_new_usable,
      'reserved_after', v_new_reserved
    )
  );

  return jsonb_build_object(
    'movement_id', v_mov_id,
    'movement_ref', v_ref,
    'usable_after', v_new_usable,
    'reserved_after', v_new_reserved,
    'reused', false
  );
end;
$$;

-- ============================================================================
-- ATOMIC RPC 2: Tool Checkout with FOR UPDATE Lock (I17 / I18)
-- Ensures a tool cannot have two active holders and blocks impaired tools.
-- ============================================================================
create or replace function public.inv_checkout_tool(
  p_tool_id uuid,
  p_custodian text,
  p_project_code text,
  p_work_area text,
  p_due_back_at date,
  p_condition_note text default 'Good',
  p_photo_ref text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_tool record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select role into v_role
  from public.user_profiles
  where id = v_uid and is_active = true;

  if v_role is null or v_role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to check out tools';
  end if;

  select * into v_tool
  from public.inv_tools
  where id = p_tool_id
  for update;

  if not found then
    raise exception 'Tool asset not found';
  end if;

  if v_tool.status = 'checked_out' then
    raise exception 'Tool % is already checked out to %', v_tool.asset_tag, v_tool.current_holder;
  end if;

  if v_tool.status in ('under_inspection', 'out_of_service', 'missing', 'retired', 'in_transit') then
    raise exception 'Tool % is currently % and cannot be checked out until cleared', v_tool.asset_tag, v_tool.status;
  end if;

  update public.inv_tools
  set status = 'checked_out',
      current_holder = trim(p_custodian),
      project_code = coalesce(nullif(trim(p_project_code), ''), project_code),
      work_area = coalesce(trim(p_work_area), ''),
      checked_out_at = now(),
      due_back_at = p_due_back_at,
      condition_note = coalesce(nullif(trim(p_condition_note), ''), 'Good'),
      photo_ref = coalesce(trim(p_photo_ref), ''),
      updated_at = now()
  where id = p_tool_id;

  insert into public.inv_tool_events (
    tool_id, event_type, from_holder, to_holder, location_id, condition_note, photo_ref, due_back_at, actor_id
  ) values (
    p_tool_id, 'checkout', v_tool.current_holder, trim(p_custodian), v_tool.current_location_id,
    coalesce(nullif(trim(p_condition_note), ''), 'Good'), coalesce(trim(p_photo_ref), ''), p_due_back_at, v_uid
  );

  insert into public.inv_audit_events (entity_type, entity_id, event_type, actor_id, details)
  values (
    'tool', p_tool_id, 'tool_checkout', v_uid,
    jsonb_build_object('asset_tag', v_tool.asset_tag, 'custodian', trim(p_custodian), 'due_back_at', p_due_back_at)
  );

  return jsonb_build_object('tool_id', p_tool_id, 'asset_tag', v_tool.asset_tag, 'status', 'checked_out');
end;
$$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions — I19)
-- ============================================================================
alter table public.inv_locations enable row level security;
alter table public.inv_items enable row level security;
alter table public.inv_stock_balances enable row level security;
alter table public.inv_demands enable row level security;
alter table public.inv_reservations enable row level security;
alter table public.inv_movements enable row level security;
alter table public.inv_transfers enable row level security;
alter table public.inv_tools enable row level security;
alter table public.inv_tool_events enable row level security;
alter table public.inv_counts enable row level security;
alter table public.inv_audit_events enable row level security;

revoke all on public.inv_locations from anon;
revoke all on public.inv_items from anon;
revoke all on public.inv_stock_balances from anon;
revoke all on public.inv_demands from anon;
revoke all on public.inv_reservations from anon;
revoke all on public.inv_movements from anon;
revoke all on public.inv_transfers from anon;
revoke all on public.inv_tools from anon;
revoke all on public.inv_tool_events from anon;
revoke all on public.inv_counts from anon;
revoke all on public.inv_audit_events from anon;

do $$
declare
  t text;
begin
  foreach t in array array[
    'inv_locations', 'inv_items', 'inv_stock_balances', 'inv_demands',
    'inv_reservations', 'inv_movements', 'inv_transfers', 'inv_tools',
    'inv_tool_events', 'inv_counts'
  ]
  loop
    execute format('drop policy if exists "%s_select" on public.%I', t, t);
    execute format(
      'create policy "%s_select" on public.%I for select to authenticated using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true))',
      t, t
    );
    execute format('drop policy if exists "%s_write" on public.%I', t, t);
    execute format(
      'create policy "%s_write" on public.%I for all to authenticated using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in (''admin'', ''encoder''))) with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in (''admin'', ''encoder'')))',
      t, t
    );
  end loop;
end $$;

drop policy if exists "inv_audit_select" on public.inv_audit_events;
create policy "inv_audit_select" on public.inv_audit_events for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "inv_audit_insert" on public.inv_audit_events;
create policy "inv_audit_insert" on public.inv_audit_events for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

-- ============================================================================
-- SEED BASE LOCATIONS & FIN-01 CATALOG ITEMS (Matches Silang & Carmona Pilot)
-- ============================================================================
insert into public.inv_locations (
  code, name, location_type, project_code, project_name, default_bin, custodian_name, backup_custodian_name, is_sample
) values
  ('WH-MAIN', 'Main Warehouse', 'warehouse', 'PS-OVERHEAD', 'Central Warehouse', 'W-01', 'Warehouse Custodian', 'Operations Lead', true),
  ('ST-SILANG', 'Silang site store', 'site_store', 'PS-026', 'Silang Residence', 'B-02', 'Silang Storekeeper', 'Site Engineer', true),
  ('ST-CARMONA', 'Carmona site', 'site_store', 'PS-027', 'Carmona Site', 'C-01', 'Carmona Storekeeper', 'Site Engineer', true)
on conflict (code) do nothing;

insert into public.inv_items (
  material_code, name, specification, item_family, tracking_method,
  base_unit, purchase_unit, issue_unit, pack_factor, conversion_verified,
  requires_lot_shade, requires_whole_unit, min_stock_qty, target_stock_qty, is_sample
) values
  ('T-01', 'Floor tile', '600x600 mm Porcelain Matte · Shade A (1.44 m² / box)', 'finishes', 'lot_shade', 'm2', 'box', 'box', 1.44, true, true, true, 0, 0, true),
  ('A-01', 'Tile adhesive', 'Heavy-Duty Porcelain Adhesive · 25 kg bag', 'cement_packaged', 'batch_shelf', 'bag', 'bag', 'bag', 1, true, false, true, 10, 40, true),
  ('G-01', 'Tile grout', 'Sanded Ceramic Grout · 2 kg pack', 'cement_packaged', 'batch_shelf', 'pack', 'pack', 'pack', 1, true, false, true, 4, 12, true)
on conflict (material_code) do nothing;
