import { NextResponse, type NextRequest } from 'next/server';
import { canAccessQuantitySet, type QtyFileRow, type QtySetRow } from '@/domain/quantities';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** B17: Authenticated + restricted-project-checked signed download for private supplier quotes & takeoff files. */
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
    return NextResponse.json({ error: 'Invalid file id' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { data: fileRow } = await supabase
    .from('qty_files')
    .select('*')
    .eq('id', id)
    .maybeSingle<QtyFileRow>();

  if (!fileRow || !fileRow.storage_path) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  const { data: setRow } = await supabase
    .from('qty_sets')
    .select('id, owner_id, created_by, is_restricted')
    .eq('id', fileRow.qty_set_id)
    .maybeSingle<Pick<QtySetRow, 'id' | 'owner_id' | 'created_by' | 'is_restricted'>>();

  if (!setRow || !canAccessQuantitySet(session.profile.role, session.userId, setRow)) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const { data: signed, error } = await supabase.storage
    .from('qty-files')
    .createSignedUrl(fileRow.storage_path, 60);

  if (error || !signed?.signedUrl) {
    return NextResponse.json({ error: 'Could not generate download link' }, { status: 500 });
  }

  const res = NextResponse.redirect(signed.signedUrl, { status: 302 });
  res.headers.set('Cache-Control', 'private, no-store, max-age=0');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}
