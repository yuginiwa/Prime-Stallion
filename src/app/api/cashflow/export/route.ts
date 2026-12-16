import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell, formatPhp, getEffectiveClearedDate } from '@/domain/cashflow';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getCashflowDataset } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const from = request.nextUrl.searchParams.get('from')?.trim() ?? '';
  const to = request.nextUrl.searchParams.get('to')?.trim() ?? '';
  const project = request.nextUrl.searchParams.get('project')?.trim() ?? '';
  const scope = request.nextUrl.searchParams.get('scope')?.trim() ?? 'all'; // 'cleared' matches Statement PDF (A13)

  const data = await getCashflowDataset('/cashflow/reports');
  const accountMap = new Map(data.accounts.map((a) => [a.id, a.name]));
  const projectMap = new Map(data.projects.map((p) => [p.id, `${p.code} - ${p.name}`]));
  const categoryMap = new Map(data.categories.map((c) => [c.id, c.name]));

  const rows = data.transactions.filter((t) => {
    if (scope === 'cleared' && t.status !== 'cleared') return false;
    const effectiveDate = t.status === 'cleared' ? getEffectiveClearedDate(t) : t.txn_date;
    if (from && effectiveDate < from) return false;
    if (to && effectiveDate > to) return false;
    if (project && project !== 'all' && t.project_id !== project) return false;
    return true;
  });

  const headers = [
    'Entry Date',
    'Cleared Date',
    'Due Date',
    'Expected Date',
    'Type',
    'Status',
    'Project',
    'Category',
    'Account',
    'Counterpart Account',
    'Payment Method',
    'Reference No',
    'Counterparty',
    'Description',
    'Inflow (PHP)',
    'Outflow (PHP)',
    'Internal Transfer (PHP)',
    'Amount (Centavos)',
    'Void Reason',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((t) => {
      const formattedAmount = formatPhp(t.amount_cents).replaceAll('₱', '');
      return [
        t.txn_date,
        t.status === 'cleared' ? getEffectiveClearedDate(t) : '',
        t.due_date ?? '',
        t.expected_date ?? '',
        t.txn_type,
        t.status,
        t.project_id ? projectMap.get(t.project_id) ?? '' : '',
        t.category_id ? categoryMap.get(t.category_id) ?? '' : '',
        accountMap.get(t.account_id) ?? '',
        t.counterpart_account_id ? accountMap.get(t.counterpart_account_id) ?? '' : '',
        t.payment_method,
        t.reference_no,
        t.counterparty,
        t.description,
        t.txn_type === 'inflow' ? formattedAmount : '',
        t.txn_type === 'outflow' ? formattedAmount : '',
        t.txn_type === 'transfer' ? formattedAmount : '',
        String(t.amount_cents),
        t.void_reason ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    }),
  ];

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.from('audit_logs').insert({
      actor_id: session.userId,
      action: 'export',
      entity_table: 'transactions',
      entity_id: `csv:${from || 'all'}:${to || 'all'}`,
      after_data: { row_count: rows.length, project: project || 'all', scope },
    });
  }

  return new NextResponse(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="prime-stallion-cashflow-${data.todayIso}.csv"`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
