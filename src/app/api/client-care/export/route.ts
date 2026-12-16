import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell } from '@/domain/cashflow';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile?.is_active || (profile.role !== 'admin' && profile.role !== 'encoder')) {
    return NextResponse.json({ error: 'Staff access required for CSV exports' }, { status: 403 });
  }

  const kind = request.nextUrl.searchParams.get('kind') ?? 'cases';
  let lines: string[] = [];
  let filename = 'prime-stallion-after-sales.csv';

  if (kind === 'register') {
    const { data } = await supabase
      .from('as_warranty_components')
      .select('*')
      .order('created_at', { ascending: false });
    filename = 'prime-stallion-warranty-register.csv';
    lines = [
      ['Project', 'Unit', 'Room', 'Component ID', 'Description', 'Supplier', 'Source Doc', 'Version', 'Start Date', 'End Date', 'Entitled Party'].map(escapeCsvCell).join(','),
      ...((data ?? []).map((r) =>
        [
          r.project_code,
          r.unit_label,
          r.room_area,
          r.component_code,
          r.description_model,
          r.installer_supplier,
          r.source_doc_ref,
          r.source_version,
          r.verified_start_date ?? 'Unknown',
          r.verified_end_date ?? 'Unknown',
          r.entitled_party,
        ]
          .map(escapeCsvCell)
          .join(','),
      )),
    ];
  } else if (kind === 'proofs') {
    if (profile.role !== 'admin') {
      return NextResponse.json({ error: 'Admin / Finance access required' }, { status: 403 });
    }
    const { data } = await supabase
      .from('cp_payment_proofs')
      .select('*')
      .order('created_at', { ascending: false });
    filename = 'prime-stallion-client-payment-proofs.csv';
    lines = [
      ['Proof Ref', 'Project', 'Unit', 'Billing Ref', 'Claimed PHP', 'Matched PHP', 'Status', 'Payment Date', 'Bank Ref'].map(escapeCsvCell).join(','),
      ...((data ?? []).map((r) =>
        [
          r.proof_ref,
          r.project_code,
          r.unit_label,
          r.billing_ref,
          (Number(r.claimed_amount_cents ?? 0) / 100).toFixed(2),
          (Number(r.matched_amount_cents ?? 0) / 100).toFixed(2),
          r.status,
          r.payment_date,
          r.bank_reference,
        ]
          .map(escapeCsvCell)
          .join(','),
      )),
    ];
  } else {
    const { data } = await supabase
      .from('as_cases')
      .select('*')
      .order('received_at', { ascending: false });
    filename = 'prime-stallion-after-sales-cases.csv';
    lines = [
      ['Case Ref', 'Project', 'Unit', 'Room', 'Title', 'Priority', 'Danger Flag', 'Status', 'Resolution', 'Coordinator', 'Next Update Due', 'Received At'].map(escapeCsvCell).join(','),
      ...((data ?? []).map((r) =>
        [
          r.case_ref,
          r.project_code,
          r.unit_label,
          r.room_area,
          r.title,
          r.priority,
          r.danger_flag,
          r.status,
          r.client_resolution_status,
          r.coordinator_name,
          r.next_client_update_due ?? '',
          r.received_at,
        ]
          .map(escapeCsvCell)
          .join(','),
      )),
    ];
  }

  return new NextResponse(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    },
  });
}
