-- Prime Stallion Project Management System — Migration 006
-- Connects 1:1 to cf_projects without modifying finance status or posting automatic cash entries.
-- Exact decimal quantities (numeric 10,2) and exact integer centavos (BIGINT).

begin;

-- ============================================================================
-- 1. PROJECT OPERATIONS EXTENSION & SITE MEMBERSHIPS (1:1 to cf_projects)
-- ============================================================================

create table if not exists public.pm_projects (
  id uuid primary key default gen_random_uuid(),
  cf_project_id uuid not null unique references public.cf_projects (id) on delete restrict,
  source_quotation_id uuid references public.qtn_quotations (id),
  contract_ref text unique check (contract_ref is null or char_length(trim(contract_ref)) between 2 and 64),
  operational_stage text not null default 'setup' check (
    operational_stage in ('setup', 'planned', 'active', 'for_turnover', 'handed_over', 'closed')
  ),
  is_on_hold boolean not null default false,
  hold_reason text not null default '' check (char_length(hold_reason) <= 400),
  start_condition text not null default 'Permits cleared and mobilization notice signed',
  agreed_start_date date,
  agreed_finish_date date,
  forecast_finish_date date,
  forecast_basis text not null default 'manual' check (forecast_basis in ('manual', 'calculated')),
  forecast_updated_at timestamptz,
  baseline_version integer not null default 0 check (baseline_version >= 0),
  baseline_approved_at timestamptz,
  workweek_days integer not null default 6 check (workweek_days between 5 and 7),
  remaining_uncommitted_cents bigint not null default 0 check (remaining_uncommitted_cents >= 0),
  project_manager_id uuid references public.user_profiles (id),
  site_engineer_id uuid references public.user_profiles (id),
  is_restricted boolean not null default false,
  municipality text not null default '' check (char_length(municipality) <= 120),
  province text not null default '' check (char_length(province) <= 120),
  scope_summary text not null default '' check (char_length(scope_summary) <= 2000),
  warranty_terms text not null default '12-month workmanship warranty from signed turnover certificate.',
  handover_date date,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pm_projects_stage
  on public.pm_projects (operational_stage, forecast_finish_date);

create table if not exists public.pm_memberships (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  site_role text not null check (
    site_role in ('manager', 'site_engineer', 'foreman', 'procurement', 'client_coord', 'viewer')
  ),
  created_at timestamptz not null default now(),
  unique (pm_project_id, user_id)
);

-- ============================================================================
-- 2. WORK SCHEDULE, WEIGHTS & DEPENDENCIES (P03, P04, P05, P15)
-- ============================================================================

create table if not exists public.pm_tasks (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  task_code text not null check (char_length(trim(task_code)) between 1 and 32),
  phase_name text not null default 'Construction' check (char_length(phase_name) <= 100),
  title text not null check (char_length(trim(title)) between 2 and 200),
  location_zone text not null default 'Main Site' check (char_length(location_zone) <= 120),
  unit text not null default 'lot' check (unit in ('sqm', 'lm', 'cu_m', 'pcs', 'set', 'lot', 'step')),
  approved_qty numeric(10, 2) not null default 1 check (approved_qty > 0),
  verified_qty numeric(10, 2) not null default 0 check (verified_qty >= 0),
  weight_pct numeric(6, 2) not null default 0 check (weight_pct >= 0 and weight_pct <= 100),
  planned_pct_cutoff numeric(6, 2) not null default 0 check (planned_pct_cutoff >= 0 and planned_pct_cutoff <= 100),
  baseline_start date,
  baseline_finish date,
  forecast_start date,
  forecast_finish date,
  actual_start date,
  actual_finish date,
  predecessor_task_code text not null default '',
  lag_days integer not null default 0,
  status text not null default 'ready' check (
    status in ('ready', 'in_progress', 'blocked', 'for_inspection', 'verified_complete')
  ),
  requires_inspection boolean not null default false,
  inspection_passed boolean not null default false,
  drawing_ref text not null default '' check (char_length(drawing_ref) <= 80),
  drawing_rev text not null default '' check (char_length(drawing_rev) <= 32),
  owner_name text not null default '' check (char_length(owner_name) <= 120),
  is_at_risk boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pm_project_id, task_code)
);

create index if not exists idx_pm_tasks_project
  on public.pm_tasks (pm_project_id, sort_order);

-- ============================================================================
-- 3. DAILY SITE DIARY & QUANTITY VERIFICATION (P06, P07, P08, P09)
-- ============================================================================

create table if not exists public.pm_daily_reports (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete restrict,
  report_date date not null,
  shift text not null default 'Day' check (shift in ('Day', 'Night', 'Extended')),
  weather_conditions text not null default 'Clear' check (char_length(weather_conditions) <= 80),
  crew_count integer not null default 0 check (crew_count >= 0),
  crew_summary text not null default '' check (char_length(crew_summary) <= 500),
  equipment_notes text not null default '' check (char_length(equipment_notes) <= 500),
  tomorrow_plan text not null default '' check (char_length(tomorrow_plan) <= 1000),
  no_work_reason text not null default '' check (char_length(no_work_reason) <= 300),
  submission_key text check (submission_key is null or char_length(submission_key) <= 120),
  status text not null default 'submitted' check (status in ('draft', 'submitted', 'reviewed')),
  reported_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_pm_reports_submission_key_unique
  on public.pm_daily_reports (reported_by, submission_key)
  where submission_key is not null;

create table if not exists public.pm_report_lines (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.pm_daily_reports (id) on delete cascade,
  pm_project_id uuid not null references public.pm_projects (id) on delete restrict,
  task_id uuid not null references public.pm_tasks (id) on delete restrict,
  reported_qty numeric(10, 2) not null check (reported_qty > 0),
  approved_qty numeric(10, 2) not null default 0 check (approved_qty >= 0),
  rejected_qty numeric(10, 2) not null default 0 check (rejected_qty >= 0),
  zone_label text not null default '' check (char_length(zone_label) <= 120),
  evidence_note text not null default '' check (char_length(evidence_note) <= 400),
  evidence_count integer not null default 0 check (evidence_count >= 0),
  status text not null default 'pending_review' check (
    status in ('pending_review', 'approved', 'partially_approved', 'returned')
  ),
  review_comment text not null default '' check (char_length(review_comment) <= 500),
  reviewed_by uuid references public.user_profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_pm_report_lines_pending
  on public.pm_report_lines (pm_project_id, status, created_at desc);

-- ============================================================================
-- 4. ISSUES, INSPECTIONS, MATERIALS, DRAWINGS, CHANGES, MILESTONES, TURNOVER
-- ============================================================================

create table if not exists public.pm_issues (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  issue_kind text not null default 'site_issue' check (
    issue_kind in ('site_issue', 'rfi', 'delivery', 'client_decision', 'inspection')
  ),
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text not null default '' check (char_length(description) <= 1500),
  affected_task_code text not null default '' check (char_length(affected_task_code) <= 32),
  drawing_ref text not null default '' check (char_length(drawing_ref) <= 80),
  owner_name text not null default '' check (char_length(owner_name) <= 120),
  due_date date,
  priority text not null default 'normal' check (priority in ('high', 'normal', 'low')),
  status text not null default 'open' check (status in ('open', 'resolved', 'closed')),
  resolution_note text not null default '' check (char_length(resolution_note) <= 1000),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pm_materials (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  task_id uuid references public.pm_tasks (id) on delete set null,
  item_name text not null check (char_length(trim(item_name)) between 2 and 200),
  unit text not null default 'pcs' check (char_length(unit) <= 24),
  cost_code text not null default '' check (char_length(cost_code) <= 48),
  ordered_qty numeric(10, 2) not null check (ordered_qty > 0),
  delivered_qty numeric(10, 2) not null default 0 check (delivered_qty >= 0),
  rejected_qty numeric(10, 2) not null default 0 check (rejected_qty >= 0),
  po_ref text not null default '' check (char_length(po_ref) <= 80),
  dr_ref text not null default '' check (char_length(dr_ref) <= 80),
  needed_date date,
  status text not null default 'requested' check (
    status in ('requested', 'approved', 'ordered', 'partially_delivered', 'delivered', 'cancelled')
  ),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pm_drawings (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  discipline text not null default 'Architectural' check (char_length(discipline) <= 64),
  sheet_no text not null check (char_length(trim(sheet_no)) between 1 and 40),
  title text not null check (char_length(trim(title)) between 2 and 200),
  revision_no text not null default 'Rev 01' check (char_length(trim(revision_no)) between 1 and 32),
  release_status text not null default 'current' check (
    release_status in ('draft', 'current', 'superseded')
  ),
  effective_date date not null default current_date,
  storage_path text,
  file_name text not null default '' check (char_length(file_name) <= 200),
  is_client_visible boolean not null default false,
  uploaded_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.pm_change_orders (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  co_code text not null check (char_length(trim(co_code)) between 2 and 32),
  title text not null check (char_length(trim(title)) between 2 and 200),
  scope_item_key text not null default '' check (char_length(scope_item_key) <= 80),
  initiating_party text not null default 'Client' check (char_length(initiating_party) <= 80),
  reason text not null default '' check (char_length(reason) <= 1000),
  price_delta_cents bigint not null default 0,
  budget_delta_cents bigint not null default 0,
  time_delta_days integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_by uuid references public.user_profiles (id),
  approved_at timestamptz,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  unique (pm_project_id, co_code)
);

create table if not exists public.pm_milestones (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  milestone_code text not null check (char_length(trim(milestone_code)) between 2 and 32),
  title text not null check (char_length(trim(title)) between 2 and 200),
  trigger_condition text not null default '' check (char_length(trigger_condition) <= 300),
  gross_amount_cents bigint not null check (gross_amount_cents > 0),
  retention_cents bigint not null default 0 check (retention_cents >= 0 and retention_cents <= gross_amount_cents),
  due_date date,
  evidence_note text not null default '' check (char_length(evidence_note) <= 500),
  status text not null default 'planned' check (
    status in ('planned', 'ready_for_review', 'submitted_to_finance', 'billed', 'disputed')
  ),
  finance_open_item_id uuid unique references public.open_items (id), -- P13 idempotent finance billing!
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pm_punch_items (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  item_kind text not null default 'punch' check (item_kind in ('punch', 'closeout_doc', 'warranty')),
  location_zone text not null default '' check (char_length(location_zone) <= 120),
  description text not null check (char_length(trim(description)) between 2 and 400),
  trade text not null default '' check (char_length(trade) <= 80),
  owner_name text not null default '' check (char_length(owner_name) <= 120),
  due_date date,
  blocks_handover boolean not null default true,
  status text not null default 'open' check (status in ('open', 'corrected', 'verified_closed')),
  verified_by uuid references public.user_profiles (id),
  verified_at timestamptz,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.pm_client_updates (
  id uuid primary key default gen_random_uuid(),
  pm_project_id uuid not null references public.pm_projects (id) on delete cascade,
  cutoff_date date not null,
  audience text not null default 'client' check (audience in ('client', 'internal')),
  summary_text text not null,
  verified_pct numeric(5, 2) not null default 0,
  planned_pct numeric(5, 2) not null default 0,
  forecast_finish date,
  status text not null default 'draft' check (status in ('draft', 'approved', 'delivered')),
  recipient text not null default '' check (char_length(recipient) <= 160),
  channel text not null default '' check (char_length(channel) <= 40),
  delivered_at timestamptz,
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 5. ATOMIC QUANTITY VERIFICATION RPC (P06, P07, P09 Concurrency Lock)
-- ============================================================================

create or replace function public.pm_verify_report_line(
  p_line_id uuid,
  p_accept_qty numeric,
  p_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
  v_task record;
  v_new_verified numeric(10, 2);
  v_next_line_status text;
  v_next_task_status text;
begin
  if not public.cf_can_encode() then
    raise exception 'Permission denied: reviewer role required.';
  end if;

  if p_accept_qty < 0 then
    raise exception 'Accepted quantity cannot be negative.';
  end if;

  select * into v_line
  from public.pm_report_lines
  where id = p_line_id
  for update;

  if not found then
    raise exception 'Site report line not found.';
  end if;

  if v_line.status <> 'pending_review' then
    raise exception 'This site report line has already been reviewed (%).', v_line.status;
  end if;

  if p_accept_qty > v_line.reported_qty then
    raise exception 'Accepted quantity (%) cannot exceed reported quantity (%).', p_accept_qty, v_line.reported_qty;
  end if;

  select * into v_task
  from public.pm_tasks
  where id = v_line.task_id
  for update;

  if not found then
    raise exception 'Linked schedule task not found.';
  end if;

  v_new_verified := v_task.verified_qty + p_accept_qty;

  -- P09: Prevent concurrent approvals from exceeding approved task scope quantity!
  if v_new_verified > v_task.approved_qty then
    raise exception 'Conflict: approving % would bring verified quantity to %, exceeding approved scope of %. Resolve scope change first.',
      p_accept_qty, v_new_verified, v_task.approved_qty;
  end if;

  if p_accept_qty = 0 then
    v_next_line_status := 'returned';
  elsif p_accept_qty < v_line.reported_qty then
    v_next_line_status := 'partially_approved';
  else
    v_next_line_status := 'approved';
  end if;

  update public.pm_report_lines
  set
    approved_qty = p_accept_qty,
    rejected_qty = greatest(0, v_line.reported_qty - p_accept_qty),
    status = v_next_line_status,
    review_comment = coalesce(p_comment, ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_line_id;

  v_next_task_status := v_task.status;
  if p_accept_qty > 0 then
    if v_new_verified >= v_task.approved_qty and (not v_task.requires_inspection or v_task.inspection_passed) then
      v_next_task_status := 'verified_complete';
    elsif v_new_verified >= v_task.approved_qty and v_task.requires_inspection then
      v_next_task_status := 'for_inspection';
    else
      v_next_task_status := 'in_progress';
    end if;

    update public.pm_tasks
    set
      verified_qty = v_new_verified,
      status = v_next_task_status,
      actual_start = coalesce(actual_start, current_date),
      actual_finish = case when v_next_task_status = 'verified_complete' then current_date else actual_finish end,
      updated_at = now()
    where id = v_task.id;
  end if;

  return jsonb_build_object(
    'line_status', v_next_line_status,
    'verified_qty', v_new_verified,
    'approved_qty', v_task.approved_qty,
    'task_status', v_next_task_status
  );
end;
$$;

-- ============================================================================
-- 6. ROW-LEVEL SECURITY (P16 Site Membership Isolation & Zero Anon Access)
-- ============================================================================

create or replace function public.pm_can_access_project(target_pm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pm_projects p
    where p.id = target_pm_id
      and public.cf_is_active_member()
      and (
        public.cf_is_admin()
        or p.created_by = auth.uid()
        or p.project_manager_id = auth.uid()
        or p.site_engineer_id = auth.uid()
        or p.is_restricted = false
        or exists (
          select 1 from public.pm_memberships m
          where m.pm_project_id = p.id and m.user_id = auth.uid()
        )
      )
  );
$$;

alter table public.pm_projects enable row level security;
alter table public.pm_memberships enable row level security;
alter table public.pm_tasks enable row level security;
alter table public.pm_daily_reports enable row level security;
alter table public.pm_report_lines enable row level security;
alter table public.pm_issues enable row level security;
alter table public.pm_materials enable row level security;
alter table public.pm_drawings enable row level security;
alter table public.pm_change_orders enable row level security;
alter table public.pm_milestones enable row level security;
alter table public.pm_punch_items enable row level security;
alter table public.pm_client_updates enable row level security;

revoke all on public.pm_projects from anon;
revoke all on public.pm_memberships from anon;
revoke all on public.pm_tasks from anon;
revoke all on public.pm_daily_reports from anon;
revoke all on public.pm_report_lines from anon;
revoke all on public.pm_issues from anon;
revoke all on public.pm_materials from anon;
revoke all on public.pm_drawings from anon;
revoke all on public.pm_change_orders from anon;
revoke all on public.pm_milestones from anon;
revoke all on public.pm_punch_items from anon;
revoke all on public.pm_client_updates from anon;

-- Policies for pm_projects
drop policy if exists "pm_projects_select" on public.pm_projects;
create policy "pm_projects_select" on public.pm_projects
  for select to authenticated using (public.pm_can_access_project(id));

drop policy if exists "pm_projects_write" on public.pm_projects;
create policy "pm_projects_write" on public.pm_projects
  for all to authenticated
  using (public.cf_can_encode() and public.pm_can_access_project(id))
  with check (public.cf_can_encode());

-- Memberships
drop policy if exists "pm_memberships_select" on public.pm_memberships;
create policy "pm_memberships_select" on public.pm_memberships
  for select to authenticated using (public.pm_can_access_project(pm_project_id));

drop policy if exists "pm_memberships_admin_write" on public.pm_memberships;
create policy "pm_memberships_admin_write" on public.pm_memberships
  for all to authenticated using (public.cf_is_admin()) with check (public.cf_is_admin());

-- Child project tables (uniform access via pm_can_access_project)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'pm_tasks',
    'pm_daily_reports',
    'pm_report_lines',
    'pm_issues',
    'pm_materials',
    'pm_drawings',
    'pm_change_orders',
    'pm_milestones',
    'pm_punch_items',
    'pm_client_updates'
  ]
  loop
    execute format('drop policy if exists "%s_select" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_select" on public.%I for select to authenticated using (public.pm_can_access_project(pm_project_id))',
      tbl, tbl
    );
    execute format('drop policy if exists "%s_write" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_write" on public.%I for all to authenticated using (public.cf_can_encode() and public.pm_can_access_project(pm_project_id)) with check (public.cf_can_encode() and public.pm_can_access_project(pm_project_id))',
      tbl, tbl
    );
  end loop;
end $$;

-- Private storage bucket for site photos, drawings & inspection evidence (5 MB max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pm-files',
  'pm-files',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "pm_storage_select" on storage.objects;
create policy "pm_storage_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'pm-files' and public.cf_is_active_member());

drop policy if exists "pm_storage_insert" on storage.objects;
create policy "pm_storage_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pm-files' and public.cf_can_encode());

commit;
