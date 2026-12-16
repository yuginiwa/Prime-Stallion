import { NextResponse, type NextRequest } from 'next/server';
import {
  buildAutomaticDocumentFilename,
  canUserViewDocument,
  isSensitiveDocType,
  maskSensitiveReference,
  validateDocumentUploadBytes,
  type CashflowDocType,
  type TransactionDocumentRow,
} from '@/domain/cashflow-documents';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { sha256Hex, uploadPrivateDocumentBytes } from '@/lib/cashflow/storage';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const VALID_DOC_TYPES = new Set<CashflowDocType>([
  'purchase',
  'invoice',
  'delivery',
  'bank',
  'cheque',
  'deposit',
  'ewallet',
  'voucher',
  'other',
  'unclassified',
]);

type Context = { params: Promise<{ id: string }> };

/** GET: List authorized supporting documents for a single transaction (with safe legacy fallback — D11, D15). */
export async function GET(_request: NextRequest, { params }: Context) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const [txnRes, docsRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, entry_ref, txn_date, receipt_path, project_id, created_at')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('transaction_documents')
      .select('*')
      .eq('transaction_id', id)
      .order('sequence_no', { ascending: true }),
  ]);

  if (!txnRes.data) {
    return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
  }

  const permissions = {
    canViewSensitiveDocs: Boolean(session.profile.can_view_sensitive_docs),
    canExportDocPacks: Boolean(session.profile.can_export_doc_packs),
  };

  const rows = ((docsRes.data ?? []) as TransactionDocumentRow[]).filter((d) =>
    canUserViewDocument(session.profile.role, d, permissions, session.profile.role === 'admin'),
  );

  // Legacy cutover fallback (D15): if no migrated document exists yet for receipt_path, expose virtual entry without duplicating
  const hasLegacyAlready =
    txnRes.data.receipt_path && rows.some((r) => r.storage_key === txnRes.data?.receipt_path);

  const legacyFallback =
    txnRes.data.receipt_path && !hasLegacyAlready
      ? [
          {
            id: `legacy-${id}`,
            transaction_id: id,
            sequence_no: 1,
            doc_type: 'unclassified' as CashflowDocType,
            short_label: 'Legacy receipt',
            storage_provider: 'supabase' as const,
            storage_key: txnRes.data.receipt_path,
            download_filename: buildAutomaticDocumentFilename({
              txnDateIso: txnRes.data.txn_date,
              projectCode: null,
              entryRef: txnRes.data.entry_ref,
              txnId: id,
              docType: 'unclassified',
              sequenceNo: 1,
              contentType: txnRes.data.receipt_path.endsWith('.pdf')
                ? 'application/pdf'
                : 'image/jpeg',
            }),
            legacyUrl: `/api/cashflow/receipts/${id}`,
          },
        ]
      : [];

  return NextResponse.json(
    {
      transactionId: id,
      entryRef: txnRes.data.entry_ref,
      documents: [...rows, ...legacyFallback],
    },
    {
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}

/** POST: Upload & register a supporting document on an existing transaction (R2 / Supabase + Atomic Sequence RPC — D01–D03, D06–D10). */
export async function POST(request: NextRequest, { params }: Context) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  if (session.profile.role !== 'admin' && session.profile.role !== 'encoder') {
    return NextResponse.json(
      { error: 'Only Admin and Encoder accounts can attach supporting documents.' },
      { status: 403 },
    );
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
  }

  const formData = await request.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Select a receipt photo or PDF file.' }, { status: 400 });
  }

  const rawDocType = String(formData.get('doc_type') ?? 'purchase').trim().toLowerCase() as CashflowDocType;
  const docType: CashflowDocType = VALID_DOC_TYPES.has(rawDocType) ? rawDocType : 'other';
  const shortLabel = String(formData.get('short_label') ?? '').trim().slice(0, 120);
  const docDate = String(formData.get('doc_date') ?? '').trim() || null;
  const docReference = String(formData.get('doc_reference') ?? '').trim().slice(0, 120);
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 400);
  const submissionKey = String(formData.get('submission_key') ?? '').trim().slice(0, 120);
  const replacedDocId = String(formData.get('replaced_document_id') ?? '').trim() || null;
  const correctionReason = String(formData.get('correction_reason') ?? '').trim().slice(0, 240);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateDocumentUploadBytes({
    contentType: file.type,
    byteSize: file.size,
    bytes,
  });

  if (!validation.ok || !validation.ext) {
    return NextResponse.json(
      { error: validation.error ?? 'Invalid file upload.' },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const digest = sha256Hex(bytes);
  const docUuid = crypto.randomUUID();
  const storageKey = `transactions/${id}/${docUuid}.${validation.ext}`;

  // Upload bytes first to private Cloudflare R2 (or Supabase fallback) under opaque UUID object key
  const uploadRes = await uploadPrivateDocumentBytes({
    storageKey,
    bytes,
    contentType: file.type,
    supabase,
  });

  if (!uploadRes.ok) {
    return NextResponse.json(
      {
        error: `Upload failed (${uploadRes.error ?? 'storage error'}). Your payment is unchanged — please retry this file.`,
      },
      { status: 502 },
    );
  }

  // Atomically assign permanent sequence_no, automatic filename, duplicate check, and audit log (D03, D06, D07)
  const { data: rpcData, error: rpcError } = await supabase.rpc('cf_register_transaction_document', {
    p_transaction_id: id,
    p_doc_type: docType,
    p_short_label: shortLabel,
    p_storage_provider: uploadRes.provider,
    p_storage_key: storageKey,
    p_ext: validation.ext,
    p_original_filename: file.name.slice(0, 200) || 'unknown',
    p_content_type: file.type,
    p_byte_size: file.size,
    p_sha256_hash: digest,
    p_doc_date: docDate && /^\d{4}-\d{2}-\d{2}$/.test(docDate) ? docDate : null,
    p_doc_reference: docReference,
    p_masked_reference: maskSensitiveReference(docReference),
    p_notes: notes,
    p_submission_key: submissionKey || null,
    p_is_sensitive: isSensitiveDocType(docType),
    p_replaced_document_id:
      replacedDocId && /^[0-9a-f-]{36}$/i.test(replacedDocId) ? replacedDocId : null,
    p_correction_reason: correctionReason,
  });

  if (rpcError) {
    if (/function .*cf_register_transaction_document.* does not exist/i.test(rpcError.message)) {
      return NextResponse.json(
        { error: 'Run supabase/migrations/008_cashflow_documents_schema.sql in Supabase SQL Editor first.' },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: rpcError.message || 'Could not link document to payment.' },
      { status: 400 },
    );
  }

  const resObj = (rpcData ?? {}) as {
    document_id?: string;
    sequence_no?: number;
    download_filename?: string;
    reused?: boolean;
    duplicate_same_entry?: boolean;
    duplicate_warning?: string | null;
  };

  return NextResponse.json(
    {
      ok: true,
      documentId: resObj.document_id,
      sequenceNo: resObj.sequence_no,
      downloadFilename: resObj.download_filename,
      storageProvider: uploadRes.provider,
      reused: Boolean(resObj.reused),
      duplicateSameEntry: Boolean(resObj.duplicate_same_entry),
      duplicateWarning: resObj.duplicate_warning ?? null,
    },
    {
      status: resObj.reused ? 200 : 201,
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
