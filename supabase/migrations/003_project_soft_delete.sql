-- Prime Stallion Cash Flow Monitoring System — Migration 003
-- Non-destructive soft-delete (visual archive) for cf_projects so accidental deletions
-- are completely recoverable in the database and never break historical ledger/report records.

begin;

alter table public.cf_projects
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.user_profiles (id),
  add column if not exists archive_reason text check (
    archive_reason is null or char_length(archive_reason) <= 300
  );

create index if not exists idx_cf_projects_archived
  on public.cf_projects (is_archived, status, name);

-- Block permanent hard-deletion of cf_projects forever (mirroring transactions immutability)
create or replace function public.cf_prevent_project_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Projects cannot be permanently deleted. Soft-delete (archive) the project via is_archived = true instead.';
end;
$$;

drop trigger if exists trg_prevent_project_delete on public.cf_projects;
create trigger trg_prevent_project_delete
  before delete on public.cf_projects
  for each row execute function public.cf_prevent_project_delete();

commit;
