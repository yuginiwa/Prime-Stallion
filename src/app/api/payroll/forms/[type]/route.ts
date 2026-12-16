import { NextResponse, type NextRequest } from 'next/server';
import { formatPhp } from '@/domain/cashflow';
import {
  formatMinutesAsHours,
  validatePayrollAccessAndApproval,
  type PayStatementLine,
} from '@/domain/payroll';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function esc(str: string | number | null | undefined): string {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function baseA4(params: {
  title: string;
  sectionKicker: string;
  subtitle: string;
  bodyHtml: string;
  footerNote: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(params.title)} — Prime Stallion Payroll</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #141513; background: #fff; font-size: 12px; line-height: 1.45; }
  .noprint { padding: 10px 20px; background: #f5f4ef; border-bottom: 1px solid #d6d4cb; display: flex; justify-content: space-between; align-items: center; }
  .noprint button { background: #141513; color: #f7f5ef; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 794px; margin: 0 auto; padding: 24px 32px; }
  .topRow { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 10px; border-bottom: 2.5px solid #d8b56c; margin-bottom: 18px; }
  .brand { font-size: 15px; font-weight: 800; letter-spacing: 0.05em; }
  .kicker { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #8a5612; text-transform: uppercase; }
  h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 0 0 18px; font-size: 12.5px; color: #5b5a52; }
  .checks { display: flex; flex-wrap: wrap; gap: 22px; margin-bottom: 16px; font-size: 12.5px; }
  .chk { display: inline-flex; align-items: center; gap: 8px; }
  .box { width: 13px; height: 13px; border: 1.5px solid #141513; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
  .fieldGrid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px 20px; margin-bottom: 16px; }
  .fieldGrid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px 24px; margin-bottom: 16px; }
  .field label { display: block; font-size: 11px; font-weight: 700; color: #44433d; margin-bottom: 8px; }
  .line { min-height: 22px; border-bottom: 1px solid #96948a; padding: 2px 2px 4px; font-size: 12.5px; font-weight: 600; color: #111210; }
  .secBar { background: #f6f1e3; color: #8a5612; font-weight: 800; font-size: 12px; padding: 8px 14px; margin: 18px 0 14px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0 16px; }
  th { background: #141513; color: #f7f5ef; text-align: left; padding: 9px 10px; font-size: 11px; font-weight: 700; }
  td { border: 1px solid #d2d0c7; height: 32px; padding: 6px 9px; font-size: 12px; vertical-align: middle; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .callout { background: #f6f1e3; color: #8a5612; font-weight: 700; font-size: 11.5px; padding: 10px 14px; margin: 14px 0 18px; }
  .footRule { border-top: 1px solid #d6d4cb; margin-top: 24px; padding-top: 10px; font-size: 10.5px; color: #5b5a52; }
  .footMeta { display: flex; justify-content: space-between; margin-top: 6px; font-size: 10.5px; }
  .footMeta strong { color: #141513; }
  @media print { .noprint { display: none; } .sheet { padding: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="noprint">
    <span><strong>${esc(params.sectionKicker)}</strong> — Official A4 Printable Form</span>
    <button type="button" onclick="window.print()">Print / Save PDF</button>
  </div>
  <main class="sheet">
    <div class="topRow">
      <span class="brand">PRIME STALLION</span>
      <span class="kicker">${esc(params.sectionKicker)}</span>
    </div>
    <h1>${esc(params.title)}</h1>
    <p class="sub">${esc(params.subtitle)}</p>
    ${params.bodyHtml}
    <div class="footRule">
      <div>${esc(params.footerNote)}</div>
      <div class="footMeta">
        <strong>Prime Stallion Construction and Development Inc.</strong>
        <span>Sheet ______ of ______</span>
      </div>
    </div>
  </main>
</body>
</html>`;
}

/**
 * 4 Official Printable A4 Forms matching the attached Payroll PDF templates:
 * - daily-attendance (PAYROLL / 01 SITE COPY — strictly NO pay rates or bank details!)
 * - time-review (PAYROLL / 02 REVIEW)
 * - payslip (PAYROLL / 03 PRIVATE — strictly enforces P16 owner/Admin/Payroll scope!)
 * - cash-ack (PAYROLL / 04 PRIVATE — strictly enforces P16 private scope!)
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { type } = await context.params;
  const recordId = request.nextUrl.searchParams.get('id');
  const validUuid = recordId && /^[0-9a-f-]{36}$/i.test(recordId) ? recordId : null;
  const supabase = await createSupabaseServerClient();

  if (type === 'daily-attendance') {
    const workDate = request.nextUrl.searchParams.get('date') ?? '';
    const projectCode = request.nextUrl.searchParams.get('project') ?? '';
    let rowsHtml = '';

    if (supabase && workDate) {
      let query = supabase
        .from('pay_time_segments')
        .select('*, pay_workers(employee_code, full_name)')
        .eq('work_date', workDate);
      if (projectCode) query = query.eq('project_code', projectCode);
      const { data } = await query.order('created_at', { ascending: true });
      for (const s of data ?? []) {
        const w = s.pay_workers as { employee_code?: string; full_name?: string } | null;
        rowsHtml += `<tr>
          <td><strong>${esc(w?.employee_code)}</strong> ${esc(w?.full_name)}</td>
          <td>${esc(s.time_in_text)}</td>
          <td>${esc(s.break_out_text)}</td>
          <td>${esc(s.break_back_text)}</td>
          <td>${esc(s.is_missing_checkout ? 'MISSING' : s.time_out_text)}</td>
          <td class="num">${s.is_missing_checkout ? 'Confirm' : esc(formatMinutesAsHours(Number(s.worked_minutes)))}</td>
          <td>${esc(s.segment_ref)}</td>
        </tr>`;
      }
    }
    const existingCount = rowsHtml ? rowsHtml.split('<tr>').length - 1 : 0;
    const blanks = Array.from({ length: Math.max(0, 10 - existingCount) })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');

    const html = baseA4({
      title: 'Daily crew attendance',
      sectionKicker: 'PAYROLL / 01 SITE COPY',
      subtitle: 'Use one sheet per site, date and work package. Use a new row when a worker changes assignment.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Project and site code</label><div class="line">${esc(projectCode)}</div></div>
          <div class="field"><label>Date and shift</label><div class="line">${esc(workDate)}</div></div>
          <div class="field"><label>Sheet ID</label><div class="line"></div></div>
          <div class="field"><label>Crew and foreman</label><div class="line"></div></div>
          <div class="field"><label>Work package</label><div class="line"></div></div>
          <div class="field"><label>Shift planned from / to</label><div class="line">08:00 / 17:00</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:28%">Worker ID and name</th>
              <th style="width:9%">In</th>
              <th style="width:11%">Break out</th>
              <th style="width:9%">Back</th>
              <th style="width:9%">Out</th>
              <th style="width:11%">Worked h</th>
              <th style="width:23%">Notes or case ID</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}${blanks}</tbody>
        </table>
        <div class="callout">Use 24-hour times. Note the date for overnight events. Flag missing punches for follow-up.</div>
        <div class="fieldGrid2">
          <div class="field"><label>Standby, extra breaks, transfers or exceptions</label><div class="line"></div></div>
          <div class="field"><label>Entry or upload reference</label><div class="line"></div></div>
          <div class="field"><label>Recorded by · signature and time</label><div class="line"></div></div>
          <div class="field"><label>Verified by · signature and time</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Keep this sheet with the site reviewer. Record no pay rates, account details or private leave reasons here.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'time-review') {
    let seg: Record<string, unknown> | null = null;
    let workerLabel = '';
    if (validUuid && supabase) {
      const { data } = await supabase
        .from('pay_time_segments')
        .select('*, pay_workers(employee_code, full_name)')
        .eq('id', validUuid)
        .maybeSingle();
      if (data) {
        seg = data;
        const w = data.pay_workers as { employee_code?: string; full_name?: string } | null;
        workerLabel = w ? `${w.full_name ?? ''} (${w.employee_code ?? ''})` : '';
      }
    }

    const isMissing = Boolean(seg?.is_missing_checkout);
    const isOt = Number(seg?.overtime_minutes ?? 0) > 0;
    const isStandby = Number(seg?.standby_minutes ?? 0) > 0;

    const html = baseA4({
      title: 'Time correction and overtime review',
      sectionKicker: 'PAYROLL / 02 REVIEW',
      subtitle: 'Keep the original entry. Record the requested change and the reviewer’s decision separately.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Case ID and work date</label><div class="line">${seg ? esc(`${seg.segment_ref} · ${seg.work_date}`) : ''}</div></div>
          <div class="field"><label>Employee name and ID</label><div class="line">${esc(workerLabel)}</div></div>
          <div class="field"><label>Site and work package</label><div class="line">${seg ? esc(`${seg.project_code} · ${seg.work_code}`) : ''}</div></div>
        </div>
        <div class="checks">
          <span class="chk"><span class="box">${isMissing ? '✓' : ''}</span> Missing punch</span>
          <span class="chk"><span class="box">${isOt ? '✓' : ''}</span> Overtime</span>
          <span class="chk"><span class="box"></span> Transfer</span>
          <span class="chk"><span class="box">${isStandby ? '✓' : ''}</span> Standby</span>
          <span class="chk"><span class="box"></span> Other</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:24%">Record or request</th>
              <th style="width:12%">In</th>
              <th style="width:20%">Break interval</th>
              <th style="width:12%">Out</th>
              <th style="width:12%">Hours</th>
              <th style="width:20%">Evidence ID</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Original record</strong></td>
              <td>${esc(seg?.time_in_text as string)}</td>
              <td>${seg?.break_out_text ? esc(`${seg.break_out_text}–${seg.break_back_text ?? ''}`) : ''}</td>
              <td>${esc(seg?.time_out_text as string)}</td>
              <td class="num">${seg && !isMissing ? esc(formatMinutesAsHours(Number(seg.worked_minutes))) : ''}</td>
              <td>${esc(seg?.evidence_ref as string)}</td>
            </tr>
            <tr><td><strong>Worker report</strong></td><td></td><td></td><td></td><td></td><td></td></tr>
            <tr><td><strong>Verified time</strong></td><td></td><td></td><td></td><td></td><td></td></tr>
          </tbody>
        </table>
        <div class="field" style="margin-bottom:14px"><label>Reason, work performed and any travel or standby time</label><div class="line">${esc(seg?.reason as string)}</div></div>
        <div class="fieldGrid2">
          <div class="field"><label>Requested extra time and authorization reference</label><div class="line">${esc(seg?.ot_auth_ref as string)}</div></div>
          <div class="field"><label>Actual extra time worked</label><div class="line">${isOt ? esc(formatMinutesAsHours(Number(seg?.overtime_minutes))) : ''}</div></div>
          <div class="field"><label>Requested by · signature and date</label><div class="line"></div></div>
          <div class="field"><label>Site reviewer · signature and date</label><div class="line"></div></div>
        </div>
        <div class="secBar">Payroll review &nbsp;/&nbsp; Keep actual hours even when prior approval is missing.</div>
        <div class="fieldGrid2">
          <div class="field"><label>Pay classification and rationale</label><div class="line">${esc(seg?.day_type as string)}</div></div>
          <div class="field"><label>Rule version or reference</label><div class="line"></div></div>
          <div class="field"><label>Affected pay period and adjustment ID</label><div class="line"></div></div>
          <div class="field"><label>Resolution owner and due date</label><div class="line"></div></div>
          <div class="field"><label>Payroll reviewer · signature and date</label><div class="line"></div></div>
          <div class="field"><label>Employee notified on and by</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Use a second reviewer. A correction to a locked period requires a linked adjustment and updated statement.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'payslip') {
    let stmt: Record<string, unknown> | null = null;
    let workerName = '';
    let payPeriod = '';
    let paydayRef = '';
    let earningsRows = '';
    let dedRows = '';

    if (validUuid && supabase) {
      const { data } = await supabase
        .from('pay_statements')
        .select('*, pay_workers(employee_code, full_name, user_profile_id), pay_runs(run_ref, period_start, period_end, payday)')
        .eq('id', validUuid)
        .maybeSingle();

      if (data) {
        const w = data.pay_workers as { employee_code?: string; full_name?: string; user_profile_id?: string | null } | null;
        // P16: Strictly enforce private payslip ownership!
        const access = validatePayrollAccessAndApproval({
          action: 'view_payslip',
          actorUserId: session.userId,
          actorRole: session.profile.role,
          statementOwnerUserId: w?.user_profile_id ?? null,
        });
        if (!access.allowed) {
          await supabase.from('pay_audit_events').insert({
            entity_type: 'pay_statement',
            entity_id: validUuid,
            event_type: access.auditEventType ?? 'unauthorized_payslip_access_denied',
            actor_id: session.userId,
            details: { reason: access.reason },
          });
          return NextResponse.json({ error: access.reason }, { status: 403 });
        }

        stmt = data;
        const r = data.pay_runs as { run_ref?: string; period_start?: string; period_end?: string; payday?: string } | null;
        workerName = w ? `${w.full_name ?? ''} (${w.employee_code ?? ''})` : '';
        payPeriod = r ? `${r.period_start ?? ''} to ${r.period_end ?? ''}` : '';
        paydayRef = `${r?.payday ?? ''} · ${data.statement_ref}`;

        const lines = Array.isArray(data.lines_json) ? (data.lines_json as PayStatementLine[]) : [];
        for (const l of lines.filter((x) => x.kind === 'earning')) {
          earningsRows += `<tr>
            <td>${esc(l.label)} ${l.workCode ? `(${esc(l.workCode)})` : ''}</td>
            <td>${esc(l.unitsLabel)}</td>
            <td class="num">${esc(formatPhp(l.rateCents))}</td>
            <td class="num"><strong>${esc(formatPhp(l.amountCents))}</strong></td>
          </tr>`;
        }
        for (const l of lines.filter((x) => x.kind === 'deduction' || x.kind === 'advance_recovery')) {
          dedRows += `<tr>
            <td>${esc(l.label)}</td>
            <td>${esc(l.unitsLabel)}</td>
            <td class="num"><strong>${esc(formatPhp(Math.abs(l.amountCents)))}</strong></td>
          </tr>`;
        }
      }
    }

    const earnCount = earningsRows ? earningsRows.split('<tr>').length - 1 : 0;
    const dedCount = dedRows ? dedRows.split('<tr>').length - 1 : 0;
    const earnBlanks = Array.from({ length: Math.max(0, 5 - earnCount) })
      .map(() => '<tr><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const dedBlanks = Array.from({ length: Math.max(0, 4 - dedCount) })
      .map(() => '<tr><td></td><td></td><td></td></tr>')
      .join('');

    const totalDedCents = stmt
      ? Number(stmt.employee_deductions_cents ?? 0) + Number(stmt.advance_recovery_cents ?? 0)
      : 0;

    const html = baseA4({
      title: 'Individual payslip',
      sectionKicker: 'PAYROLL / 03 PRIVATE',
      subtitle: 'Employee copy. Use a separate line for every earning and deduction. Add a continuation sheet if needed.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Employee name and ID</label><div class="line">${esc(workerName)}</div></div>
          <div class="field"><label>Pay period</label><div class="line">${esc(payPeriod)}</div></div>
          <div class="field"><label>Payday and statement ID</label><div class="line">${esc(paydayRef)}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:44%">Earnings and work code</th>
              <th style="width:16%">Units</th>
              <th style="width:20%" class="num">Rate in PHP</th>
              <th style="width:20%" class="num">Amount in PHP</th>
            </tr>
          </thead>
          <tbody>${earningsRows}${earnBlanks}</tbody>
        </table>
        <div class="fieldGrid2">
          <div class="field"><label>Total paid hours</label><div class="line">${stmt ? esc(formatMinutesAsHours(Number(stmt.regular_minutes) + Number(stmt.overtime_minutes))) : ''}</div></div>
          <div class="field"><label>Gross earnings in PHP</label><div class="line">${stmt ? esc(formatPhp(Number(stmt.gross_cents))) : ''}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:44%">Deduction type</th>
              <th style="width:36%">Basis or reference</th>
              <th style="width:20%" class="num">Amount in PHP</th>
            </tr>
          </thead>
          <tbody>${dedRows}${dedBlanks}</tbody>
        </table>
        <div class="fieldGrid3">
          <div class="field"><label>Total deductions in PHP</label><div class="line">${stmt ? esc(formatPhp(totalDedCents)) : ''}</div></div>
          <div class="field"><label>Net pay in PHP</label><div class="line">${stmt ? esc(formatPhp(Number(stmt.net_pay_cents))) : ''}</div></div>
          <div class="field"><label>Advance balance in PHP</label><div class="line">${stmt ? esc(formatPhp(Number(stmt.advance_balance_after_cents))) : ''}</div></div>
        </div>
        <div class="fieldGrid2">
          <div class="field"><label>Payment method and status</label><div class="line">${esc(stmt?.payment_status as string)}</div></div>
          <div class="field"><label>Payment date and reference</label><div class="line"></div></div>
          <div class="field"><label>Payroll contact for corrections</label><div class="line">Prime Stallion Payroll Desk</div></div>
          <div class="field"><label>Prepared and verified by</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Deliver privately. A payslip documents the calculation. Confirm settlement separately against payment proof.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'cash-ack') {
    let pmt: Record<string, unknown> | null = null;
    let workerName = '';
    let period = '';
    let stmtRef = '';

    if (validUuid && supabase) {
      const { data } = await supabase
        .from('pay_payments')
        .select('*, pay_workers(employee_code, full_name, user_profile_id), pay_runs(period_start, period_end), pay_statements(statement_ref)')
        .eq('id', validUuid)
        .maybeSingle();

      if (data) {
        const w = data.pay_workers as { employee_code?: string; full_name?: string; user_profile_id?: string | null } | null;
        const access = validatePayrollAccessAndApproval({
          action: 'view_payslip',
          actorUserId: session.userId,
          actorRole: session.profile.role,
          statementOwnerUserId: w?.user_profile_id ?? null,
        });
        if (!access.allowed) {
          return NextResponse.json({ error: access.reason }, { status: 403 });
        }
        pmt = data;
        const r = data.pay_runs as { period_start?: string; period_end?: string } | null;
        const st = data.pay_statements as { statement_ref?: string } | null;
        workerName = w ? `${w.full_name ?? ''} (${w.employee_code ?? ''})` : '';
        period = r ? `${r.period_start ?? ''} to ${r.period_end ?? ''}` : '';
        stmtRef = st?.statement_ref ?? '';
      }
    }

    const expected = pmt ? Number(pmt.expected_amount_cents ?? 0) : 0;
    const settled = pmt ? Number(pmt.settled_amount_cents ?? 0) : 0;

    const html = baseA4({
      title: 'Cash payroll acknowledgment',
      sectionKicker: 'PAYROLL / 04 PRIVATE',
      subtitle: 'Use one form per recipient and payment. Complete the receipt section only after the cash changes hands.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Employee name and ID</label><div class="line">${esc(workerName)}</div></div>
          <div class="field"><label>Pay period</label><div class="line">${esc(period)}</div></div>
          <div class="field"><label>Payment ID</label><div class="line">${esc(pmt?.payment_ref as string)}</div></div>
          <div class="field"><label>Cash account or custodian</label><div class="line">${esc(pmt?.custodian_name as string)}</div></div>
          <div class="field"><label>Payslip reference</label><div class="line">${esc(stmtRef)}</div></div>
          <div class="field"><label>Release location</label><div class="line"></div></div>
        </div>
        <div class="secBar">01 &nbsp; Confirm the release</div>
        <div class="fieldGrid3">
          <div class="field"><label>Net due in PHP</label><div class="line">${pmt ? esc(formatPhp(expected)) : ''}</div></div>
          <div class="field"><label>Cash handed over in PHP</label><div class="line">${pmt && settled > 0 ? esc(formatPhp(settled)) : ''}</div></div>
          <div class="field"><label>Still due in PHP</label><div class="line">${pmt ? esc(formatPhp(Math.max(0, expected - settled))) : ''}</div></div>
        </div>
        <div class="field" style="margin-bottom:14px"><label>Amount received in words</label><div class="line"></div></div>
        <div class="fieldGrid3">
          <div class="field"><label>Date and time received</label><div class="line"></div></div>
          <div class="field"><label>Voucher number</label><div class="line">${esc(pmt?.voucher_no as string)}</div></div>
          <div class="field"><label>Cash Flow reference</label><div class="line">${esc(pmt?.bank_reference as string)}</div></div>
        </div>
        <div class="secBar">02 &nbsp; Recipient and custodian</div>
        <p style="margin:0 0 18px;font-size:12.5px">I received the cash amount recorded above. I can still report a discrepancy to Payroll.</p>
        <div class="fieldGrid2">
          <div class="field"><label>Recipient · printed name and signature</label><div class="line"></div></div>
          <div class="field"><label>Custodian · printed name and signature</label><div class="line"></div></div>
          <div class="field"><label>Unpaid balance or discrepancy reference</label><div class="line"></div></div>
          <div class="field"><label>Follow-up owner and due date</label><div class="line"></div></div>
          <div class="field"><label>Independent reviewer and date</label><div class="line"></div></div>
          <div class="field"><label>Private supporting document reference</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Keep unclaimed cash in custody and record any redeposit. Never ask a worker to sign a blank receipt.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  return NextResponse.json({ error: 'Unknown payroll form type' }, { status: 404 });
}
