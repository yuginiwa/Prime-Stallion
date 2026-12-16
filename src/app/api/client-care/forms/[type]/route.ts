import { NextResponse, type NextRequest } from 'next/server';
import { formatPhp } from '@/domain/cashflow';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const PRIVATE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function shell(title: string, tag: string, subtitle: string, body: string, footerNote: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(title)} — Prime Stallion</title>
<style>
  @page { size: A4 portrait; margin: 16mm 16mm 18mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #161512; margin: 0; padding: 20px; background: #fff; font-size: 11px; line-height: 1.45; }
  .sheet { max-width: 790px; margin: 0 auto; }
  .topbar { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #c5a14d; padding-bottom: 8px; margin-bottom: 14px; }
  .brand { font-weight: 800; letter-spacing: 0.06em; font-size: 13px; }
  .tag { font-weight: 700; font-size: 10px; color: #8c6a1f; letter-spacing: 0.08em; }
  h1 { font-size: 22px; margin: 0 0 4px; letter-spacing: -0.02em; }
  .sub { color: #5b5a52; margin: 0 0 14px; font-size: 11px; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 14px; }
  .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-bottom: 14px; }
  .field { border-bottom: 1px solid #9e9b90; padding: 2px 0 4px; min-height: 28px; }
  .field label { display: block; font-size: 9.5px; font-weight: 700; color: #3a3933; margin-bottom: 4px; }
  .field span { font-size: 11px; color: #111; }
  .secbar { background: #f3ede0; padding: 6px 10px; font-weight: 700; color: #6e5316; margin: 14px 0 8px; font-size: 10.5px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th { background: #141311; color: #fff; text-align: left; padding: 7px 8px; font-size: 10px; font-weight: 700; }
  td { border: 1px solid #d5d1c4; padding: 7px 8px; min-height: 26px; vertical-align: top; }
  .checks { display: flex; gap: 22px; margin: 10px 0 14px; font-weight: 600; }
  .box { display: inline-block; width: 12px; height: 12px; border: 1.5px solid #161512; margin-right: 6px; vertical-align: middle; text-align: center; line-height: 10px; font-size: 9px; }
  .footer { border-top: 1px solid #d5d1c4; margin-top: 20px; padding-top: 8px; display: flex; justify-content: space-between; font-size: 9.5px; color: #5b5a52; }
  .noprint { margin-bottom: 14px; text-align: right; }
  .noprint button { background: #161512; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: 700; }
  @media print { body { padding: 0; } .noprint { display: none; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="noprint"><button onclick="window.print()">Print / Save A4 PDF</button></div>
  <div class="topbar">
    <div class="brand">PRIME STALLION</div>
    <div class="tag">${esc(tag)}</div>
  </div>
  <h1>${esc(title)}</h1>
  <p class="sub">${esc(subtitle)}</p>
  ${body}
  <div class="footer">
    <div>${esc(footerNote)}<br/><strong>Prime Stallion Construction and Development Inc.</strong></div>
    <div>Sheet ______ of ______</div>
  </div>
</div>
</body>
</html>`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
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

  const { type } = await context.params;
  const id = request.nextUrl.searchParams.get('id');

  // 01 TURNOVER — Turnover pack and open items
  if (type === 'turnover') {
    const pack = id
      ? (await supabase.from('as_handover_packs').select('*').eq('id', id).maybeSingle()).data
      : null;

    const checklistRows =
      Array.isArray(pack?.checklist_json) && pack.checklist_json.length > 0
        ? (pack.checklist_json as Array<{ record: string; version_or_id: string; status: string; follow_up: string }>)
        : [
            { record: 'Signed handover record', version_or_id: '', status: '', follow_up: '' },
            { record: 'Drawings and changes', version_or_id: '', status: '', follow_up: '' },
            { record: 'Inspection and test records', version_or_id: '', status: '', follow_up: '' },
            { record: 'Keys or access handover', version_or_id: '', status: '', follow_up: '' },
            { record: 'Care guides and manuals', version_or_id: '', status: '', follow_up: '' },
            { record: 'Warranty documents', version_or_id: '', status: '', follow_up: '' },
          ];

    const punchRows =
      Array.isArray(pack?.open_punch_json) && pack.open_punch_json.length > 0
        ? (pack.open_punch_json as Array<{ item_id: string; location: string; work: string; owner: string; deadline: string }>)
        : [
            { item_id: '', location: '', work: '', owner: '', deadline: '' },
            { item_id: '', location: '', work: '', owner: '', deadline: '' },
            { item_id: '', location: '', work: '', owner: '', deadline: '' },
          ];

    const body = `
      <div class="grid3">
        <div class="field"><label>Project and unit</label><span>${esc(pack ? `${pack.project_code} · ${pack.project_name} (${pack.unit_label})` : '')}</span></div>
        <div class="field"><label>Walk-through date</label><span>${esc(pack?.walkthrough_date ?? '')}</span></div>
        <div class="field"><label>Pack reference</label><span>${esc(pack?.pack_ref ?? '')}</span></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Client or authorized contact</label><span>${esc(pack?.client_contact_name ?? '')}</span></div>
        <div class="field"><label>Project representative</label><span>${esc(pack?.project_rep_name ?? '')}</span></div>
        <div class="field"><label>Handover date if recorded</label><span>${esc(pack?.handover_date ?? '')}</span></div>
      </div>
      <div class="secbar">A &nbsp; Mark each row as received, pending or not applicable. Record the document revision.</div>
      <table>
        <thead><tr><th>Record</th><th>Version or ID</th><th>Status</th><th>Follow-up owner and date</th></tr></thead>
        <tbody>
          ${checklistRows.map((r) => `<tr><td>${esc(r.record)}</td><td>${esc(r.version_or_id)}</td><td>${esc(r.status)}</td><td>${esc(r.follow_up)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="secbar">B &nbsp; Open punch-list items &nbsp;/&nbsp; Record any handover blocker and the authorized decision separately.</div>
      <table>
        <thead><tr><th>Item ID and location</th><th>Outstanding work</th><th>Owner</th><th>Deadline and status</th></tr></thead>
        <tbody>
          ${punchRows.map((r) => `<tr><td>${esc([r.item_id, r.location].filter(Boolean).join(' · '))}</td><td>${esc(r.work)}</td><td>${esc(r.owner)}</td><td>${esc(r.deadline)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="grid2">
        <div class="field"><label>Exceptions or linked decision reference</label><span>${esc(pack?.exceptions_note ?? '')}</span></div>
        <div class="field"><label>Next point of contact</label><span>${esc(pack?.next_contact_name ?? '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Prepared by and date</label><span>${esc(pack?.project_rep_name ?? '')}</span></div>
        <div class="field"><label>Recipient and date of pack receipt</label><span></span></div>
      </div>
    `;
    return new NextResponse(
      shell(
        'Turnover pack and open items',
        'CLIENT CARE / 01 TURNOVER',
        'Use a separate sheet for each property or unit. Link this checklist to the signed handover record.',
        body,
        'Receipt of the pack records which documents were provided. Keep outstanding work and decisions visible.',
      ),
      { status: 200, headers: PRIVATE_HEADERS },
    );
  }

  // 02 PROPERTY RECORD — Component warranty register
  if (type === 'warranty-register') {
    const comp = id
      ? (await supabase.from('as_warranty_components').select('*').eq('id', id).maybeSingle()).data
      : null;
    const hist =
      Array.isArray(comp?.history_json) && comp.history_json.length > 0
        ? (comp.history_json as Array<{ date: string; ref: string; change: string; reviewed_by: string }>)
        : [
            { date: '', ref: '', change: '', reviewed_by: '' },
            { date: '', ref: '', change: '', reviewed_by: '' },
            { date: '', ref: '', change: '', reviewed_by: '' },
          ];

    const body = `
      <div class="grid3">
        <div class="field"><label>Project and unit</label><span>${esc(comp ? `${comp.project_code} · ${comp.unit_label}` : '')}</span></div>
        <div class="field"><label>Room or area</label><span>${esc(comp?.room_area ?? '')}</span></div>
        <div class="field"><label>Component ID</label><span>${esc(comp?.component_code ?? '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Description, model and serial if relevant</label><span>${esc(comp?.description_model ?? '')}</span></div>
        <div class="field"><label>Installer or supplier</label><span>${esc(comp?.installer_supplier ?? '')}</span></div>
      </div>
      <div class="secbar">A &nbsp; Source and dates &nbsp;/&nbsp; Leave uncertain dates for review.</div>
      <div class="grid3">
        <div class="field"><label>Document reference and version</label><span>${esc(comp ? `${comp.source_doc_ref} (${comp.source_version})` : '')}</span></div>
        <div class="field"><label>Clause or page</label><span>${esc(comp?.clause_page ?? '')}</span></div>
        <div class="field"><label>Issuer</label><span>${esc(comp?.issuer ?? '')}</span></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Trigger event and evidence</label><span>${esc(comp?.trigger_event ?? '')}</span></div>
        <div class="field"><label>Verified start date</label><span>${esc(comp?.verified_start_date ?? '')}</span></div>
        <div class="field"><label>Verified end date</label><span>${esc(comp?.verified_end_date ?? '')}</span></div>
      </div>
      <div class="field" style="margin-bottom:12px;"><label>Scope covered and available remedy</label><span>${esc(comp?.covered_scope ?? '')}</span></div>
      <div class="field" style="margin-bottom:12px;"><label>Exceptions, conditions or transfer review</label><span>${esc(comp?.exceptions_conditions ?? '')}</span></div>
      <div class="secbar">B &nbsp; Record authorized changes without replacing prior terms.</div>
      <table>
        <thead><tr><th>Date</th><th>Case or change ID</th><th>Decision or revised component terms</th><th>Reviewed by</th></tr></thead>
        <tbody>
          ${hist.map((h) => `<tr><td>${esc(h.date)}</td><td>${esc(h.ref)}</td><td>${esc(h.change)}</td><td>${esc(h.reviewed_by)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="grid2">
        <div class="field"><label>Reviewed by and date</label><span>${esc(comp?.reviewed_by_name ?? '')}</span></div>
        <div class="field"><label>Next review or missing evidence</label><span>${esc(comp?.next_review_note ?? '')}</span></div>
      </div>
    `;
    return new NextResponse(
      shell(
        'Component warranty register',
        'CLIENT CARE / 02 PROPERTY RECORD',
        'Attach the relevant signed document. Complete one sheet per component and source version.',
        body,
        'Use the applicable signed terms for every decision. Keep the service request open while documents are checked.',
      ),
      { status: 200, headers: PRIVATE_HEADERS },
    );
  }

  // 03 INTAKE — Service request
  if (type === 'service-request') {
    const c = id
      ? (await supabase.from('as_cases').select('*').eq('id', id).maybeSingle()).data
      : null;

    const body = `
      <div class="grid3">
        <div class="field"><label>Case number</label><span>${esc(c?.case_ref ?? '')}</span></div>
        <div class="field"><label>Received on and channel</label><span>${esc(c ? `${String(c.received_at).slice(0, 16)} · ${c.intake_channel}` : '')}</span></div>
        <div class="field"><label>Recorded by</label><span>${esc(c?.reporter_name ?? '')}</span></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Project and unit</label><span>${esc(c ? `${c.project_code} · ${c.unit_label}` : '')}</span></div>
        <div class="field"><label>Room and component</label><span>${esc(c ? `${c.room_area} · ${c.category}` : '')}</span></div>
        <div class="field"><label>Date first noticed</label><span>${esc(c?.first_noticed_date ?? '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Requester and relationship to property</label><span>${esc(c ? `${c.reporter_name} (${c.reporter_relationship})` : '')}</span></div>
        <div class="field"><label>Preferred contact method and details</label><span>${esc(c?.preferred_contact ?? '')}</span></div>
      </div>
      <div class="checks">
        <span><span class="box">${c?.danger_flag === 'possible_danger' ? '✓' : ''}</span>Possible immediate danger</span>
        <span><span class="box">${c?.danger_flag === 'no_danger' ? '✓' : ''}</span>No immediate danger reported</span>
        <span><span class="box">${c?.danger_flag === 'unclear' ? '✓' : ''}</span>Unclear</span>
      </div>
      <div class="grid2">
        <div class="field"><label>Urgent contact or escalation reference if needed</label><span>${esc(c?.urgent_escalation_ref ?? '')}</span></div>
        <div class="field"><label>Handoff owner and time</label><span>${esc(c?.urgent_acknowledged_at ? `${c.coordinator_name} · ${String(c.urgent_acknowledged_at).slice(0, 16)}` : '')}</span></div>
      </div>
      <div class="secbar">A &nbsp; Describe what happened, when it occurs and how it affects use.</div>
      <div class="field" style="margin-bottom:12px; min-height:46px;"><label>Reported concern</label><span>${esc(c ? `${c.title} — ${c.description}` : '')}</span></div>
      <div class="grid2">
        <div class="field"><label>Additional observations or prior case reference</label><span>${esc(c?.linked_punch_ref ?? '')}</span></div>
        <div class="field"><label>Optional photo or file IDs</label><span></span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Preferred access windows</label><span></span></div>
        <div class="field"><label>Person authorized to meet the team</label><span>${esc(c?.access_authorized_person ?? '')}</span></div>
      </div>
      <div class="secbar">B &nbsp; Coordinator follow-up</div>
      <div class="grid3">
        <div class="field"><label>Assigned team</label><span>${esc(c?.assigned_trade || c?.coordinator_name || '')}</span></div>
        <div class="field"><label>Next action</label><span>${esc(c?.routing_path ?? '')}</span></div>
        <div class="field"><label>Next client update due</label><span>${esc(c?.next_client_update_due ?? '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Reference given to client and channel</label><span>${esc(c ? `${c.case_ref} (${c.intake_channel})` : '')}</span></div>
        <div class="field"><label>Acknowledged by and time</label><span>${esc(c?.first_human_response_at ? String(c.first_human_response_at).slice(0, 16) : '')}</span></div>
      </div>
    `;
    return new NextResponse(
      shell(
        'Service request',
        'CLIENT CARE / 03 INTAKE',
        'Record the original time of the report. Do not delay urgent escalation for missing details or attachments.',
        body,
        'Keep this record private. Omit door codes and passwords. A service request starts a review of the concern.',
      ),
      { status: 200, headers: PRIVATE_HEADERS },
    );
  }

  // 04 SERVICE VISIT — Visit record and client response
  if (type === 'visit-record') {
    const wo = id
      ? (await supabase.from('as_work_orders').select('*').eq('id', id).maybeSingle()).data
      : null;
    const parentCase = wo
      ? (await supabase.from('as_cases').select('*').eq('id', wo.case_id).maybeSingle()).data
      : null;
    const issues = wo
      ? ((await supabase.from('as_case_issues').select('*').eq('case_id', wo.case_id).order('line_no')).data ?? [])
      : [];

    const itemRows =
      issues.length > 0
        ? issues.map((iss) => ({
            item: `${iss.title} (${iss.issue_status})`,
            payer: `${iss.coverage_outcome} / ${iss.payer}`,
            approval: iss.supporting_doc_ref || wo?.approval_ref || '',
            charge: formatPhp(Number(iss.client_charge_cents ?? 0)),
          }))
        : [
            { item: '', payer: '', approval: '', charge: '' },
            { item: '', payer: '', approval: '', charge: '' },
            { item: '', payer: '', approval: '', charge: '' },
          ];

    const body = `
      <div class="grid3">
        <div class="field"><label>Case and work order</label><span>${esc(wo ? `${parentCase?.case_ref ?? ''} · ${wo.wo_ref}` : '')}</span></div>
        <div class="field"><label>Property and unit</label><span>${esc(wo ? `${wo.project_code} · ${wo.unit_label}` : '')}</span></div>
        <div class="field"><label>Visit date and times</label><span>${esc(wo ? `${wo.slot_date} · ${wo.slot_window}` : '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Assigned technician or team</label><span>${esc(wo ? `${wo.assigned_tech_name} (${wo.trade})` : '')}</span></div>
        <div class="field"><label>Authorized scope and approval reference</label><span>${esc(wo ? `${wo.authorized_scope} ${wo.approval_ref ? `· ${wo.approval_ref}` : ''}` : '')}</span></div>
      </div>
      <div class="field" style="margin-bottom:12px;"><label>Findings and relevant component</label><span>${esc(wo?.findings ?? '')}</span></div>
      <div class="secbar">A &nbsp; Separate covered items from chargeable work. Attach the applicable approvals.</div>
      <table>
        <thead><tr><th>Work item and outcome</th><th>Coverage or payer</th><th>Approval ID</th><th>Client charge in PHP</th></tr></thead>
        <tbody>
          ${itemRows.map((r) => `<tr><td>${esc(r.item)}</td><td>${esc(r.payer)}</td><td>${esc(r.approval)}</td><td>${esc(r.charge)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="grid2">
        <div class="field"><label>Checks completed and result</label><span>${esc(wo?.checks_completed ?? '')}</span></div>
        <div class="field"><label>Supporting evidence or report ID</label><span>${esc(wo?.wo_ref ?? '')}</span></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Remaining work or concern</label><span>${esc(wo?.remaining_work ?? '')}</span></div>
        <div class="field"><label>Owner and next contact date</label><span>${esc(parentCase ? `${parentCase.coordinator_name} · ${parentCase.next_client_update_due ?? ''}` : '')}</span></div>
      </div>
      <div class="secbar">B &nbsp; Acknowledgment of the visit and confirmation of resolution are separate decisions.</div>
      <div class="checks">
        <span><span class="box">${parentCase?.client_resolution_status === 'resolved' ? '✓' : ''}</span>Resolved</span>
        <span><span class="box">${parentCase?.client_resolution_status === 'still_an_issue' ? '✓' : ''}</span>Still an issue</span>
        <span><span class="box">${!parentCase || parentCase.client_resolution_status === 'pending' ? '✓' : ''}</span>Awaiting client response</span>
      </div>
      <div class="field" style="margin-bottom:14px;"><label>Client comments or next steps</label><span>${esc(wo?.client_visible_notes ?? '')}</span></div>
      <div class="grid2">
        <div class="field"><label>Technician signature and date</label><span>${esc(wo?.assigned_tech_name ?? '')}</span></div>
        <div class="field"><label>Client visit acknowledgment and date</label><span>${esc(wo?.visit_acknowledged_by ?? '')}</span></div>
      </div>
    `;
    return new NextResponse(
      shell(
        'Visit record and client response',
        'CLIENT CARE / 04 SERVICE VISIT',
        'Use a separate record for each visit. Keep the original case number when a follow-up is required.',
        body,
        'Provide a copy to the authorized client. Do not infer resolution from a visit signature or a missing response.',
      ),
      { status: 200, headers: PRIVATE_HEADERS },
    );
  }

  return NextResponse.json({ error: 'Unknown form type' }, { status: 404 });
}
