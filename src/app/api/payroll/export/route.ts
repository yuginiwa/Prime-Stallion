import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell } from '@/domain/cashflow';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getPayrollDataset } from '@/lib/payroll/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const kind = request.nextUrl.searchParams.get('kind') ?? 'attendance';
  const isPayrollStaff = session.profile.role === 'admin' || session.profile.role === 'encoder';

  if (kind !== 'attendance' && !isPayrollStaff) {
    return NextResponse.json(
      { error: 'Payroll register and payment exports are restricted to authorized Payroll/Finance staff.' },
      { status: 403 },
    );
  }

  const dataset = await getPayrollDataset({
    userId: session.userId,
    includeRestrictedFinancials: isPayrollStaff,
  });

  const workerMap = new Map(dataset.workers.map((w) => [w.id, w]));
  const runMap = new Map(dataset.runs.map((r) => [r.id, r]));
  const rows: string[][] = [];

  if (kind === 'attendance') {
    // Strictly omits pay rates and bank details!
    rows.push([
      'Segment Ref',
      'Date',
      'Employee ID',
      'Worker Name',
      'Project',
      'Work Package',
      'In',
      'Break Out',
      'Break Back',
      'Out',
      'Worked Minutes',
      'Regular Minutes',
      'OT Minutes',
      'Review Status',
    ]);
    for (const s of dataset.segments) {
      const w = workerMap.get(s.worker_id);
      rows.push([
        s.segment_ref,
        s.work_date,
        w?.employee_code ?? '',
        w?.full_name ?? '',
        s.project_code,
        s.work_code,
        s.time_in_text,
        s.break_out_text,
        s.break_back_text,
        s.is_missing_checkout ? 'MISSING' : s.time_out_text,
        String(s.worked_minutes),
        String(s.regular_minutes),
        String(s.overtime_minutes),
        s.review_status,
      ]);
    }
  } else if (kind === 'register') {
    rows.push([
      'Run Ref',
      'Statement Ref',
      'Employee ID',
      'Employee Name',
      'Regular Hours',
      'OT Hours',
      'Gross (PHP)',
      'Deductions (PHP)',
      'Advance Recovery (PHP)',
      'Net Pay (PHP)',
      'Employer Cost (PHP)',
      'Project Labor Cost (PHP)',
      'Payment Status',
    ]);
    for (const st of dataset.statements) {
      const w = workerMap.get(st.worker_id);
      const r = runMap.get(st.run_id);
      rows.push([
        r?.run_ref ?? '',
        st.statement_ref,
        w?.employee_code ?? '',
        w?.full_name ?? '',
        (st.regular_minutes / 60).toFixed(2),
        (st.overtime_minutes / 60).toFixed(2),
        (st.gross_cents / 100).toFixed(2),
        (st.employee_deductions_cents / 100).toFixed(2),
        (st.advance_recovery_cents / 100).toFixed(2),
        (st.net_pay_cents / 100).toFixed(2),
        (st.employer_cost_cents / 100).toFixed(2),
        (st.project_labor_cost_cents / 100).toFixed(2),
        st.payment_status,
      ]);
    }
  } else if (kind === 'payments') {
    rows.push([
      'Payment Ref',
      'Run Ref',
      'Employee ID',
      'Channel',
      'Attempt',
      'Expected (PHP)',
      'Settled (PHP)',
      'Status',
      'Bank / Voucher Ref',
      'Batch Debit Ref',
      'Proof Count',
    ]);
    for (const p of dataset.payments) {
      const w = workerMap.get(p.worker_id);
      const r = runMap.get(p.run_id);
      rows.push([
        p.payment_ref,
        r?.run_ref ?? '',
        w?.employee_code ?? '',
        p.channel,
        String(p.attempt_no),
        (p.expected_amount_cents / 100).toFixed(2),
        (p.settled_amount_cents / 100).toFixed(2),
        p.status,
        p.bank_reference || p.voucher_no,
        p.batch_debit_ref,
        String(p.proof_refs.length),
      ]);
    }
  } else {
    return NextResponse.json({ error: 'Unknown export kind' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.from('pay_audit_events').insert({
      entity_type: 'export',
      event_type: `csv_export_${kind}`,
      actor_id: session.userId,
      details: { kind, row_count: rows.length - 1 },
    });
  }

  const csv = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\r\n');
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="prime-stallion-payroll-${kind}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
