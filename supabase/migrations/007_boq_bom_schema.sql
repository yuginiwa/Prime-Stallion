-- ============================================================================
-- Prime Stallion BOQ & BOM Generator (/quantities) — Database Schema & RLS
-- Migration 007
-- Strictly separated from Cash Flow cleared postings & PM accomplishments (B18).
-- Run AFTER migrations 001 through 006 in Supabase SQL Editor.
-- ============================================================================

-- 1. Approved Material & Rate Library (B09, B12, B17)
create table if not exists public.qty_materials_library (
  id uuid primary key default gen_random_uuid(),
  material_code text not null unique check (char_length(trim(material_code)) between 2 and 40),
  name text not null check (char_length(trim(name)) between 2 and 160),
  specification text not null default '',
  brand_or_equiv text not null default '',
  trade text not null default 'Finishes',
  demand_unit text not null default 'sqm', -- e.g. sqm, bag, kg, pcs, lm
  pack_unit text not null default 'box',   -- e.g. box, bag, pack, pcs
  pack_content numeric(12,4) not null default 1 check (pack_content > 0),
  is_divisible boolean not null default false,
  min_order_packs numeric(12,2) not null default 1 check (min_order_packs >= 0),
  unit_price_cents bigint not null default 0 check (unit_price_cents >= 0),
  currency text not null default 'PHP',
  supplier_name text not null default '',
  quote_ref text not null default '',
  territory text not null default 'Cavite / Laguna',
  delivery_basis text not null default 'Ex-yard / separate freight',
  tax_basis text not null default 'VAT inclusive',
  lead_time_days integer not null default 3 check (lead_time_days >= 0),
  effective_from date not null default current_date,
  expires_on date,
  is_sample boolean not null default false,
  is_active boolean not null default true,
  reviewed_by uuid references public.user_profiles(id),
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Approved Work & Resource Templates
create table if not exists public.qty_work_templates (
  id uuid primary key default gen_random_uuid(),
  template_code text not null unique check (char_length(trim(template_code)) between 2 and 40),
  trade text not null,
  title text not null,
  work_unit text not null default 'sqm',
  measurement_method text not null default 'Net surface by room, pattern and product',
  specification text not null default '',
  default_labor_rate_cents bigint not null default 0 check (default_labor_rate_cents >= 0),
  default_equipment_fixed_cents bigint not null default 0 check (default_equipment_fixed_cents >= 0),
  default_selling_rate_cents bigint not null default 0 check (default_selling_rate_cents >= 0),
  resource_rules jsonb not null default '[]'::jsonb,
  version_no integer not null default 1,
  is_active boolean not null default true,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Quantity Sets (BOQ & BOM Packages)
create table if not exists public.qty_sets (
  id uuid primary key default gen_random_uuid(),
  ref_no text not null unique check (char_length(trim(ref_no)) between 3 and 60),
  title text not null check (char_length(trim(title)) between 2 and 200),
  project_name text not null default '',
  project_code text not null default '',
  location_zone text not null default 'Ground floor',
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  source_quotation_id uuid references public.qtn_quotations(id) on delete set null,
  source_estimate_id uuid references public.est_estimates(id) on delete set null,
  lead_ref text not null default '',
  purpose text not null default 'material_planning'
    check (purpose in ('quotation_review', 'internal_budget', 'material_planning')),
  is_pre_contract boolean not null default false,
  is_restricted boolean not null default false,
  current_rev_no integer not null default 1 check (current_rev_no >= 1),
  latest_status text not null default 'draft'
    check (latest_status in ('draft', 'in_review', 'changes_requested', 'approved', 'released', 'superseded')),
  owner_id uuid not null references public.user_profiles(id),
  is_archived boolean not null default false,
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_qty_sets_cf_project on public.qty_sets(cf_project_id);
create index if not exists idx_qty_sets_pm_project on public.qty_sets(pm_project_id);

-- 4. Revisions (R01, R02...) with optimistic version_lock & content_hash
create table if not exists public.qty_revisions (
  id uuid primary key default gen_random_uuid(),
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  revision_no integer not null check (revision_no >= 1),
  version_lock integer not null default 1,
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'released', 'superseded')),
  need_date date,
  delivery_location text not null default '',
  change_reason text not null default '',
  review_notes text not null default '',
  content_hash text not null default '',
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  released_at timestamptz,
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (qty_set_id, revision_no)
);

-- 5. BOQ Work Items (FIN-01, etc.)
create table if not exists public.qty_work_items (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.qty_revisions(id) on delete cascade,
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  work_code text not null check (char_length(trim(work_code)) between 2 and 40),
  trade text not null default 'Floor Finishes',
  title text not null check (char_length(trim(title)) between 2 and 200),
  work_description text not null default '',
  location_label text not null default 'Ground floor',
  work_unit text not null default 'sqm',
  pricing_mode text not null default 'detailed_build_up'
    check (pricing_mode in ('preliminary_rate', 'detailed_build_up', 'supply_install_subcontract')),
  is_included_in_parent_package boolean not null default false,
  parent_scope_ref text not null default '',
  preliminary_area_qty numeric(12,2) not null default 0 check (preliminary_area_qty >= 0),
  labor_rate_cents bigint not null default 0 check (labor_rate_cents >= 0),
  equipment_fixed_cents bigint not null default 0 check (equipment_fixed_cents >= 0),
  subcontract_rate_cents bigint not null default 0 check (subcontract_rate_cents >= 0),
  selling_method text not null default 'manual_rate'
    check (selling_method in ('manual_rate', 'cost_markup', 'target_margin')),
  selling_rate_cents bigint not null default 0 check (selling_rate_cents >= 0),
  markup_or_margin_pct numeric(6,2) not null default 0,
  cost_code text not null default '',
  pm_task_id uuid references public.pm_tasks(id) on delete set null,
  measurement_notes text not null default '',
  exclusions_text text not null default '',
  internal_notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (revision_id, work_code)
);

-- 6. Source Measurements (Rooms / Elements linked to Drawing Revisions)
create table if not exists public.qty_measurements (
  id uuid primary key default gen_random_uuid(),
  work_item_id uuid not null references public.qty_work_items(id) on delete cascade,
  revision_id uuid not null references public.qty_revisions(id) on delete cascade,
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  location_name text not null check (char_length(trim(location_name)) between 1 and 140),
  element_name text not null default 'Floor surface',
  trade text not null default 'Floor Finishes',
  drawing_ref text not null default '',
  drawing_rev text not null default 'Rev 01',
  source_basis text not null default 'drawn'
    check (source_basis in ('assumed', 'drawn', 'site_verified', 'specialist')),
  measurement_mode text not null default 'rect_area'
    check (measurement_mode in ('rect_area', 'volume', 'count', 'direct')),
  length_m numeric(12,4) not null default 0 check (length_m >= 0),
  width_m numeric(12,4) not null default 0 check (width_m >= 0),
  depth_m numeric(12,4) not null default 1 check (depth_m >= 0),
  repeat_count numeric(12,2) not null default 1 check (repeat_count > 0),
  deduction_qty numeric(12,4) not null default 0 check (deduction_qty >= 0),
  deduction_basis text not null default 'total' check (deduction_basis in ('total', 'per_unit')),
  deduction_already_excluded boolean not null default false,
  direct_qty numeric(12,4) not null default 0 check (direct_qty >= 0),
  net_qty numeric(12,4) not null default 0 check (net_qty >= 0),
  material_spec_code text not null default '',
  batch_group text not null default 'default',
  verification_state text not null default 'verified'
    check (verification_state in ('unverified', 'verified', 'flagged')),
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Resource Rules per Work Item (BOM Derivation Inputs)
create table if not exists public.qty_item_resources (
  id uuid primary key default gen_random_uuid(),
  work_item_id uuid not null references public.qty_work_items(id) on delete cascade,
  revision_id uuid not null references public.qty_revisions(id) on delete cascade,
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  material_code text not null check (char_length(trim(material_code)) between 1 and 40),
  material_name text not null check (char_length(trim(material_name)) between 1 and 160),
  specification text not null default '',
  consumption_per_unit numeric(12,4) not null check (consumption_per_unit > 0),
  demand_unit text not null default 'sqm',
  waste_pct numeric(6,2) not null default 0 check (waste_pct >= 0),
  waste_included_in_consumption boolean not null default false,
  pack_content numeric(12,4) not null default 1 check (pack_content >= 0),
  pack_unit text not null default 'box',
  is_divisible boolean not null default false,
  min_order_packs numeric(12,2) not null default 0 check (min_order_packs >= 0),
  price_per_pack_cents bigint not null default 0 check (price_per_pack_cents >= 0),
  price_missing boolean not null default false,
  price_expires_on date,
  supplier_name text not null default '',
  quote_ref text not null default '',
  batch_group text not null default 'default',
  requires_batch_isolation boolean not null default false,
  is_disabled_by_subcontract boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 8. Supply & Stock Snapshots (Site Stock, Confirmed Inbound, Prior Issues & Open Requests)
create table if not exists public.qty_supply_snapshots (
  id uuid primary key default gen_random_uuid(),
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  material_code text not null,
  batch_group text not null default 'default',
  available_stock_packs numeric(12,2) not null default 0 check (available_stock_packs >= 0),
  confirmed_inbound_packs numeric(12,2) not null default 0 check (confirmed_inbound_packs >= 0),
  inbound_expected_date date,
  inbound_po_ref text not null default '',
  prior_issued_packs numeric(12,2) not null default 0 check (prior_issued_packs >= 0),
  returned_accepted_packs numeric(12,2) not null default 0 check (returned_accepted_packs >= 0),
  damaged_packs numeric(12,2) not null default 0 check (damaged_packs >= 0),
  prior_open_request_packs numeric(12,2) not null default 0 check (prior_open_request_packs >= 0),
  snapshot_is_stale boolean not null default false,
  snapshot_note text not null default '',
  verified_by uuid references public.user_profiles(id),
  snapshot_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (qty_set_id, material_code, batch_group)
);

-- 9. Material Purchase Request Proposals (Idempotent via submission_key — B16, B18)
create table if not exists public.qty_material_requests (
  id uuid primary key default gen_random_uuid(),
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  revision_id uuid not null references public.qty_revisions(id) on delete cascade,
  request_ref text not null unique,
  submission_key text,
  need_date date not null,
  delivery_location text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'approved', 'converted_to_po', 'cancelled')),
  total_estimated_cents bigint not null default 0 check (total_estimated_cents >= 0),
  lines_snapshot jsonb not null default '[]'::jsonb,
  timing_gap_notes text not null default '',
  requested_by uuid not null references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_qty_requests_idempotent
  on public.qty_material_requests(requested_by, submission_key)
  where submission_key is not null;

-- 10. Private Drawings, Supplier Quotes & Exports (B17)
create table if not exists public.qty_files (
  id uuid primary key default gen_random_uuid(),
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  file_kind text not null default 'supplier_quote'
    check (file_kind in ('drawing', 'supplier_quote', 'site_photo', 'export')),
  title text not null,
  storage_path text not null,
  file_name text not null default '',
  is_client_visible boolean not null default false,
  uploaded_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 11. Immutable Audit Events
create table if not exists public.qty_audit_events (
  id uuid primary key default gen_random_uuid(),
  qty_set_id uuid not null references public.qty_sets(id) on delete cascade,
  revision_id uuid references public.qty_revisions(id) on delete set null,
  event_type text not null,
  actor_id uuid not null references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.qty_block_audit_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'qty_audit_events are append-only and cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_qty_audit_immutable on public.qty_audit_events;
create trigger trg_qty_audit_immutable
  before update or delete on public.qty_audit_events
  for each row execute function public.qty_block_audit_mutation();

-- ============================================================================
-- ATOMIC RPC: Reserve Stock & Create Material Request (B16 & B18)
-- ============================================================================
create or replace function public.qty_reserve_and_create_request(
  p_qty_set_id uuid,
  p_revision_id uuid,
  p_submission_key text,
  p_need_date date,
  p_delivery_location text,
  p_total_estimated_cents bigint,
  p_lines_snapshot jsonb,
  p_timing_gap_notes text,
  p_submit_for_review boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing record;
  v_set record;
  v_req_ref text;
  v_req_id uuid;
  v_line jsonb;
  v_mat_code text;
  v_batch text;
  v_req_packs numeric(12,2);
  v_snap record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  -- Check set exists & is not pre-contract bidding draft
  select id, ref_no, is_pre_contract into v_set
  from public.qty_sets where id = p_qty_set_id;

  if not found then
    raise exception 'Quantity set not found';
  end if;

  if v_set.is_pre_contract then
    raise exception 'Pre-contract bidding drafts cannot trigger a purchase request.';
  end if;

  -- Idempotency guard (B16): retry returns existing request ref without duplicating!
  if p_submission_key is not null and length(trim(p_submission_key)) > 0 then
    select id, request_ref, status into v_existing
    from public.qty_material_requests
    where requested_by = v_uid and submission_key = trim(p_submission_key);

    if found then
      return jsonb_build_object(
        'request_id', v_existing.id,
        'request_ref', v_existing.request_ref,
        'status', v_existing.status,
        'reused', true
      );
    end if;
  end if;

  -- Lock supply snapshots FOR UPDATE to prevent concurrent over-reservation (B16)
  for v_line in select * from jsonb_array_elements(coalesce(p_lines_snapshot, '[]'::jsonb))
  loop
    v_mat_code := coalesce(v_line->>'materialCode', '');
    v_batch := coalesce(v_line->>'batchGroup', 'default');
    v_req_packs := coalesce((v_line->>'requestPacks')::numeric, 0);

    select * into v_snap
    from public.qty_supply_snapshots
    where qty_set_id = p_qty_set_id
      and material_code = v_mat_code
      and batch_group = v_batch
    for update;

    if found then
      if v_snap.snapshot_is_stale then
        raise exception 'Stock check required for % before submitting a purchase request.', v_mat_code;
      end if;

      if v_req_packs > 0 then
        update public.qty_supply_snapshots
        set prior_open_request_packs = prior_open_request_packs + v_req_packs,
            updated_at = now()
        where id = v_snap.id;
      end if;
    end if;
  end loop;

  v_req_ref := v_set.ref_no || '-MR-' || lpad(((
    select count(*) + 1 from public.qty_material_requests where qty_set_id = p_qty_set_id
  ))::text, 3, '0');

  insert into public.qty_material_requests (
    qty_set_id,
    revision_id,
    request_ref,
    submission_key,
    need_date,
    delivery_location,
    status,
    total_estimated_cents,
    lines_snapshot,
    timing_gap_notes,
    requested_by
  ) values (
    p_qty_set_id,
    p_revision_id,
    v_req_ref,
    nullif(trim(coalesce(p_submission_key, '')), ''),
    p_need_date,
    coalesce(p_delivery_location, ''),
    case when p_submit_for_review then 'submitted' else 'draft' end,
    greatest(0, coalesce(p_total_estimated_cents, 0)),
    coalesce(p_lines_snapshot, '[]'::jsonb),
    coalesce(p_timing_gap_notes, ''),
    v_uid
  )
  returning id into v_req_id;

  insert into public.qty_audit_events (qty_set_id, revision_id, event_type, actor_id, details)
  values (
    p_qty_set_id,
    p_revision_id,
    case when p_submit_for_review then 'material_request_submitted' else 'material_request_drafted' end,
    v_uid,
    jsonb_build_object('request_ref', v_req_ref, 'total_estimated_cents', p_total_estimated_cents)
  );

  return jsonb_build_object(
    'request_id', v_req_id,
    'request_ref', v_req_ref,
    'status', case when p_submit_for_review then 'submitted' else 'draft' end,
    'reused', false
  );
end;
$$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions, Restricted Access — B17)
-- ============================================================================

create or replace function public.qty_can_access_set(target_set_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles up
    join public.qty_sets qs on qs.id = target_set_id
    where up.id = auth.uid()
      and up.is_active = true
      and (
        up.role = 'admin'
        or qs.owner_id = auth.uid()
        or qs.created_by = auth.uid()
        or not qs.is_restricted
        or (qs.pm_project_id is not null and public.pm_can_access_project(qs.pm_project_id))
      )
  );
$$;

alter table public.qty_materials_library enable row level security;
alter table public.qty_work_templates enable row level security;
alter table public.qty_sets enable row level security;
alter table public.qty_revisions enable row level security;
alter table public.qty_work_items enable row level security;
alter table public.qty_measurements enable row level security;
alter table public.qty_item_resources enable row level security;
alter table public.qty_supply_snapshots enable row level security;
alter table public.qty_material_requests enable row level security;
alter table public.qty_files enable row level security;
alter table public.qty_audit_events enable row level security;

revoke all on public.qty_materials_library from anon;
revoke all on public.qty_work_templates from anon;
revoke all on public.qty_sets from anon;
revoke all on public.qty_revisions from anon;
revoke all on public.qty_work_items from anon;
revoke all on public.qty_measurements from anon;
revoke all on public.qty_item_resources from anon;
revoke all on public.qty_supply_snapshots from anon;
revoke all on public.qty_material_requests from anon;
revoke all on public.qty_files from anon;
revoke all on public.qty_audit_events from anon;

-- Library & Templates: all active staff read; admin/encoder manage
drop policy if exists "qty_lib_select" on public.qty_materials_library;
create policy "qty_lib_select" on public.qty_materials_library for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

drop policy if exists "qty_lib_write" on public.qty_materials_library;
create policy "qty_lib_write" on public.qty_materials_library for all to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')))
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_tmpl_select" on public.qty_work_templates;
create policy "qty_tmpl_select" on public.qty_work_templates for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

drop policy if exists "qty_tmpl_write" on public.qty_work_templates;
create policy "qty_tmpl_write" on public.qty_work_templates for all to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'))
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

-- Quantity Sets & child tables governed by qty_can_access_set
drop policy if exists "qty_sets_select" on public.qty_sets;
create policy "qty_sets_select" on public.qty_sets for select to authenticated
  using (public.qty_can_access_set(id));

drop policy if exists "qty_sets_insert" on public.qty_sets;
create policy "qty_sets_insert" on public.qty_sets for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_sets_update" on public.qty_sets;
create policy "qty_sets_update" on public.qty_sets for update to authenticated
  using (public.qty_can_access_set(id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_rev_all" on public.qty_revisions;
create policy "qty_rev_all" on public.qty_revisions for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_items_all" on public.qty_work_items;
create policy "qty_items_all" on public.qty_work_items for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_meas_all" on public.qty_measurements;
create policy "qty_meas_all" on public.qty_measurements for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_res_all" on public.qty_item_resources;
create policy "qty_res_all" on public.qty_item_resources for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_sup_all" on public.qty_supply_snapshots;
create policy "qty_sup_all" on public.qty_supply_snapshots for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_req_all" on public.qty_material_requests;
create policy "qty_req_all" on public.qty_material_requests for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_files_all" on public.qty_files;
create policy "qty_files_all" on public.qty_files for all to authenticated
  using (public.qty_can_access_set(qty_set_id))
  with check (public.qty_can_access_set(qty_set_id) and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

drop policy if exists "qty_audit_select" on public.qty_audit_events;
create policy "qty_audit_select" on public.qty_audit_events for select to authenticated
  using (public.qty_can_access_set(qty_set_id));

drop policy if exists "qty_audit_insert" on public.qty_audit_events;
create policy "qty_audit_insert" on public.qty_audit_events for insert to authenticated
  with check (public.qty_can_access_set(qty_set_id));

-- ============================================================================
-- PRIVATE STORAGE BUCKET: qty-files (5 MB max; PDF, JPEG, PNG, WebP)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'qty-files',
  'qty-files',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "qty_storage_select" on storage.objects;
create policy "qty_storage_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'qty-files'
    and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true)
  );

drop policy if exists "qty_storage_insert" on storage.objects;
create policy "qty_storage_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'qty-files'
    and exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder'))
  );

-- ============================================================================
-- SEED ILLUSTRATIVE MATERIALS & TRADE TEMPLATES (Matches Silang Sample Pilot)
-- ============================================================================
insert into public.qty_materials_library (
  material_code, name, specification, trade, demand_unit, pack_unit, pack_content,
  is_divisible, min_order_packs, unit_price_cents, supplier_name, quote_ref, expires_on, is_sample
) values
  ('T-01', 'Floor tile', '60×60 cm porcelain floor tile, 4 pcs/box (1.44 m²/box)', 'Floor Finishes', 'sqm', 'box', 1.44, false, 1, 96000, 'Sample Tile Depot Cavite', 'SQ-2026-T01', '2027-06-30', true),
  ('A-01', 'Adhesive', '25 kg polymer-modified tile adhesive bag', 'Floor Finishes', 'bag', 'bag', 1.00, false, 1, 32000, 'Sample Builders Supply', 'SQ-2026-A01', '2027-06-30', true),
  ('G-01', 'Grout', '2 kg sanded tile grout pack (matching shade)', 'Floor Finishes', 'kg', 'pack', 2.00, false, 1, 18000, 'Sample Builders Supply', 'SQ-2026-G01', '2027-06-30', true),
  ('M-CHB4', 'CHB 4" Concrete Hollow Block', 'Standard load-bearing 4" CHB (12.5 pcs/m²)', 'Masonry', 'pcs', 'pcs', 1.00, false, 50, 1800, 'Sample Cavite Aggregates', 'SQ-2026-M01', '2027-06-30', true),
  ('M-CEM40', 'Portland Cement (40 kg)', 'Type 1 Portland cement 40 kg bag', 'Masonry', 'bag', 'bag', 1.00, false, 10, 24500, 'Sample Cavite Aggregates', 'SQ-2026-M02', '2027-06-30', true),
  ('P-LATEX', 'Acrylic Latex Paint (4 L)', 'Interior semi-gloss acrylic latex (25 m²/4L per coat)', 'Plaster & Painting', 'L', 'gal', 4.00, false, 1, 78000, 'Sample Paint Center', 'SQ-2026-P01', '2027-06-30', true)
on conflict (material_code) do nothing;

insert into public.qty_work_templates (
  template_code, trade, title, work_unit, measurement_method, specification,
  default_labor_rate_cents, default_equipment_fixed_cents, default_selling_rate_cents, resource_rules
) values
  (
    'TMPL-FIN-TILE',
    'Floor Finishes',
    'Supply and install floor tiles',
    'sqm',
    'Net surface by room, pattern and product',
    '60×60 cm porcelain tiles with polymer adhesive and 2 kg sanded grout',
    35000,
    120000,
    150000,
    '[
      {"material_code":"T-01","material_name":"Floor tile","consumption_per_unit":1.0,"demand_unit":"sqm","waste_pct":10,"waste_included_in_consumption":false,"pack_content":1.44,"pack_unit":"box","price_per_pack_cents":96000},
      {"material_code":"A-01","material_name":"Adhesive","consumption_per_unit":0.25,"demand_unit":"bag","waste_pct":0,"waste_included_in_consumption":false,"pack_content":1.0,"pack_unit":"bag","price_per_pack_cents":32000},
      {"material_code":"G-01","material_name":"Grout","consumption_per_unit":0.20,"demand_unit":"kg","waste_pct":0,"waste_included_in_consumption":false,"pack_content":2.0,"pack_unit":"pack","price_per_pack_cents":18000}
    ]'::jsonb
  ),
  (
    'TMPL-MAS-CHB4',
    'Masonry',
    'CHB 4" wall layout & mortar',
    'sqm',
    'Net wall area by wall type (openings deducted once)',
    '4" concrete hollow block with Class B mortar',
    28000,
    50000,
    98000,
    '[
      {"material_code":"M-CHB4","material_name":"CHB 4\" Concrete Hollow Block","consumption_per_unit":12.5,"demand_unit":"pcs","waste_pct":5,"waste_included_in_consumption":false,"pack_content":1.0,"pack_unit":"pcs","price_per_pack_cents":1800},
      {"material_code":"M-CEM40","material_name":"Portland Cement (40 kg)","consumption_per_unit":0.525,"demand_unit":"bag","waste_pct":5,"waste_included_in_consumption":false,"pack_content":1.0,"pack_unit":"bag","price_per_pack_cents":24500}
    ]'::jsonb
  ),
  (
    'TMPL-PNT-INT',
    'Plaster & Painting',
    'Interior wall painting (2 coats)',
    'sqm',
    'Surface area by face and finish (both faces if applicable)',
    'Acrylic latex paint 2 coats over primed plaster',
    16000,
    25000,
    42000,
    '[
      {"material_code":"P-LATEX","material_name":"Acrylic Latex Paint (4 L)","consumption_per_unit":0.32,"demand_unit":"L","waste_pct":5,"waste_included_in_consumption":false,"pack_content":4.0,"pack_unit":"gal","price_per_pack_cents":78000}
    ]'::jsonb
  )
on conflict (template_code) do nothing;
