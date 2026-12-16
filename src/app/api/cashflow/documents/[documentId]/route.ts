import { NextResponse, type NextRequest } from 'next/server';
import {
  canUserViewDocument,
  type TransactionDocumentRow,
} from '@/domain/cashflow-documents';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createPrivateDocumentSignedUrl } from '@/lib/cashflow/storage';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ documentId: string }> };

/**
 * D11 & D12: Rechecks active auth, 2FA, and sensitive-document permission on every request,
 * audits the access without logging URLs/bytes, and redirects to a fresh 60-second private
 * R2 presigned URL (or Supabase signed URL for legacy files) with exact generated filename.
 */
export async function GET(request: NextRequest, { params }: Context) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { documentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(documentId)) {
    return NextResponse.json({ error: 'Invalid document ID' }, { status: 400 });
  }

  const mode = request.nextUrl.searchParams.get('mode') === 'download' ? 'download' : 'preview';

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Storage unavailable' }, { status: 503 });

  const { data: doc, error } = await supabase
    .from('transaction_documents')
    .select('*')
    .eq('id', documentId)
    .maybeSingle<TransactionDocumentRow>();

  if (error || !doc) {
    return NextResponse.json({ error: 'Document not found or access denied' }, { status: 404 });
  }

  const permissions = {
    canViewSensitiveDocs: Boolean(session.profile.can_view_sensitive_docs),
    canExportDocPacks: Boolean(session.profile.can_export_doc_packs),
  };

  if (!canUserViewDocument(session.profile.role, doc, permissions, session.profile.role === 'admin')) {
    return NextResponse.json(
      { error: 'Sensitive financial document requires explicit permission.' },
      { status: 403 },
    );
  }

  const signed = await createPrivateDocumentSignedUrl({
    provider: doc.storage_provider,
    storageKey: doc.storage_key,
    downloadFilename: doc.download_filename,
    mode,
    expiresSeconds: 60,
    supabase,
  });

  if (!signed.ok || !signed.url) {
    return NextResponse.json(
      { error: signed.error ?? 'Could not issue private document link.' },
      { status: 500 },
    );
  }

  // Audit access without storing the temporary URL or document contents
  await supabase.from('document_audit_events').insert({
    transaction_id: doc.transaction_id,
    document_id: doc.id,
    event_type: mode === 'download' ? 'download' : 'preview',
    actor_id: session.userId,
    details: {
      download_filename: doc.download_filename,
      storage_provider: doc.storage_provider,
      mode,
    },
  });

  const response = NextResponse.redirect(signed.url, { status: 307 });
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return response;
}
