import { NextResponse, type NextRequest } from 'next/server';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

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
  if (!supabase) {
    return NextResponse.json({ error: 'Storage unavailable' }, { status: 503 });
  }

  const { data: txn, error } = await supabase
    .from('transactions')
    .select('receipt_path')
    .eq('id', id)
    .maybeSingle();

  if (error || !txn?.receipt_path) {
    return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  }

  // Generate a short-lived 60-second signed URL for private bucket access
  const { data: signed, error: signError } = await supabase.storage
    .from('cashflow-receipts')
    .createSignedUrl(txn.receipt_path, 60);

  if (signError || !signed?.signedUrl) {
    return NextResponse.json({ error: 'Could not issue receipt link' }, { status: 500 });
  }

  const response = NextResponse.redirect(signed.signedUrl, { status: 307 });
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return response;
}
