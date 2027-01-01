import { NextResponse } from 'next/server';
import { buildIcsFeed, type CalendarEventRow } from '@/domain/calendar';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim();
  const month = url.searchParams.get('month')?.trim();

  if (id) {
    const { data, error } = await supabase
      .from('cal_events')
      .select('*')
      .eq('id', id)
      .maybeSingle<CalendarEventRow>();

    if (error || !data) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const ics = buildIcsFeed([data], `Prime Stallion — ${data.event_ref}`);
    const safeRef = data.event_ref.replace(/[^a-zA-Z0-9_-]/g, '');

    return new NextResponse(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="Prime-Stallion-${safeRef}.ics"`,
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex, nofollow',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  let query = supabase
    .from('cal_events')
    .select('*')
    .eq('is_archived', false)
    .order('start_date', { ascending: true })
    .limit(500);

  let filename = 'Prime-Stallion-Calendar.ics';
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number);
    const monthStart = `${month}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const monthEnd = `${month}-${String(lastDay).padStart(2, '0')}`;
    query = query.lte('start_date', monthEnd).gte('end_date', monthStart);
    filename = `Prime-Stallion-Calendar-${month}.ics`;
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const ics = buildIcsFeed((data ?? []) as CalendarEventRow[], 'Prime Stallion Calendar');
  return new NextResponse(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
