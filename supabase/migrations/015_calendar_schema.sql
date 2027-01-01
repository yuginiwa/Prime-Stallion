-- ============================================================================
-- PRIME STALLION COMPANY CALENDAR & SCHEDULE SCHEMA (Migration 015)
-- Records meetings, site oculars, trainings, inspections, deadlines, handovers,
-- and internal/client schedule items behind authenticated RLS.
-- Strictly zero pre-loaded sample data (Clean Production Start).
-- Run AFTER migrations 001 through 014 in Supabase SQL Editor.
-- ============================================================================

begin;

-- 1. Human-readable Calendar Event Reference sequence (CAL-000001)
create sequence if not exists public.cal_event_seq start with 1 increment by 1;

-- 2. Main Calendar Events Table
create table if not exists public.cal_events (
  id uuid primary key default gen_random_uuid(),
  event_ref text not null unique,
  title text not null check (char_length(trim(title)) between 2 and 200),
  event_type text not null default 'meeting'
    check (event_type in (
      'meeting',
      'ocular',
      'training',
      'inspection',
      'deadline',
      'handover',
      'site_visit',
      'other'
    )),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'postponed', 'cancelled')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  start_date date not null,
  end_date date not null,
  all_day boolean not null default false,
  start_time time,
  end_time time,
  location text not null default '' check (char_length(location) <= 240),
  meeting_link text not null default '' check (char_length(meeting_link) <= 500),
  cf_project_id uuid references public.cf_projects (id) on delete set null,
  project_label text not null default '' check (char_length(project_label) <= 160),
  attendees_text text not null default '' check (char_length(attendees_text) <= 500),
  organizer_name text not null default '' check (char_length(organizer_name) <= 120),
  reminder_minutes integer check (reminder_minutes is null or (reminder_minutes >= 0 and reminder_minutes <= 43200)),
  notes text not null default '' check (char_length(notes) <= 2000),
  is_archived boolean not null default false,
  archived_at timestamptz,
  archived_by uuid references public.user_profiles (id) on delete set null,
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_cal_date_range check (end_date >= start_date),
  constraint chk_cal_time_range check (
    all_day = true
    or start_date <> end_date
    or start_time is null
    or end_time is null
    or end_time >= start_time
  )
);

create index if not exists idx_cal_events_dates
  on public.cal_events (start_date asc, end_date asc)
  where is_archived = false;

create index if not exists idx_cal_events_type_status
  on public.cal_events (event_type, status)
  where is_archived = false;

create index if not exists idx_cal_events_project
  on public.cal_events (cf_project_id)
  where cf_project_id is not null;

-- Auto-assign CAL-XXXXXX reference on insert
create or replace function public.cal_assign_event_ref()
returns trigger
language plpgsql
as $$
begin
  if new.event_ref is null or length(trim(new.event_ref)) = 0 then
    new.event_ref := 'CAL-' || lpad(nextval('public.cal_event_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_cal_events_assign_ref on public.cal_events;
create trigger trg_cal_events_assign_ref
  before insert on public.cal_events
  for each row execute function public.cal_assign_event_ref();

drop trigger if exists trg_cal_events_updated on public.cal_events;
create trigger trg_cal_events_updated
  before update on public.cal_events
  for each row execute function public.cf_touch_updated_at();

-- 3. Immutable Audit Trail
create table if not exists public.cal_audit_events (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.cal_events (id) on delete set null,
  actor_id uuid references public.user_profiles (id) on delete set null,
  action text not null check (action in ('create', 'update', 'status_change', 'archive', 'restore', 'export')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cal_audit_created
  on public.cal_audit_events (created_at desc);

-- 4. Row Level Security Helpers
create or replace function public.cal_is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = auth.uid()
      and is_active = true
  );
$$;

create or replace function public.cal_can_write()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = auth.uid()
      and is_active = true
      and role in ('admin', 'encoder')
  );
$$;

create or replace function public.cal_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = auth.uid()
      and is_active = true
      and role = 'admin'
  );
$$;

-- 5. Enable RLS & Explicit Policies
alter table public.cal_events enable row level security;
alter table public.cal_audit_events enable row level security;

drop policy if exists cal_events_select on public.cal_events;
create policy cal_events_select on public.cal_events
  for select to authenticated
  using (public.cal_is_active_member());

drop policy if exists cal_events_insert on public.cal_events;
create policy cal_events_insert on public.cal_events
  for insert to authenticated
  with check (public.cal_can_write());

drop policy if exists cal_events_update on public.cal_events;
create policy cal_events_update on public.cal_events
  for update to authenticated
  using (public.cal_can_write())
  with check (public.cal_can_write());

drop policy if exists cal_events_delete on public.cal_events;
create policy cal_events_delete on public.cal_events
  for delete to authenticated
  using (public.cal_is_admin());

drop policy if exists cal_audit_select on public.cal_audit_events;
create policy cal_audit_select on public.cal_audit_events
  for select to authenticated
  using (public.cal_is_active_member());

drop policy if exists cal_audit_insert on public.cal_audit_events;
create policy cal_audit_insert on public.cal_audit_events
  for insert to authenticated
  with check (public.cal_is_active_member());

commit;
