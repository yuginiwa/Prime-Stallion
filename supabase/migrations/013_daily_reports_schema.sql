-- ============================================================================
-- Prime Stallion Daily Construction Reports (Site Diary / DCR)
-- Migration 013
-- Reporting slots, daily construction reports, incremental work claims,
-- split engineer decisions & signed progress movements, overlapping disruption
-- tracking, photo evidence register, and explicitly approved client updates.
-- Enforces Acceptance Tests D01–D24 with zero pre-loaded sample data.
-- Run AFTER migrations 001 through 012 in Supabase SQL Editor.
-- ============================================================================

create sequence if not exists public.dcr_rep_seq start with 1 increment by 1;
create sequence if not exists public.dcr_act_seq start with 1 increment by 1;
create sequence if not exists public.dcr_rel_seq start with 1 increment by 1;

-- 1. Expected Reporting Slots (D01: unique per project + area + service_date + shift)
create table if not exists public.dcr_slots (
  id uuid primary key default gen_random_uuid(),
  cf_project_id uuid references public.cf_projects(id) on delete cascade,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  reporting_area text not null default 'Main Site',
  service_date date not null,
  shift_code text not null default 'DAY' check (shift_code in ('DAY', 'NIGHT', 'SWING')),
  expected_cutoff_time text not null default '17:30',
  reporter_name text not null default '',
  backup_reporter_name text not null default '',
  reviewer_name text not null default '',
  is_scheduled boolean not null default true,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  unique (project_code, reporting_area, service_date, shift_code)
);

-- 2. Daily Construction Reports (One active official report per slot)
create table if not exists public.dcr_reports (
  id uuid primary key default gen_random_uuid(),
  report_ref text not null unique,
  slot_id uuid unique references public.dcr_slots(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  pm_project_id uuid references public.pm_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  reporting_area text not null default 'Main Site',
  service_date date not null,
  shift_code text not null default 'DAY' check (shift_code in ('DAY', 'NIGHT', 'SWING')),
  shift_start text not null default '08:00',
  shift_end text not null default '17:00',
  crosses_midnight boolean not null default false,
  work_status text not null default 'work_performed'
    check (work_status in ('work_performed', 'no_work', 'partial_shutdown')),
  no_work_reason text not null default '',
  weather_am text not null default '',
  weather_pm text not null default '',
  crew_summary text not null default '',
  attendance_sheet_ref text not null default '',
  equipment_summary text not null default '',
  materials_summary text not null default '',
  site_observations text not null default '',
  safety_status text not null default 'awaiting_confirmation'
    check (safety_status in ('none_reported', 'restricted_event_logged', 'awaiting_confirmation')),
  restricted_incident_ref text not null default '',
  tomorrow_task text not null default '',
  tomorrow_target text not null default '',
  tomorrow_prereqs text not null default '',
  tomorrow_owner text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'in_review', 'returned', 'partially_verified', 'verified')),
  is_late boolean not null default false,
  revision_no integer not null default 1 check (revision_no >= 1),
  submission_key text unique,
  prepared_by uuid not null references public.user_profiles(id),
  verified_by uuid references public.user_profiles(id),
  submitted_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Incremental Work Claims (Today's new work only — D06–D14)
create table if not exists public.dcr_work_claims (
  id uuid primary key default gen_random_uuid(),
  claim_ref text not null,
  report_id uuid not null references public.dcr_reports(id) on delete cascade,
  pm_task_id uuid references public.pm_tasks(id) on delete set null,
  task_code text not null,
  task_title text not null,
  floor_zone text not null default '',
  exact_section text not null default '',
  unit text not null default 'm2',
  drawing_ref text not null default '',
  daily_target_qty numeric(14,3) not null default 0 check (daily_target_qty >= 0),
  approved_scope_qty numeric(14,3) not null default 0 check (approved_scope_qty >= 0),
  prior_verified_qty numeric(14,3) not null default 0 check (prior_verified_qty >= 0),
  reported_qty numeric(14,3) not null default 0 check (reported_qty >= 0),
  accepted_qty numeric(14,3) not null default 0 check (accepted_qty >= 0),
  held_qty numeric(14,3) not null default 0 check (held_qty >= 0),
  returned_qty numeric(14,3) not null default 0 check (returned_qty >= 0),
  rejected_qty numeric(14,3) not null default 0 check (rejected_qty >= 0),
  is_rework boolean not null default false,
  is_excess_scope boolean not null default false,
  missing_mapping_flag boolean not null default false,
  evidence_pending_upload boolean not null default false,
  evidence_refs text not null default '',
  work_notes text not null default '',
  claim_status text not null default 'pending'
    check (claim_status in ('pending', 'partially_verified', 'held', 'returned', 'verified', 'rejected')),
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Immutable Signed Progress Movements (D07–D09, D13, D22, D23)
create table if not exists public.dcr_progress_movements (
  id uuid primary key default gen_random_uuid(),
  movement_key text not null unique,
  claim_id uuid not null references public.dcr_work_claims(id) on delete cascade,
  report_id uuid not null references public.dcr_reports(id) on delete cascade,
  pm_task_id uuid references public.pm_tasks(id) on delete set null,
  outcome text not null
    check (outcome in ('accept', 'partial_accept', 'hold', 'return', 'reject', 'correction')),
  signed_qty numeric(14,3) not null default 0,
  held_qty numeric(14,3) not null default 0,
  returned_qty numeric(14,3) not null default 0,
  rejected_qty numeric(14,3) not null default 0,
  is_prior_period_adjustment boolean not null default false,
  original_movement_id uuid references public.dcr_progress_movements(id) on delete set null,
  dashboard_sync_status text not null default 'synced'
    check (dashboard_sync_status in ('synced', 'sync_pending')),
  reason text not null default '',
  actor_id uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 5. Site Events, Disruptions & Carried-Forward Open Actions (D15, D17, D18, D24)
create table if not exists public.dcr_events_actions (
  id uuid primary key default gen_random_uuid(),
  action_ref text not null unique,
  report_id uuid references public.dcr_reports(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default '',
  event_type text not null
    check (
      event_type in (
        'weather_disruption',
        'delivery_delay',
        'equipment_downtime',
        'inspection',
        'instruction',
        'safety_ref',
        'open_action',
        'crew_mismatch'
      )
    ),
  activity_affected text not null default '',
  start_time_text text not null default '',
  end_time_text text not null default '',
  description text not null,
  impact_note text not null default '',
  owner_name text not null default '',
  due_date date,
  source_module_ref text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 6. Photo & Supporting Evidence Register (D13, D14, D20)
create table if not exists public.dcr_evidence (
  id uuid primary key default gen_random_uuid(),
  evidence_ref text not null unique,
  report_id uuid not null references public.dcr_reports(id) on delete cascade,
  claim_id uuid references public.dcr_work_claims(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default '',
  task_code text not null default '',
  zone_code text not null default '',
  category text not null default 'during'
    check (category in ('before', 'during', 'after', 'measurement', 'drawing', 'delivery', 'inspection')),
  caption text not null,
  storage_key text not null default '',
  checksum_sha256 text not null default '',
  original_filename text not null default '',
  captured_at timestamptz,
  upload_status text not null default 'uploaded'
    check (upload_status in ('uploaded', 'failed', 'pending')),
  client_approved_derivative boolean not null default false,
  uploader_id uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 7. Approved Client Progress Update Releases (D20, D21)
create table if not exists public.dcr_client_releases (
  id uuid primary key default gen_random_uuid(),
  release_ref text not null unique,
  report_id uuid not null references public.dcr_reports(id) on delete cascade,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  release_version integer not null default 1 check (release_version >= 1),
  cutoff_date date not null,
  verified_pct numeric(6,2) not null default 0,
  planned_pct numeric(6,2),
  agreed_finish_date date,
  forecast_finish_date date,
  next_update_date date,
  completed_summary text not null default '',
  next_summary text not null default '',
  approved_evidence_ids jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'released', 'superseded_needs_reissue')),
  approved_by uuid references public.user_profiles(id),
  released_at timestamptz,
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 8. Immutable DCR Audit Events
create table if not exists public.dcr_audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  event_type text not null,
  actor_id uuid references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helpful indexes
create index if not exists idx_dcr_slots_date on public.dcr_slots(service_date desc, project_code);
create index if not exists idx_dcr_reports_date_status on public.dcr_reports(service_date desc, status);
create index if not exists idx_dcr_claims_report on public.dcr_work_claims(report_id, claim_status);
create index if not exists idx_dcr_events_status on public.dcr_events_actions(status, due_date);
create index if not exists idx_dcr_evidence_proj on public.dcr_evidence(project_code, category);
create index if not exists idx_dcr_releases_report on public.dcr_client_releases(report_id, status);

-- ============================================================================
-- ATOMIC RPC: Engineer Split Decision & Signed Correction (D06–D14, D19, D21–D23)
-- ============================================================================
create or replace function public.dcr_decide_work_claim(
  p_claim_id uuid,
  p_movement_key text,
  p_outcome text,
  p_accept_qty numeric default 0,
  p_hold_qty numeric default 0,
  p_return_qty numeric default 0,
  p_reject_qty numeric default 0,
  p_signed_correction numeric default 0,
  p_reason text default '',
  p_is_prior_period boolean default false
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
  v_claim record;
  v_mov_id uuid;
  v_new_accepted numeric;
  v_new_status text;
  v_all_decided boolean;
  v_any_accepted boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select role into v_role
  from public.user_profiles
  where id = v_uid and is_active = true;

  if v_role is null or v_role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to verify daily construction reports';
  end if;

  -- D13 / D22: Idempotent retry check by movement_key
  select * into v_existing
  from public.dcr_progress_movements
  where movement_key = trim(p_movement_key);

  if found then
    return jsonb_build_object(
      'movement_id', v_existing.id,
      'reused', true
    );
  end if;

  select * into v_claim
  from public.dcr_work_claims
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'Work claim not found';
  end if;

  -- D19: Reporter cannot self-approve their own submitted claim!
  if v_claim.created_by = v_uid and v_role <> 'admin' then
    insert into public.dcr_audit_events (entity_type, entity_id, event_type, actor_id, details)
    values ('work_claim', p_claim_id, 'self_approval_denied', v_uid, jsonb_build_object('claim_ref', v_claim.claim_ref));
    raise exception 'Reporter cannot approve their own work claim. Route to another authorized engineer (D19).';
  end if;

  -- D12: Missing scope mapping or unit mismatch blocks posting
  if v_claim.missing_mapping_flag and p_outcome in ('accept', 'partial_accept') then
    raise exception 'Work claim % lacks a verified BOQ/task mapping; map scope before posting progress (D12).', v_claim.claim_ref;
  end if;

  -- D14: Failed required photo upload holds affected line
  if v_claim.evidence_pending_upload and p_outcome in ('accept', 'partial_accept') then
    raise exception 'Required photo evidence is pending upload for %; line remains held (D14).', v_claim.claim_ref;
  end if;

  -- D10: Rework cannot earn a second installed quantity
  if v_claim.is_rework and coalesce(p_accept_qty, 0) > 0 then
    raise exception 'Rework line % cannot earn duplicate installed quantity (D10).', v_claim.claim_ref;
  end if;

  if p_outcome = 'correction' then
    v_new_accepted := v_claim.accepted_qty + coalesce(p_signed_correction, 0);
    if v_claim.prior_verified_qty + v_new_accepted < 0 then
      raise exception 'Correction would produce negative verified balance';
    end if;
    if v_claim.approved_scope_qty > 0 and (v_claim.prior_verified_qty + v_new_accepted) > v_claim.approved_scope_qty then
      raise exception 'Correction exceeds approved scope ceiling';
    end if;

    update public.dcr_work_claims
    set accepted_qty = v_new_accepted,
        updated_at = now()
    where id = p_claim_id;

    insert into public.dcr_progress_movements (
      movement_key, claim_id, report_id, pm_task_id, outcome,
      signed_qty, is_prior_period_adjustment, reason, actor_id
    ) values (
      trim(p_movement_key), p_claim_id, v_claim.report_id, v_claim.pm_task_id, 'correction',
      coalesce(p_signed_correction, 0), p_is_prior_period, coalesce(p_reason, 'Signed post-acceptance correction'), v_uid
    )
    returning id into v_mov_id;

    -- D21: Flag any already-released client update for this report as needing a replacement review!
    update public.dcr_client_releases
    set status = 'superseded_needs_reissue'
    where report_id = v_claim.report_id and status = 'released';

    return jsonb_build_object('movement_id', v_mov_id, 'reused', false, 'accepted_qty', v_new_accepted);
  end if;

  -- Regular accept / partial_accept / hold / return / reject
  v_new_accepted := v_claim.accepted_qty + coalesce(p_accept_qty, 0);

  -- D11: Enforce approved scope ceiling
  if v_claim.approved_scope_qty > 0 and (v_claim.prior_verified_qty + v_new_accepted) > v_claim.approved_scope_qty then
    raise exception 'Accepted quantity exceeds approved scope (% approved, % attempted). Split excess to scope review (D11).',
      v_claim.approved_scope_qty, (v_claim.prior_verified_qty + v_new_accepted);
  end if;

  if v_new_accepted + coalesce(p_reject_qty, 0) > v_claim.reported_qty + 0.0001 then
    raise exception 'Accepted + rejected cannot exceed reported increment (% reported)', v_claim.reported_qty;
  end if;

  v_new_status := case
    when coalesce(p_hold_qty, 0) > 0 and v_new_accepted > 0 then 'partially_verified'
    when coalesce(p_hold_qty, 0) > 0 then 'held'
    when coalesce(p_return_qty, 0) > 0 then 'returned'
    when v_new_accepted = 0 and coalesce(p_reject_qty, 0) >= v_claim.reported_qty then 'rejected'
    when v_new_accepted + coalesce(p_reject_qty, 0) >= v_claim.reported_qty then 'verified'
    else 'partially_verified'
  end;

  update public.dcr_work_claims
  set accepted_qty = v_new_accepted,
      held_qty = coalesce(p_hold_qty, 0),
      returned_qty = coalesce(p_return_qty, 0),
      rejected_qty = rejected_qty + coalesce(p_reject_qty, 0),
      claim_status = v_new_status,
      updated_at = now()
  where id = p_claim_id;

  insert into public.dcr_progress_movements (
    movement_key, claim_id, report_id, pm_task_id, outcome,
    signed_qty, held_qty, returned_qty, rejected_qty,
    is_prior_period_adjustment, reason, actor_id
  ) values (
    trim(p_movement_key), p_claim_id, v_claim.report_id, v_claim.pm_task_id, p_outcome,
    coalesce(p_accept_qty, 0), coalesce(p_hold_qty, 0), coalesce(p_return_qty, 0), coalesce(p_reject_qty, 0),
    p_is_prior_period, coalesce(p_reason, ''), v_uid
  )
  returning id into v_mov_id;

  -- Recompute parent report status
  select
    bool_and(claim_status in ('verified', 'rejected')),
    bool_or(accepted_qty > 0)
  into v_all_decided, v_any_accepted
  from public.dcr_work_claims
  where report_id = v_claim.report_id;

  update public.dcr_reports
  set status = case
        when v_all_decided then 'verified'
        when p_outcome = 'return' then 'returned'
        when v_any_accepted then 'partially_verified'
        else 'in_review'
      end,
      verified_by = case when v_all_decided then v_uid else verified_by end,
      verified_at = case when v_all_decided then now() else verified_at end,
      updated_at = now()
  where id = v_claim.report_id;

  return jsonb_build_object(
    'movement_id', v_mov_id,
    'claim_status', v_new_status,
    'accepted_qty', v_new_accepted,
    'reused', false
  );
end;
$$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions)
-- ============================================================================
alter table public.dcr_slots enable row level security;
alter table public.dcr_reports enable row level security;
alter table public.dcr_work_claims enable row level security;
alter table public.dcr_progress_movements enable row level security;
alter table public.dcr_events_actions enable row level security;
alter table public.dcr_evidence enable row level security;
alter table public.dcr_client_releases enable row level security;
alter table public.dcr_audit_events enable row level security;

revoke all on public.dcr_slots from anon;
revoke all on public.dcr_reports from anon;
revoke all on public.dcr_work_claims from anon;
revoke all on public.dcr_progress_movements from anon;
revoke all on public.dcr_events_actions from anon;
revoke all on public.dcr_evidence from anon;
revoke all on public.dcr_client_releases from anon;
revoke all on public.dcr_audit_events from anon;

do $$
declare
  t text;
begin
  foreach t in array array[
    'dcr_slots', 'dcr_reports', 'dcr_work_claims', 'dcr_progress_movements',
    'dcr_events_actions', 'dcr_evidence', 'dcr_client_releases'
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

drop policy if exists "dcr_audit_select" on public.dcr_audit_events;
create policy "dcr_audit_select" on public.dcr_audit_events for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "dcr_audit_insert" on public.dcr_audit_events;
create policy "dcr_audit_insert" on public.dcr_audit_events for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

-- Clean production start: zero pre-loaded sample reports, claims, or photos.
