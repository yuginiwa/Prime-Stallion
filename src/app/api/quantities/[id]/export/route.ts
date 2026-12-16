import { NextResponse, type NextRequest } from 'next/server';
import { escapeCsvCell, formatPhp } from '@/domain/cashflow';
import {
  buildClientSafeBoqExport,
  canAccessQuantitySet,
  computeSupplyNetting,
  evaluateQuantityRevision,
  formatRevCode,
  formatUnitQty,
  pluralizePack,
  type QtyItemResourceRow,
  type QtyMeasurementRow,
  type QtyRevisionRow,
  type QtySetRow,
  type QtySupplySnapshotRow,
  type QtyWorkItemRow,
} from '@/domain/quantities';
import { getCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid quantity package id' }, { status: 400 });
  }

  const exportType = request.nextUrl.searchParams.get('type') ?? 'client_boq_pdf';
  const revParam = Number(request.nextUrl.searchParams.get('rev') ?? '0');

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const { data: setRow } = await supabase
    .from('qty_sets')
    .select('*')
    .eq('id', id)
    .maybeSingle<QtySetRow>();

  if (!setRow || !canAccessQuantitySet(session.profile.role, session.userId, setRow)) {
    return NextResponse.json({ error: 'Quantity package not found or access denied' }, { status: 404 });
  }

  const targetRevNo = revParam > 0 ? revParam : setRow.current_rev_no;
  const { data: revRow } = await supabase
    .from('qty_revisions')
    .select('*')
    .eq('qty_set_id', id)
    .eq('revision_no', targetRevNo)
    .maybeSingle<QtyRevisionRow>();

  if (!revRow) {
    return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
  }

  const [wiRes, measRes, resRes, snapRes] = await Promise.all([
    supabase.from('qty_work_items').select('*').eq('revision_id', revRow.id).order('sort_order', { ascending: true }),
    supabase.from('qty_measurements').select('*').eq('revision_id', revRow.id).order('sort_order', { ascending: true }),
    supabase.from('qty_item_resources').select('*').eq('revision_id', revRow.id).order('sort_order', { ascending: true }),
    supabase.from('qty_supply_snapshots').select('*').eq('qty_set_id', id),
  ]);

  const todayIso = getManilaTodayIso();
  const evaluation = evaluateQuantityRevision({
    workItems: (wiRes.data ?? []) as QtyWorkItemRow[],
    measurements: (measRes.data ?? []) as QtyMeasurementRow[],
    resources: (resRes.data ?? []) as QtyItemResourceRow[],
    todayIso,
  });

  const netting = computeSupplyNetting({
    bomGroups: evaluation.bomGroups,
    snapshots: (snapRes.data ?? []) as QtySupplySnapshotRow[],
    needDateIso: revRow.need_date || todayIso,
  });

  await supabase.from('qty_audit_events').insert({
    qty_set_id: id,
    revision_id: revRow.id,
    event_type: `export_${exportType}`,
    actor_id: session.userId,
    details: { revisionNo: revRow.revision_no, exportType },
  });

  const revCode = formatRevCode(revRow.revision_no);

  // 1. CLIENT-SAFE BOQ A4 PRINT / PDF (Strictly allowlisted — ZERO internal costs/margins/suppliers — B17!)
  if (exportType === 'client_boq_pdf') {
    const clientDoc = buildClientSafeBoqExport({
      qtySet: setRow,
      revisionNo: revRow.revision_no,
      evaluation,
      issuedDateIso: todayIso,
    });

    const rowsHtml = clientDoc.lines
      .map(
        (l) => `<tr>
          <td><strong>${esc(l.workCode)}</strong><br/><span class="muted">${esc(l.trade)}</span></td>
          <td><strong>${esc(l.title)}</strong>${l.description ? `<br/><span class="muted">${esc(l.description)}</span>` : ''}${l.locationLabel ? `<br/><span class="muted">${esc(l.locationLabel)}</span>` : ''}${l.isIncludedInParentPackage ? `<br/><span class="tag">Included in ${esc(l.parentScopeRef || 'parent package')} — comparison only</span>` : ''}</td>
          <td class="num">${esc(formatUnitQty(l.installedQty, l.unit))}</td>
          <td class="num">${esc(formatPhp(l.sellingRateCents, { wholeOnly: true }))}</td>
          <td class="num"><strong>${esc(formatPhp(l.sellingAmountCents, { wholeOnly: true }))}</strong></td>
        </tr>`,
      )
      .join('');

    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Client BOQ · ${esc(clientDoc.refNo)} ${esc(revCode)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111210; margin: 0; padding: 24px; background: #fff; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #111210; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .muted { color: #5b5a52; font-size: 12px; }
  .tag { display: inline-block; margin-top: 4px; padding: 2px 6px; border-radius: 4px; background: #fbf3e4; color: #8a5612; font-size: 11px; font-weight: bold; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; border-bottom: 2px solid #111210; padding: 8px 6px; font-size: 11px; text-transform: uppercase; color: #5b5a52; }
  td { border-bottom: 1px solid #e2e0d7; padding: 10px 6px; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .total { margin-top: 16px; padding: 12px 16px; background: #111210; color: #fff; display: flex; justify-content: space-between; border-radius: 6px; font-size: 15px; font-weight: bold; }
  .total span:last-child { color: #dfbd77; }
  .noprint { margin-bottom: 14px; }
  @media print { .noprint { display: none; } body { padding: 0; } }
</style></head><body>
  <div class="noprint"><button onclick="window.print()" style="padding:8px 14px;background:#111210;color:#dfbd77;border:0;border-radius:6px;font-weight:bold;cursor:pointer;">Print / Save A4 PDF</button></div>
  <div class="head">
    <div>
      <div style="font-size:11px;font-weight:bold;letter-spacing:0.12em;color:#8a5612;">PRIME STALLION CONSTRUCTION &amp; DEVELOPMENT INC.</div>
      <h1>Client Bill of Quantities</h1>
      <div class="muted">${esc(clientDoc.projectName)} (${esc(clientDoc.projectCode)}) · ${esc(clientDoc.locationZone)}</div>
    </div>
    <div style="text-align:right;">
      <div><strong>${esc(clientDoc.refNo)} / ${esc(revCode)}</strong></div>
      <div class="muted">Date: ${esc(clientDoc.issuedDateIso)}</div>
    </div>
  </div>
  <table>
    <thead><tr><th>Code</th><th>Work Description</th><th class="num">Installed Qty</th><th class="num">Selling Rate</th><th class="num">Line Amount</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="total"><span>Client BOQ Total (Excludes comparison-only parent lines)</span><span>${esc(formatPhp(clientDoc.totalClientSellingCents, { wholeOnly: true }))}</span></div>
</body></html>`;

    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // 2. INTERNAL COST BOQ CSV
  if (exportType === 'internal_boq_csv') {
    const header = [
      'Ref', 'Revision', 'Work Code', 'Trade', 'Title', 'Installed Qty', 'Unit',
      'Material Cost (PHP)', 'Labor Cost (PHP)', 'Equipment Cost (PHP)', 'Subcontract Cost (PHP)',
      'Direct Cost (PHP)', 'Selling Rate (PHP)', 'Selling Amount (PHP)', 'Internal Spread (PHP)', 'Comparison Only',
    ];
    const rows = evaluation.workItems.map((w) =>
      [
        setRow.ref_no, revCode, w.workItem.work_code, w.workItem.trade, w.workItem.title,
        w.installedQty.toFixed(2), w.workItem.work_unit,
        (w.materialCostCents / 100).toFixed(2), (w.laborCostCents / 100).toFixed(2),
        (w.equipmentCostCents / 100).toFixed(2), (w.subcontractCostCents / 100).toFixed(2),
        (w.directCostCents / 100).toFixed(2), (w.sellingRateCents / 100).toFixed(2),
        (w.sellingAmountCents / 100).toFixed(2), (w.internalSpreadCents / 100).toFixed(2),
        w.isComparisonOnly ? 'YES' : 'NO',
      ].map(escapeCsvCell).join(','),
    );
    const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${setRow.ref_no}-${revCode}-internal-boq.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // 3. CONSOLIDATED BOM CSV
  if (exportType === 'bom_csv') {
    const header = [
      'Material Code', 'Material', 'Batch', 'Base Demand', 'Cutting Allowance', 'Adjusted Demand',
      'Demand Unit', 'Pack Content', 'Pack Unit', 'Raw Packs', 'Full Need Packs', 'Packaging Surplus',
      'Price/Pack (PHP)', 'Total Cost (PHP)', 'Source Work Codes',
    ];
    const rows = evaluation.bomGroups.map((b) =>
      [
        b.materialCode, b.materialName, b.batchGroup,
        b.netSurfaceOrBaseDemand.toFixed(2), b.wasteAllowanceQty.toFixed(2), b.adjustedDemand.toFixed(2),
        b.demandUnit, b.packContent.toFixed(2), b.packUnit, b.rawPacksExact.toFixed(2),
        b.fullNeedPacks.toFixed(2), b.packagingSurplusDemand.toFixed(2),
        (b.pricePerPackCents / 100).toFixed(2), (b.totalMaterialCostCents / 100).toFixed(2),
        b.sourceWorkCodes.join('; '),
      ].map(escapeCsvCell).join(','),
    );
    const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${setRow.ref_no}-${revCode}-consolidated-bom.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // 4. SITE ISSUE LIST CSV (Storekeeper & Foreman)
  if (exportType === 'site_issue_csv') {
    const header = [
      'Material Code', 'Material', 'Batch', 'Pack Unit', 'Approved Full Need',
      'Net Issued', 'Remaining Allowance', 'Available Stock', 'On-Time Inbound', 'Uncovered Request',
    ];
    const rows = netting.lines.map((l) =>
      [
        l.materialCode, l.materialName, l.batchGroup, l.packUnit,
        l.fullNeedPacks, l.netIssuedPacks, l.remainingNeedAfterIssuesPacks,
        l.availableStockPacks, l.onTimeInboundPacks, l.requestPacks,
      ].map(escapeCsvCell).join(','),
    );
    const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${setRow.ref_no}-${revCode}-site-issue-list.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // 5. PURCHASE REQUEST PROPOSAL A4 HTML/PDF
  const prRows = netting.lines
    .map(
      (l) => `<tr>
        <td><strong>${esc(l.materialCode)}</strong> · ${esc(l.materialName)}</td>
        <td class="num">${esc(pluralizePack(l.fullNeedPacks, l.packUnit))}</td>
        <td class="num">${esc(pluralizePack(l.availableStockPacks, l.packUnit))}</td>
        <td class="num">${esc(pluralizePack(l.onTimeInboundPacks, l.packUnit))}</td>
        <td class="num"><strong>${esc(pluralizePack(l.requestPacks, l.packUnit))}</strong></td>
        <td class="num"><strong>${esc(formatPhp(l.estimatedRequestCostCents, { wholeOnly: true }))}</strong></td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>Purchase Request · ${esc(setRow.ref_no)} ${esc(revCode)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111210; margin: 0; padding: 24px; background: #fff; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #111210; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .muted { color: #5b5a52; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; border-bottom: 2px solid #111210; padding: 8px 6px; font-size: 11px; text-transform: uppercase; color: #5b5a52; }
  td { border-bottom: 1px solid #e2e0d7; padding: 10px 6px; }
  .num { text-align: right; white-space: nowrap; }
  .total { margin-top: 16px; padding: 12px 16px; background: #111210; color: #fff; display: flex; justify-content: space-between; border-radius: 6px; font-size: 15px; font-weight: bold; }
  .total span:last-child { color: #dfbd77; }
  .warn { margin-top: 14px; padding: 10px 14px; background: #fbf3e4; border: 1px solid #e5c68a; border-radius: 6px; font-size: 12px; }
  .noprint { margin-bottom: 14px; }
  @media print { .noprint { display: none; } body { padding: 0; } }
</style></head><body>
  <div class="noprint"><button onclick="window.print()" style="padding:8px 14px;background:#111210;color:#dfbd77;border:0;border-radius:6px;font-weight:bold;cursor:pointer;">Print / Save A4 PDF</button></div>
  <div class="head">
    <div>
      <div style="font-size:11px;font-weight:bold;letter-spacing:0.12em;color:#8a5612;">PRIME STALLION PROCUREMENT PROPOSAL · NO PO ISSUED</div>
      <h1>Material Purchase Request</h1>
      <div class="muted">${esc(setRow.project_name)} (${esc(setRow.project_code)}) · Delivery: ${esc(revRow.delivery_location || setRow.location_zone)}</div>
    </div>
    <div style="text-align:right;">
      <div><strong>${esc(setRow.ref_no)} / ${esc(revCode)}</strong></div>
      <div class="muted">Delivery required: ${esc(revRow.need_date || todayIso)}</div>
    </div>
  </div>
  <table>
    <thead><tr><th>Material</th><th class="num">Full Need</th><th class="num">Stock</th><th class="num">On-Time Order</th><th class="num">Request Qty</th><th class="num">Est. Spend</th></tr></thead>
    <tbody>${prRows}</tbody>
  </table>
  <div class="total"><span>Estimated New Purchase Need (Supply already covered: ${esc(formatPhp(netting.supplyCoveredCents, { wholeOnly: true }))})</span><span>${esc(formatPhp(netting.newPurchaseNeedCents, { wholeOnly: true }))}</span></div>
  ${netting.timingGaps.length > 0 ? `<div class="warn"><strong>Timing Gap Alert:</strong> ${esc(netting.timingGaps.map((g) => g.warning).join(' '))}</div>` : ''}
</body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
    },
  });
}
