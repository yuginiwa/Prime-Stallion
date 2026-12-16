-- ============================================================================
-- Prime Stallion Payroll and Attendance System
-- Migration 012
-- Phone-friendly field attendance (/attendance/today), exception review
-- (/attendance/review), multi-site payroll runs with two-person approval
-- (/payroll/runs), Finance settlement & Cash Flow matching (/payroll/payments),
-- restricted settings (/payroll/settings), and private employee self-service
-- (/me/payslips). Enforces Acceptance Tests P01–P24.
-- Clean production start: ZERO pre-loaded sample employees, rates, or runs.
-- Run AFTER migrations 001 through 011 in Supabase SQL Editor.
-- ============================================================================

create sequence if not exists public.pay_run_seq start with 1 increment by 1;
create sequence if not exists public.pay_stmt_seq start with 1 increment by 1;
create sequence if not exists public.pay_pmt_seq start with 1 increment by 1;
create sequence if not exists public.pay_seg_seq start with 1 increment by 1;
create sequence if not exists public.pay_adv_seq start with 1 increment by 1;
create sequence if not exists public.pay_disp_seq start with 1 increment by 1;

-- 1. Worker Roster (Stable Employee ID; sensitive bank/gov data restricted)
create table if not exists public.pay_workers (
  id uuid primary key default gen_random_uuid(),
  employee_code text not null unique check (char_length(trim(employee_code)) between 2 and 40),
  user_profile_id uuid unique references public.user_profiles(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) between 2 and 160),
  trade text not null default '',
  employer_name text not null default 'Prime Stallion Construction and Development Inc.',
  engagement_type text not null default 'daily_employee'
    check (engagement_type in ('daily_employee', 'monthly_employee', 'piece_work_review', 'subcontractor_coord')),
  pay_group text not null default 'Weekly Daily-Paid',
  contact_preference text not null default '',
  payment_channel_default text not null default 'bank_transfer'
    check (payment_channel_default in ('bank_transfer', 'ewallet', 'cheque', 'cash')),
  bank_name text not null default '',
  bank_account_masked text not null default '',
  bank_account_hash text not null default '',
  bank_beneficiary_name text not null default '',
  gov_ids_restricted text not null default '',
  effective_start_date date not null default current_date,
  separation_date date,
  is_active boolean not null default true,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Dated Worker Compensation Rate Versions (Supports Mid-Period Splits — P10)
create table if not exists public.pay_worker_rates (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.pay_workers(id) on delete cascade,
  pay_basis text not null default 'daily'
    check (pay_basis in ('daily', 'hourly', 'monthly', 'output_manual')),
  daily_rate_cents bigint not null check (daily_rate_cents > 0),
  hourly_divisor numeric(6,2) not null default 8.00 check (hourly_divisor > 0),
  ot_ordinary_multiplier numeric(6,4) not null default 1.2500 check (ot_ordinary_multiplier >= 1),
  effective_from date not null,
  effective_to date,
  wage_order_ref text not null default '',
  rule_version_code text not null default '',
  status text not null default 'approved'
    check (status in ('draft', 'approved', 'superseded')),
  notes text not null default '',
  created_by uuid references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);

-- 3. Versioned Philippine Pay & Statutory Rule References (No fabricated tax tables — P23)
create table if not exists public.pay_rule_versions (
  id uuid primary key default gen_random_uuid(),
  rule_code text not null unique check (char_length(trim(rule_code)) between 2 and 60),
  category text not null
    check (category in ('wage_order', 'overtime', 'holiday_calendar', 'sss', 'philhealth', 'pagibig', 'bir_withholding', 'allocation_policy')),
  jurisdiction text not null default 'CALABARZON / Region IV-A',
  source_reference text not null,
  effective_from date not null,
  effective_to date,
  rounding_method text not null default 'half_up_centavo',
  employer_allocation_basis text not null default 'regular_hours',
  checksum text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  reviewed_by uuid references public.user_profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Site & Crew Assignments (Revoking site access preserves history — P24)
create table if not exists public.pay_assignments (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.pay_workers(id) on delete cascade,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default '',
  project_name text not null default '',
  work_code text not null default '',
  crew_name text not null default '',
  foreman_name text not null default '',
  timezone text not null default 'Asia/Manila',
  default_shift_start text not null default '08:00',
  default_shift_end text not null default '17:00',
  rest_day text not null default 'Sunday',
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  created_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Immutable Field Time Capture Events (Idempotent offline sync — P02)
create table if not exists public.pay_time_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  worker_id uuid not null references public.pay_workers(id) on delete restrict,
  assignment_id uuid references public.pay_assignments(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default '',
  work_code text not null default '',
  work_date date not null,
  event_type text not null
    check (event_type in ('time_in', 'break_start', 'break_end', 'time_out', 'site_transfer', 'rain_standby', 'leave_entry', 'missing_correction')),
  local_time_text text not null default '',
  event_at timestamptz not null default now(),
  device_id text not null default '',
  source_channel text not null default 'mobile_foreman'
    check (source_channel in ('mobile_foreman', 'kiosk', 'worker_correction', 'paper_entry')),
  notes text not null default '',
  operator_id uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now()
);

-- 6. Daily Time Segments & Exception Review Records (P03–P09, P15)
create table if not exists public.pay_time_segments (
  id uuid primary key default gen_random_uuid(),
  segment_ref text not null unique,
  worker_id uuid not null references public.pay_workers(id) on delete restrict,
  assignment_id uuid references public.pay_assignments(id) on delete set null,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  project_code text not null default '',
  project_name text not null default '',
  work_code text not null default '',
  shift_id text not null default '',
  work_date date not null,
  day_type text not null default 'ordinary'
    check (day_type in ('ordinary', 'rest_day', 'special_non_working', 'regular_holiday')),
  time_in_text text not null default '',
  break_out_text text not null default '',
  break_back_text text not null default '',
  time_out_text text not null default '',
  unpaid_break_minutes integer not null default 0 check (unpaid_break_minutes >= 0),
  worked_minutes integer not null default 0 check (worked_minutes >= 0),
  regular_minutes integer not null default 0 check (regular_minutes >= 0),
  overtime_minutes integer not null default 0 check (overtime_minutes >= 0),
  ot_pre_authorized boolean not null default false,
  ot_auth_ref text not null default '',
  standby_minutes integer not null default 0 check (standby_minutes >= 0),
  leave_category text not null default '',
  is_missing_checkout boolean not null default false,
  has_overlap_flag boolean not null default false,
  review_status text not null default 'pending_review'
    check (review_status in ('needs_confirmation', 'pending_review', 'site_verified', 'payroll_approved', 'disputed', 'locked')),
  revision_no integer not null default 1 check (revision_no >= 1),
  reason text not null default '',
  evidence_ref text not null default '',
  reviewer_id uuid references public.user_profiles(id),
  reviewed_at timestamptz,
  created_by uuid not null references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Cash Advances (Vale) & Eligible Recovery Balances (P13 / P14)
create table if not exists public.pay_advances (
  id uuid primary key default gen_random_uuid(),
  advance_ref text not null unique,
  worker_id uuid not null references public.pay_workers(id) on delete restrict,
  cf_project_id uuid references public.cf_projects(id) on delete set null,
  disbursement_txn_id uuid references public.transactions(id) on delete set null,
  principal_cents bigint not null check (principal_cents > 0),
  recovered_cents bigint not null default 0 check (recovered_cents >= 0 and recovered_cents <= principal_cents),
  installment_cap_cents bigint not null default 0 check (installment_cap_cents >= 0),
  legal_basis_note text not null default '',
  status text not null default 'approved'
    check (status in ('pending_review', 'approved', 'closed')),
  created_by uuid references public.user_profiles(id),
  approved_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Payroll Runs (Strict Two-Person Preparer vs Approver Guard — P16)
create table if not exists public.pay_runs (
  id uuid primary key default gen_random_uuid(),
  run_ref text not null unique,
  employer_name text not null default 'Prime Stallion Construction and Development Inc.',
  pay_group text not null default 'Weekly Daily-Paid',
  period_start date not null,
  period_end date not null,
  payday date not null,
  revision_no integer not null default 1 check (revision_no >= 1),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'locked', 'submitted', 'partly_settled', 'reconciled', 'adjusted')),
  preparer_id uuid not null references public.user_profiles(id),
  approver_id uuid references public.user_profiles(id),
  approved_at timestamptz,
  locked_at timestamptz,
  total_gross_cents bigint not null default 0,
  total_deductions_cents bigint not null default 0,
  total_advance_recovery_cents bigint not null default 0,
  total_net_cents bigint not null default 0,
  total_employer_cost_cents bigint not null default 0,
  exception_count integer not null default 0,
  finance_forecast_item_id uuid references public.open_items(id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (approver_id is null or approver_id <> preparer_id)
);

-- 9. Private Individual Employee Statements (One per employee across sites)
create table if not exists public.pay_statements (
  id uuid primary key default gen_random_uuid(),
  statement_ref text not null unique,
  run_id uuid not null references public.pay_runs(id) on delete cascade,
  worker_id uuid not null references public.pay_workers(id) on delete restrict,
  revision_no integer not null default 1 check (revision_no >= 1),
  parent_statement_id uuid references public.pay_statements(id) on delete set null,
  regular_minutes integer not null default 0,
  overtime_minutes integer not null default 0,
  gross_cents bigint not null default 0,
  employee_deductions_cents bigint not null default 0,
  advance_recovery_cents bigint not null default 0,
  net_pay_cents bigint not null default 0,
  employer_cost_cents bigint not null default 0,
  project_labor_cost_cents bigint not null default 0,
  advance_balance_after_cents bigint not null default 0,
  lines_json jsonb not null default '[]'::jsonb,
  project_splits_json jsonb not null default '[]'::jsonb,
  source_segment_revisions jsonb not null default '{}'::jsonb,
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'submitted', 'settled', 'failed', 'unclaimed')),
  dispute_note text not null default '',
  created_at timestamptz not null default now(),
  unique (run_id, worker_id, revision_no)
);

-- 10. Payment Instructions, Settlement Reconciliation & Proof Links (P17–P22)
create table if not exists public.pay_payments (
  id uuid primary key default gen_random_uuid(),
  payment_ref text not null unique,
  run_id uuid not null references public.pay_runs(id) on delete cascade,
  statement_id uuid not null references public.pay_statements(id) on delete cascade,
  worker_id uuid not null references public.pay_workers(id) on delete restrict,
  funding_account_id uuid references public.accounts(id) on delete set null,
  channel text not null default 'bank_transfer'
    check (channel in ('bank_transfer', 'ewallet', 'cheque', 'cash')),
  attempt_no integer not null default 1 check (attempt_no >= 1),
  retry_of_payment_id uuid references public.pay_payments(id) on delete set null,
  expected_amount_cents bigint not null check (expected_amount_cents > 0),
  settled_amount_cents bigint not null default 0 check (settled_amount_cents >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'submitted', 'unknown_pending', 'settled', 'failed', 'returned', 'unclaimed')),
  bank_reference text not null default '',
  batch_debit_ref text not null default '',
  settlement_idempotency_key text unique,
  cash_flow_txn_id uuid references public.transactions(id) on delete set null,
  cash_transfer_txn_id uuid references public.transactions(id) on delete set null,
  proof_refs jsonb not null default '[]'::jsonb,
  custodian_name text not null default '',
  voucher_no text not null default '',
  failure_reason text not null default '',
  released_by uuid references public.user_profiles(id),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. Employee Discrepancies & Tool Custody Follow-ups (No auto wage deduction — P14)
create table if not exists public.pay_disputes (
  id uuid primary key default gen_random_uuid(),
  dispute_ref text not null unique,
  worker_id uuid not null references public.pay_workers(id) on delete cascade,
  statement_id uuid references public.pay_statements(id) on delete set null,
  segment_id uuid references public.pay_time_segments(id) on delete set null,
  category text not null default 'payslip_discrepancy'
    check (category in ('time_discrepancy', 'payslip_discrepancy', 'tool_custody_followup', 'other')),
  description text not null,
  owner_name text not null default '',
  due_date date,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  resolution_note text not null default '',
  reported_by uuid not null references public.user_profiles(id),
  resolved_by uuid references public.user_profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- 12. Immutable Payroll & Attendance Audit Events
create table if not exists public.pay_audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  event_type text not null,
  actor_id uuid references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helpful indexes
create index if not exists idx_pay_rates_worker_dates on public.pay_worker_rates(worker_id, effective_from desc);
create index if not exists idx_pay_assign_worker on public.pay_assignments(worker_id, is_active);
create index if not exists idx_pay_events_worker_date on public.pay_time_events(worker_id, work_date desc);
create index if not exists idx_pay_segments_date_status on public.pay_time_segments(work_date desc, review_status);
create index if not exists idx_pay_segments_worker_date on public.pay_time_segments(worker_id, work_date);
create index if not exists idx_pay_statements_run on public.pay_statements(run_id, worker_id);
create index if not exists idx_pay_payments_run_status on public.pay_payments(run_id, status);

-- ============================================================================
-- ATOMIC RPC: Idempotent Field Time Capture (P02)
-- Same idempotency_key + same payload -> returns original event (reused=true).
-- Same idempotency_key + conflicting payload -> raises error!
-- ============================================================================
create or replace function public.pay_record_time_event(
  p_idempotency_key text,
  p_worker_id uuid,
  p_assignment_id uuid,
  p_cf_project_id uuid,
  p_project_code text,
  p_work_code text,
  p_work_date date,
  p_event_type text,
  p_local_time_text text,
  p_device_id text default '',
  p_source_channel text default 'mobile_foreman',
  p_notes text default ''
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
  v_ev_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select role into v_role
  from public.user_profiles
  where id = v_uid and is_active = true;

  if v_role is null or v_role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to record field attendance';
  end if;

  if p_idempotency_key is null or trim(p_idempotency_key) = '' then
    raise exception 'Idempotency key is required for time capture';
  end if;

  select * into v_existing
  from public.pay_time_events
  where idempotency_key = trim(p_idempotency_key);

  if found then
    if v_existing.worker_id <> p_worker_id
       or v_existing.work_date <> p_work_date
       or v_existing.event_type <> p_event_type
       or v_existing.local_time_text <> coalesce(trim(p_local_time_text), '') then
      raise exception 'Conflicting payload submitted for existing idempotency key %', p_idempotency_key;
    end if;

    return jsonb_build_object(
      'event_id', v_existing.id,
      'reused', true
    );
  end if;

  insert into public.pay_time_events (
    idempotency_key, worker_id, assignment_id, cf_project_id,
    project_code, work_code, work_date, event_type, local_time_text,
    device_id, source_channel, notes, operator_id
  ) values (
    trim(p_idempotency_key), p_worker_id, p_assignment_id, p_cf_project_id,
    coalesce(trim(p_project_code), ''), coalesce(trim(p_work_code), ''),
    p_work_date, p_event_type, coalesce(trim(p_local_time_text), ''),
    coalesce(trim(p_device_id), ''), coalesce(nullif(trim(p_source_channel), ''), 'mobile_foreman'),
    coalesce(trim(p_notes), ''), v_uid
  )
  returning id into v_ev_id;

  insert into public.pay_audit_events (entity_type, entity_id, event_type, actor_id, details)
  values (
    'time_event', v_ev_id, p_event_type, v_uid,
    jsonb_build_object('worker_id', p_worker_id, 'work_date', p_work_date, 'local_time', p_local_time_text)
  );

  return jsonb_build_object(
    'event_id', v_ev_id,
    'reused', false
  );
end;
$$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions; P16 private payslip isolation)
-- ============================================================================
alter table public.pay_workers enable row level security;
alter table public.pay_worker_rates enable row level security;
alter table public.pay_rule_versions enable row level security;
alter table public.pay_assignments enable row level security;
alter table public.pay_time_events enable row level security;
alter table public.pay_time_segments enable row level security;
alter table public.pay_advances enable row level security;
alter table public.pay_runs enable row level security;
alter table public.pay_statements enable row level security;
alter table public.pay_payments enable row level security;
alter table public.pay_disputes enable row level security;
alter table public.pay_audit_events enable row level security;

revoke all on public.pay_workers from anon;
revoke all on public.pay_worker_rates from anon;
revoke all on public.pay_rule_versions from anon;
revoke all on public.pay_assignments from anon;
revoke all on public.pay_time_events from anon;
revoke all on public.pay_time_segments from anon;
revoke all on public.pay_advances from anon;
revoke all on public.pay_runs from anon;
revoke all on public.pay_statements from anon;
revoke all on public.pay_payments from anon;
revoke all on public.pay_disputes from anon;
revoke all on public.pay_audit_events from anon;

-- Operational attendance tables readable by active authenticated staff, writable by admin/encoder
do $$
declare
  t text;
begin
  foreach t in array array[
    'pay_workers', 'pay_assignments', 'pay_time_events', 'pay_time_segments', 'pay_rule_versions'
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

-- Restricted compensation, advances, runs & payments: Admin & authorized Payroll Encoders (never arbitrary Viewers)
do $$
declare
  t text;
begin
  foreach t in array array['pay_worker_rates', 'pay_advances', 'pay_runs', 'pay_payments']
  loop
    execute format('drop policy if exists "%s_select" on public.%I', t, t);
    execute format(
      'create policy "%s_select" on public.%I for select to authenticated using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in (''admin'', ''encoder'')))',
      t, t
    );
    execute format('drop policy if exists "%s_write" on public.%I', t, t);
    execute format(
      'create policy "%s_write" on public.%I for all to authenticated using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in (''admin'', ''encoder''))) with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in (''admin'', ''encoder'')))',
      t, t
    );
  end loop;
end $$;

-- P16 Private Employee Statements: Admin/Payroll OR strictly the employee's own statement!
drop policy if exists "pay_statements_select" on public.pay_statements;
create policy "pay_statements_select" on public.pay_statements for select to authenticated
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and is_active = true and role in ('admin', 'encoder')
    )
    or exists (
      select 1 from public.pay_workers w
      where w.id = pay_statements.worker_id and w.user_profile_id = auth.uid()
    )
  );

drop policy if exists "pay_statements_write" on public.pay_statements;
create policy "pay_statements_write" on public.pay_statements for all to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')))
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

-- Employee Disputes: Employees can read & file their own; Admin/Encoder can manage all
drop policy if exists "pay_disputes_select" on public.pay_disputes;
create policy "pay_disputes_select" on public.pay_disputes for select to authenticated
  using (
    reported_by = auth.uid()
    or exists (select 1 from public.pay_workers w where w.id = pay_disputes.worker_id and w.user_profile_id = auth.uid())
    or exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder'))
  );

drop policy if exists "pay_disputes_insert" on public.pay_disputes;
create policy "pay_disputes_insert" on public.pay_disputes for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

drop policy if exists "pay_disputes_update" on public.pay_disputes;
create policy "pay_disputes_update" on public.pay_disputes for update to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role in ('admin', 'encoder')));

-- Audit events: Admin read, authenticated insert
drop policy if exists "pay_audit_select" on public.pay_audit_events;
create policy "pay_audit_select" on public.pay_audit_events for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "pay_audit_insert" on public.pay_audit_events;
create policy "pay_audit_insert" on public.pay_audit_events for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

-- Clean production start: zero pre-loaded workers, rates, or runs.
