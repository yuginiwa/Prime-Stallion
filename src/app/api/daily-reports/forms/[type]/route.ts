import { NextResponse, type NextRequest } from 'next/server';
import { formatManilaDateReadable, formatShortDate } from '@/domain/cashflow';
import {
  REPORT_STATUS_LABELS,
  SAFETY_STATUS_LABELS,
  mergeOverlappingDisruptions,
  type DcrReportStatus,
  type DcrSafetyStatus,
} from '@/domain/daily-reports';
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

function shellHtml(params: {
  title: string;
  kicker: string;
  bodyHtml: string;
  footRight: string;
  footNote?: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(params.title)} — Prime Stallion Site Diary</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #141513; background: #fff; font-size: 12px; line-height: 1.5; }
  .noprint { padding: 10px 20px; background: #f5f4ef; border-bottom: 1px solid #d6d4cb; display: flex; justify-content: space-between; align-items: center; }
  .noprint button { background: #141513; color: #f7f5ef; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 794px; margin: 0 auto; padding: 24px 32px; }
  .topRow { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 10px; border-bottom: 2.5px solid #d8b56c; margin-bottom: 18px; }
  .brand { font-size: 15px; font-weight: 800; letter-spacing: 0.05em; }
  .kicker { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #8a5612; text-transform: uppercase; }
  h1 { margin: 0 0 6px; font-size: 28px; font-weight: 800; letter-spacing: -0.02em; }
  h2 { margin: 22px 0 8px; font-size: 17px; font-weight: 800; color: #141513; }
  .sub { margin: 0 0 18px; font-size: 12.5px; color: #5b5a52; }
  .darkKpi { background: #171815; color: #f7f5ef; padding: 20px 24px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 20px; }
  .darkKpi .lbl { display: block; font-size: 10px; letter-spacing: 0.08em; color: #d8b56c; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; }
  .darkKpi .val { font-size: 22px; font-weight: 800; }
  .progBox { background: #171815; color: #f7f5ef; padding: 24px 28px; margin-bottom: 24px; }
  .progHead { display: flex; justify-content: space-between; align-items: baseline; margin: 8px 0 14px; }
  .progBig { font-size: 28px; font-weight: 800; }
  .progPlan { font-size: 15px; color: #d7d5cc; }
  .barTrack { position: relative; height: 14px; background: #494a44; border-radius: 3px; overflow: visible; }
  .barFill { height: 100%; background: #dfbd77; border-radius: 3px; }
  .barTick { position: absolute; top: -6px; width: 3px; height: 26px; background: #ffffff; }
  .secBar { background: #f6f1e3; color: #8a5612; font-weight: 800; font-size: 12px; padding: 8px 14px; margin: 16px 0 10px; }
  .secBody { margin: 0 0 12px; font-size: 12.5px; color: #2b2a26; line-height: 1.65; }
  .hr { border: none; border-top: 1px solid #d6d4cb; margin: 20px 0; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px 20px; margin-bottom: 16px; }
  .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px 24px; margin-bottom: 16px; }
  .metaLbl { display: block; font-size: 10.5px; font-weight: 700; color: #6b685d; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; }
  .metaVal { font-size: 14px; font-weight: 800; color: #141513; }
  .goldNote { background: #f6f1e3; padding: 14px 18px; margin-top: 18px; }
  .goldNote strong { color: #8a5612; display: block; margin-bottom: 4px; }
  .field label { display: block; font-size: 11px; font-weight: 700; color: #44433d; margin-bottom: 8px; }
  .line { min-height: 22px; border-bottom: 1px solid #96948a; padding: 2px 2px 4px; font-size: 12.5px; font-weight: 600; }
  .checks { display: flex; flex-wrap: wrap; gap: 22px; margin: 14px 0 16px; font-size: 12.5px; }
  .chk { display: inline-flex; align-items: center; gap: 8px; }
  .box { width: 13px; height: 13px; border: 1.5px solid #141513; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 16px; }
  th { background: #141513; color: #f7f5ef; text-align: left; padding: 8px 10px; font-size: 11px; font-weight: 700; }
  td { border: 1px solid #d2d0c7; height: 32px; padding: 6px 9px; font-size: 12px; vertical-align: middle; }
  .footRule { border-top: 1px solid #d6d4cb; margin-top: 26px; padding-top: 10px; font-size: 10.5px; color: #5b5a52; }
  .footMeta { display: flex; justify-content: space-between; margin-top: 6px; font-size: 10.5px; }
  .footMeta strong { color: #141513; }
  @media print { .noprint { display: none; } .sheet { padding: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="noprint">
    <span><strong>${esc(params.kicker)}</strong> — Official A4 Printable Document</span>
    <button type="button" onclick="window.print()">Print / Save PDF</button>
  </div>
  <main class="sheet">
    <div class="topRow">
      <span class="brand">PRIME STALLION</span>
      <span class="kicker">${esc(params.kicker)}</span>
    </div>
    ${params.bodyHtml}
    <div class="footRule">
      ${params.footNote ? `<div>${esc(params.footNote)}</div>` : ''}
      <div class="footMeta">
        <strong>PRIME STALLION &nbsp;/&nbsp; CONSTRUCTION AND DEVELOPMENT INC.</strong>
        <span style="color:#8a5612;font-weight:700">${esc(params.footRight)}</span>
      </div>
    </div>
  </main>
</body>
</html>`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { type } = await context.params;
  const id = request.nextUrl.searchParams.get('id');
  const validUuid = id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  const supabase = await createSupabaseServerClient();

  if (type === 'internal-report') {
    if (!validUuid || !supabase) {
      return NextResponse.json({ error: 'Valid report ID required' }, { status: 400 });
    }
    const [{ data: rep }, { data: claims }, { data: events }] = await Promise.all([
      supabase.from('dcr_reports').select('*').eq('id', validUuid).maybeSingle(),
      supabase.from('dcr_work_claims').select('*').eq('report_id', validUuid),
      supabase.from('dcr_events_actions').select('*').eq('report_id', validUuid),
    ]);
    if (!rep) return NextResponse.json({ error: 'Daily report not found' }, { status: 404 });

    const claimList = claims ?? [];
    const primary = claimList[0];
    const targetLabel = primary ? `${Number(primary.daily_target_qty)} ${primary.unit}` : '—';
    const acceptedTotal = primary ? Number(primary.accepted_qty) : 0;
    const verifiedToDate = primary ? Number(primary.prior_verified_qty) + acceptedTotal : 0;
    const scopeLabel = primary
      ? `${verifiedToDate} / ${Number(primary.approved_scope_qty)} ${primary.unit}`
      : '—';

    const disruptions = (events ?? []).filter((e) =>
      ['weather_disruption', 'delivery_delay', 'equipment_downtime'].includes(e.event_type),
    );
    const merged = mergeOverlappingDisruptions(
      disruptions.map((d) => ({
        id: d.id,
        activity: d.activity_affected || 'site',
        cause: d.description,
        startTime: d.start_time_text,
        endTime: d.end_time_text,
      })),
    );
    const openActions = (events ?? []).filter((e) => e.status === 'open');

    const html = shellHtml({
      title: `Daily Construction Report — ${rep.report_ref}`,
      kicker: 'SITE DIARY / INTERNAL',
      footRight: `INTERNAL RECORD · REV ${rep.revision_no}`,
      bodyHtml: `
        <h1>Daily construction report</h1>
        <p class="sub">${esc(rep.project_name)} / ${esc(rep.project_code)} &nbsp;•&nbsp; ${esc(formatManilaDateReadable(rep.service_date))} &nbsp;•&nbsp; ${esc(rep.shift_code)} shift, ${esc(rep.shift_start)}–${esc(rep.shift_end)}</p>
        <div class="darkKpi">
          <div><span class="lbl">Daily Target</span><span class="val">${esc(targetLabel)}</span></div>
          <div><span class="lbl">Newly Verified</span><span class="val">${primary ? esc(`${acceptedTotal} ${primary.unit}`) : '0'}</span></div>
          <div><span class="lbl">Task To Date</span><span class="val">${esc(scopeLabel)}</span></div>
          <div><span class="lbl">Report Status</span><span class="val">${esc(REPORT_STATUS_LABELS[rep.status as DcrReportStatus] ?? rep.status)}</span></div>
        </div>
        <div class="secBar">01 &nbsp; ${esc(rep.reporting_area)} ${primary ? `/ ${esc(primary.exact_section || primary.floor_zone)} • ${esc(primary.task_code)}` : ''}</div>
        <div class="secBody">
          ${claimList.length === 0
            ? `<p>${rep.work_status === 'no_work' ? `No production work performed today (${esc(rep.no_work_reason)}).` : 'No work claims recorded on this shift.'}</p>`
            : claimList
                .map((c) => {
                  const prev = Number(c.prior_verified_qty);
                  const acc = Number(c.accepted_qty);
                  const rem = Math.max(0, Number(c.approved_scope_qty) - (prev + acc));
                  return `<p><strong>${esc(c.task_code)} ${esc(c.task_title)}</strong>: Reported ${esc(c.reported_qty)} ${esc(c.unit)}, Accepted ${esc(acc)} ${esc(c.unit)}${Number(c.held_qty) > 0 ? `, Held ${esc(c.held_qty)} ${esc(c.unit)}` : ''}. Previous balance ${esc(prev)} + accepted ${esc(acc)} = verified ${esc(prev + acc)} ${esc(c.unit)}. Remaining scope: ${esc(rem)} ${esc(c.unit)}.${c.evidence_refs ? `<br/>Evidence references • ${esc(c.evidence_refs)}` : ''}</p>`;
                })
                .join('')}
        </div>
        <div class="secBar">02 &nbsp; Crew, resources and conditions</div>
        <div class="secBody">
          <p>${esc(rep.crew_summary || 'No crew summary entered.')}${rep.attendance_sheet_ref ? ` Attendance sheet ${esc(rep.attendance_sheet_ref)} covers this crew.` : ''}</p>
          ${rep.equipment_summary ? `<p>Equipment: ${esc(rep.equipment_summary)}</p>` : ''}
          ${rep.materials_summary ? `<p>Materials: ${esc(rep.materials_summary)}</p>` : ''}
          <p>Conditions: AM ${esc(rep.weather_am || '—')} / PM ${esc(rep.weather_pm || '—')}.${merged.totalDistinctLostMinutes > 0 ? ` Distinct interruption duration: ${merged.totalDistinctLostMinutes} minutes (${esc(merged.preservedCauses.join('; '))}).` : ''}</p>
        </div>
        <div class="secBar">03 &nbsp; Site observations and safety</div>
        <div class="secBody">
          <p>${esc(rep.site_observations || 'No additional site observations recorded.')}</p>
          <p>Safety declaration: <strong>${esc(SAFETY_STATUS_LABELS[rep.safety_status as DcrSafetyStatus] ?? rep.safety_status)}</strong>${rep.restricted_incident_ref ? ` (Restricted ref: ${esc(rep.restricted_incident_ref)})` : ''}.</p>
        </div>
        <div class="secBar">04 &nbsp; Open actions and tomorrow’s plan</div>
        <div class="secBody">
          ${openActions.map((a) => `<p><strong>${esc(a.action_ref)}</strong> / ${esc(a.description)} (Owner: ${esc(a.owner_name)}${a.due_date ? `, Due ${esc(formatShortDate(a.due_date))}` : ''}).</p>`).join('')}
          ${rep.tomorrow_task ? `<p>Tomorrow: ${esc(rep.tomorrow_task)}${rep.tomorrow_target ? ` — Target: ${esc(rep.tomorrow_target)}` : ''}${rep.tomorrow_prereqs ? `. Prerequisites: ${esc(rep.tomorrow_prereqs)}` : ''}.</p>` : '<p>No next-shift plan entered yet.</p>'}
        </div>
        <hr class="hr" />
        <div class="grid3">
          <div><span class="metaLbl">Submitted</span><span class="metaVal">${rep.submitted_at ? esc(String(rep.submitted_at).slice(0, 16).replace('T', ' ')) : 'Draft'}</span></div>
          <div><span class="metaLbl">Verified</span><span class="metaVal">${rep.verified_at ? esc(String(rep.verified_at).slice(0, 16).replace('T', ' ')) : 'Pending'}</span></div>
          <div><span class="metaLbl">Status</span><span class="metaVal">${esc(REPORT_STATUS_LABELS[rep.status as DcrReportStatus] ?? rep.status)} · ${openActions.length} action(s) open</span></div>
        </div>
        <p style="font-size:11px;color:#6b685d">${esc(rep.report_ref)} / Revision ${esc(rep.revision_no)}</p>`,
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'client-update') {
    if (!validUuid || !supabase) {
      return NextResponse.json({ error: 'Valid client release ID required' }, { status: 400 });
    }
    const { data: rel } = await supabase
      .from('dcr_client_releases')
      .select('*')
      .eq('id', validUuid)
      .maybeSingle();
    if (!rel) return NextResponse.json({ error: 'Client update release not found' }, { status: 404 });

    const verPct = Math.max(0, Math.min(100, Number(rel.verified_pct ?? 0)));
    const planPct = rel.planned_pct !== null ? Math.max(0, Math.min(100, Number(rel.planned_pct))) : null;
    const gap = planPct !== null ? Number((verPct - planPct).toFixed(1)) : null;

    let diffText = 'On schedule';
    if (rel.agreed_finish_date && rel.forecast_finish_date) {
      const d1 = new Date(`${rel.agreed_finish_date}T00:00:00Z`).getTime();
      const d2 = new Date(`${rel.forecast_finish_date}T00:00:00Z`).getTime();
      const days = Math.round((d2 - d1) / 86400000);
      diffText = days > 0 ? `${days} days later` : days < 0 ? `${Math.abs(days)} days earlier` : 'On target';
    }

    // D20: Strictly allowlisted client-safe document (ZERO internal costs, people records, restricted incidents, or internal links!)
    const html = shellHtml({
      title: `${rel.project_name} — Construction Progress Update`,
      kicker: 'SITE DIARY / CLIENT UPDATE',
      footRight: `CLIENT COPY · V${rel.release_version}`,
      bodyHtml: `
        <h1>${esc(rel.project_name)}</h1>
        <p class="sub">Construction progress update &nbsp;•&nbsp; ${esc(formatManilaDateReadable(rel.cutoff_date))}</p>
        <div class="progBox">
          <span class="metaLbl" style="color:#d8b56c">Overall Progress</span>
          <div class="progHead">
            <span class="progBig">${esc(verPct)}% verified</span>
            <span class="progPlan">${planPct !== null ? `${esc(planPct)}% planned` : 'Plan unavailable'}</span>
          </div>
          <div class="barTrack">
            <div class="barFill" style="width:${verPct}%"></div>
            ${planPct !== null ? `<div class="barTick" style="left:${planPct}%"></div>` : ''}
          </div>
          <p style="margin:10px 0 0;font-size:12px;color:#d7d5cc">
            ${gap !== null ? `${Math.abs(gap)} percentage points ${gap < 0 ? 'behind' : 'ahead of'} plan` : 'Verified progress at cutoff'}
          </p>
        </div>
        <h2>What we completed</h2>
        <p class="secBody">${esc(rel.completed_summary || 'Verified progress updated at this cutoff.')}</p>
        <hr class="hr" />
        <h2>What comes next</h2>
        <p class="secBody">${esc(rel.next_summary || 'Next scheduled activities are underway.')}</p>
        <hr class="hr" />
        <h2>Schedule outlook</h2>
        <div class="grid3">
          <div><span class="metaLbl">Agreed finish</span><span class="metaVal">${rel.agreed_finish_date ? esc(formatShortDate(rel.agreed_finish_date)) : 'TBD'}</span></div>
          <div><span class="metaLbl">Current forecast</span><span class="metaVal">${rel.forecast_finish_date ? esc(formatShortDate(rel.forecast_finish_date)) : 'TBD'}</span></div>
          <div><span class="metaLbl">Difference</span><span class="metaVal">${esc(diffText)}</span></div>
        </div>
        <div class="goldNote">
          <strong>Next update ${rel.next_update_date ? `/ ${esc(formatShortDate(rel.next_update_date))}` : ''}</strong>
          <span>We will share the next verified milestone and schedule update on the date above.</span>
        </div>`,
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'field-record') {
    // Paper Fallback PDF Page 1: SITE DIARY / 01 FIELD RECORD
    const blankA = Array.from({ length: 4 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const blankB = Array.from({ length: 4 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const html = shellHtml({
      title: 'Daily construction report — Field record',
      kicker: 'SITE DIARY / 01 FIELD RECORD',
      footRight: 'Sheet ______ of ______',
      footNote: 'Use the second page for events, follow-up, verification and sign-off. Attach extra signed sheets as needed.',
      bodyHtml: `
        <h1>Daily construction report</h1>
        <p class="sub">Use one record per reporting area and shift. Enter only today’s new work in the quantity column.</p>
        <div class="grid3">
          <div class="field"><label>Project and site code</label><div class="line"></div></div>
          <div class="field"><label>Date, shift and hours</label><div class="line"></div></div>
          <div class="field"><label>Report ID and revision</label><div class="line"></div></div>
          <div class="field"><label>Area and floor</label><div class="line"></div></div>
          <div class="field"><label>Prepared by</label><div class="line"></div></div>
          <div class="field"><label>Attendance sheet ID</label><div class="line"></div></div>
        </div>
        <div class="checks">
          <span class="chk"><span class="box"></span> Work performed</span>
          <span class="chk"><span class="box"></span> No work</span>
          <span class="chk"><span class="box"></span> Partial shutdown</span>
        </div>
        <div class="grid2">
          <div class="field"><label>Weather and any no-work reason</label><div class="line"></div></div>
          <div class="field"><label>Interruption and restart time</label><div class="line"></div></div>
        </div>
        <div class="secBar">A &nbsp; Crew, equipment and material movements</div>
        <table>
          <thead><tr><th style="width:32%">Trade, asset or item</th><th style="width:13%">Count / qty</th><th style="width:10%">Unit</th><th style="width:11%">Hours</th><th style="width:34%">Source ID and notes</th></tr></thead>
          <tbody>${blankA}</tbody>
        </table>
        <div class="secBar">B &nbsp; Work measured today &nbsp;/&nbsp; Show the exact section to prevent a duplicate claim</div>
        <table>
          <thead><tr><th style="width:30%">Task and zone</th><th style="width:9%">Unit</th><th style="width:11%">Target</th><th style="width:14%">Prior verified</th><th style="width:11%">New qty</th><th style="width:25%">Evidence reference</th></tr></thead>
          <tbody>${blankB}</tbody>
        </table>
        <div class="grid2">
          <div class="field"><label>Work description or reason for shortfall</label><div class="line"></div></div>
          <div class="field"><label>Drawing number and revision</label><div class="line"></div></div>
          <div class="field"><label>Reporter signature and time</label><div class="line"></div></div>
          <div class="field"><label>Linked event and review sheet ID</label><div class="line"></div></div>
        </div>`,
    });
    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'events-review') {
    // Paper Fallback PDF Page 2: SITE DIARY / 02 REVIEW
    const blankC = Array.from({ length: 3 })
      .map(() => '<tr><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const blankD = Array.from({ length: 4 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const html = shellHtml({
      title: 'Events and verification',
      kicker: 'SITE DIARY / 02 REVIEW',
      footRight: 'Sheet ______ of ______',
      footNote: 'Ensure each decision totals the reported quantity. Record any later correction as a linked adjustment.',
      bodyHtml: `
        <h1>Events and verification</h1>
        <p class="sub">Link this sheet to the same project, shift and report ID as the field record.</p>
        <div class="grid3">
          <div class="field"><label>Report ID and revision</label><div class="line"></div></div>
          <div class="field"><label>Project and area</label><div class="line"></div></div>
          <div class="field"><label>Date and shift</label><div class="line"></div></div>
        </div>
        <div class="checks">
          <span class="chk"><span class="box"></span> No incident reported</span>
          <span class="chk"><span class="box"></span> Restricted event logged</span>
          <span class="chk"><span class="box"></span> Awaiting confirmation</span>
        </div>
        <div class="grid2">
          <div class="field"><label>Inspection, quality or incident reference</label><div class="line"></div></div>
          <div class="field"><label>Visitor or instruction reference</label><div class="line"></div></div>
        </div>
        <div class="secBar">C &nbsp; Events and follow-up &nbsp;/&nbsp; Record times and keep sensitive details in restricted records</div>
        <table>
          <thead><tr><th style="width:18%">Time or interval</th><th style="width:42%">Event, impact and next action</th><th style="width:18%">Owner</th><th style="width:22%">Due date / ID</th></tr></thead>
          <tbody>${blankC}</tbody>
        </table>
        <div class="grid2">
          <div class="field"><label>Tomorrow’s task, location and target</label><div class="line"></div></div>
          <div class="field"><label>Required crew, materials and equipment</label><div class="line"></div></div>
          <div class="field"><label>Prerequisites or decision needed</label><div class="line"></div></div>
          <div class="field"><label>Owner and due date</label><div class="line"></div></div>
        </div>
        <div class="secBar">D &nbsp; Engineer review &nbsp;/&nbsp; Use the same unit as the work line on the field record</div>
        <table>
          <thead><tr><th style="width:22%">Task or line ID</th><th style="width:11%">Accepted</th><th style="width:10%">Held</th><th style="width:11%">Returned</th><th style="width:11%">Rejected</th><th style="width:35%">Reason or evidence needed</th></tr></thead>
          <tbody>${blankD}</tbody>
        </table>
        <div class="grid2">
          <div class="field"><label>Engineer name, signature and time</label><div class="line"></div></div>
          <div class="field"><label>Status and next reviewer if required</label><div class="line"></div></div>
        </div>`,
    });
    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  return NextResponse.json({ error: 'Unknown daily report form type' }, { status: 404 });
}
