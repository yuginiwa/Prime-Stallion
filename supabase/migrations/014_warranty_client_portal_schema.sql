-- ============================================================================
-- PRIME STALLION WARRANTY, AFTER-SALES & CLIENT PORTAL SCHEMA (Migration 014)
-- Strictly zero pre-loaded sample/pilot data (Clean Production Start).
-- Enforces W01–W18 (Warranty & After-Sales) and C01–C16 (Client Portal).
-- ============================================================================

-- 1. Client Portal Memberships & Unit-Scoped Entitlements (C01, C02, C11, C14)
create table if not exists public.cp_memberships (
  id uuid primary key default gen_random_uuid(),
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  unit_label text not null default 'Main Unit',
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  full_name text not null,
  portal_role text not null default 'owner'
    check (portal_role in ('owner', 'co_owner', 'authorized_rep', 'occupant')),
  can_view_billing boolean not null default false,
  can_decide boolean not null default false,
  invitation_token text unique,
  invitation_expires_at timestamptz,
  status text not null default 'invited'
    check (status in ('invited', 'active', 'suspended', 'revoked', 'transferred')),
  revoked_at timestamptz,
  session_invalidated_at timestamptz,
  ownership_verified_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cp_memberships_user on public.cp_memberships(user_id, status);
create index if not exists idx_cp_memberships_scope on public.cp_memberships(project_code, unit_label);

-- 2. Turnover Packs & Handover Activation (Form 01, W01, W04, C13, C16)
create table if not exists public.as_handover_packs (
  id uuid primary key default gen_random_uuid(),
  pack_ref text not null unique,
  activation_key text unique,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  unit_label text not null default 'Main Unit',
  walkthrough_date date,
  handover_date date,
  client_contact_name text not null default '',
  project_rep_name text not null default '',
  signed_handover_ref text not null default '',
  checklist_json jsonb not null default '[]'::jsonb,
  open_punch_json jsonb not null default '[]'::jsonb,
  exceptions_note text not null default '',
  next_contact_name text not null default '',
  status text not null default 'in_progress'
    check (status in ('draft', 'in_progress', 'completed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Versioned Component Warranty Register (Form 02, W01, W02, W06)
create table if not exists public.as_warranty_components (
  id uuid primary key default gen_random_uuid(),
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  unit_label text not null default 'Main Unit',
  room_area text not null default '',
  component_code text not null,
  description_model text not null,
  installer_supplier text not null default '',
  source_doc_ref text not null default '',
  source_version text not null default 'v1',
  clause_page text not null default '',
  issuer text not null default '',
  trigger_event text not null default '',
  trigger_evidence text not null default '',
  verified_start_date date,
  verified_end_date date,
  covered_scope text not null default '',
  exceptions_conditions text not null default '',
  entitled_party text not null default '',
  transfer_review_required boolean not null default false,
  history_json jsonb not null default '[]'::jsonb,
  reviewed_by_name text not null default '',
  next_review_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_code, unit_label, component_code, source_version)
);

-- 4. After-Sales Service Cases (Form 03, W02–W06, W12, W14–W16, W18)
create table if not exists public.as_cases (
  id uuid primary key default gen_random_uuid(),
  case_ref text not null unique,
  submission_key text unique,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  unit_label text not null default 'Main Unit',
  room_area text not null default '',
  component_id uuid references public.as_warranty_components(id) on delete set null,
  category text not null default 'General',
  title text not null,
  description text not null,
  first_noticed_date date,
  recurrence_of_case_id uuid references public.as_cases(id) on delete set null,
  linked_punch_ref text not null default '',
  linked_punch_due_date date,
  intake_channel text not null default 'client_portal'
    check (intake_channel in ('client_portal', 'phone', 'walk_in', 'email')),
  reporter_name text not null default '',
  reporter_relationship text not null default 'Owner',
  preferred_contact text not null default '',
  access_authorized_person text not null default '',
  restricted_access_notes text not null default '',
  danger_flag text not null default 'no_danger'
    check (danger_flag in ('possible_danger', 'no_danger', 'unclear')),
  is_urgent boolean not null default false,
  urgent_escalation_ref text not null default '',
  urgent_acknowledged_at timestamptz,
  urgent_acknowledged_by uuid references auth.users(id) on delete set null,
  priority text not null default 'routine'
    check (priority in ('urgent', 'high', 'routine', 'inquiry')),
  routing_path text not null default 'coordinator_review',
  coordinator_name text not null default '',
  assigned_trade text not null default '',
  first_human_response_at timestamptz,
  next_client_update_due date,
  status text not null default 'received'
    check (status in (
      'received',
      'being_reviewed',
      'visit_proposed',
      'visit_confirmed',
      'waiting_approval',
      'work_in_progress',
      'please_confirm',
      'closed',
      'closed_unconfirmed',
      'reopened'
    )),
  client_resolution_status text not null default 'pending'
    check (client_resolution_status in ('pending', 'resolved', 'still_an_issue', 'unconfirmed_admin_close')),
  admin_close_reason text not null default '',
  admin_close_contact_attempts integer not null default 0,
  revision_no integer not null default 1,
  received_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_as_cases_status on public.as_cases(status, is_urgent);
create index if not exists idx_as_cases_scope on public.as_cases(project_code, unit_label);

-- 5. Per-Case Issue Lines & Coverage Decisions (W06, W09, W12, W13, W18)
create table if not exists public.as_case_issues (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.as_cases(id) on delete cascade,
  line_no integer not null default 1,
  title text not null,
  component_ref text not null default '',
  coverage_outcome text not null default 'under_review'
    check (coverage_outcome in (
      'under_review',
      'covered_ps',
      'manufacturer_referral',
      'mixed_scope',
      'paid_service_offered',
      'goodwill',
      'disputed'
    )),
  coverage_basis text not null default '',
  supporting_doc_ref text not null default '',
  payer text not null default 'tbd'
    check (payer in ('prime_stallion', 'manufacturer', 'client', 'mixed', 'tbd')),
  client_charge_cents bigint not null default 0,
  optional_paid_title text not null default '',
  optional_paid_cents bigint not null default 0,
  optional_paid_status text not null default 'none'
    check (optional_paid_status in ('none', 'proposed', 'approved', 'declined')),
  vendor_ref text not null default '',
  first_reviewer_id uuid references auth.users(id) on delete set null,
  dispute_reviewer_id uuid references auth.users(id) on delete set null,
  dispute_reason text not null default '',
  issue_status text not null default 'open'
    check (issue_status in ('open', 'in_progress', 'awaiting_parts', 'pending_client', 'resolved', 'cancelled')),
  next_owner_name text not null default '',
  next_due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint as_case_issues_distinct_dispute_reviewer
    check (dispute_reviewer_id is null or first_reviewer_id is null or dispute_reviewer_id <> first_reviewer_id)
);

-- 6. Appointments & Technician Work Orders (Form 04, W07–W11, W17)
create table if not exists public.as_work_orders (
  id uuid primary key default gen_random_uuid(),
  wo_ref text not null unique,
  case_id uuid not null references public.as_cases(id) on delete cascade,
  project_code text not null,
  project_name text not null default '',
  unit_label text not null default 'Main Unit',
  visit_type text not null default 'inspection'
    check (visit_type in ('inspection', 'repair', 'mixed')),
  assigned_tech_id uuid references auth.users(id) on delete set null,
  assigned_tech_name text not null,
  trade text not null default '',
  slot_date date not null,
  slot_window text not null,
  appointment_status text not null default 'proposed'
    check (appointment_status in ('proposed', 'confirmed', 'rescheduled', 'completed', 'no_access', 'cancelled')),
  reschedule_reason text not null default '',
  authorized_scope text not null default '',
  approval_ref text not null default '',
  findings text not null default '',
  checks_completed text not null default '',
  remaining_work text not null default '',
  parts_refs jsonb not null default '[]'::jsonb,
  time_refs jsonb not null default '[]'::jsonb,
  client_visible_notes text not null default '',
  visit_acknowledged_at timestamptz,
  visit_acknowledged_by text not null default '',
  access_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent double-booking the same technician/team for the same Manila date & slot (W07)
create unique index if not exists idx_as_wo_unique_active_slot
  on public.as_work_orders (lower(trim(assigned_tech_name)), slot_date, lower(trim(slot_window)))
  where appointment_status in ('proposed', 'confirmed');

-- 7. Client Portal Releases & Documents (C03, C04, C12)
create table if not exists public.cp_releases (
  id uuid primary key default gen_random_uuid(),
  release_ref text not null unique,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null,
  project_name text not null,
  unit_label text not null default 'Main Unit',
  release_kind text not null default 'progress_update'
    check (release_kind in ('progress_update', 'drawing', 'turnover_doc', 'service_report', 'statement')),
  title text not null,
  version_no integer not null default 1,
  cutoff_date date not null,
  verified_pct numeric(5,2),
  planned_pct numeric(5,2),
  agreed_finish_date date,
  forecast_finish_date date,
  next_update_date date,
  client_summary text not null default '',
  next_steps text not null default '',
  approved_files_json jsonb not null default '[]'::jsonb,
  status text not null default 'prepared'
    check (status in ('prepared', 'approved', 'released', 'superseded', 'withdrawn')),
  superseded_by_id uuid references public.cp_releases(id) on delete set null,
  notification_status text not null default 'pending'
    check (notification_status in ('pending', 'sent', 'failed')),
  notification_retry_key text unique,
  viewed_at timestamptz,
  acknowledged_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  released_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 8. Client Decisions & Co-Owner Responses (C05, C06, C07)
create table if not exists public.cp_decisions (
  id uuid primary key default gen_random_uuid(),
  decision_ref text not null unique,
  project_code text not null,
  project_name text not null default '',
  unit_label text not null default 'Main Unit',
  decision_type text not null default 'selection'
    check (decision_type in ('selection', 'optional_addition', 'drawing_ack', 'change_request')),
  title text not null,
  affected_area text not null default '',
  question_text text not null,
  options_json jsonb not null default '[]'::jsonb,
  price_impact_cents bigint,
  schedule_impact_text text not null default 'Under assessment',
  in_signed_scope boolean not null default false,
  due_date date,
  required_quorum integer not null default 1 check (required_quorum >= 1),
  version_no integer not null default 1,
  status text not null default 'open'
    check (status in ('open', 'approved', 'declined', 'conflict_review', 'superseded')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cp_decision_responses (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.cp_decisions(id) on delete cascade,
  version_no integer not null,
  responder_user_id uuid references auth.users(id) on delete set null,
  responder_name text not null,
  response_action text not null
    check (response_action in ('choose', 'ask_question', 'request_change', 'decline')),
  selected_option text not null default '',
  comment_text text not null default '',
  idempotency_key text unique,
  created_at timestamptz not null default now()
);

-- 9. Client Statements & Payment Proof Submissions (C08, C09, C10, C11)
create table if not exists public.cp_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  proof_ref text not null unique,
  submission_key text unique,
  project_code text not null,
  project_name text not null default '',
  unit_label text not null default 'Main Unit',
  billing_ref text not null,
  gross_billing_cents bigint not null default 0,
  retention_held_cents bigint not null default 0,
  prior_cleared_cents bigint not null default 0,
  claimed_amount_cents bigint not null check (claimed_amount_cents > 0),
  payment_date date not null,
  payment_method text not null default 'bank_transfer',
  bank_reference text not null default '',
  file_name text not null default '',
  storage_key text not null default '',
  status text not null default 'pending_review'
    check (status in ('pending_review', 'matched', 'partial_match', 'unmatched', 'reversed')),
  matched_amount_cents bigint not null default 0,
  finance_note text not null default '',
  allocation_key text unique,
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 10. Client/Staff Messages & Service Evidence (C03, C15, W17)
create table if not exists public.cp_messages (
  id uuid primary key default gen_random_uuid(),
  project_code text not null,
  unit_label text not null default 'Main Unit',
  case_id uuid references public.as_cases(id) on delete cascade,
  visibility text not null default 'client_visible'
    check (visibility in ('client_visible', 'internal_only')),
  sender_name text not null,
  body text not null,
  idempotency_key text unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.as_evidence (
  id uuid primary key default gen_random_uuid(),
  evidence_ref text not null unique,
  case_id uuid references public.as_cases(id) on delete cascade,
  work_order_id uuid references public.as_work_orders(id) on delete set null,
  project_code text not null,
  unit_label text not null default 'Main Unit',
  room_code text not null default 'GENERAL',
  category text not null default 'after'
    check (category in ('before', 'during', 'after', 'damage', 'document', 'receipt')),
  caption text not null default '',
  storage_key text not null default '',
  original_filename text not null default '',
  checksum_sha256 text not null default '',
  client_approved_derivative boolean not null default false,
  idempotency_key text unique,
  uploader_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 11. Immutable Audit Trail
create table if not exists public.as_audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  action text not null,
  actor_id uuid references auth.users(id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- ATOMIC RPC: BOOK APPOINTMENT SLOT WITHOUT DOUBLE BOOKING (W07)
-- ============================================================================
create or replace function public.as_book_appointment_slot(
  p_case_id uuid,
  p_project_code text,
  p_project_name text,
  p_unit_label text,
  p_visit_type text,
  p_assigned_tech_name text,
  p_trade text,
  p_slot_date date,
  p_slot_window text,
  p_authorized_scope text,
  p_approval_ref text,
  p_status text default 'proposed'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conflict record;
  v_wo_ref text;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(
    hashtext(lower(trim(p_assigned_tech_name)) || '::' || p_slot_date::text || '::' || lower(trim(p_slot_window)))
  );

  select id, wo_ref into v_conflict
  from public.as_work_orders
  where lower(trim(assigned_tech_name)) = lower(trim(p_assigned_tech_name))
    and slot_date = p_slot_date
    and lower(trim(slot_window)) = lower(trim(p_slot_window))
    and appointment_status in ('proposed', 'confirmed')
  limit 1;

  if v_conflict.id is not null then
    return jsonb_build_object(
      'booked', false,
      'conflict_wo_ref', v_conflict.wo_ref,
      'reason', 'Selected technician slot is already reserved. Choose an alternative window (W07).'
    );
  end if;

  v_wo_ref := 'WO-' || upper(regexp_replace(p_project_code, '[^A-Za-z0-9]', '', 'g')) || '-' || to_char(now(), 'MMDDHH24MISS');

  insert into public.as_work_orders (
    wo_ref, case_id, project_code, project_name, unit_label,
    visit_type, assigned_tech_name, trade, slot_date, slot_window,
    appointment_status, authorized_scope, approval_ref, created_by
  ) values (
    v_wo_ref, p_case_id, p_project_code, p_project_name, p_unit_label,
    p_visit_type, trim(p_assigned_tech_name), p_trade, p_slot_date, trim(p_slot_window),
    p_status, p_authorized_scope, p_approval_ref, auth.uid()
  ) returning id into v_id;

  update public.as_cases
  set status = case when p_status = 'confirmed' then 'visit_confirmed' else 'visit_proposed' end,
      revision_no = revision_no + 1,
      updated_at = now()
  where id = p_case_id;

  insert into public.as_audit_events (entity_type, entity_id, action, actor_id, detail)
  values (
    'as_work_order', v_id::text, 'book_slot', auth.uid(),
    jsonb_build_object('wo_ref', v_wo_ref, 'slot_date', p_slot_date, 'slot_window', p_slot_window, 'tech', p_assigned_tech_name)
  );

  return jsonb_build_object('booked', true, 'id', v_id, 'wo_ref', v_wo_ref);
end;
$$;

-- ============================================================================
-- ROW-LEVEL SECURITY (ZERO ANON ACCESS; STRICT UNIT & ROLE ISOLATION)
-- ============================================================================
create or replace function public.cc_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and is_active = true and role in ('admin', 'encoder')
  );
$$;

create or replace function public.cc_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and is_active = true and role = 'admin'
  );
$$;

create or replace function public.cp_has_unit_access(p_project_code text, p_unit_label text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.cc_is_staff() or exists (
    select 1 from public.cp_memberships m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and upper(m.project_code) = upper(p_project_code)
      and upper(m.unit_label) = upper(p_unit_label)
  );
$$;

create or replace function public.cp_has_billing_access(p_project_code text, p_unit_label text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.cc_is_staff() or exists (
    select 1 from public.cp_memberships m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.can_view_billing = true
      and upper(m.project_code) = upper(p_project_code)
      and upper(m.unit_label) = upper(p_unit_label)
  );
$$;

alter table public.cp_memberships enable row level security;
alter table public.as_handover_packs enable row level security;
alter table public.as_warranty_components enable row level security;
alter table public.as_cases enable row level security;
alter table public.as_case_issues enable row level security;
alter table public.as_work_orders enable row level security;
alter table public.cp_releases enable row level security;
alter table public.cp_decisions enable row level security;
alter table public.cp_decision_responses enable row level security;
alter table public.cp_payment_proofs enable row level security;
alter table public.cp_messages enable row level security;
alter table public.as_evidence enable row level security;
alter table public.as_audit_events enable row level security;

-- Revoke all anon privileges explicitly
revoke all on public.cp_memberships, public.as_handover_packs, public.as_warranty_components,
  public.as_cases, public.as_case_issues, public.as_work_orders, public.cp_releases,
  public.cp_decisions, public.cp_decision_responses, public.cp_payment_proofs,
  public.cp_messages, public.as_evidence, public.as_audit_events from anon;

-- Memberships: admins manage, users read own active membership
create policy cp_memberships_select on public.cp_memberships
  for select to authenticated
  using (public.cc_is_staff() or (user_id = auth.uid() and status = 'active'));
create policy cp_memberships_write on public.cp_memberships
  for all to authenticated
  using (public.cc_is_admin()) with check (public.cc_is_admin());

-- Handover packs & Warranty components: staff write, unit-scoped clients read
create policy as_handover_select on public.as_handover_packs
  for select to authenticated
  using (public.cp_has_unit_access(project_code, unit_label));
create policy as_handover_write on public.as_handover_packs
  for all to authenticated
  using (public.cc_is_staff()) with check (public.cc_is_staff());

create policy as_warranty_select on public.as_warranty_components
  for select to authenticated
  using (public.cp_has_unit_access(project_code, unit_label));
create policy as_warranty_write on public.as_warranty_components
  for all to authenticated
  using (public.cc_is_staff()) with check (public.cc_is_staff());

-- Cases: unit-scoped read & intake; staff full management
create policy as_cases_select on public.as_cases
  for select to authenticated
  using (public.cp_has_unit_access(project_code, unit_label));
create policy as_cases_insert on public.as_cases
  for insert to authenticated
  with check (public.cp_has_unit_access(project_code, unit_label));
create policy as_cases_update on public.as_cases
  for update to authenticated
  using (public.cp_has_unit_access(project_code, unit_label));

create policy as_case_issues_select on public.as_case_issues
  for select to authenticated
  using (exists (
    select 1 from public.as_cases c
    where c.id = case_id and public.cp_has_unit_access(c.project_code, c.unit_label)
  ));
create policy as_case_issues_write on public.as_case_issues
  for all to authenticated
  using (public.cc_is_staff()) with check (public.cc_is_staff());

-- Work orders: assigned active tech, staff, or authorized unit client (W11)
create policy as_work_orders_select on public.as_work_orders
  for select to authenticated
  using (
    public.cc_is_staff()
    or (assigned_tech_id = auth.uid() and access_active = true)
    or public.cp_has_unit_access(project_code, unit_label)
  );
create policy as_work_orders_write on public.as_work_orders
  for all to authenticated
  using (public.cc_is_staff() or (assigned_tech_id = auth.uid() and access_active = true))
  with check (public.cc_is_staff() or (assigned_tech_id = auth.uid() and access_active = true));

-- Releases: staff see all; clients see ONLY released/superseded rows for their assigned unit (C03, C04)
create policy cp_releases_select on public.cp_releases
  for select to authenticated
  using (
    public.cc_is_staff()
    or (status in ('released', 'superseded') and public.cp_has_unit_access(project_code, unit_label))
  );
create policy cp_releases_write on public.cp_releases
  for all to authenticated
  using (public.cc_is_staff()) with check (public.cc_is_staff());

-- Decisions & responses
create policy cp_decisions_select on public.cp_decisions
  for select to authenticated
  using (public.cp_has_unit_access(project_code, unit_label));
create policy cp_decisions_write on public.cp_decisions
  for all to authenticated
  using (public.cc_is_staff()) with check (public.cc_is_staff());

create policy cp_dec_resp_select on public.cp_decision_responses
  for select to authenticated
  using (exists (
    select 1 from public.cp_decisions d
    where d.id = decision_id and public.cp_has_unit_access(d.project_code, d.unit_label)
  ));
create policy cp_dec_resp_insert on public.cp_decision_responses
  for insert to authenticated
  with check (exists (
    select 1 from public.cp_decisions d
    where d.id = decision_id and public.cp_has_unit_access(d.project_code, d.unit_label)
  ));

-- Payment proofs: strictly require billing grant (C11!)
create policy cp_proofs_select on public.cp_payment_proofs
  for select to authenticated
  using (public.cp_has_billing_access(project_code, unit_label));
create policy cp_proofs_insert on public.cp_payment_proofs
  for insert to authenticated
  with check (public.cp_has_billing_access(project_code, unit_label));
create policy cp_proofs_update on public.cp_payment_proofs
  for update to authenticated
  using (public.cc_is_admin());

-- Messages: hide internal_only from non-staff (C03)
create policy cp_messages_select on public.cp_messages
  for select to authenticated
  using (
    public.cc_is_staff()
    or (visibility = 'client_visible' and public.cp_has_unit_access(project_code, unit_label))
  );
create policy cp_messages_insert on public.cp_messages
  for insert to authenticated
  with check (
    public.cc_is_staff()
    or (visibility = 'client_visible' and public.cp_has_unit_access(project_code, unit_label))
  );

-- Evidence: clients see ONLY client_approved_derivative = true (C03)
create policy as_evidence_select on public.as_evidence
  for select to authenticated
  using (
    public.cc_is_staff()
    or (client_approved_derivative = true and public.cp_has_unit_access(project_code, unit_label))
  );
create policy as_evidence_insert on public.as_evidence
  for insert to authenticated
  with check (public.cp_has_unit_access(project_code, unit_label));
create policy as_evidence_update on public.as_evidence
  for update to authenticated
  using (public.cc_is_staff());

-- Immutable audit trail
create policy as_audit_select on public.as_audit_events
  for select to authenticated
  using (public.cc_is_staff());
create policy as_audit_insert on public.as_audit_events
  for insert to authenticated
  with check (auth.uid() is not null);
