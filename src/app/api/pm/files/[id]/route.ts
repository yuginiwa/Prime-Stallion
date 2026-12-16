import { NextResponse, type NextRequest } from 'next/server';
import {
  canAccessPmProject,
  type PmMembershipRow,
  type PmProjectRow,
} from '@/domain/pm';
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
    return NextResponse.json({ error: 'Invalid drawing/file ID' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { data: drawing } = await supabase
    .from('pm_drawings')
    .select('id, pm_project_id, storage_path')
    .eq('id', id)
    .maybeSingle();

  if (!drawing?.storage_path) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  const [pmRes, memRes] = await Promise.all([
    supabase.from('pm_projects').select('*').eq('id', drawing.pm_project_id).maybeSingle<PmProjectRow>(),
    supabase.from('pm_memberships').select('*').eq('pm_project_id', drawing.pm_project_id),
  ]);

  // P16: Enforce site membership isolation on direct file access!
  if (
    !pmRes.data ||
    !canAccessPmProject(
      session.profile.role,
      session.userId,
      pmRes.data,
      (memRes.data ?? []) as PmMembershipRow[],
    )
  ) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from('pm-files')
    .createSignedUrl(drawing.storage_path, 60);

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
