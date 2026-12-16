'use server';

import { revalidatePath } from 'next/cache';
import {
  buildAutomaticDocumentFilename,
  type CashflowDocType,
  type TransactionDocumentRow,
} from '@/domain/cashflow-documents';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type DocActionResult = { ok: boolean; message: string };

/** Finance review: verify or return a supporting document (never alters payment clearing state — D09). */
export async function reviewTransactionDocumentAction(
  documentId: string,
  decision: 'verified' | 'returned',
  reviewNote = '',
): Promise<DocActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/receipts',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: doc } = await supabase
    .from('transaction_documents')
    .select('id, transaction_id')
    .eq('id', documentId)
    .maybeSingle();

  if (!doc) return { ok: false, message: 'Document not found.' };

  await supabase
    .from('transaction_documents')
    .update({
      review_status: decision,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
      review_note: reviewNote.trim().slice(0, 300),
      updated_at: new Date().toISOString(),
    })
    .eq('id', documentId);

  await supabase.from('document_audit_events').insert({
    transaction_id: doc.transaction_id,
    document_id: doc.id,
    event_type: decision === 'verified' ? 'review_verified' : 'review_returned',
    actor_id: session.userId,
    details: { review_note: reviewNote.trim().slice(0, 300) },
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message:
      decision === 'verified'
        ? 'Document verified (payment clearing status remains unchanged).'
        : 'Document returned for follow-up.',
  };
}

/** D16: Admin approves a "No receipt issued" exception with mandatory reason so entry exits Missing Proof queue. */
export async function approveProofExceptionAction(
  _prev: DocActionResult,
  formData: FormData,
): Promise<DocActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/receipts',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const transactionId = String(formData.get('transaction_id') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim();

  if (!/^[0-9a-f-]{36}$/i.test(transactionId) || reason.length < 4) {
    return { ok: false, message: 'Enter an exception reason (at least 4 characters).' };
  }

  const { error } = await supabase.from('transaction_proof_exceptions').upsert(
    {
      transaction_id: transactionId,
      reason: reason.slice(0, 300),
      approved_by: session.userId,
      approved_at: new Date().toISOString(),
    },
    { onConflict: 'transaction_id' },
  );

  if (error) return { ok: false, message: error.message };

  await supabase.from('document_audit_events').insert({
    transaction_id: transactionId,
    document_id: null,
    event_type: 'exception_approved',
    actor_id: session.userId,
    details: { reason: reason.slice(0, 300) },
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: 'Approved missing-proof exception logged.' };
}

/** D10: Admin relinks or reclassifies a misfiled document while preserving previous filename as searchable alias & audit trail. */
export async function updateDocumentClassificationAction(
  _prev: DocActionResult,
  formData: FormData,
): Promise<DocActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/receipts',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const documentId = String(formData.get('document_id') ?? '').trim();
  const newDocType = String(formData.get('doc_type') ?? 'other').trim().toLowerCase() as CashflowDocType;
  const reason = String(formData.get('correction_reason') ?? '').trim();

  if (!/^[0-9a-f-]{36}$/i.test(documentId) || reason.length < 4) {
    return { ok: false, message: 'Provide a clear reason for updating the document label.' };
  }

  const { data: doc } = await supabase
    .from('transaction_documents')
    .select('*')
    .eq('id', documentId)
    .maybeSingle<TransactionDocumentRow>();

  if (!doc) return { ok: false, message: 'Document not found.' };

  const { data: txn } = await supabase
    .from('transactions')
    .select('id, txn_date, entry_ref, project_id')
    .eq('id', doc.transaction_id)
    .maybeSingle();

  let projectCode: string | null = null;
  if (txn?.project_id) {
    const { data: proj } = await supabase
      .from('cf_projects')
      .select('code')
      .eq('id', txn.project_id)
      .maybeSingle();
    projectCode = proj?.code ?? null;
  }

  const nextName = buildAutomaticDocumentFilename({
    txnDateIso: txn?.txn_date ?? '2026-01-01',
    projectCode,
    entryRef: txn?.entry_ref,
    txnId: doc.transaction_id,
    docType: newDocType,
    sequenceNo: doc.sequence_no,
    contentType: doc.content_type,
  });

  const nextAliases = Array.from(new Set([...(doc.previous_names ?? []), doc.download_filename]));

  await supabase
    .from('transaction_documents')
    .update({
      doc_type: newDocType,
      download_filename: nextName,
      previous_names: nextAliases,
      correction_reason: reason.slice(0, 240),
      updated_at: new Date().toISOString(),
    })
    .eq('id', documentId);

  await supabase.from('document_audit_events').insert({
    transaction_id: doc.transaction_id,
    document_id: doc.id,
    event_type: 'rename',
    actor_id: session.userId,
    details: { previous_name: doc.download_filename, new_name: nextName, reason },
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: `Updated document label to ${nextName} (previous name retained as alias).` };
}
