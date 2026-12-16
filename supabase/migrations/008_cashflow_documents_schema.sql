-- ============================================================================
-- Prime Stallion Cash Flow Receipts & Supporting Documents
-- Migration 008
-- Multi-file private documents (Cloudflare R2 + Supabase legacy fallback),
-- permanent TX-XXXXXX references, atomic concurrent sequence RPC, sensitive
-- role guards (D11), missing-proof exceptions (D16), and idempotent legacy
-- receipt backfill (D15). Never alters transaction balances or clearing state!
-- Run AFTER migrations 001 through 007 in Supabase SQL Editor.
-- ============================================================================

-- 1. Permanent Human-Readable Transaction Entry Reference (TX-000001)
create sequence if not exists public.cf_txn_entry_seq start with 1 increment by 1;

alter table public.transactions
  add column if not exists entry_ref text;

create or replace function public.cf_assign_transaction_entry_ref()
returns trigger language plpgsql as $$
begin
  if new.entry_ref is null or length(trim(new.entry_ref)) = 0 then
    new.entry_ref := 'TX-' || lpad(nextval('public.cf_txn_entry_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_transactions_assign_entry_ref on public.transactions;
create trigger trg_transactions_assign_entry_ref
  before insert on public.transactions
  for each row execute function public.cf_assign_transaction_entry_ref();

-- Backfill existing transactions deterministically without altering amounts or timestamps
do $$
declare
  v_rec record;
begin
  for v_rec in
    select id from public.transactions
    where entry_ref is null or length(trim(entry_ref)) = 0
    order by created_at asc, id asc
  loop
    update public.transactions
    set entry_ref = 'TX-' || lpad(nextval('public.cf_txn_entry_seq')::text, 6, '0')
    where id = v_rec.id;
  end loop;
end $$;

create unique index if not exists idx_transactions_entry_ref_unique
  on public.transactions(entry_ref)
  where entry_ref is not null;

-- 2. Explicit Fine-Grained Document Permissions on user_profiles (D11)
alter table public.user_profiles
  add column if not exists can_view_sensitive_docs boolean not null default false,
  add column if not exists can_export_doc_packs boolean not null default false;

update public.user_profiles
set can_view_sensitive_docs = true,
    can_export_doc_packs = true
where role = 'admin';

-- 3. Multi-File Supporting Documents Table (1-to-many with transactions)
create table if not exists public.transaction_documents (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  sequence_no integer not null check (sequence_no >= 1),
  doc_type text not null default 'purchase'
    check (doc_type in (
      'purchase', 'invoice', 'delivery', 'bank', 'cheque',
      'deposit', 'ewallet', 'voucher', 'other', 'unclassified'
    )),
  short_label text not null default '',
  storage_provider text not null default 'supabase'
    check (storage_provider in ('r2', 'supabase')),
  storage_key text not null unique,
  download_filename text not null,
  original_filename text not null default 'unknown',
  content_type text not null default 'application/octet-stream',
  byte_size integer not null default 0 check (byte_size >= 0 and byte_size <= 5242880),
  sha256_hash text not null default '',
  doc_date date,
  doc_reference text not null default '',
  masked_reference text not null default '',
  notes text not null default '',
  previous_names text[] not null default '{}',
  upload_status text not null default 'available'
    check (upload_status in ('staged', 'available', 'failed')),
  review_status text not null default 'awaiting_review'
    check (review_status in ('awaiting_review', 'verified', 'returned', 'superseded')),
  is_sensitive boolean not null default false,
  replaced_document_id uuid references public.transaction_documents(id) on delete set null,
  correction_reason text not null default '',
  submission_key text,
  uploaded_by uuid references public.user_profiles(id),
  uploaded_at timestamptz not null default now(),
  reviewed_by uuid references public.user_profiles(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (transaction_id, sequence_no)
);

create unique index if not exists idx_txn_docs_submission_idempotent
  on public.transaction_documents(uploaded_by, transaction_id, submission_key)
  where submission_key is not null;

create index if not exists idx_txn_docs_transaction on public.transaction_documents(transaction_id);
create index if not exists idx_txn_docs_type on public.transaction_documents(doc_type);
create index if not exists idx_txn_docs_review on public.transaction_documents(review_status);
create index if not exists idx_txn_docs_sha256 on public.transaction_documents(sha256_hash) where length(sha256_hash) > 0;
create index if not exists idx_txn_docs_uploaded_at on public.transaction_documents(uploaded_at desc);

-- 4. Approved Missing-Proof Exceptions (D16)
create table if not exists public.transaction_proof_exceptions (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.transactions(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 4 and 300),
  approved_by uuid not null references public.user_profiles(id),
  approved_at timestamptz not null default now()
);

-- 5. Append-Only Document Access & Correction Audit Events (Never stores signed URLs or bytes)
create table if not exists public.document_audit_events (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references public.transactions(id) on delete set null,
  document_id uuid references public.transaction_documents(id) on delete set null,
  event_type text not null check (event_type in (
    'upload', 'upload_failed', 'review_verified', 'review_returned',
    'replace', 'relink', 'rename', 'exception_approved',
    'preview', 'download', 'bulk_export'
  )),
  actor_id uuid not null references public.user_profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.cf_block_doc_audit_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'document_audit_events are append-only and cannot be modified or deleted.';
end;
$$;

drop trigger if exists trg_doc_audit_immutable on public.document_audit_events;
create trigger trg_doc_audit_immutable
  before update or delete on public.document_audit_events
  for each row execute function public.cf_block_doc_audit_mutation();

-- ============================================================================
-- ATOMIC CONCURRENT SEQUENCE & DUPLICATE CHECK RPC (D03, D06, D07, D09)
-- ============================================================================
create or replace function public.cf_register_transaction_document(
  p_transaction_id uuid,
  p_doc_type text,
  p_short_label text,
  p_storage_provider text,
  p_storage_key text,
  p_ext text,
  p_original_filename text,
  p_content_type text,
  p_byte_size integer,
  p_sha256_hash text,
  p_doc_date date,
  p_doc_reference text,
  p_masked_reference text,
  p_notes text,
  p_submission_key text,
  p_is_sensitive boolean default null,
  p_replaced_document_id uuid default null,
  p_correction_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_txn record;
  v_proj_code text := 'COMPANY';
  v_existing record;
  v_next_seq integer;
  v_type_code text;
  v_seq_str text;
  v_filename text;
  v_sensitive boolean;
  v_doc_id uuid;
  v_other_dup_ref text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select id, role, is_active into v_profile
  from public.user_profiles where id = v_uid;

  if not found or not v_profile.is_active or v_profile.role not in ('admin', 'encoder') then
    raise exception 'Insufficient permissions to attach financial documents.';
  end if;

  -- Lock parent transaction row FOR UPDATE so concurrent uploads never collide on sequence_no (D03)!
  select id, txn_date, entry_ref, project_id, status into v_txn
  from public.transactions
  where id = p_transaction_id
  for update;

  if not found then
    raise exception 'Transaction not found.';
  end if;

  -- 1. Idempotent retry check by submission_key (D06)
  if p_submission_key is not null and length(trim(p_submission_key)) > 0 then
    select id, sequence_no, download_filename into v_existing
    from public.transaction_documents
    where uploaded_by = v_uid
      and transaction_id = p_transaction_id
      and submission_key = trim(p_submission_key);

    if found then
      return jsonb_build_object(
        'document_id', v_existing.id,
        'sequence_no', v_existing.sequence_no,
        'download_filename', v_existing.download_filename,
        'reused', true,
        'duplicate_warning', null
      );
    end if;
  end if;

  -- 2. Same-entry identical bytes check via SHA-256 (D07)
  if p_sha256_hash is not null and length(trim(p_sha256_hash)) > 0 and p_replaced_document_id is null then
    select id, sequence_no, download_filename into v_existing
    from public.transaction_documents
    where transaction_id = p_transaction_id
      and sha256_hash = trim(p_sha256_hash)
      and review_status <> 'superseded'
      and upload_status = 'available'
    limit 1;

    if found then
      return jsonb_build_object(
        'document_id', v_existing.id,
        'sequence_no', v_existing.sequence_no,
        'download_filename', v_existing.download_filename,
        'reused', true,
        'duplicate_same_entry', true,
        'duplicate_warning', null
      );
    end if;
  end if;

  -- Resolve normalized scope code (Project code, PS-OVERHEAD, or COMPANY)
  if v_txn.project_id is not null then
    select upper(regexp_replace(trim(code), '[^A-Za-z0-9-]+', '-', 'g'))
    into v_proj_code
    from public.cf_projects where id = v_txn.project_id;
    v_proj_code := coalesce(nullif(v_proj_code, ''), 'COMPANY');
  end if;

  -- Allocate next permanent non-reused sequence number (continues past 99 -> 100, 101...)
  select coalesce(max(sequence_no), 0) + 1 into v_next_seq
  from public.transaction_documents
  where transaction_id = p_transaction_id;

  v_type_code := upper(coalesce(nullif(trim(p_doc_type), ''), 'OTHER'));
  v_seq_str := case when v_next_seq < 100 then lpad(v_next_seq::text, 2, '0') else v_next_seq::text end;
  v_filename := to_char(v_txn.txn_date, 'YYYY-MM-DD') || '_' || v_proj_code || '_' ||
                coalesce(v_txn.entry_ref, 'TX-' || upper(left(v_txn.id::text, 6))) || '_' ||
                v_type_code || '_' || v_seq_str || '.' || lower(regexp_replace(coalesce(p_ext, 'bin'), '[^a-z0-9]', '', 'gi'));

  v_sensitive := coalesce(p_is_sensitive, lower(v_type_code) in ('cheque', 'bank'));

  -- If replacing a blurry/wrong file (D10), mark the previous file superseded without erasing it!
  if p_replaced_document_id is not null then
    update public.transaction_documents
    set review_status = 'superseded',
        correction_reason = coalesce(nullif(trim(p_correction_reason), ''), 'Replaced by newer file'),
        updated_at = now()
    where id = p_replaced_document_id
      and transaction_id = p_transaction_id;
  end if;

  -- Check if identical bytes already exist on another permitted transaction (never leak hidden/unauthorized rows!)
  if p_sha256_hash is not null and length(trim(p_sha256_hash)) > 0 then
    select t.entry_ref into v_other_dup_ref
    from public.transaction_documents d
    join public.transactions t on t.id = d.transaction_id
    where d.sha256_hash = trim(p_sha256_hash)
      and d.transaction_id <> p_transaction_id
      and d.review_status <> 'superseded'
      and d.upload_status = 'available'
      and (v_profile.role = 'admin' or d.uploaded_by = v_uid or not d.is_sensitive)
    limit 1;
  end if;

  insert into public.transaction_documents (
    transaction_id, sequence_no, doc_type, short_label,
    storage_provider, storage_key, download_filename, original_filename,
    content_type, byte_size, sha256_hash,
    doc_date, doc_reference, masked_reference, notes,
    upload_status, review_status, is_sensitive,
    replaced_document_id, correction_reason, submission_key,
    uploaded_by
  ) values (
    p_transaction_id, v_next_seq, lower(v_type_code), coalesce(p_short_label, ''),
    coalesce(nullif(p_storage_provider, ''), 'supabase'), p_storage_key, v_filename,
    coalesce(nullif(p_original_filename, ''), 'unknown'),
    coalesce(p_content_type, 'application/octet-stream'),
    greatest(0, coalesce(p_byte_size, 0)),
    coalesce(trim(p_sha256_hash), ''),
    p_doc_date, coalesce(p_doc_reference, ''), coalesce(p_masked_reference, ''), coalesce(p_notes, ''),
    'available', 'awaiting_review', v_sensitive,
    p_replaced_document_id, coalesce(p_correction_reason, ''),
    nullif(trim(coalesce(p_submission_key, '')), ''),
    v_uid
  )
  returning id into v_doc_id;

  insert into public.document_audit_events (transaction_id, document_id, event_type, actor_id, details)
  values (
    p_transaction_id,
    v_doc_id,
    case when p_replaced_document_id is not null then 'replace' else 'upload' end,
    v_uid,
    jsonb_build_object(
      'sequence_no', v_next_seq,
      'doc_type', lower(v_type_code),
      'storage_provider', p_storage_provider,
      'download_filename', v_filename,
      'replaced_document_id', p_replaced_document_id
    )
  );

  return jsonb_build_object(
    'document_id', v_doc_id,
    'sequence_no', v_next_seq,
    'download_filename', v_filename,
    'reused', false,
    'duplicate_warning', case when v_other_dup_ref is not null
      then 'Identical file bytes also exist on ' || v_other_dup_ref || ' — please verify this is not a duplicate receipt.'
      else null end
  );
end;
$$;

-- ============================================================================
-- IDEMPOTENT LEGACY RECEIPT BACKFILL (D15 — Keeps Objects In Place!)
-- ============================================================================
do $$
declare
  v_row record;
  v_proj_code text;
  v_ext text;
  v_mime text;
  v_seq integer;
  v_name text;
begin
  for v_row in
    select t.id, t.txn_date, t.entry_ref, t.project_id, t.receipt_path, t.created_by, t.created_at
    from public.transactions t
    where t.receipt_path is not null
      and length(trim(t.receipt_path)) > 0
      and not exists (
        select 1 from public.transaction_documents d
        where d.storage_key = t.receipt_path
      )
  loop
    v_proj_code := 'COMPANY';
    if v_row.project_id is not null then
      select upper(regexp_replace(trim(code), '[^A-Za-z0-9-]+', '-', 'g'))
      into v_proj_code from public.cf_projects where id = v_row.project_id;
      v_proj_code := coalesce(nullif(v_proj_code, ''), 'COMPANY');
    end if;

    v_ext := lower(coalesce(nullif(substring(v_row.receipt_path from '\.([a-zA-Z0-9]+)$'), ''), 'pdf'));
    v_mime := case v_ext
      when 'jpg' then 'image/jpeg'
      when 'jpeg' then 'image/jpeg'
      when 'png' then 'image/png'
      when 'webp' then 'image/webp'
      else 'application/pdf'
    end;

    select coalesce(max(sequence_no), 0) + 1 into v_seq
    from public.transaction_documents where transaction_id = v_row.id;

    v_name := to_char(v_row.txn_date, 'YYYY-MM-DD') || '_' || v_proj_code || '_' ||
              coalesce(v_row.entry_ref, 'TX-LEGACY') || '_UNCLASSIFIED_' || lpad(v_seq::text, 2, '0') || '.' || v_ext;

    insert into public.transaction_documents (
      transaction_id, sequence_no, doc_type, short_label,
      storage_provider, storage_key, download_filename, original_filename,
      content_type, byte_size, upload_status, review_status, is_sensitive,
      uploaded_by, uploaded_at
    ) values (
      v_row.id, v_seq, 'unclassified', 'Migrated legacy receipt',
      'supabase', v_row.receipt_path, v_name, 'unknown',
      v_mime, 0, 'available', 'awaiting_review', false,
      v_row.created_by, v_row.created_at
    )
    on conflict (storage_key) do nothing;
  end loop;
end $$;

-- ============================================================================
-- STRICT ROW-LEVEL SECURITY (Zero anon permissions, Sensitive Doc Isolation D11)
-- ============================================================================
alter table public.transaction_documents enable row level security;
alter table public.transaction_proof_exceptions enable row level security;
alter table public.document_audit_events enable row level security;

revoke all on public.transaction_documents from anon;
revoke all on public.transaction_proof_exceptions from anon;
revoke all on public.document_audit_events from anon;

-- Sensitive bank/cheque documents hidden from Viewers unless explicitly granted can_view_sensitive_docs (D11)
drop policy if exists "txn_docs_select" on public.transaction_documents;
create policy "txn_docs_select" on public.transaction_documents for select to authenticated
  using (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid()
        and up.is_active = true
        and (
          up.role = 'admin'
          or up.role = 'encoder'
          or up.can_view_sensitive_docs = true
          or not transaction_documents.is_sensitive
        )
    )
  );

drop policy if exists "txn_docs_insert" on public.transaction_documents;
create policy "txn_docs_insert" on public.transaction_documents for insert to authenticated
  with check (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid() and up.is_active = true and up.role in ('admin', 'encoder')
    )
  );

drop policy if exists "txn_docs_update" on public.transaction_documents;
create policy "txn_docs_update" on public.transaction_documents for update to authenticated
  using (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid() and up.is_active = true and up.role in ('admin', 'encoder')
    )
  );

drop policy if exists "txn_exc_select" on public.transaction_proof_exceptions;
create policy "txn_exc_select" on public.transaction_proof_exceptions for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));

drop policy if exists "txn_exc_admin_write" on public.transaction_proof_exceptions;
create policy "txn_exc_admin_write" on public.transaction_proof_exceptions for all to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'))
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "doc_audit_select" on public.document_audit_events;
create policy "doc_audit_select" on public.document_audit_events for select to authenticated
  using (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true and role = 'admin'));

drop policy if exists "doc_audit_insert" on public.document_audit_events;
create policy "doc_audit_insert" on public.document_audit_events for insert to authenticated
  with check (exists (select 1 from public.user_profiles where id = auth.uid() and is_active = true));
