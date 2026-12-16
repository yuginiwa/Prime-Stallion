-- Prime Stallion Construction Cost Estimator — Migration 004
-- Private pre-construction estimation module (/estimates), strictly separated from /cashflow ledger.
-- All money stored as exact integer centavos (BIGINT); areas & quantities as numeric(10, 2) (0.01 precision).

begin;

-- ============================================================================
-- 1. RATE LIBRARY & FINISH SPECIFICATIONS (Inactive Examples by Default)
-- ============================================================================

create table if not exists public.est_rate_versions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 2 and 48),
  package_name text not null check (package_name in ('bare', 'standard', 'elegant', 'custom')),
  display_name text not null check (char_length(trim(display_name)) between 2 and 120),
  project_type text not null check (
    project_type in (
      'residential_new',
      'apartment',
      'renovation',
      'commercial_fitout',
      'fence_gates',
      'roof_deck',
      'external_works'
    )
  ),
  space_type text not null default 'enclosed' check (
    space_type in (
      'enclosed',
      'terrace',
      'balcony',
      'carport',
      'roof_deck',
      'common_area',
      'fence_run',
      'gate',
      'other'
    )
  ),
  unit text not null default 'sqm' check (unit in ('sqm', 'lm', 'lot', 'unit')),
  province text not null default 'Cavite',
  municipality text, -- NULL means approved wider province/regional coverage
  rate_cents bigint not null check (rate_cents > 0),
  tax_inclusive boolean not null default true,
  tax_policy_note text not null default 'Selling rate on inclusive preliminary basis; confirm tax treatment on formal quotation.',
  spec_rows jsonb not null default '[]'::jsonb,
  effective_from date not null default current_date,
  effective_to date,
  version_no integer not null default 1 check (version_no >= 1),
  status text not null default 'inactive_example' check (
    status in ('inactive_example', 'approved', 'retired')
  ),
  notes text not null default '',
  approved_by uuid references public.user_profiles (id),
  approved_at timestamptz,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_est_rates_lookup
  on public.est_rate_versions (status, project_type, package_name, space_type, province, municipality);

-- ============================================================================
-- 2. ESTIMATES, REVISIONS, SCENARIOS, LINE ITEMS, EVENTS & PRIVATE FILES
-- ============================================================================

create sequence if not exists public.est_ref_seq start with 1 increment by 1;

create or replace function public.est_next_reference()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  yr text := to_char((now() at time zone 'Asia/Manila'), 'YYYY');
  seq_num bigint := nextval('public.est_ref_seq');
begin
  return 'PS-EST-' || yr || '-' || lpad(seq_num::text, 4, '0');
end;
$$;

create table if not exists public.est_estimates (
  id uuid primary key default gen_random_uuid(),
  estimate_no text not null unique default public.est_next_reference(),
  owner_id uuid not null references public.user_profiles (id),
  lead_ref text not null default '' check (char_length(lead_ref) <= 80),
  client_name text not null default '' check (char_length(client_name) <= 160),
  client_contact text not null default '' check (char_length(client_contact) <= 120),
  client_email text not null default '' check (char_length(client_email) <= 180),
  project_name text not null default 'Untitled Residential Estimate' check (char_length(project_name) <= 180),
  project_type text not null default 'residential_new' check (
    project_type in (
      'residential_new',
      'apartment',
      'renovation',
      'commercial_fitout',
      'fence_gates',
      'roof_deck',
      'external_works'
    )
  ),
  municipality text not null default '' check (char_length(municipality) <= 120),
  province text not null default '' check (char_length(province) <= 120),
  is_sample_calc boolean not null default false,
  is_restricted boolean not null default false, -- E15: restricts visibility to owner & admin only
  lot_area_sqm numeric(10, 2) check (lot_area_sqm is null or lot_area_sqm >= 0),
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms integer check (bathrooms is null or bathrooms >= 0),
  target_start text not null default '' check (char_length(target_start) <= 80),
  site_notes text not null default '' check (char_length(site_notes) <= 1000),
  next_action text not null default '' check (char_length(next_action) <= 200),
  next_action_due date,
  current_revision_no integer not null default 1 check (current_revision_no >= 1),
  latest_status text not null default 'draft' check (
    latest_status in (
      'draft',
      'in_review',
      'changes_requested',
      'approved',
      'issued',
      'superseded',
      'expired',
      'closed_won',
      'closed_lost',
      'on_hold'
    )
  ),
  quotation_handoff_ref text unique, -- E16: guarantees single idempotent draft quotation handoff
  quotation_handoff_at timestamptz,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_est_estimates_owner_status
  on public.est_estimates (is_archived, latest_status, owner_id, updated_at desc);

create table if not exists public.est_revisions (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.est_estimates (id) on delete restrict,
  revision_no integer not null check (revision_no >= 1),
  parent_revision_id uuid references public.est_revisions (id),
  version_lock integer not null default 1 check (version_lock >= 1),
  status text not null default 'draft' check (
    status in (
      'draft',
      'in_review',
      'changes_requested',
      'approved',
      'issued',
      'superseded',
      'expired'
    )
  ),
  submission_key text check (submission_key is null or char_length(submission_key) <= 120),
  client_budget_cents bigint check (client_budget_cents is null or client_budget_cents >= 0),
  budget_includes_extras boolean not null default false,
  area_source text not null default 'client_statement' check (
    area_source in ('client_statement', 'sketch', 'dated_plan', 'assumed_discussion')
  ),
  declared_total_sqm numeric(10, 2) check (declared_total_sqm is null or declared_total_sqm >= 0),
  assumptions text not null default '' check (char_length(assumptions) <= 2000),
  internal_notes text not null default '' check (char_length(internal_notes) <= 2000),
  tax_wording text not null default 'Preliminary selling estimate only. Confirm final tax treatment, plans, and site conditions before formal quotation.',
  selected_scenario_id uuid,
  reviewer_id uuid references public.user_profiles (id),
  review_notes text not null default '' check (char_length(review_notes) <= 2000),
  reviewed_at timestamptz,
  approved_by uuid references public.user_profiles (id),
  approved_at timestamptz,
  valid_until date,
  change_reason text not null default '' check (char_length(change_reason) <= 500),
  is_partial_release boolean not null default false,
  partial_release_approved_by uuid references public.user_profiles (id),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (estimate_id, revision_no)
);

create unique index if not exists idx_est_revisions_submission_key_unique
  on public.est_revisions (created_by, submission_key)
  where submission_key is not null;

create table if not exists public.est_scenarios (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.est_revisions (id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 140),
  mode text not null default 'known_area' check (
    mode in (
      'known_area',
      'budget_first',
      'lot_only',
      'finish_comparison',
      'mixed_scope',
      'alternative'
    )
  ),
  package_name text not null default 'standard' check (
    package_name in ('bare', 'standard', 'elegant', 'custom')
  ),
  pricing_date date not null default current_date,
  total_area_sqm numeric(10, 2) not null default 0 check (total_area_sqm >= 0),
  footprint_sqm numeric(10, 2) check (footprint_sqm is null or footprint_sqm >= 0),
  building_subtotal_cents bigint not null default 0 check (building_subtotal_cents >= 0),
  extras_subtotal_cents bigint not null default 0 check (extras_subtotal_cents >= 0),
  allowances_subtotal_cents bigint not null default 0 check (allowances_subtotal_cents >= 0),
  adjustments_cents bigint not null default 0,
  discounts_cents bigint not null default 0 check (discounts_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  preliminary_total_cents bigint not null default 0 check (preliminary_total_cents >= 0),
  budget_diff_cents bigint,
  is_complete boolean not null default true,
  uses_sample_rates boolean not null default false,
  needs_rate_review boolean not null default false,
  warnings jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_est_scenarios_revision
  on public.est_scenarios (revision_id, sort_order);

create table if not exists public.est_scenario_lines (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references public.est_scenarios (id) on delete cascade,
  line_kind text not null check (line_kind in ('area', 'extra', 'allowance', 'scope_item')),
  level_label text not null default '' check (char_length(level_label) <= 80),
  space_type text not null default 'enclosed' check (
    space_type in (
      'enclosed',
      'terrace',
      'balcony',
      'carport',
      'roof_deck',
      'common_area',
      'fence_run',
      'gate',
      'other'
    )
  ),
  description text not null check (char_length(trim(description)) between 1 and 240),
  quantity numeric(10, 2) not null default 0 check (quantity >= 0),
  unit text not null default 'sqm' check (unit in ('sqm', 'lm', 'lot', 'unit')),
  length_m numeric(10, 2) check (length_m is null or length_m >= 0),
  width_m numeric(10, 2) check (width_m is null or width_m >= 0),
  unit_count integer check (unit_count is null or unit_count >= 1),
  deduction_qty numeric(10, 2) not null default 0 check (deduction_qty >= 0),
  measurement_source text not null default 'client_statement' check (
    measurement_source in ('client_statement', 'sketch', 'dated_plan', 'assumed_discussion')
  ),
  coverage_state text not null default 'priced_extra' check (
    coverage_state in ('included', 'priced_extra', 'provisional_allowance', 'excluded', 'needs_pricing')
  ),
  parent_line_ref text not null default '',
  rate_version_id uuid references public.est_rate_versions (id),
  rate_snapshot_cents bigint check (rate_snapshot_cents is null or rate_snapshot_cents >= 0),
  rate_label_snapshot text not null default '',
  line_total_cents bigint not null default 0 check (line_total_cents >= 0),
  supplied_by text not null default '' check (char_length(supplied_by) <= 120),
  note text not null default '' check (char_length(note) <= 500),
  sort_order integer not null default 0
);

create index if not exists idx_est_scenario_lines_scenario
  on public.est_scenario_lines (scenario_id, sort_order);

create table if not exists public.est_events (
  id bigint generated always as identity primary key,
  estimate_id uuid not null references public.est_estimates (id) on delete restrict,
  revision_id uuid references public.est_revisions (id) on delete restrict,
  action text not null check (
    action in (
      'create',
      'save_draft',
      'new_revision',
      'submit_review',
      'request_changes',
      'approve',
      'partial_release_approved',
      'issue',
      'pdf_export',
      'copy_message',
      'delivery_recorded',
      'ocular_requested',
      'quotation_handoff',
      'status_change',
      'file_upload',
      'rate_change'
    )
  ),
  actor_id uuid references public.user_profiles (id),
  channel text not null default '',
  recipient text not null default '',
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_est_events_estimate
  on public.est_events (estimate_id, created_at desc);

create table if not exists public.est_files (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.est_estimates (id) on delete restrict,
  revision_id uuid references public.est_revisions (id) on delete restrict,
  file_name text not null check (char_length(trim(file_name)) between 1 and 200),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  uploaded_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. IMMUTABILITY TRIGGERS (No Hard Deletes on Estimates, Revisions or Events)
-- ============================================================================

create or replace function public.est_prevent_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Estimate records and event logs cannot be permanently deleted.';
end;
$$;

drop trigger if exists trg_prevent_est_estimate_delete on public.est_estimates;
create trigger trg_prevent_est_estimate_delete
  before delete on public.est_estimates
  for each row execute function public.est_prevent_delete();

drop trigger if exists trg_prevent_est_revision_delete on public.est_revisions;
create trigger trg_prevent_est_revision_delete
  before delete on public.est_revisions
  for each row execute function public.est_prevent_delete();

drop trigger if exists trg_prevent_est_event_delete on public.est_events;
create trigger trg_prevent_est_event_delete
  before delete on public.est_events
  for each row execute function public.est_prevent_delete();

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (E15 Strict Restricted Lead & File Protection)
-- ============================================================================

create or replace function public.est_can_access_estimate(target_estimate_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.est_estimates e
    where e.id = target_estimate_id
      and public.cf_is_active_member()
      and (
        public.cf_is_admin()
        or e.owner_id = auth.uid()
        or e.is_restricted = false
      )
  );
$$;

alter table public.est_rate_versions enable row level security;
alter table public.est_estimates enable row level security;
alter table public.est_revisions enable row level security;
alter table public.est_scenarios enable row level security;
alter table public.est_scenario_lines enable row level security;
alter table public.est_events enable row level security;
alter table public.est_files enable row level security;

revoke all on public.est_rate_versions from anon;
revoke all on public.est_estimates from anon;
revoke all on public.est_revisions from anon;
revoke all on public.est_scenarios from anon;
revoke all on public.est_scenario_lines from anon;
revoke all on public.est_events from anon;
revoke all on public.est_files from anon;

-- Rate library: active members read; admins manage
drop policy if exists "est_rates_select" on public.est_rate_versions;
create policy "est_rates_select" on public.est_rate_versions
  for select to authenticated using (public.cf_is_active_member());

drop policy if exists "est_rates_admin_write" on public.est_rate_versions;
create policy "est_rates_admin_write" on public.est_rate_versions
  for all to authenticated
  using (public.cf_is_admin())
  with check (public.cf_is_admin());

-- Estimates: E15 restricted check on select; encoders/admins insert own; owner or admin updates
drop policy if exists "est_estimates_select" on public.est_estimates;
create policy "est_estimates_select" on public.est_estimates
  for select to authenticated using (public.est_can_access_estimate(id));

drop policy if exists "est_estimates_insert" on public.est_estimates;
create policy "est_estimates_insert" on public.est_estimates
  for insert to authenticated
  with check (public.cf_can_encode() and owner_id = auth.uid());

drop policy if exists "est_estimates_update" on public.est_estimates;
create policy "est_estimates_update" on public.est_estimates
  for update to authenticated
  using (public.cf_is_admin() or (public.cf_can_encode() and owner_id = auth.uid()))
  with check (public.cf_is_admin() or (public.cf_can_encode() and owner_id = auth.uid()));

-- Revisions
drop policy if exists "est_revisions_select" on public.est_revisions;
create policy "est_revisions_select" on public.est_revisions
  for select to authenticated using (public.est_can_access_estimate(estimate_id));

drop policy if exists "est_revisions_insert" on public.est_revisions;
create policy "est_revisions_insert" on public.est_revisions
  for insert to authenticated
  with check (
    public.cf_can_encode()
    and created_by = auth.uid()
    and public.est_can_access_estimate(estimate_id)
  );

drop policy if exists "est_revisions_update" on public.est_revisions;
create policy "est_revisions_update" on public.est_revisions
  for update to authenticated
  using (public.est_can_access_estimate(estimate_id) and (public.cf_is_admin() or created_by = auth.uid()))
  with check (public.est_can_access_estimate(estimate_id) and (public.cf_is_admin() or created_by = auth.uid()));

-- Scenarios
drop policy if exists "est_scenarios_select" on public.est_scenarios;
create policy "est_scenarios_select" on public.est_scenarios
  for select to authenticated
  using (
    exists (
      select 1 from public.est_revisions r
      where r.id = revision_id and public.est_can_access_estimate(r.estimate_id)
    )
  );

drop policy if exists "est_scenarios_write" on public.est_scenarios;
create policy "est_scenarios_write" on public.est_scenarios
  for all to authenticated
  using (
    public.cf_can_encode()
    and exists (
      select 1 from public.est_revisions r
      where r.id = revision_id and public.est_can_access_estimate(r.estimate_id)
    )
  )
  with check (
    public.cf_can_encode()
    and exists (
      select 1 from public.est_revisions r
      where r.id = revision_id and public.est_can_access_estimate(r.estimate_id)
    )
  );

-- Scenario lines
drop policy if exists "est_lines_select" on public.est_scenario_lines;
create policy "est_lines_select" on public.est_scenario_lines
  for select to authenticated
  using (
    exists (
      select 1
      from public.est_scenarios s
      join public.est_revisions r on r.id = s.revision_id
      where s.id = scenario_id and public.est_can_access_estimate(r.estimate_id)
    )
  );

drop policy if exists "est_lines_write" on public.est_scenario_lines;
create policy "est_lines_write" on public.est_scenario_lines
  for all to authenticated
  using (
    public.cf_can_encode()
    and exists (
      select 1
      from public.est_scenarios s
      join public.est_revisions r on r.id = s.revision_id
      where s.id = scenario_id and public.est_can_access_estimate(r.estimate_id)
    )
  )
  with check (
    public.cf_can_encode()
    and exists (
      select 1
      from public.est_scenarios s
      join public.est_revisions r on r.id = s.revision_id
      where s.id = scenario_id and public.est_can_access_estimate(r.estimate_id)
    )
  );

-- Events (append-only)
drop policy if exists "est_events_select" on public.est_events;
create policy "est_events_select" on public.est_events
  for select to authenticated using (public.est_can_access_estimate(estimate_id));

drop policy if exists "est_events_insert" on public.est_events;
create policy "est_events_insert" on public.est_events
  for insert to authenticated
  with check (public.cf_is_active_member() and public.est_can_access_estimate(estimate_id));

-- Private uploaded plans & reference photos
drop policy if exists "est_files_select" on public.est_files;
create policy "est_files_select" on public.est_files
  for select to authenticated using (public.est_can_access_estimate(estimate_id));

drop policy if exists "est_files_insert" on public.est_files;
create policy "est_files_insert" on public.est_files
  for insert to authenticated
  with check (
    public.cf_can_encode()
    and uploaded_by = auth.uid()
    and public.est_can_access_estimate(estimate_id)
  );

-- Private storage bucket for estimate plans & photos (5 MB max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'estimate-files',
  'estimate-files',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "est_storage_select" on storage.objects;
create policy "est_storage_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'estimate-files' and public.cf_is_active_member());

drop policy if exists "est_storage_insert" on storage.objects;
create policy "est_storage_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'estimate-files' and public.cf_can_encode());

-- Clean production start: publish Prime Stallion's approved selling rates in /estimates/settings/rates.

commit;
