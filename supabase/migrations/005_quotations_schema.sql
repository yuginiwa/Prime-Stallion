-- Prime Stallion Quotation Generator — Migration 005
-- Private client proposal & quotation module (/quotations) strictly separated from live cash balances.
-- All money stored as integer centavos (BIGINT); quantities & shares as exact numeric(10, 2).

begin;

-- ============================================================================
-- 1. REUSABLE SCOPE & COMMERCIAL TEMPLATES (Descriptions only — never authorizes prices)
-- ============================================================================

create table if not exists public.qtn_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(trim(code)) between 2 and 48),
  name text not null check (char_length(trim(name)) between 2 and 120),
  project_type text not null default 'residential_new' check (
    project_type in (
      'residential_new',
      'external_works',
      'apartment',
      'renovation',
      'commercial_fitout'
    )
  ),
  is_active boolean not null default true,
  default_tax_mode text not null default 'included' check (
    default_tax_mode in ('included', 'vat_12_added', 'unresolved')
  ),
  default_tax_wording text not null default 'Quoted price is on an inclusive commercial basis per approved finance rule; confirm final tax treatment prior to contract signing.',
  default_validity_days integer not null default 15 check (default_validity_days between 1 and 180),
  default_duration_text text not null default 'Project duration starts after building permits, site clearance, and mobilization conditions are met (calendar days to be confirmed upon contract).',
  default_exclusions text not null default 'Parking and site paving, landscaping, site drainage, solar equipment, appliances, furniture, professional fees, permits and utility connections are outside the selected price.',
  default_items_to_confirm text not null default 'Confirm boundary measurements, access, finish specifications, supplier pricing and tax treatment before formal issue.',
  default_decisions jsonb not null default '[]'::jsonb,
  default_milestones jsonb not null default '[]'::jsonb,
  scope_sections jsonb not null default '[]'::jsonb,
  created_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. QUOTATIONS, VERSIONED REVISIONS, LINES, MILESTONES, EVENTS & PRIVATE FILES
-- ============================================================================

create sequence if not exists public.qtn_ref_seq start with 1 increment by 1;

create or replace function public.qtn_next_reference()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  yr text := to_char((now() at time zone 'Asia/Manila'), 'YYYY');
  seq_num bigint := nextval('public.qtn_ref_seq');
begin
  return 'PS-QTN-' || yr || '-' || lpad(seq_num::text, 4, '0');
end;
$$;

create table if not exists public.qtn_quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_no text not null unique default public.qtn_next_reference(),
  owner_id uuid not null references public.user_profiles (id),
  preparer_id uuid not null references public.user_profiles (id),
  lead_ref text not null default '' check (char_length(lead_ref) <= 80),
  source_estimate_id uuid references public.est_estimates (id),
  source_revision_id uuid references public.est_revisions (id),
  source_scenario_id uuid references public.est_scenarios (id),
  import_submission_key text check (
    import_submission_key is null or char_length(import_submission_key) <= 120
  ),
  client_name text not null default '' check (char_length(client_name) <= 160),
  client_contact text not null default '' check (char_length(client_contact) <= 120),
  client_email text not null default '' check (char_length(client_email) <= 180),
  project_name text not null default 'Untitled Construction Proposal' check (char_length(project_name) <= 180),
  project_type text not null default 'residential_new' check (
    project_type in (
      'residential_new',
      'external_works',
      'apartment',
      'renovation',
      'commercial_fitout'
    )
  ),
  municipality text not null default '' check (char_length(municipality) <= 120),
  province text not null default '' check (char_length(province) <= 120),
  is_restricted boolean not null default false, -- Q14: owner, preparer & admin only
  current_draft_rev_no integer not null default 1 check (current_draft_rev_no >= 1),
  current_issued_rev_no integer,
  latest_status text not null default 'draft' check (
    latest_status in (
      'draft',
      'in_review',
      'changes_requested',
      'approved',
      'issued',
      'revision_requested',
      'superseded',
      'withdrawn',
      'expired',
      'client_confirmed',
      'contract_signed',
      'declined',
      'on_hold'
    )
  ),
  next_action text not null default '' check (char_length(next_action) <= 240),
  next_action_due date,
  contract_ref text unique, -- Q17: guarantees at most ONE project created per signed contract!
  linked_project_id uuid references public.cf_projects (id),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_qtn_import_key_unique
  on public.qtn_quotations (owner_id, import_submission_key)
  where import_submission_key is not null;

create index if not exists idx_qtn_quotations_status
  on public.qtn_quotations (is_archived, latest_status, owner_id, updated_at desc);

create table if not exists public.qtn_revisions (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.qtn_quotations (id) on delete restrict,
  revision_no integer not null check (revision_no >= 1),
  parent_revision_id uuid references public.qtn_revisions (id),
  version_lock integer not null default 1 check (version_lock >= 1), -- Q15 optimistic concurrency
  status text not null default 'draft' check (
    status in (
      'draft',
      'in_review',
      'changes_requested',
      'approved',
      'issued',
      'superseded',
      'withdrawn',
      'expired',
      'client_confirmed',
      'contract_signed'
    )
  ),
  submission_key text check (submission_key is null or char_length(submission_key) <= 120),
  source_snapshot jsonb not null default '{}'::jsonb,
  finish_label text not null default 'Standard finish' check (char_length(finish_label) <= 120),
  scope_headline text not null default 'House construction' check (char_length(scope_headline) <= 160),
  drawing_refs text not null default '' check (char_length(drawing_refs) <= 300),
  measurement_notes text not null default '' check (char_length(measurement_notes) <= 2000),
  exclusions_text text not null default '' check (char_length(exclusions_text) <= 2000),
  items_to_confirm text not null default '' check (char_length(items_to_confirm) <= 2000),
  decisions_list jsonb not null default '[]'::jsonb,
  duration_text text not null default '' check (char_length(duration_text) <= 1000),
  valid_until date,
  tax_mode text not null default 'included' check (
    tax_mode in ('included', 'vat_12_added', 'unresolved')
  ),
  tax_wording text not null default '' check (char_length(tax_wording) <= 600),
  payment_mode text not null default 'percentage' check (payment_mode in ('percentage', 'fixed')),
  retention_pct numeric(5, 2) not null default 0 check (retention_pct >= 0 and retention_pct <= 50),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  discount_approved boolean not null default false,
  discount_reason text not null default '' check (char_length(discount_reason) <= 300),
  adjustment_cents bigint not null default 0,
  adjustment_reason text not null default '' check (char_length(adjustment_reason) <= 300),
  base_subtotal_cents bigint not null default 0 check (base_subtotal_cents >= 0),
  selected_options_cents bigint not null default 0 check (selected_options_cents >= 0),
  provisional_included_cents bigint not null default 0 check (provisional_included_cents >= 0),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  selected_total_cents bigint not null default 0 check (selected_total_cents >= 0),
  internal_notes text not null default '' check (char_length(internal_notes) <= 2000), -- Q14: stripped from client docs
  client_budget_cents bigint check (client_budget_cents is null or client_budget_cents >= 0), -- Q14: internal only
  content_hash text not null default '', -- Q11: binds approval to exact revision snapshot
  reviewer_id uuid references public.user_profiles (id),
  review_notes text not null default '' check (char_length(review_notes) <= 2000),
  reviewed_at timestamptz,
  approved_by uuid references public.user_profiles (id),
  approved_at timestamptz,
  pdf_checksum text not null default '',
  client_decision text not null default '',
  client_decision_at timestamptz,
  client_decision_evidence text not null default '',
  change_reason text not null default '' check (char_length(change_reason) <= 500),
  created_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (quotation_id, revision_no)
);

create unique index if not exists idx_qtn_revisions_submission_key_unique
  on public.qtn_revisions (created_by, submission_key)
  where submission_key is not null;

create table if not exists public.qtn_lines (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.qtn_revisions (id) on delete cascade,
  line_code text not null check (char_length(trim(line_code)) between 1 and 32),
  parent_line_code text not null default '',
  replaces_line_code text not null default '', -- Q05: upgrade replacement prevents double charging
  scope_group text not null default 'House' check (char_length(scope_group) <= 100),
  description text not null check (char_length(trim(description)) between 1 and 300),
  participation text not null default 'base' check (
    participation in ('base', 'optional', 'included_in_parent', 'excluded', 'owner_supplied')
  ),
  is_selected boolean not null default true,
  option_group text, -- NULL = independent checkbox; non-null = mutually exclusive radio group
  price_basis text not null default 'measured' check (
    price_basis in ('measured', 'fixed', 'provisional', 'awaiting_price')
  ),
  quantity numeric(10, 2) not null default 1 check (quantity >= 0),
  unit text not null default 'sqm' check (unit in ('sqm', 'lm', 'set', 'pcs', 'lot')),
  deduction_qty numeric(10, 2) not null default 0 check (deduction_qty >= 0),
  rate_cents bigint check (rate_cents is null or rate_cents >= 0),
  line_total_cents bigint not null default 0 check (line_total_cents >= 0),
  visibility text not null default 'unit_price' check (
    visibility in ('unit_price', 'group_subtotal', 'lump_sum')
  ),
  measurement_ref text not null default '' check (char_length(measurement_ref) <= 240),
  supplied_by text not null default '' check (char_length(supplied_by) <= 140),
  override_note text not null default '' check (char_length(override_note) <= 300),
  internal_note text not null default '' check (char_length(internal_note) <= 500), -- Q14: stripped from client docs
  sort_order integer not null default 0
);

create index if not exists idx_qtn_lines_revision
  on public.qtn_lines (revision_id, sort_order);

create table if not exists public.qtn_milestones (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.qtn_revisions (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  trigger_event text not null default '' check (char_length(trigger_event) <= 240),
  evidence text not null default '' check (char_length(evidence) <= 240),
  share_pct numeric(6, 2) check (share_pct is null or (share_pct >= 0 and share_pct <= 100)),
  fixed_amount_cents bigint check (fixed_amount_cents is null or fixed_amount_cents >= 0),
  allocated_gross_cents bigint not null default 0 check (allocated_gross_cents >= 0),
  retention_withheld_cents bigint not null default 0 check (retention_withheld_cents >= 0),
  net_due_cents bigint not null default 0 check (net_due_cents >= 0),
  payment_window text not null default 'Within 5 banking days of verified milestone',
  sort_order integer not null default 0
);

create index if not exists idx_qtn_milestones_revision
  on public.qtn_milestones (revision_id, sort_order);

create table if not exists public.qtn_events (
  id bigint generated always as identity primary key,
  quotation_id uuid not null references public.qtn_quotations (id) on delete restrict,
  revision_id uuid references public.qtn_revisions (id) on delete restrict,
  action text not null check (
    action in (
      'create',
      'import_estimate',
      'save_draft',
      'new_revision',
      'submit_review',
      'request_changes',
      'approve',
      'pdf_export',
      'copy_message',
      'delivery_recorded',
      'delivery_failed',
      'client_confirmed',
      'contract_signed',
      'project_handoff',
      'declined',
      'withdrawn',
      'on_hold',
      'file_upload'
    )
  ),
  actor_id uuid references public.user_profiles (id),
  channel text not null default '',
  recipient text not null default '',
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_qtn_events_quotation
  on public.qtn_events (quotation_id, created_at desc);

create table if not exists public.qtn_files (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.qtn_quotations (id) on delete restrict,
  revision_id uuid references public.qtn_revisions (id) on delete restrict,
  file_name text not null check (char_length(trim(file_name)) between 1 and 200),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  client_visible boolean not null default false,
  uploaded_by uuid not null references public.user_profiles (id),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. IMMUTABILITY TRIGGERS (Archive Only — Never Hard-Delete Quotations/Events)
-- ============================================================================

create or replace function public.qtn_prevent_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Quotation records, revisions, and audit events cannot be permanently deleted.';
end;
$$;

drop trigger if exists trg_prevent_qtn_delete on public.qtn_quotations;
create trigger trg_prevent_qtn_delete
  before delete on public.qtn_quotations
  for each row execute function public.qtn_prevent_delete();

drop trigger if exists trg_prevent_qtn_rev_delete on public.qtn_revisions;
create trigger trg_prevent_qtn_rev_delete
  before delete on public.qtn_revisions
  for each row execute function public.qtn_prevent_delete();

drop trigger if exists trg_prevent_qtn_event_delete on public.qtn_events;
create trigger trg_prevent_qtn_event_delete
  before delete on public.qtn_events
  for each row execute function public.qtn_prevent_delete();

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (Q14 Strict Restricted Access & Zero Anon Permissions)
-- ============================================================================

create or replace function public.qtn_can_access_quotation(target_quotation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.qtn_quotations q
    where q.id = target_quotation_id
      and public.cf_is_active_member()
      and (
        public.cf_is_admin()
        or q.owner_id = auth.uid()
        or q.preparer_id = auth.uid()
        or q.is_restricted = false
      )
  );
$$;

alter table public.qtn_templates enable row level security;
alter table public.qtn_quotations enable row level security;
alter table public.qtn_revisions enable row level security;
alter table public.qtn_lines enable row level security;
alter table public.qtn_milestones enable row level security;
alter table public.qtn_events enable row level security;
alter table public.qtn_files enable row level security;

revoke all on public.qtn_templates from anon;
revoke all on public.qtn_quotations from anon;
revoke all on public.qtn_revisions from anon;
revoke all on public.qtn_lines from anon;
revoke all on public.qtn_milestones from anon;
revoke all on public.qtn_events from anon;
revoke all on public.qtn_files from anon;

drop policy if exists "qtn_templates_select" on public.qtn_templates;
create policy "qtn_templates_select" on public.qtn_templates
  for select to authenticated using (public.cf_is_active_member());

drop policy if exists "qtn_templates_admin_write" on public.qtn_templates;
create policy "qtn_templates_admin_write" on public.qtn_templates
  for all to authenticated
  using (public.cf_is_admin())
  with check (public.cf_is_admin());

drop policy if exists "qtn_quotations_select" on public.qtn_quotations;
create policy "qtn_quotations_select" on public.qtn_quotations
  for select to authenticated using (public.qtn_can_access_quotation(id));

drop policy if exists "qtn_quotations_insert" on public.qtn_quotations;
create policy "qtn_quotations_insert" on public.qtn_quotations
  for insert to authenticated
  with check (public.cf_can_encode() and owner_id = auth.uid());

drop policy if exists "qtn_quotations_update" on public.qtn_quotations;
create policy "qtn_quotations_update" on public.qtn_quotations
  for update to authenticated
  using (
    public.cf_is_admin()
    or (public.cf_can_encode() and (owner_id = auth.uid() or preparer_id = auth.uid()))
  )
  with check (
    public.cf_is_admin()
    or (public.cf_can_encode() and (owner_id = auth.uid() or preparer_id = auth.uid()))
  );

drop policy if exists "qtn_revisions_select" on public.qtn_revisions;
create policy "qtn_revisions_select" on public.qtn_revisions
  for select to authenticated using (public.qtn_can_access_quotation(quotation_id));

drop policy if exists "qtn_revisions_insert" on public.qtn_revisions;
create policy "qtn_revisions_insert" on public.qtn_revisions
  for insert to authenticated
  with check (
    public.cf_can_encode()
    and created_by = auth.uid()
    and public.qtn_can_access_quotation(quotation_id)
  );

drop policy if exists "qtn_revisions_update" on public.qtn_revisions;
create policy "qtn_revisions_update" on public.qtn_revisions
  for update to authenticated
  using (
    public.qtn_can_access_quotation(quotation_id)
    and (public.cf_is_admin() or created_by = auth.uid())
  )
  with check (
    public.qtn_can_access_quotation(quotation_id)
    and (public.cf_is_admin() or created_by = auth.uid())
  );

drop policy if exists "qtn_lines_select" on public.qtn_lines;
create policy "qtn_lines_select" on public.qtn_lines
  for select to authenticated
  using (
    exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  );

drop policy if exists "qtn_lines_write" on public.qtn_lines;
create policy "qtn_lines_write" on public.qtn_lines
  for all to authenticated
  using (
    public.cf_can_encode()
    and exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  )
  with check (
    public.cf_can_encode()
    and exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  );

drop policy if exists "qtn_milestones_select" on public.qtn_milestones;
create policy "qtn_milestones_select" on public.qtn_milestones
  for select to authenticated
  using (
    exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  );

drop policy if exists "qtn_milestones_write" on public.qtn_milestones;
create policy "qtn_milestones_write" on public.qtn_milestones
  for all to authenticated
  using (
    public.cf_can_encode()
    and exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  )
  with check (
    public.cf_can_encode()
    and exists (
      select 1 from public.qtn_revisions r
      where r.id = revision_id and public.qtn_can_access_quotation(r.quotation_id)
    )
  );

drop policy if exists "qtn_events_select" on public.qtn_events;
create policy "qtn_events_select" on public.qtn_events
  for select to authenticated using (public.qtn_can_access_quotation(quotation_id));

drop policy if exists "qtn_events_insert" on public.qtn_events;
create policy "qtn_events_insert" on public.qtn_events
  for insert to authenticated
  with check (public.cf_is_active_member() and public.qtn_can_access_quotation(quotation_id));

drop policy if exists "qtn_files_select" on public.qtn_files;
create policy "qtn_files_select" on public.qtn_files
  for select to authenticated using (public.qtn_can_access_quotation(quotation_id));

drop policy if exists "qtn_files_insert" on public.qtn_files;
create policy "qtn_files_insert" on public.qtn_files
  for insert to authenticated
  with check (
    public.cf_can_encode()
    and uploaded_by = auth.uid()
    and public.qtn_can_access_quotation(quotation_id)
  );

-- Private storage bucket for quotation drawings & attachments (5 MB max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quotation-files',
  'quotation-files',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "qtn_storage_select" on storage.objects;
create policy "qtn_storage_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'quotation-files' and public.cf_is_active_member());

drop policy if exists "qtn_storage_insert" on storage.objects;
create policy "qtn_storage_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'quotation-files' and public.cf_can_encode());

-- ============================================================================
-- 5. SEED REUSABLE TEMPLATES (Residential New Build & External Works)
-- ============================================================================

insert into public.qtn_templates (
  code, name, project_type, default_tax_mode, default_validity_days,
  default_decisions, default_milestones, scope_sections
)
values
  (
    'TPL-RES-NEW',
    'Residential New Build (House + Provisional External Works)',
    'residential_new',
    'included',
    15,
    '[
      "Confirm whether optional additions (such as gazebo or extended paving) should be included. An updated proposal will show the revised total and payment schedule.",
      "Review the project drawings, finish schedule, and provisional allowances. Identify any additional work the owner wants priced.",
      "Agree on the project duration, start conditions, milestone verification checks, payment windows, validity, and authorized representatives before formal contract signing."
    ]'::jsonb,
    '[
      {"name":"Mobilization conditions met","trigger_event":"Contract signing, permits cleared, and site handover","evidence":"Signed contract & mobilization notice","share_pct":20},
      {"name":"Structural milestone verified","trigger_event":"Completion of reinforced concrete structural frame and roof framing","evidence":"Engineering structural sign-off & site photos","share_pct":30},
      {"name":"Enclosure milestone verified","trigger_event":"Roofing, exterior masonry walls, plastering, windows, and doors installed","evidence":"Site inspection report","share_pct":30},
      {"name":"Completion milestone verified","trigger_event":"Final finishes, testing, punch-list clearance, and key turnover","evidence":"Certificate of completion & turnover checklist","share_pct":20}
    ]'::jsonb,
    '[
      "Site preparation","Structural works","Walls & masonry","Roofing","Waterproofing","Doors & windows","Ceilings","Floors","Paint","Kitchen","Bathrooms","Plumbing","Electrical","Testing & commissioning","Turnover & cleanup"
    ]'::jsonb
  ),
  (
    'TPL-EXT-WORKS',
    'External Works (Perimeter Fence, Gates & Gazebo)',
    'external_works',
    'included',
    15,
    '[
      "Confirm boundary survey monuments and exact fence alignment with lot neighbors and HOA.",
      "Confirm gate design, steel gauge, finish coating, and manual vs automated hardware requirements.",
      "Agree on mobilization schedule and site access clearances prior to start."
    ]'::jsonb,
    '[
      {"name":"Mobilization & material delivery","trigger_event":"Site boundary verification & delivery of CHB, rebar, and cement","evidence":"Delivery receipts & layout sign-off","share_pct":40},
      {"name":"Masonry & steel fabrication complete","trigger_event":"Wall plastering complete and gates fabricated","evidence":"Inspection photos","share_pct":40},
      {"name":"Installation, paint & turnover","trigger_event":"Gates hung, final coat applied, and site cleared","evidence":"Signed turnover note","share_pct":20}
    ]'::jsonb,
    '[
      "Boundary layout","Excavation & footings","CHB masonry & columns","Plastering & skim coat","Gate fabrication & hardware","Painting & coating","Site clearing"
    ]'::jsonb
  )
on conflict (code) do nothing;

commit;
