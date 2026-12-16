import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell } from '@/domain/cashflow';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getDcrDataset } from '@/lib/daily-reports/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const kind = request.nextUrl.searchParams.get('kind') ?? 'register';
  const dataset = await getDcrDataset();
  const repMap = new Map(dataset.reports.map((r) => [r.id, r]));
  const rows: string[][] = [];

  if (kind === 'register') {
    rows.push([
      'Report Ref',
      'Project',
      'Area',
      'Service Date',
      'Shift',
      'Work Status',
      'Safety Declaration',
      'Attendance Ref',
      'Status',
      'Late',
      'Revision',
    ]);
    for (const r of dataset.reports) {
      rows.push([
        r.report_ref,
        `${r.project_code} ${r.project_name}`,
        r.reporting_area,
        r.service_date,
        r.shift_code,
        r.work_status,
        r.safety_status,
        r.attendance_sheet_ref,
        r.status,
        r.is_late ? 'Yes' : 'No',
        String(r.revision_no),
      ]);
    }
  } else if (kind === 'claims') {
    rows.push([
      'Claim Ref',
      'Report Ref',
      'Project',
      'Task',
      'Zone / Section',
      'Unit',
      'Daily Target',
      'Prior Verified',
      'Reported',
      'Accepted',
      'Held',
      'Rejected',
      'Approved Scope',
      'Status',
    ]);
    for (const c of dataset.claims) {
      const r = repMap.get(c.report_id);
      rows.push([
        c.claim_ref,
        r?.report_ref ?? '',
        r?.project_code ?? '',
        `${c.task_code} ${c.task_title}`,
        `${c.floor_zone} ${c.exact_section}`.trim(),
        c.unit,
        String(c.daily_target_qty),
        String(c.prior_verified_qty),
        String(c.reported_qty),
        String(c.accepted_qty),
        String(c.held_qty),
        String(c.rejected_qty),
        String(c.approved_scope_qty),
        c.claim_status,
      ]);
    }
  } else if (kind === 'actions') {
    rows.push([
      'Action Ref',
      'Project',
      'Event Type',
      'Activity',
      'Interval',
      'Description',
      'Owner',
      'Due Date',
      'Status',
    ]);
    for (const e of dataset.events) {
      rows.push([
        e.action_ref,
        e.project_code,
        e.event_type,
        e.activity_affected,
        e.start_time_text ? `${e.start_time_text}-${e.end_time_text}` : '',
        e.description,
        e.owner_name,
        e.due_date ?? '',
        e.status,
      ]);
    }
  } else {
    return NextResponse.json({ error: 'Unknown export kind' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.from('dcr_audit_events').insert({
      entity_type: 'export',
      event_type: `csv_export_${kind}`,
      actor_id: session.userId,
      details: { kind, rows: rows.length - 1 },
    });
  }

  const csv = rows.map((row) => row.map((c) => escapeCsvCell(c)).join(',')).join('\r\n');
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="prime-stallion-dcr-${kind}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
