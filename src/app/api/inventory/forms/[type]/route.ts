import { NextResponse, type NextRequest } from 'next/server';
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

function baseA4Template(params: {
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
<title>${esc(params.title)} — Prime Stallion Inventory</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #141513; background: #fff; font-size: 12px; line-height: 1.45; }
  .noprint { padding: 10px 20px; background: #f5f4ef; border-bottom: 1px solid #d6d4cb; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .noprint button { background: #141513; color: #f7f5ef; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; }
  .sheet { max-width: 794px; margin: 0 auto; padding: 24px 32px; }
  .topRow { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 10px; border-bottom: 2.5px solid #d8b56c; margin-bottom: 18px; }
  .brand { font-size: 15px; font-weight: 800; letter-spacing: 0.05em; color: #141513; }
  .kicker { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #8a5612; text-transform: uppercase; }
  h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { margin: 0 0 18px; font-size: 12.5px; color: #5b5a52; }
  .checks { display: flex; flex-wrap: wrap; gap: 22px; margin-bottom: 18px; font-size: 12.5px; }
  .chk { display: inline-flex; align-items: center; gap: 8px; }
  .box { width: 13px; height: 13px; border: 1.5px solid #141513; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
  .fieldGrid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px 20px; margin-bottom: 18px; }
  .fieldGrid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px 24px; margin-bottom: 18px; }
  .field label { display: block; font-size: 11px; font-weight: 700; color: #44433d; margin-bottom: 8px; }
  .line { min-height: 22px; border-bottom: 1px solid #96948a; padding: 2px 2px 4px; font-size: 12.5px; font-weight: 600; color: #111210; }
  .secBar { background: #f6f1e3; color: #8a5612; font-weight: 800; font-size: 12px; padding: 8px 14px; margin: 18px 0 14px; letter-spacing: 0.02em; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0 18px; }
  th { background: #141513; color: #f7f5ef; text-align: left; padding: 9px 10px; font-size: 11px; font-weight: 700; }
  td { border: 1px solid #d2d0c7; height: 34px; padding: 6px 9px; font-size: 12px; vertical-align: middle; }
  .callout { background: #f6f1e3; color: #8a5612; font-weight: 700; font-size: 11.5px; padding: 10px 14px; margin-bottom: 20px; }
  .sigBlock { margin-top: 22px; }
  .footRule { border-top: 1px solid #d6d4cb; margin-top: 28px; padding-top: 10px; font-size: 10.5px; color: #5b5a52; }
  .footMeta { display: flex; justify-content: space-between; margin-top: 6px; font-size: 10.5px; }
  .footMeta strong { color: #141513; }
  @media print { .noprint { display: none; } .sheet { padding: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="noprint">
    <span><strong>${esc(params.sectionKicker)}</strong> — Official A4 Printable Field Form</span>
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
 * Authenticated A4 printable Inventory field forms matching the 4 official PDF templates:
 * - material-slip (INVENTORY / 01 MATERIALS)
 * - transfer-manifest (INVENTORY / 02 TRANSFERS)
 * - blind-count (INVENTORY / 03 STOCKTAKE — strictly hides expected ledger balances!)
 * - tool-checkout (INVENTORY / 04 EQUIPMENT)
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

  if (type === 'material-slip') {
    let mov: Record<string, unknown> | null = null;
    let itemName = '';
    let locName = '';
    if (validUuid && supabase) {
      const { data } = await supabase.from('inv_movements').select('*').eq('id', validUuid).maybeSingle();
      if (data) {
        mov = data;
        const [itemRes, locRes] = await Promise.all([
          supabase.from('inv_items').select('material_code, name').eq('id', data.item_id).maybeSingle(),
          supabase.from('inv_locations').select('name').eq('id', data.location_id).maybeSingle(),
        ]);
        itemName = itemRes.data ? `${itemRes.data.material_code} · ${itemRes.data.name}` : '';
        locName = locRes.data?.name ?? '';
      }
    }

    const isIssue = mov?.movement_type === 'issue' || mov?.movement_type === 'direct_issue';
    const isUnused = mov?.movement_type === 'return_usable';
    const isDamaged = mov?.movement_type === 'return_damaged';

    const blankRows = Array.from({ length: mov ? 7 : 8 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');
    const prefillRow = mov
      ? `<tr>
          <td><strong>${esc(itemName)}</strong></td>
          <td>${esc(mov.lot_shade as string)}</td>
          <td>${esc(mov.unit_snapshot as string)}</td>
          <td><strong>${esc(mov.qty as number)}</strong></td>
          <td>${esc(mov.condition_note as string)} · Bin ${esc(mov.bin_code as string)}</td>
        </tr>`
      : '';

    const html = baseA4Template({
      title: 'Material issue or return',
      sectionKicker: 'INVENTORY / 01 MATERIALS',
      subtitle: 'Use one slip per movement and work package. Link each return to its original issue.',
      bodyHtml: `
        <div class="checks">
          <span class="chk"><span class="box">${isIssue ? '✓' : ''}</span> Issue to crew</span>
          <span class="chk"><span class="box">${isUnused ? '✓' : ''}</span> Unused return</span>
          <span class="chk"><span class="box">${isDamaged ? '✓' : ''}</span> Damaged return to hold</span>
        </div>
        <div class="fieldGrid3">
          <div class="field"><label>Slip number</label><div class="line">${esc(mov?.movement_ref as string)}</div></div>
          <div class="field"><label>Date and time</label><div class="line">${esc(mov?.effective_date as string)}</div></div>
          <div class="field"><label>Original issue for return</label><div class="line"></div></div>
          <div class="field"><label>Project and work package</label><div class="line">${mov ? esc(`${mov.project_code ?? ''} · ${mov.work_code ?? ''}`) : ''}</div></div>
          <div class="field"><label>Store and bin</label><div class="line">${mov ? esc(`${locName} · ${mov.bin_code ?? ''}`) : ''}</div></div>
          <div class="field"><label>Crew or recipient</label><div class="line">${esc(mov?.recipient_name as string)}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:36%">Material code and description</th>
              <th style="width:16%">Lot or shade</th>
              <th style="width:10%">Unit</th>
              <th style="width:12%">Quantity</th>
              <th style="width:26%">Condition and bin</th>
            </tr>
          </thead>
          <tbody>${prefillRow}${blankRows}</tbody>
        </table>
        <div class="callout">Record usable and held material on separate lines. Keep held items out of available stock.</div>
        <div class="fieldGrid2">
          <div class="field"><label>Reservation or job reference</label><div class="line">${esc(mov?.work_code as string)}</div></div>
          <div class="field"><label>Notes or photo reference</label><div class="line">${esc((mov?.reason as string) || (mov?.photo_ref as string))}</div></div>
        </div>
        <div class="fieldGrid2 sigBlock">
          <div class="field"><label>Released by · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Received by · name and signature</label><div class="line">${esc(mov?.recipient_name as string)}</div></div>
        </div>`,
      footerNote: 'Attach this signed slip to the movement. Check the slip number before posting to prevent duplicate entries.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'transfer-manifest') {
    let tr: Record<string, unknown> | null = null;
    let fromName = '';
    let toName = '';
    let itemLabel = '';
    if (validUuid && supabase) {
      const { data } = await supabase.from('inv_transfers').select('*').eq('id', validUuid).maybeSingle();
      if (data) {
        tr = data;
        const [fRes, tRes, iRes] = await Promise.all([
          supabase.from('inv_locations').select('name, project_code').eq('id', data.from_location_id).maybeSingle(),
          supabase.from('inv_locations').select('name, project_code').eq('id', data.to_location_id).maybeSingle(),
          supabase.from('inv_items').select('material_code, name').eq('id', data.item_id).maybeSingle(),
        ]);
        fromName = fRes.data ? `${fRes.data.project_code} · ${fRes.data.name}` : '';
        toName = tRes.data ? `${tRes.data.project_code} · ${tRes.data.name}` : '';
        itemLabel = iRes.data ? `${iRes.data.material_code} · ${iRes.data.name} (${data.lot_shade})` : '';
      }
    }

    const inTransit = tr
      ? Number(tr.sent_qty) - Number(tr.accepted_qty) - Number(tr.held_qty) - Number(tr.loss_qty)
      : '';
    const prefillRow = tr
      ? `<tr>
          <td><strong>${esc(itemLabel)}</strong></td>
          <td>${esc(tr.unit_snapshot as string)}</td>
          <td><strong>${esc(tr.sent_qty as number)}</strong></td>
          <td>${esc(tr.accepted_qty as number)}</td>
          <td>${esc(tr.held_qty as number)}</td>
          <td><strong>${esc(inTransit)}</strong></td>
          <td>${esc(tr.loss_qty as number)}</td>
        </tr>`
      : '';
    const blankRows = Array.from({ length: tr ? 6 : 7 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');

    const html = baseA4Template({
      title: 'Site transfer manifest',
      sectionKicker: 'INVENTORY / 02 TRANSFERS',
      subtitle: 'Use cumulative quantities for partial receipts. Keep earlier sheets and reference the same transfer.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Transfer ID and revision</label><div class="line">${tr ? esc(`${tr.transfer_ref} / R0${tr.revision_no}`) : ''}</div></div>
          <div class="field"><label>Dispatch date and time</label><div class="line">${tr ? esc(String(tr.dispatched_at ?? '').slice(0, 10)) : ''}</div></div>
          <div class="field"><label>Expected arrival</label><div class="line">${esc(tr?.expected_arrival as string)}</div></div>
          <div class="field"><label>From project and location</label><div class="line">${esc(fromName)}</div></div>
          <div class="field"><label>To project and location</label><div class="line">${esc(toName)}</div></div>
          <div class="field"><label>Owner and authorization</label><div class="line">${esc(tr?.owner_name as string)}</div></div>
          <div class="field"><label>Carrier and vehicle</label><div class="line">${esc(tr?.carrier_vehicle as string)}</div></div>
          <div class="field"><label>Receipt date and time</label><div class="line">${tr?.last_received_at ? esc(String(tr.last_received_at).slice(0, 10)) : ''}</div></div>
          <div class="field"><label>Previous receipt reference</label><div class="line"></div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:32%">Material and lot</th>
              <th style="width:9%">Unit</th>
              <th style="width:10%">Sent</th>
              <th style="width:11%">Accepted</th>
              <th style="width:9%">Held</th>
              <th style="width:11%">In transit</th>
              <th style="width:18%">Loss ref / qty</th>
            </tr>
          </thead>
          <tbody>${prefillRow}${blankRows}</tbody>
        </table>
        <div class="callout">Sent = accepted + held at destination + in transit + approved loss. Investigate any difference.</div>
        <div class="fieldGrid2">
          <div class="field"><label>Discrepancy, condition or evidence reference</label><div class="line">${esc(tr?.discrepancy_note as string)}</div></div>
          <div class="field"><label>Follow-up owner and due date</label><div class="line">${tr?.follow_up_owner ? esc(`${tr.follow_up_owner} · ${tr.follow_up_due_date ?? ''}`) : ''}</div></div>
        </div>
        <div class="fieldGrid3 sigBlock">
          <div class="field"><label>Sender · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Carrier · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Receiver · name and signature</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Record each new receipt separately. Keep unconfirmed quantities in transit until resolved.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'blind-count') {
    // STRICT BLIND COUNT: NEVER print expected ledger quantities on this sheet!
    let cnt: Record<string, unknown> | null = null;
    let locName = '';
    let itemLabel = '';
    let unit = '';
    if (validUuid && supabase) {
      const { data } = await supabase.from('inv_counts').select('*').eq('id', validUuid).maybeSingle();
      if (data) {
        cnt = data;
        const [lRes, iRes] = await Promise.all([
          supabase.from('inv_locations').select('name, project_code').eq('id', data.location_id).maybeSingle(),
          supabase.from('inv_items').select('material_code, name, issue_unit').eq('id', data.item_id).maybeSingle(),
        ]);
        locName = lRes.data ? `${lRes.data.project_code} · ${lRes.data.name}` : '';
        itemLabel = iRes.data ? `${iRes.data.material_code} · ${iRes.data.name} (${data.lot_shade})` : '';
        unit = iRes.data?.issue_unit ?? '';
      }
    }

    const isRecount = cnt?.status === 'recount_requested';
    // Leave Usable and Held columns BLANK on blind count sheet so second counter counts independently!
    const prefillRow = cnt
      ? `<tr>
          <td><strong>${esc(itemLabel)}</strong></td>
          <td>Company</td>
          <td>${esc(unit)}</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>`
      : '';
    const blankRows = Array.from({ length: cnt ? 8 : 9 })
      .map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>')
      .join('');

    const html = baseA4Template({
      title: 'Blind physical count',
      sectionKicker: 'INVENTORY / 03 STOCKTAKE',
      subtitle: 'Use a fresh sheet for each count. Give the second counter a blank copy for an independent recount.',
      bodyHtml: `
        <div class="checks">
          <span class="chk"><span class="box">${cnt && !isRecount ? '✓' : ''}</span> Initial count</span>
          <span class="chk"><span class="box">${isRecount ? '✓' : ''}</span> Independent recount</span>
        </div>
        <div class="fieldGrid3">
          <div class="field"><label>Count ID</label><div class="line">${esc(cnt?.count_ref as string)}</div></div>
          <div class="field"><label>Project and location</label><div class="line">${esc(locName)}</div></div>
          <div class="field"><label>Zone or bin</label><div class="line">${esc(cnt?.bin_code as string)}</div></div>
          <div class="field"><label>Cutoff date and time</label><div class="line">${cnt ? esc(String(cnt.cutoff_at ?? '').slice(0, 16).replace('T', ' ')) : ''}</div></div>
          <div class="field"><label>Count started</label><div class="line"></div></div>
          <div class="field"><label>Count completed</label><div class="line"></div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:32%">Material and lot</th>
              <th style="width:14%">Owner</th>
              <th style="width:9%">Unit</th>
              <th style="width:11%">Usable</th>
              <th style="width:10%">Held</th>
              <th style="width:24%">Condition or note</th>
            </tr>
          </thead>
          <tbody>${prefillRow}${blankRows}</tbody>
        </table>
        <div class="callout">Count each unit once. Write 0 when none are found. A blank means the item still needs a count.</div>
        <div class="fieldGrid2">
          <div class="field"><label>Movement references during count</label><div class="line"></div></div>
          <div class="field"><label>Evidence or exception notes</label><div class="line"></div></div>
        </div>
        <div class="fieldGrid2 sigBlock">
          <div class="field"><label>Counter · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Witness · name and signature</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Keep supplier returns separate. Submit the signed count for reconciliation before adjusting stock.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  if (type === 'tool-checkout') {
    let tool: Record<string, unknown> | null = null;
    let locName = '';
    if (validUuid && supabase) {
      const { data } = await supabase.from('inv_tools').select('*').eq('id', validUuid).maybeSingle();
      if (data) {
        tool = data;
        if (data.home_location_id) {
          const { data: l } = await supabase
            .from('inv_locations')
            .select('name')
            .eq('id', data.home_location_id)
            .maybeSingle();
          locName = l?.name ?? '';
        }
      }
    }

    const html = baseA4Template({
      title: 'Tool checkout and return',
      sectionKicker: 'INVENTORY / 04 EQUIPMENT',
      subtitle: 'Complete one form per asset. Record each change of custodian in the tool register.',
      bodyHtml: `
        <div class="fieldGrid3">
          <div class="field"><label>Asset tag</label><div class="line">${esc(tool?.asset_tag as string)}</div></div>
          <div class="field"><label>Tool and model</label><div class="line">${tool ? esc(`${tool.name} ${tool.model ? `· ${tool.model}` : ''}`) : ''}</div></div>
          <div class="field"><label>Serial number</label><div class="line">${esc(tool?.serial_number as string)}</div></div>
          <div class="field"><label>Owner and home location</label><div class="line">${tool ? esc(`${tool.ownership_type} · ${locName}`) : ''}</div></div>
          <div class="field"><label>Project and work area</label><div class="line">${tool ? esc(`${tool.project_code} · ${tool.work_area ?? ''}`) : ''}</div></div>
          <div class="field"><label>Accessories</label><div class="line">${esc(tool?.accessories as string)}</div></div>
        </div>
        <div class="secBar">01 &nbsp; Checkout</div>
        <div class="fieldGrid3">
          <div class="field"><label>Checked out on · date and time</label><div class="line">${tool?.checked_out_at ? esc(String(tool.checked_out_at).slice(0, 16).replace('T', ' ')) : ''}</div></div>
          <div class="field"><label>Due back on · date and time</label><div class="line">${esc(tool?.due_back_at as string)}</div></div>
          <div class="field"><label>Condition and photo reference</label><div class="line">${esc(tool?.condition_note as string)}</div></div>
        </div>
        <div class="fieldGrid2">
          <div class="field"><label>Released by · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Custodian · name and signature</label><div class="line">${esc(tool?.current_holder as string)}</div></div>
        </div>
        <div class="secBar">02 &nbsp; Return</div>
        <div class="fieldGrid3">
          <div class="field"><label>Return date and time</label><div class="line"></div></div>
          <div class="field"><label>Return location</label><div class="line">${esc(locName)}</div></div>
          <div class="field"><label>Condition and photo reference</label><div class="line"></div></div>
        </div>
        <div class="checks">
          <span class="chk"><span class="box">${tool?.status === 'available' ? '✓' : ''}</span> Available</span>
          <span class="chk"><span class="box">${tool?.status === 'under_inspection' ? '✓' : ''}</span> Under inspection</span>
          <span class="chk"><span class="box">${tool?.status === 'out_of_service' ? '✓' : ''}</span> Out of service</span>
        </div>
        <div class="fieldGrid2">
          <div class="field"><label>Missing parts or damage</label><div class="line"></div></div>
          <div class="field"><label>Review owner and due date</label><div class="line">${esc(tool?.inspection_reviewer as string)}</div></div>
          <div class="field"><label>Returned by · name and signature</label><div class="line"></div></div>
          <div class="field"><label>Received by · name and signature</label><div class="line"></div></div>
        </div>
        <div class="secBar">03 &nbsp; Inspection release if required</div>
        <div class="fieldGrid2">
          <div class="field"><label>Decision and record reference</label><div class="line"></div></div>
          <div class="field"><label>Reviewer signature and date</label><div class="line"></div></div>
        </div>`,
      footerNote: 'Keep disputed or damaged returns unavailable until the assigned reviewer clears the asset.',
    });

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
    });
  }

  return NextResponse.json({ error: 'Unknown form type' }, { status: 404 });
}
