import { NextResponse, type NextRequest } from 'next/server';
import type { AccountRow, ProjectRow, TransactionRow } from '@/domain/cashflow';
import {
  buildMonthlyPackCsvs,
  buildStoreZipBuffer,
  canUserExportPacks,
  searchTransactionsWithDocuments,
  type TransactionDocumentRow,
  type TransactionProofExceptionRow,
} from '@/domain/cashflow-documents';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { fetchPrivateDocumentBytes } from '@/lib/cashflow/storage';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * D11 & D13: Exports either a single payment's supporting files ("Download all N files") OR
 * a scoped Monthly Accounting Pack ZIP containing:
 *   - transactions.csv (1 row per transaction — NEVER triple-counted!)
 *   - documents.csv (1 row per permitted file, omitting amounts)
 *   - missing_proof.csv
 *   - {SCOPE}/{YYYY-MM}/{download_filename} originals fetched from R2 or Supabase
 */
export async function GET(request: NextRequest) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const transactionId = sp.get('transactionId')?.trim() || '';
  const month = sp.get('month')?.trim() || 'all';
  const projectId = sp.get('projectId')?.trim() || 'all';
  const includeVoided = sp.get('includeVoided') === '1' && session.profile.role === 'admin';

  const permissions = {
    canViewSensitiveDocs: Boolean(session.profile.can_view_sensitive_docs),
    canExportDocPacks: Boolean(session.profile.can_export_doc_packs),
  };

  // Single-transaction ZIP allowed for Admin & Encoder (or Viewer with export perm); bulk monthly pack requires export permission!
  const isSingleTxn = /^[0-9a-f-]{36}$/i.test(transactionId);
  if (!isSingleTxn && !canUserExportPacks(session.profile.role, permissions)) {
    return NextResponse.json(
      { error: 'Monthly accounting pack exports require explicit export permission.' },
      { status: 403 },
    );
  }
  if (
    isSingleTxn &&
    session.profile.role === 'viewer' &&
    !canUserExportPacks(session.profile.role, permissions)
  ) {
    return NextResponse.json(
      { error: 'Bulk ZIP download requires explicit export permission.' },
      { status: 403 },
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const [txnRes, docRes, excRes, projRes, accRes] = await Promise.all([
    isSingleTxn
      ? supabase.from('transactions').select('*').eq('id', transactionId)
      : supabase.from('transactions').select('*').order('txn_date', { ascending: false }).limit(2000),
    isSingleTxn
      ? supabase.from('transaction_documents').select('*').eq('transaction_id', transactionId)
      : supabase.from('transaction_documents').select('*').limit(5000),
    supabase.from('transaction_proof_exceptions').select('*'),
    supabase.from('cf_projects').select('*'),
    supabase.from('accounts').select('id, name'),
  ]);

  if (docRes.error) {
    return NextResponse.json(
      { error: 'Run migration 008_cashflow_documents_schema.sql first.' },
      { status: 503 },
    );
  }

  const search = searchTransactionsWithDocuments({
    transactions: (txnRes.data ?? []) as TransactionRow[],
    documents: (docRes.data ?? []) as TransactionDocumentRow[],
    exceptions: (excRes.data ?? []) as TransactionProofExceptionRow[],
    projects: (projRes.data ?? []) as ProjectRow[],
    role: session.profile.role,
    permissions,
    month: isSingleTxn ? 'all' : month,
    projectId: isSingleTxn ? 'all' : projectId,
    includeVoided,
  });

  const accountNames: Record<string, string> = {};
  for (const a of (accRes.data ?? []) as Array<Pick<AccountRow, 'id' | 'name'>>) {
    accountNames[a.id] = a.name;
  }

  const { transactionsCsv, documentsCsv, missingProofCsv } = buildMonthlyPackCsvs({
    entries: search.results,
    accountNames,
  });

  const enc = new TextEncoder();
  const zipEntries: Array<{ path: string; data: Uint8Array }> = [
    { path: 'transactions.csv', data: enc.encode(transactionsCsv) },
    { path: 'documents.csv', data: enc.encode(documentsCsv) },
    { path: 'missing_proof.csv', data: enc.encode(missingProofCsv) },
  ];

  // Fetch permitted original bytes from R2 or Supabase Storage
  let fetchedCount = 0;
  let missingObjectsCount = 0;

  for (const entry of search.results) {
    const monthFolder = entry.transaction.txn_date.slice(0, 7);
    for (const doc of entry.permittedDocuments) {
      if (doc.upload_status !== 'available') continue;
      const bytes = await fetchPrivateDocumentBytes({
        provider: doc.storage_provider,
        storageKey: doc.storage_key,
        supabase,
      });
      if (bytes) {
        zipEntries.push({
          path: `${entry.projectCode}/${monthFolder}/${doc.download_filename}`,
          data: bytes,
        });
        fetchedCount += 1;
      } else {
        missingObjectsCount += 1;
      }
    }
  }

  const zipBytes = buildStoreZipBuffer(zipEntries);

  await supabase.from('document_audit_events').insert({
    transaction_id: isSingleTxn ? transactionId : null,
    document_id: null,
    event_type: 'bulk_export',
    actor_id: session.userId,
    details: {
      scope: isSingleTxn ? 'single_transaction' : 'monthly_pack',
      month,
      projectId,
      transactionsCount: search.results.length,
      filesIncluded: fetchedCount,
      missingObjectsCount,
    },
  });

  const label = isSingleTxn
    ? `${search.results[0]?.entryRef ?? 'payment'}-documents.zip`
    : `prime-stallion-receipts-${month === 'all' ? 'all' : month}.zip`;

  return new NextResponse(Buffer.from(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${label}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}
