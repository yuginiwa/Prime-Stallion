-- ============================================================================
-- Prime Stallion Procurement Management System (/procurement)
-- Migration 009
-- End-to-end Request -> RFQ Offer Comparison -> Approved PO -> Mobile Goods
-- Receipt -> Three-Way Invoice Match -> Cash Flow Open Items handoff (PR01–PR20).
-- Run AFTER migrations 001 through 008 in Supabase SQL Editor.
-- ============================================================================

create sequence if not exists public.proc_pr_seq start with 42 increment by 1;
create sequence if not exists public.proc_rfq_seq start with 18 increment by 1;
create sequence if not exists public.proc_po_seq start with 31 increment by 1;
create sequence if not exists public.proc_gr_seq start with 24 increment by 1;

-- 1. Supplier Directory
create table if not exists public.proc_suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_code text not null unique check (char_length(trim(supplier_code)) between 2 and 40),
  name text not null check (char_length(trim(name)) between 2 and 160),
  categories text not null default 'General Construction Materials',
  serviced_areas text not null default 'Cavite, Laguna, Metro Manila',
  contact_name text not null default '',
  contact_phone text not null default '',
  contact_email text not null default '',
  typical_lead_time_days integer check (typical_lead_time_days is null or typical_lead_time_days >= 0),
  payment_terms text not null default '15 days from accepted invoice',
  bank_payee_name text not null default '',
  bank_details_restricted text not null default '',
  is_active boolean not null default true,
  is_sample boolean not null default false,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Material Purchase Requests (PR-2026-0042)
create table if not exists public.proc_requests (
  id uuid primary key default gen_random_uuid(),
  request_ref text not null unique,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  source_qty_set_id uuid references public.qty_sets(id) on delete set null,
  source_qty_revision_no integer,
  source_bom_request_id uuid unique references public.qty_material_requests(id) on delete set null,
  project_code text not null default 'PS-026',
  project_name text not null default 'Silang Residence',
  location_zone text not null default 'Ground floor',
  work_code text not null default 'FIN-01',
  cost_code text not null default '09-FINISHES',
  need_date date not null,
  delivery_point text not null default 'Silang, Cavite / Ground floor',
  already_covered_cents bigint not null default 0 check (already_covered_cents >= 0),
  estimated_total_cents bigint not null default 0 check (estimated_total_cents >= 0),
  prior_order_note text not null default '',
  is_urgent boolean not null default false,
  reason text not null default '',
  return_reason text not null default '',
  status text not null default 'submitted'
    check (status in ('draft', 'submitted', 'returned', 'approved', 'partially_ordered', 'fully_ordered', 'cancelled')),
  submission_key text,
  requested_by uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_proc_req_submission_key
  on public.proc_requests(requested_by, submission_key)
  where submission_key is not null;

-- 3. Purchase Request Lines
create table if not exists public.proc_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.proc_requests(id) on delete cascade,
  material_code text not null,
  material_name text not null,
  specification text not null default '',
  pack_unit text not null default 'box',
  full_need_packs numeric(12,2) not null default 0 check (full_need_packs >= 0),
  stock_packs numeric(12,2) not null default 0 check (stock_packs >= 0),
  inbound_packs numeric(12,2) not null default 0 check (inbound_packs >= 0),
  inbound_expected_date date,
  requested_packs numeric(12,2) not null check (requested_packs > 0),
  awarded_packs numeric(12,2) not null default 0 check (awarded_packs >= 0 and awarded_packs <= requested_packs),
  est_unit_price_cents bigint not null default 0 check (est_unit_price_cents >= 0),
  est_total_cents bigint not null default 0 check (est_total_cents >= 0),
  sort_order integer not null default 0
);

-- 4. RFQs (RFQ-2026-0018)
create table if not exists public.proc_rfqs (
  id uuid primary key default gen_random_uuid(),
  rfq_ref text not null unique,
  request_id uuid not null references public.proc_requests(id) on delete cascade,
  need_date date not null,
  response_deadline date,
  delivery_point text not null default '',
  available_budget_cents bigint not null default 0 check (available_budget_cents >= 0),
  status text not null default 'comparing'
    check (status in ('open', 'comparing', 'awarded', 'cancelled')),
  recommended_offer_id uuid,
  recommendation_reason text not null default '',
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Supplier Offers per RFQ
create table if not exists public.proc_offers (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.proc_rfqs(id) on delete cascade,
  supplier_id uuid references public.proc_suppliers(id) on delete set null,
  supplier_name text not null,
  quote_ref text not null default '',
  version_no integer not null default 1,
  status text not null default 'eligible'
    check (status in ('requested', 'received', 'incomplete', 'eligible', 'expired', 'late', 'declined', 'selected')),
  valid_until date,
  promised_arrival date,
  is_technically_compliant boolean not null default true,
  has_missing_prices boolean not null default false,
  goods_subtotal_cents bigint not null default 0 check (goods_subtotal_cents >= 0),
  freight_cents bigint not null default 0 check (freight_cents >= 0),
  freight_included boolean not null default false,
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  delivered_total_cents bigint not null default 0 check (delivered_total_cents >= 0),
  payment_terms text not null default '',
  line_prices jsonb not null default '[]'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 6. Purchase Orders (PO-2026-0031 / R01)
create table if not exists public.proc_orders (
  id uuid primary key default gen_random_uuid(),
  po_ref text not null unique,
  revision_no integer not null default 1 check (revision_no >= 1),
  parent_po_id uuid references public.proc_orders(id) on delete set null,
  request_id uuid references public.proc_requests(id) on delete set null,
  rfq_id uuid references public.proc_rfqs(id) on delete set null,
  offer_id uuid references public.proc_offers(id) on delete set null,
  supplier_id uuid references public.proc_suppliers(id) on delete set null,
  supplier_name text not null,
  supplier_quote_ref text not null default '',
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default 'PS-026',
  project_name text not null default 'Silang Residence',
  location_zone text not null default 'Ground floor',
  delivery_point text not null default 'Site receiving desk',
  work_code text not null default 'FIN-01',
  cost_code text not null default '09-FINISHES',
  requested_arrival date,
  need_date date,
  freight_cents bigint not null default 0 check (freight_cents >= 0),
  freight_included boolean not null default true,
  total_delivered_cents bigint not null default 0 check (total_delivered_cents >= 0),
  estimate_basis_cents bigint not null default 0 check (estimate_basis_cents >= 0),
  advance_paid_cents bigint not null default 0 check (advance_paid_cents >= 0),
  payment_terms text not null default 'Payment terms pending confirmation',
  instructions text not null default 'Quote the PO number on the delivery receipt and invoice. Separate damaged goods for review. Confirm pack sizes, availability and delivery date. Obtain approval before substituting any item.',
  status text not null default 'awaiting_approval'
    check (status in ('draft', 'awaiting_approval', 'approved', 'issued', 'acknowledged', 'amended', 'cancelled', 'closed')),
  fulfillment_status text not null default 'awaiting_delivery'
    check (fulfillment_status in ('awaiting_delivery', 'partial', 'inspection_pending', 'complete', 'short_closed')),
  finance_status text not null default 'unpaid'
    check (finance_status in ('unpaid', 'scheduled', 'partially_paid', 'cleared', 'reversed')),
  finance_commitment_item_id uuid unique references public.open_items(id) on delete set null,
  content_hash text not null default '',
  dispatch_channel text not null default '',
  dispatched_at timestamptz,
  acknowledged_at timestamptz,
  submission_key text,
  prepared_by uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Purchase Order Lines
create table if not exists public.proc_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.proc_orders(id) on delete cascade,
  request_line_id uuid references public.proc_request_lines(id) on delete set null,
  material_code text not null,
  material_name text not null,
  specification text not null default '',
  pack_unit text not null default 'box',
  ordered_packs numeric(12,2) not null check (ordered_packs > 0),
  cancelled_packs numeric(12,2) not null default 0 check (cancelled_packs >= 0 and cancelled_packs <= ordered_packs),
  accepted_packs numeric(12,2) not null default 0 check (accepted_packs >= 0),
  rejected_packs numeric(12,2) not null default 0 check (rejected_packs >= 0),
  inspection_packs numeric(12,2) not null default 0 check (inspection_packs >= 0),
  returned_packs numeric(12,2) not null default 0 check (returned_packs >= 0),
  invoiced_packs numeric(12,2) not null default 0 check (invoiced_packs >= 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  line_total_cents bigint not null check (line_total_cents >= 0),
  sort_order integer not null default 0
);

-- 8. Site Goods Receipts (GR-2026-0024)
create table if not exists public.proc_goods_receipts (
  id uuid primary key default gen_random_uuid(),
  gr_ref text not null unique,
  order_id uuid not null references public.proc_orders(id) on delete cascade,
  supplier_dr_ref text not null default '',
  delivery_point text not null default '',
  received_date date not null default current_date,
  accepted_value_cents bigint not null default 0 check (accepted_value_cents >= 0),
  damage_photo_count integer not null default 0 check (damage_photo_count >= 0),
  notes text not null default '',
  submission_key text,
  received_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_proc_gr_idempotent
  on public.proc_goods_receipts(received_by, order_id, submission_key)
  where submission_key is not null;

-- 9. Goods Receipt Lines
create table if not exists public.proc_goods_receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.proc_goods_receipts(id) on delete cascade,
  order_line_id uuid not null references public.proc_order_lines(id) on delete cascade,
  material_code text not null,
  arrived_packs numeric(12,2) not null check (arrived_packs >= 0),
  accepted_packs numeric(12,2) not null check (accepted_packs >= 0),
  rejected_packs numeric(12,2) not null default 0 check (rejected_packs >= 0),
  inspection_packs numeric(12,2) not null default 0 check (inspection_packs >= 0),
  rejection_reason text not null default '',
  return_packs numeric(12,2) not null default 0 check (return_packs >= 0),
  return_resolution text not null default 'none'
    check (return_resolution in ('none', 'replacement', 'credit', 'cancelled')),
  check (accepted_packs + rejected_packs + inspection_packs = arrived_packs)
);

-- 10. Supplier Invoices & Three-Way Matching
create table if not exists public.proc_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_ref text not null unique,
  supplier_invoice_no text not null,
  order_id uuid not null references public.proc_orders(id) on delete cascade,
  receipt_id uuid references public.proc_goods_receipts(id) on delete set null,
  supplier_id uuid references public.proc_suppliers(id) on delete set null,
  supplier_name text not null,
  invoice_date date not null default current_date,
  due_date date,
  billed_total_cents bigint not null check (billed_total_cents >= 0),
  accepted_ceiling_cents bigint not null default 0 check (accepted_ceiling_cents >= 0),
  unmatched_cents bigint not null default 0 check (unmatched_cents >= 0),
  advance_applied_cents bigint not null default 0 check (advance_applied_cents >= 0),
  net_payable_cents bigint not null default 0 check (net_payable_cents >= 0),
  paid_cents bigint not null default 0 check (paid_cents >= 0),
  status text not null default 'on_hold'
    check (status in ('received', 'matching', 'on_hold', 'corrected', 'approved', 'credited')),
  hold_reason text not null default '',
  duplicate_flagged boolean not null default false,
  replaces_invoice_id uuid references public.proc_invoices(id) on delete set null,
  finance_payable_item_id uuid unique references public.open_items(id) on delete set null,
  line_matches jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. Append-Only Procurement Audit Events
create table if not exists public.proc_audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  event_type text not null,
  actor_id uuid not null references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.proc_block_audit_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'proc_audit_events are append-only and cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_proc_audit_immutable on public.proc_audit_events;
create trigger trg_proc_audit_immutable
  before update or delete on public.proc_audit_events
  for each row execute function public.proc_block_audit_mutation();

-- ============================================================================
-- ATOMIC MOBILE RECEIVING RPC (PR09, PR10, PR11 — Idempotent + Over-Delivery Guard)
-- ============================================================================
create or replace function public.proc_post_goods_receipt(
  p_order_id uuid,
  p_supplier_dr_ref text,
  p_delivery_point text,
  p_received_date date,
  p_submission_key text,
  p_damage_photo_count integer,
  p_notes text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_existing record;
  v_order record;
  v_gr_ref text;
  v_gr_id uuid;
  v_line jsonb;
  v_ol record;
  v_arrived numeric(12,2);
  v_accepted numeric(12,2);
  v_rejected numeric(12,2);
  v_inspection numeric(12,2);
  v_reason text;
  v_open_remaining numeric(12,2);
  v_accepted_val bigint := 0;
  v_all_complete boolean := true;
  v_any_inspection boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select id, role, is_active into v_profile
  from public.user_profiles where id = v_uid;
  if not found or not v_profile.is_active or v_profile.role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to post site goods receipts.';
  end if;

  -- Lock PO row FOR UPDATE so concurrent mobile receipts serialize safely
  select * into v_order
  from public.proc_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Purchase order not found.';
  end if;

  if v_order.status not in ('approved', 'issued', 'acknowledged') then
    raise exception 'Purchase order must be approved or issued before receiving goods.';
  end if;

  -- PR10: Idempotent retry check returns existing GR without duplicating stock!
  if p_submission_key is not null and length(trim(p_submission_key)) > 0 then
    select id, gr_ref, accepted_value_cents into v_existing
    from public.proc_goods_receipts
    where received_by = v_uid
      and order_id = p_order_id
      and submission_key = trim(p_submission_key);

    if found then
      return jsonb_build_object(
        'receipt_id', v_existing.id,
        'gr_ref', v_existing.gr_ref,
        'accepted_value_cents', v_existing.accepted_value_cents,
        'reused', true
      );
    end if;
  end if;

  v_gr_ref := 'GR-' || to_char(coalesce(p_received_date, current_date), 'YYYY') || '-' ||
              lpad(nextval('public.proc_gr_seq')::text, 4, '0');

  insert into public.proc_goods_receipts (
    gr_ref, order_id, supplier_dr_ref, delivery_point, received_date,
    damage_photo_count, notes, submission_key, received_by
  ) values (
    v_gr_ref, p_order_id, coalesce(trim(p_supplier_dr_ref), ''),
    coalesce(nullif(trim(p_delivery_point), ''), v_order.delivery_point),
    coalesce(p_received_date, current_date),
    greatest(0, coalesce(p_damage_photo_count, 0)),
    coalesce(trim(p_notes), ''),
    nullif(trim(coalesce(p_submission_key, '')), ''),
    v_uid
  )
  returning id into v_gr_id;

  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb))
  loop
    select * into v_ol
    from public.proc_order_lines
    where id = (v_line->>'orderLineId')::uuid
      and order_id = p_order_id
    for update;

    if not found then
      raise exception 'Order line not found on purchase order.';
    end if;

    v_arrived := coalesce((v_line->>'arrivedPacks')::numeric, 0);
    v_accepted := coalesce((v_line->>'acceptedPacks')::numeric, 0);
    v_rejected := coalesce((v_line->>'rejectedPacks')::numeric, 0);
    v_inspection := coalesce((v_line->>'inspectionPacks')::numeric, 0);
    v_reason := coalesce(v_line->>'rejectionReason', '');

    if v_accepted + v_rejected + v_inspection <> v_arrived then
      raise exception 'For %: accepted + rejected + inspection must equal arrived quantity.', v_ol.material_code;
    end if;

    -- PR11: Block unauthorized over-delivery from entering usable stock automatically!
    v_open_remaining := greatest(0, v_ol.ordered_packs - v_ol.cancelled_packs - (v_ol.accepted_packs - v_ol.returned_packs));
    if v_accepted > v_open_remaining then
      raise exception 'Unauthorized over-delivery on %: accepted (%) exceeds remaining ordered balance (%). Hold excess in inspection or reject.',
        v_ol.material_code, v_accepted, v_open_remaining;
    end if;

    if v_arrived > 0 then
      insert into public.proc_goods_receipt_lines (
        receipt_id, order_line_id, material_code,
        arrived_packs, accepted_packs, rejected_packs, inspection_packs, rejection_reason
      ) values (
        v_gr_id, v_ol.id, v_ol.material_code,
        v_arrived, v_accepted, v_rejected, v_inspection, v_reason
      );

      update public.proc_order_lines
      set accepted_packs = accepted_packs + v_accepted,
          rejected_packs = rejected_packs + v_rejected,
          inspection_packs = inspection_packs + v_inspection
      where id = v_ol.id;

      v_accepted_val := v_accepted_val + round(v_accepted * v_ol.unit_price_cents)::bigint;
    end if;
  end loop;

  update public.proc_goods_receipts
  set accepted_value_cents = v_accepted_val
  where id = v_gr_id;

  -- Recompute independent fulfillment status without touching finance_status or PM progress!
  select
    bool_and((accepted_packs - returned_packs) + cancelled_packs >= ordered_packs),
    bool_or(inspection_packs > 0)
  into v_all_complete, v_any_inspection
  from public.proc_order_lines
  where order_id = p_order_id;

  update public.proc_orders
  set fulfillment_status = case
        when v_all_complete then 'complete'
        when v_any_inspection then 'inspection_pending'
        else 'partial'
      end,
      updated_at = now()
  where id = p_order_id;

  insert into public.proc_audit_events (entity_type, entity_id, event_type, actor_id, details)
  values (
    'goods_receipt',
    v_gr_id,
    'receipt_posted',
    v_uid,
    jsonb_build_object('gr_ref', v_gr_ref, 'order_id', p_order_id, 'accepted_value_cents', v_accepted_val)
  );

  return jsonb_build_object(
    'receipt_id', v_gr_id,
    'gr_ref', v_gr_ref,
    'accepted_value_cents', v_accepted_val,
    'reused', false
  );
end;
$$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions)
-- ============================================================================
alter table public.proc_suppliers enable row level security;
alter table public.proc_requests enable row level security;
alter table public.proc_request_lines enable row level security;
alter table public.proc_rfqs enable row level security;
alter table public.proc_offers enable row level security;
alter table public.proc_orders enable row level security;
alter table public.proc_order_lines enable row level security;
alter table public.proc_goods_receipts enable row level security;
alter table public.proc_goods_receipt_lines enable row level security;
alter table public.proc_invoices enable row level security;
alter table public.proc_audit_events enable row level security;

revoke all on public.proc_suppliers from anon;
revoke all on public.proc_requests from anon;
revoke all on public.proc_request_lines from anon;
revoke all on public.proc_rfqs from anon;
revoke all on public.proc_offers from anon;
revoke all on public.proc_orders from anon;
revoke all on public.proc_order_lines from anon;
revoke all on public.proc_goods_receipts from anon;
revoke all on public.proc_goods_receipt_lines from anon;
revoke all on public.proc_invoices from anon;
revoke all on public.proc_audit_events from anon;

do $$
declare
  t text;
begin
  foreach t in array array[
    'proc_suppliers', 'proc_requests', 'proc_request_lines', 'proc_rfqs',
    'proc_offers', 'proc_orders', 'proc_order_lines', 'proc_goods_receipts',
    'proc_goods_receipt_lines', 'proc_invoices'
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

drop policy if exists "proc_audit_select" on public.proc_audit_events;
create policy "proc_audit_select" on public.proc_audit_events for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "proc_audit_insert" on public.proc_audit_events;
create policy "proc_audit_insert" on public.proc_audit_events for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

-- ============================================================================
-- SEED ILLUSTRATIVE SUPPLIERS (Matches Silang Residence Sample Comparison)
-- ============================================================================
insert into public.proc_suppliers (
  supplier_code, name, categories, serviced_areas, contact_name, typical_lead_time_days, payment_terms, is_sample
) values
  ('SUP-A', 'Supplier A', 'Floor Tiles, Adhesives & Grout', 'Cavite & Laguna', 'Sales Desk A', 5, 'COD / 7 days', true),
  ('SUP-B', 'Supplier B', 'Floor Tiles, Adhesives & Grout', 'Silang, Cavite & South Luzon', 'Sales Desk B', 3, '15 days from accepted invoice', true),
  ('SUP-C', 'Supplier C', 'Floor Tiles, Masonry & Finishes', 'Cavite & Metro Manila', 'Sales Desk C', 4, '7 days from delivery', true)
on conflict (supplier_code) do nothing;
