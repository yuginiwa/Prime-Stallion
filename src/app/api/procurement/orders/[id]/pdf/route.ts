import { NextResponse, type NextRequest } from 'next/server';
import { formatManilaDateReadable, formatPhp, formatShortDate } from '@/domain/cashflow';
import {
  buildSupplierSafePoDocument,
  type ProcOrderLineRow,
  type ProcOrderRow,
} from '@/domain/procurement';
import { pluralizePack } from '@/domain/quantities';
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

/**
 * PR18: Supplier-safe A4 Purchase Order print/PDF matching the official Prime Stallion PO layout.
 * Strictly built from buildSupplierSafePoDocument — NEVER leaks competing bids, budgets, or margins!
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCashflowSession();
  if (!session || session.mfaRequired) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid purchase order ID' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });

  const [orderRes, linesRes] = await Promise.all([
    supabase.from('proc_orders').select('*').eq('id', id).maybeSingle<ProcOrderRow>(),
    supabase
      .from('proc_order_lines')
      .select('*')
      .eq('order_id', id)
      .order('sort_order', { ascending: true }),
  ]);

  if (!orderRes.data) {
    return NextResponse.json({ error: 'Purchase order not found' }, { status: 404 });
  }

  const doc = buildSupplierSafePoDocument({
    order: {
      ...orderRes.data,
      freight_cents: Number(orderRes.data.freight_cents ?? 0),
      total_delivered_cents: Number(orderRes.data.total_delivered_cents ?? 0),
    },
    lines: ((linesRes.data ?? []) as ProcOrderLineRow[]).map((l) => ({
      ...l,
      ordered_packs: Number(l.ordered_packs),
      cancelled_packs: Number(l.cancelled_packs),
      unit_price_cents: Number(l.unit_price_cents),
      line_total_cents: Number(l.line_total_cents),
    })),
    issueDateIso: getManilaTodayIso(),
  });

  await supabase.from('proc_audit_events').insert({
    entity_type: 'purchase_order',
    entity_id: id,
    event_type: 'po_pdf_exported',
    actor_id: session.userId,
    details: { po_ref: doc.poRef, revision: doc.revisionCode, is_draft: doc.isDraft },
  });

  const rowsHtml = doc.lines
    .map(
      (l) => `<tr>
        <td>
          <strong>${esc(l.materialCode)} &nbsp; ${esc(l.materialName)}</strong>
          ${l.specification ? `<div class="sub">${esc(l.specification)}</div>` : ''}
        </td>
        <td class="num">${esc(pluralizePack(l.orderedPacks, l.packUnit))}</td>
        <td class="num">${esc(formatPhp(l.unitPriceCents, { wholeOnly: true }))}</td>
        <td class="num"><strong>${esc(formatPhp(l.lineTotalCents, { wholeOnly: true }))}</strong></td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>${esc(doc.poRef)} / ${esc(doc.revisionCode)} — Purchase Order</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #111210; background: #fff; }
  .noprint { padding: 12px 24px; background: #f5f4ef; border-bottom: 1px solid #d6d4cb; display: flex; gap: 10px; align-items: center; }
  .topbar { background: #141513; color: #f7f5ef; padding: 26px 40px; display: flex; justify-content: space-between; align-items: center; }
  .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.06em; color: #dfbd77; }
  .brand small { display: block; font-size: 10px; letter-spacing: 0.14em; color: #f7f5ef; margin-top: 3px; }
  .status { text-align: right; font-size: 11px; letter-spacing: 0.08em; }
  .status strong { display: block; color: #dfbd77; margin-bottom: 4px; }
  .body { padding: 34px 40px 44px; }
  .titleRow { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #d6d4cb; padding-bottom: 20px; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 32px; font-weight: 800; }
  .poMeta { text-align: right; }
  .poMeta strong { font-size: 18px; display: block; }
  .poMeta span { font-size: 13px; color: #5b5a52; }
  .twoCol { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 24px; }
  .kicker { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #8a5612; text-transform: uppercase; margin-bottom: 6px; }
  .partyName { font-size: 18px; font-weight: 800; margin-bottom: 6px; }
  .sub { font-size: 12.5px; color: #5b5a52; line-height: 1.5; }
  .arrivalBar { background: #f7f3e6; padding: 14px 20px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; font-size: 14px; }
  .arrivalBar .lbl { color: #8a5612; font-weight: 700; margin-right: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  thead th { background: #141513; color: #f7f5ef; text-align: left; padding: 11px 14px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
  tbody td { padding: 14px; border-bottom: 1px solid #e2e0d7; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .totalBar { background: #141513; color: #f7f5ef; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; font-weight: 800; margin-bottom: 28px; }
  .totalBar .amt { font-size: 22px; color: #dfbd77; }
  .instr h2 { font-size: 15px; margin: 0 0 8px; }
  .instr p { font-size: 13px; color: #4a4942; line-height: 1.65; margin: 0 0 6px; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 56px; }
  .sigLine { border-top: 1px solid #c6c4bb; padding-top: 8px; font-size: 12px; color: #5b5a52; }
  .foot { margin-top: 32px; padding-top: 14px; border-top: 1px solid #e2e0d7; display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; color: #8a5612; }
  @media print { .noprint { display: none; } }
</style></head><body>
  <div class="noprint">
    <button onclick="window.print()" style="padding:8px 16px;background:#141513;color:#dfbd77;border:0;border-radius:6px;font-weight:700;cursor:pointer;">Print / Save A4 PDF</button>
    <span style="font-size:12px;color:#5b5a52;">Supplier-safe Purchase Order — zero competing quotes or internal budget included.</span>
  </div>

  <div class="topbar">
    <div class="brand">PRIME STALLION<small>CONSTRUCTION &amp; DEVELOPMENT INC.</small></div>
    <div class="status">
      <strong>${doc.isDraft ? 'DRAFT • NO AUTHORITY TO PURCHASE' : 'AUTHORIZED PURCHASE ORDER'}</strong>
      <span>${esc(doc.poRef)} / ${esc(doc.revisionCode)}</span>
    </div>
  </div>

  <div class="body">
    <div class="titleRow">
      <h1>Purchase order</h1>
      <div class="poMeta">
        <strong>${esc(doc.poRef)} / ${esc(doc.revisionCode)}</strong>
        <span>${esc(formatManilaDateReadable(doc.issueDateIso))}</span>
      </div>
    </div>

    <div class="twoCol">
      <div>
        <div class="kicker">Supplier</div>
        <div class="partyName">${esc(doc.supplierName)}</div>
        ${doc.supplierQuoteRef ? `<div class="sub">${esc(doc.supplierQuoteRef)}</div>` : ''}
        <div class="sub">${doc.deliveryIncluded ? 'Delivery included' : `Freight: ${esc(formatPhp(doc.freightCents, { wholeOnly: true }))}`}</div>
      </div>
      <div>
        <div class="kicker">Deliver to</div>
        <div class="partyName">${esc(doc.projectName)} · ${esc(doc.projectCode)}</div>
        <div class="sub">${esc(doc.deliveryPoint)}</div>
        <div class="sub">${esc(doc.locationZone)}</div>
      </div>
    </div>

    <div class="arrivalBar">
      <div>
        <span class="lbl">Requested arrival</span>
        <strong>${doc.requestedArrival ? esc(`${formatShortDate(doc.requestedArrival)} ${doc.requestedArrival.slice(0, 4)}`) : 'Confirm schedule'}</strong>
      </div>
      <div class="sub">Needed by ${doc.needDate ? esc(`${formatShortDate(doc.needDate)} ${doc.needDate.slice(0, 4)}`) : 'TBD'}</div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item and specification</th>
          <th class="num">Order</th>
          <th class="num">Unit price</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr>
          <td>Delivery to site</td>
          <td></td>
          <td></td>
          <td class="num"><strong>${doc.deliveryIncluded ? 'Included' : esc(formatPhp(doc.freightCents, { wholeOnly: true }))}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="totalBar">
      <span>TOTAL DELIVERED PRICE</span>
      <span class="amt">${esc(formatPhp(doc.totalDeliveredCents, { wholeOnly: true }))}</span>
    </div>

    <div class="instr">
      <h2>Delivery and invoice instructions</h2>
      <p>${esc(doc.instructions)}</p>
      <p><strong>Payment terms:</strong> ${esc(doc.paymentTerms)}</p>
    </div>

    <div class="sigs">
      <div class="sigLine">Prepared by</div>
      <div class="sigLine">Authorized by</div>
      <div class="sigLine">Supplier confirmation</div>
    </div>

    <div class="foot">
      <span>${doc.isDraft ? 'DRAFT ORDER / NO SUPPLIER ACTION REQUIRED' : 'PRIME STALLION PROCUREMENT CONTROLLED ORDER'}</span>
      <span style="color:#111210;">01 / 01</span>
    </div>
  </div>
</body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}
