import { NextResponse, type NextRequest } from 'next/server';
import { canAccessEstimate, type EstimateRow } from '@/domain/estimates';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { data: fileRow } = await supabase
    .from('est_files')
    .select('id, estimate_id, storage_path, est_estimates(id, owner_id, is_restricted)')
    .eq('id', id)
    .maybeSingle();

  const est = fileRow?.est_estimates as unknown as Pick<EstimateRow, 'owner_id' | 'is_restricted'> | null;
  if (!fileRow || !est || !canAccessEstimate(session.profile.role, session.userId, est)) {
    return NextResponse.json({ error: 'File not found or access denied' }, { status: 404 });
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from('estimate-files')
    .createSignedUrl(fileRow.storage_path, 60);

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: 'Could not open private file' }, { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl, {
    status: 307,
    headers: {
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
