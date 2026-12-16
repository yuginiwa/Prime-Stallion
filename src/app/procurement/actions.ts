'use server';

import { revalidatePath } from 'next/cache';
import { addDaysIso, parsePhpToCents } from '@/domain/cashflow';
import {
  buildSilangProcurementPilotFixture,
  evaluateThreeWayInvoiceMatch,
  type ProcOfferLinePrice,
  type ProcOfferRow,
  type ProcOrderLineRow,
  type ProcOrderRow,
} from '@/domain/procurement';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ProcActionResult = {
  ok: boolean;
  message: string;
  requestId?: string;
  rfqId?: string;
  orderId?: string;
  invoiceId?: string;
};

function num(v: FormDataEntryValue | null, fallback = 0): number {
  const n = Number.parseFloat(String(v ?? '').replaceAll(',', '').trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * PR01: Create a material request from the Silang Residence Pilot, an existing BOQ & BOM Material Request
 * (idempotent via unique source_bom_request_id!), or a manual/urgent site request.
 */
export async function createProcurementRequestAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/procurement/requests',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const mode = String(formData.get('mode') ?? 'pilot_silang');
  const cfProjectId = String(formData.get('cf_project_id') ?? '').trim() || null;
  const bomRequestId = String(formData.get('source_bom_request_id') ?? '').trim() || null;
  const projectCode = String(formData.get('project_code') ?? 'PS-026').trim().toUpperCase();
  const projectName = String(formData.get('project_name') ?? 'Silang Residence').trim();
  const locationZone = String(formData.get('location_zone') ?? 'Ground floor').trim();
  const workCode = String(formData.get('work_code') ?? 'FIN-01').trim().toUpperCase();
  const needDate = String(formData.get('need_date') ?? '').trim() || '2026-12-21';
  const deliveryPoint = String(formData.get('delivery_point') ?? 'Silang, Cavite / Ground floor').trim();
  const isUrgent = formData.get('is_urgent') === 'true';
  const reason = String(formData.get('reason') ?? '').trim();

  // PR01: Idempotent BOM import check
  if (mode === 'from_bom' && bomRequestId && /^[0-9a-f-]{36}$/i.test(bomRequestId)) {
    const { data: existing } = await supabase
      .from('proc_requests')
      .select('id, request_ref')
      .eq('source_bom_request_id', bomRequestId)
      .maybeSingle();

    if (existing) {
      return {
        ok: true,
        requestId: existing.id,
        message: `BOM request already imported as ${existing.request_ref} (no duplicate reservation created).`,
      };
    }
  }

  const year = getManilaTodayIso().slice(0, 4);
  const seqSuffix = String(Math.floor(1000 + Math.random() * 8999));
  const requestRef = `PR-${year}-${seqSuffix}`;

  if (mode === 'pilot_silang') {
    const pilot = buildSilangProcurementPilotFixture();
    const { data: reqRow, error: reqErr } = await supabase
      .from('proc_requests')
      .insert({
        request_ref: requestRef,
        cf_project_id: cfProjectId && /^[0-9a-f-]{36}$/i.test(cfProjectId) ? cfProjectId : null,
        project_code: projectCode || 'PS-026',
        project_name: projectName || 'Silang Residence',
        location_zone: locationZone || 'Ground floor',
        work_code: workCode || 'FIN-01',
        cost_code: '09-FINISHES',
        need_date: needDate,
        delivery_point: deliveryPoint || 'Silang, Cavite / Ground floor',
        already_covered_cents: pilot.alreadyCoveredCents,
        estimated_total_cents: pilot.estimatedTotalCents,
        prior_order_note:
          'Check the five tile boxes already on prior order (assumed to arrive by 21 December).',
        status: 'approved',
        requested_by: session.userId,
        approved_by: session.userId,
        approved_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (reqErr || !reqRow) {
      if (reqErr && /relation .*proc_requests.* does not exist/i.test(reqErr.message)) {
        return {
          ok: false,
          message: 'Run supabase/migrations/009_procurement_schema.sql in Supabase SQL Editor first.',
        };
      }
      return { ok: false, message: reqErr?.message ?? 'Could not create request.' };
    }

    await supabase.from('proc_request_lines').insert(
      pilot.requestLines.map((l) => ({
        ...l,
        request_id: reqRow.id,
      })),
    );

    // Also initialize RFQ-2026-XXXX with Supplier A, B, and C comparison offers (Concept 02!)
    const rfqRef = `RFQ-${year}-${seqSuffix}`;
    const { data: rfqRow } = await supabase
      .from('proc_rfqs')
      .insert({
        rfq_ref: rfqRef,
        request_id: reqRow.id,
        need_date: needDate,
        response_deadline: addDaysIso(needDate, -3),
        delivery_point: deliveryPoint || 'Silang, Cavite / Ground floor',
        available_budget_cents: 50_000_00, // ₱50,000 sample budget allowance
        status: 'comparing',
        recommendation_reason:
          'Supplier B arrives one day before the deadline and costs ₱265 less than Supplier C after freight.',
        created_by: session.userId,
      })
      .select('id')
      .single();

    if (rfqRow) {
      await supabase.from('proc_offers').insert(
        pilot.offers.map((o) => ({
          ...o,
          rfq_id: rfqRow.id,
        })),
      );
    }

    revalidatePath('/procurement', 'layout');
    revalidatePath('/portal');
    return {
      ok: true,
      requestId: reqRow.id,
      rfqId: rfqRow?.id,
      message: `Created Silang pilot request ${requestRef} and offer comparison ${rfqRef} (Supplier A, B, C).`,
    };
  }

  if (mode === 'from_bom' && bomRequestId && /^[0-9a-f-]{36}$/i.test(bomRequestId)) {
    const { data: bomReq } = await supabase
      .from('qty_material_requests')
      .select('*, qty_sets(project_code, project_name, location_zone, cf_project_id, pm_project_id, current_rev_no)')
      .eq('id', bomRequestId)
      .maybeSingle();

    if (!bomReq) return { ok: false, message: 'Selected BOM material request not found.' };
    const qs = (bomReq.qty_sets ?? {}) as {
      project_code?: string;
      project_name?: string;
      location_zone?: string;
      cf_project_id?: string | null;
      pm_project_id?: string | null;
      current_rev_no?: number;
    };

    const { data: reqRow, error: reqErr } = await supabase
      .from('proc_requests')
      .insert({
        request_ref: requestRef,
        cf_project_id: qs.cf_project_id ?? null,
        pm_project_id: qs.pm_project_id ?? null,
        source_qty_set_id: bomReq.qty_set_id,
        source_qty_revision_no: qs.current_rev_no ?? 1,
        source_bom_request_id: bomReq.id,
        project_code: qs.project_code || projectCode,
        project_name: qs.project_name || projectName,
        location_zone: qs.location_zone || locationZone,
        work_code: workCode,
        need_date: bomReq.need_date || needDate,
        delivery_point: bomReq.delivery_location || deliveryPoint,
        estimated_total_cents: Number(bomReq.total_estimated_cents ?? 0),
        prior_order_note: bomReq.timing_gap_notes || '',
        status: 'submitted',
        requested_by: session.userId,
      })
      .select('id')
      .single();

    if (reqErr || !reqRow) return { ok: false, message: reqErr?.message ?? 'Import failed.' };

    const lines = Array.isArray(bomReq.lines_snapshot)
      ? (bomReq.lines_snapshot as Array<{
          materialCode: string;
          materialName: string;
          packUnit: string;
          fullNeedPacks: number;
          availableStockPacks: number;
          onTimeInboundPacks: number;
          requestPacks: number;
          estimatedCostCents: number;
        }>)
      : [];

    if (lines.length > 0) {
      await supabase.from('proc_request_lines').insert(
        lines.map((l, idx) => ({
          request_id: reqRow.id,
          material_code: l.materialCode,
          material_name: l.materialName,
          pack_unit: l.packUnit || 'box',
          full_need_packs: l.fullNeedPacks,
          stock_packs: l.availableStockPacks,
          inbound_packs: l.onTimeInboundPacks,
          requested_packs: l.requestPacks,
          est_unit_price_cents:
            l.requestPacks > 0 ? Math.round(l.estimatedCostCents / l.requestPacks) : 0,
          est_total_cents: l.estimatedCostCents,
          sort_order: idx,
        })),
      );
    }

    revalidatePath('/procurement', 'layout');
    return {
      ok: true,
      requestId: reqRow.id,
      message: `Imported BOM material request into ${requestRef} (${lines.length} line item${lines.length === 1 ? '' : 's'}).`,
    };
  }

  // Manual / urgent site material request
  const matCode = String(formData.get('material_code') ?? 'MAT-01').trim().toUpperCase();
  const matName = String(formData.get('material_name') ?? '').trim();
  const qty = num(formData.get('requested_packs'), 0);
  const packUnit = String(formData.get('pack_unit') ?? 'pcs').trim();
  const unitCents = parsePhpToCents(String(formData.get('est_unit_php') ?? '0'), true, false) ?? 0;

  if (!matName || qty <= 0) {
    return { ok: false, message: 'Enter a material name and positive requested quantity.' };
  }

  const totalEst = Math.round(qty * unitCents);
  const { data: reqRow, error: reqErr } = await supabase
    .from('proc_requests')
    .insert({
      request_ref: requestRef,
      cf_project_id: cfProjectId && /^[0-9a-f-]{36}$/i.test(cfProjectId) ? cfProjectId : null,
      project_code: projectCode,
      project_name: projectName,
      location_zone: locationZone,
      work_code: workCode,
      need_date: needDate,
      delivery_point: deliveryPoint,
      estimated_total_cents: totalEst,
      is_urgent: isUrgent,
      reason,
      status: 'submitted',
      requested_by: session.userId,
    })
    .select('id')
    .single();

  if (reqErr || !reqRow) return { ok: false, message: reqErr?.message ?? 'Could not save request.' };

  await supabase.from('proc_request_lines').insert({
    request_id: reqRow.id,
    material_code: matCode,
    material_name: matName,
    pack_unit: packUnit,
    full_need_packs: qty,
    requested_packs: qty,
    est_unit_price_cents: unitCents,
    est_total_cents: totalEst,
    sort_order: 0,
  });

  revalidatePath('/procurement', 'layout');
  return { ok: true, requestId: reqRow.id, message: `Material request ${requestRef} submitted.` };
}

/** Create an RFQ from any material request so buyer can log & compare supplier quotes. */
export async function createRfqForRequestAction(
  requestId: string,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/procurement/requests',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: existing } = await supabase
    .from('proc_rfqs')
    .select('id, rfq_ref')
    .eq('request_id', requestId)
    .maybeSingle();

  if (existing) {
    return { ok: true, rfqId: existing.id, message: `Opened existing ${existing.rfq_ref}.` };
  }

  const { data: req } = await supabase
    .from('proc_requests')
    .select('*')
    .eq('id', requestId)
    .maybeSingle();

  if (!req) return { ok: false, message: 'Material request not found.' };

  const rfqRef = `RFQ-${getManilaTodayIso().slice(0, 4)}-${String(Math.floor(1000 + Math.random() * 8999))}`;
  const { data: rfq, error } = await supabase
    .from('proc_rfqs')
    .insert({
      rfq_ref: rfqRef,
      request_id: req.id,
      need_date: req.need_date,
      delivery_point: req.delivery_point,
      status: 'comparing',
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (error || !rfq) return { ok: false, message: error?.message ?? 'Could not create RFQ.' };
  revalidatePath('/procurement', 'layout');
  return { ok: true, rfqId: rfq.id, message: `Created RFQ ${rfqRef}.` };
}

/** Add a supplier offer to an RFQ for side-by-side landed cost & arrival comparison (PR03–PR05). */
export async function addSupplierOfferAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/procurement' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const rfqId = String(formData.get('rfq_id') ?? '');
  const supplierName = String(formData.get('supplier_name') ?? '').trim();
  const quoteRef = String(formData.get('quote_ref') ?? '').trim();
  const goodsCents = parsePhpToCents(String(formData.get('goods_php') ?? '0'), true, false) ?? 0;
  const freightCents = parsePhpToCents(String(formData.get('freight_php') ?? '0'), true, false) ?? 0;
  const freightIncluded = formData.get('freight_included') === 'true';
  const promisedArrival = String(formData.get('promised_arrival') ?? '').trim() || null;
  const validUntil = String(formData.get('valid_until') ?? '').trim() || null;
  const isCompliant = formData.get('is_technically_compliant') !== 'false';
  const hasMissing = formData.get('has_missing_prices') === 'true';
  const paymentTerms = String(formData.get('payment_terms') ?? '').trim();
  const notes = String(formData.get('notes') ?? '').trim();

  if (!supplierName) return { ok: false, message: 'Enter a supplier name.' };
  const delivered = goodsCents + (freightIncluded ? 0 : freightCents);

  const { error } = await supabase.from('proc_offers').insert({
    rfq_id: rfqId,
    supplier_name: supplierName,
    quote_ref: quoteRef,
    goods_subtotal_cents: goodsCents,
    freight_cents: freightIncluded ? 0 : freightCents,
    freight_included: freightIncluded,
    delivered_total_cents: delivered,
    promised_arrival: promisedArrival,
    valid_until: validUntil,
    is_technically_compliant: isCompliant,
    has_missing_prices: hasMissing,
    payment_terms: paymentTerms,
    notes,
    status: hasMissing ? 'incomplete' : 'eligible',
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/procurement/rfq/${rfqId}`);
  return { ok: true, message: `Added offer from ${supplierName}.` };
}

/** PR06: Create Purchase Order awaiting Admin approval from recommended offer (cannot auto-issue!). */
export async function createPoFromOfferAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/procurement',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const rfqId = String(formData.get('rfq_id') ?? '');
  const offerId = String(formData.get('offer_id') ?? '');
  const reason = String(formData.get('recommendation_reason') ?? '').trim();

  const [rfqRes, offerRes] = await Promise.all([
    supabase.from('proc_rfqs').select('*, proc_requests(*)').eq('id', rfqId).maybeSingle(),
    supabase.from('proc_offers').select('*').eq('id', offerId).maybeSingle<ProcOfferRow>(),
  ]);

  if (!rfqRes.data || !offerRes.data) {
    return { ok: false, message: 'RFQ or selected supplier offer not found.' };
  }

  const offer = offerRes.data;
  const req = rfqRes.data.proc_requests as {
    id: string;
    cf_project_id: string | null;
    project_code: string;
    project_name: string;
    location_zone: string;
    delivery_point: string;
    work_code: string;
    cost_code: string;
    need_date: string;
    estimated_total_cents: number;
  };

  const { data: reqLines } = await supabase
    .from('proc_request_lines')
    .select('*')
    .eq('request_id', req.id)
    .order('sort_order', { ascending: true });

  const poRef = `PO-${getManilaTodayIso().slice(0, 4)}-${String(Math.floor(1000 + Math.random() * 8999))}`;
  const delivered =
    Number(offer.goods_subtotal_cents) +
    (offer.freight_included ? 0 : Number(offer.freight_cents));

  const { data: poRow, error: poErr } = await supabase
    .from('proc_orders')
    .insert({
      po_ref: poRef,
      revision_no: 1,
      request_id: req.id,
      rfq_id: rfqId,
      offer_id: offer.id,
      supplier_id: offer.supplier_id,
      supplier_name: offer.supplier_name,
      supplier_quote_ref: offer.quote_ref,
      cf_project_id: req.cf_project_id,
      project_code: req.project_code,
      project_name: req.project_name,
      location_zone: req.location_zone,
      delivery_point: req.delivery_point,
      work_code: req.work_code,
      cost_code: req.cost_code,
      requested_arrival: offer.promised_arrival || req.need_date,
      need_date: req.need_date,
      freight_cents: offer.freight_included ? 0 : Number(offer.freight_cents),
      freight_included: offer.freight_included,
      total_delivered_cents: delivered,
      estimate_basis_cents: Number(req.estimated_total_cents ?? 0),
      payment_terms: offer.payment_terms || 'Payment terms pending confirmation',
      status: 'awaiting_approval',
      fulfillment_status: 'awaiting_delivery',
      finance_status: 'unpaid',
      prepared_by: session.userId,
    })
    .select('id')
    .single();

  if (poErr || !poRow) return { ok: false, message: poErr?.message ?? 'Could not draft PO.' };

  const offerPrices = Array.isArray(offer.line_prices) ? (offer.line_prices as ProcOfferLinePrice[]) : [];
  const priceByCode = new Map(offerPrices.map((lp) => [lp.material_code.toUpperCase(), lp]));

  const linesToInsert = ((reqLines ?? []) as Array<{
    id: string;
    material_code: string;
    material_name: string;
    specification: string;
    pack_unit: string;
    requested_packs: number;
    est_unit_price_cents: number;
    sort_order: number;
  }>).map((rl, idx) => {
    const matched = priceByCode.get(rl.material_code.toUpperCase());
    const unitPrice = matched ? matched.unit_price_cents : Number(rl.est_unit_price_cents);
    const qty = Number(rl.requested_packs);
    return {
      order_id: poRow.id,
      request_line_id: rl.id,
      material_code: rl.material_code,
      material_name: rl.material_name,
      specification: matched?.specification || rl.specification,
      pack_unit: rl.pack_unit,
      ordered_packs: qty,
      unit_price_cents: unitPrice,
      line_total_cents: Math.round(qty * unitPrice),
      sort_order: idx,
    };
  });

  if (linesToInsert.length > 0) {
    await supabase.from('proc_order_lines').insert(linesToInsert);
    for (const l of linesToInsert) {
      if (l.request_line_id) {
        await supabase
          .from('proc_request_lines')
          .update({ awarded_packs: l.ordered_packs })
          .eq('id', l.request_line_id);
      }
    }
  }

  await supabase
    .from('proc_rfqs')
    .update({
      recommended_offer_id: offer.id,
      recommendation_reason: reason || 'Recommended lowest on-time delivered offer',
      status: 'awarded',
      updated_at: new Date().toISOString(),
    })
    .eq('id', rfqId);

  await supabase.from('proc_offers').update({ status: 'selected' }).eq('id', offer.id);
  await supabase.from('proc_requests').update({ status: 'fully_ordered' }).eq('id', req.id);

  revalidatePath('/procurement', 'layout');
  return {
    ok: true,
    orderId: poRow.id,
    message: `Drafted ${poRef} (${offer.supplier_name}) awaiting Admin approval — not issued to supplier yet.`,
  };
}

/** PR08, PR17 & PR19: Approve PO (reserving ONE Cash Flow commitment), Issue to Supplier, Record Acknowledgement, or Cancel Open Balance. */
export async function transitionPoStatusAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({ roles: ['admin'], nextPath: '/procurement' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const orderId = String(formData.get('order_id') ?? '');
  const actionType = String(formData.get('action_type') ?? '');
  const dispatchChannel = String(formData.get('dispatch_channel') ?? 'Email / PDF');

  const { data: order } = await supabase
    .from('proc_orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle<ProcOrderRow>();

  if (!order) return { ok: false, message: 'Purchase order not found.' };

  const nowIso = new Date().toISOString();

  if (actionType === 'approve') {
    let commitmentId = order.finance_commitment_item_id;
    // PR19: Reserve ONE commitment in Cash Flow open_items if linked to a cf_project_id (never auto-post cash!)
    if (!commitmentId && order.cf_project_id) {
      const { data: oi } = await supabase
        .from('open_items')
        .insert({
          project_id: order.cf_project_id,
          direction: 'payable',
          item_kind: 'commitment',
          title: `${order.po_ref} · ${order.supplier_name}`,
          counterparty: order.supplier_name,
          reference_no: order.po_ref,
          gross_amount_cents: Number(order.total_delivered_cents),
          due_date: order.need_date || getManilaTodayIso(),
          notes: `Approved Procurement PO (${order.work_code}) — unbilled commitment`,
          created_by: session.userId,
        })
        .select('id')
        .single();
      if (oi) commitmentId = oi.id;
    }

    await supabase
      .from('proc_orders')
      .update({
        status: 'approved',
        approved_by: session.userId,
        approved_at: nowIso,
        finance_commitment_item_id: commitmentId,
        updated_at: nowIso,
      })
      .eq('id', orderId);

    await supabase.from('proc_audit_events').insert({
      entity_type: 'purchase_order',
      entity_id: orderId,
      event_type: 'po_approved',
      actor_id: session.userId,
      details: { po_ref: order.po_ref, commitment_id: commitmentId },
    });

    revalidatePath('/procurement', 'layout');
    revalidatePath('/cashflow', 'layout');
    return {
      ok: true,
      message: commitmentId
        ? `${order.po_ref} approved and linked as ONE Cash Flow commitment (zero cash posted).`
        : `${order.po_ref} approved and ready to issue to ${order.supplier_name}.`,
    };
  }

  if (actionType === 'issue') {
    await supabase
      .from('proc_orders')
      .update({
        status: 'issued',
        dispatch_channel: dispatchChannel,
        dispatched_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', orderId);

    revalidatePath(`/procurement/orders/${orderId}`);
    return { ok: true, message: `${order.po_ref} recorded as issued via ${dispatchChannel}.` };
  }

  if (actionType === 'acknowledge') {
    await supabase
      .from('proc_orders')
      .update({ status: 'acknowledged', acknowledged_at: nowIso, updated_at: nowIso })
      .eq('id', orderId);
    revalidatePath(`/procurement/orders/${orderId}`);
    return { ok: true, message: `${order.po_ref} marked acknowledged by supplier.` };
  }

  if (actionType === 'cancel_open') {
    // PR17: Cancel ONLY open unaccepted balance; preserve accepted goods & payments!
    const { data: lines } = await supabase
      .from('proc_order_lines')
      .select('*')
      .eq('order_id', orderId);

    for (const l of (lines ?? []) as ProcOrderLineRow[]) {
      const openQty = Math.max(0, Number(l.ordered_packs) - Number(l.accepted_packs));
      await supabase
        .from('proc_order_lines')
        .update({ cancelled_packs: openQty })
        .eq('id', l.id);
    }

    const anyAccepted = ((lines ?? []) as ProcOrderLineRow[]).some(
      (l) => Number(l.accepted_packs) > 0,
    );

    await supabase
      .from('proc_orders')
      .update({
        status: anyAccepted ? 'amended' : 'cancelled',
        fulfillment_status: anyAccepted ? 'short_closed' : 'awaiting_delivery',
        updated_at: nowIso,
      })
      .eq('id', orderId);

    revalidatePath('/procurement', 'layout');
    return {
      ok: true,
      message: anyAccepted
        ? `Cancelled remaining open balance on ${order.po_ref} while preserving accepted goods and billing history.`
        : `${order.po_ref} cancelled.`,
    };
  }

  return { ok: false, message: 'Unknown PO transition.' };
}

/** PR09, PR10 & PR11: Atomic mobile goods receipt via Postgres RPC! */
export async function postGoodsReceiptAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/procurement/receiving' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const orderId = String(formData.get('order_id') ?? '');
  const drRef = String(formData.get('supplier_dr_ref') ?? '').trim();
  const deliveryPoint = String(formData.get('delivery_point') ?? '').trim();
  const receivedDate = String(formData.get('received_date') ?? getManilaTodayIso());
  const submissionKey = String(formData.get('submission_key') ?? '').trim().slice(0, 120);
  const damagePhotos = Math.max(0, Number.parseInt(String(formData.get('damage_photo_count') ?? '0'), 10) || 0);
  const notes = String(formData.get('notes') ?? '').trim();
  const linesJson = String(formData.get('lines_json') ?? '[]');

  let parsedLines: unknown[] = [];
  try {
    parsedLines = JSON.parse(linesJson);
  } catch {
    return { ok: false, message: 'Invalid receipt lines payload.' };
  }

  const { data, error } = await supabase.rpc('proc_post_goods_receipt', {
    p_order_id: orderId,
    p_supplier_dr_ref: drRef,
    p_delivery_point: deliveryPoint,
    p_received_date: receivedDate,
    p_submission_key: submissionKey,
    p_damage_photo_count: damagePhotos,
    p_notes: notes,
    p_lines: parsedLines,
  });

  if (error) {
    return { ok: false, message: error.message || 'Could not post goods receipt.' };
  }

  const out = (data ?? {}) as { gr_ref?: string; reused?: boolean };
  revalidatePath('/procurement', 'layout');
  return {
    ok: true,
    message: out.reused
      ? `Reused existing receipt ${out.gr_ref} (mobile retry safely prevented duplicate stock entry).`
      : `Posted site receipt ${out.gr_ref}. Only accepted goods entered stock — no payment or work progress posted.`,
  };
}

/** PR12, PR13, PR14, PR15: Record supplier invoice and run server-side three-way match (PO vs Accepted GR vs Invoice). */
export async function recordSupplierInvoiceAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/procurement' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const orderId = String(formData.get('order_id') ?? '');
  const supplierInvoiceNo = String(formData.get('supplier_invoice_no') ?? '').trim();
  const invoiceDate = String(formData.get('invoice_date') ?? getManilaTodayIso());
  const dueDate = String(formData.get('due_date') ?? '').trim() || addDaysIso(invoiceDate, 15);
  const billedLinesJson = String(formData.get('billed_lines_json') ?? '[]');
  const replacesInvoiceId = String(formData.get('replaces_invoice_id') ?? '').trim() || null;

  if (!supplierInvoiceNo) return { ok: false, message: 'Enter the supplier invoice number.' };

  const [orderRes, linesRes, existingInvRes] = await Promise.all([
    supabase.from('proc_orders').select('*').eq('id', orderId).maybeSingle<ProcOrderRow>(),
    supabase.from('proc_order_lines').select('*').eq('order_id', orderId).order('sort_order', { ascending: true }),
    supabase.from('proc_invoices').select('supplier_invoice_no, id').neq('status', 'credited'),
  ]);

  if (!orderRes.data) return { ok: false, message: 'Purchase order not found.' };

  let billedLines: Array<{ orderLineId: string; billedQty: number }> = [];
  try {
    billedLines = JSON.parse(billedLinesJson);
  } catch {
    return { ok: false, message: 'Invalid billed quantities.' };
  }

  const existingNos = ((existingInvRes.data ?? []) as Array<{ id: string; supplier_invoice_no: string }>)
    .filter((i) => i.id !== replacesInvoiceId)
    .map((i) => i.supplier_invoice_no);

  const match = evaluateThreeWayInvoiceMatch({
    orderLines: (linesRes.data ?? []) as ProcOrderLineRow[],
    billedLines,
    supplierInvoiceNo,
    existingSupplierInvoiceNos: existingNos,
    advanceAvailableCents: Number(orderRes.data.advance_paid_cents ?? 0),
  });

  const invRef = `INV-${getManilaTodayIso().slice(0, 4)}-${String(Math.floor(1000 + Math.random() * 8999))}`;
  const { data: inserted, error } = await supabase
    .from('proc_invoices')
    .insert({
      invoice_ref: invRef,
      supplier_invoice_no: supplierInvoiceNo,
      order_id: orderId,
      supplier_id: orderRes.data.supplier_id,
      supplier_name: orderRes.data.supplier_name,
      invoice_date: invoiceDate,
      due_date: dueDate,
      billed_total_cents: match.billedTotalCents,
      accepted_ceiling_cents: match.acceptedCeilingCents,
      unmatched_cents: match.unmatchedCents,
      advance_applied_cents: match.advanceAppliedCents,
      net_payable_cents: match.netPayableAfterAdvanceCents,
      status: match.isCleanMatch ? 'matching' : 'on_hold',
      hold_reason: match.holdReason,
      duplicate_flagged: match.duplicateInvoiceBlocked,
      replaces_invoice_id:
        replacesInvoiceId && /^[0-9a-f-]{36}$/i.test(replacesInvoiceId) ? replacesInvoiceId : null,
      line_matches: match.lines,
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (error || !inserted) return { ok: false, message: error?.message ?? 'Could not save invoice.' };

  if (replacesInvoiceId && /^[0-9a-f-]{36}$/i.test(replacesInvoiceId)) {
    await supabase
      .from('proc_invoices')
      .update({ status: 'corrected', updated_at: new Date().toISOString() })
      .eq('id', replacesInvoiceId);
  }

  revalidatePath('/procurement', 'layout');
  return {
    ok: true,
    invoiceId: inserted.id,
    message: match.isCleanMatch
      ? `Invoice ${supplierInvoiceNo} matches accepted goods cleanly — ready for Admin approval to Finance.`
      : `Invoice ${supplierInvoiceNo} placed ON HOLD: ${match.holdReason}`,
  };
}

/** PR13 & PR19: Approve matched invoice and hand off ONE payable to Cash Flow open_items (never double counting commitment!). */
export async function approveInvoiceToFinanceAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({ roles: ['admin'], nextPath: '/procurement' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const invoiceId = String(formData.get('invoice_id') ?? '');
  const { data: inv } = await supabase
    .from('proc_invoices')
    .select('*, proc_orders(cf_project_id, po_ref, finance_commitment_item_id)')
    .eq('id', invoiceId)
    .maybeSingle();

  if (!inv) return { ok: false, message: 'Invoice not found.' };
  if (Number(inv.unmatched_cents) > 0 || inv.duplicate_flagged) {
    return {
      ok: false,
      message: 'Cannot approve an invoice with unmatched quantities or a duplicate flag. Record a corrected invoice first.',
    };
  }
  if (inv.finance_payable_item_id) {
    return { ok: true, message: 'Invoice is already approved and linked to Cash Flow Open Items.' };
  }

  const orderMeta = inv.proc_orders as {
    cf_project_id: string | null;
    po_ref: string;
    finance_commitment_item_id: string | null;
  } | null;

  let payableId: string | null = null;
  if (orderMeta?.cf_project_id) {
    const { data: oi } = await supabase
      .from('open_items')
      .insert({
        project_id: orderMeta.cf_project_id,
        direction: 'payable',
        item_kind: 'supplier_bill',
        title: `${inv.supplier_invoice_no} · ${inv.supplier_name} (${orderMeta.po_ref})`,
        counterparty: inv.supplier_name,
        reference_no: inv.supplier_invoice_no,
        gross_amount_cents: Number(inv.net_payable_cents),
        due_date: inv.due_date || getManilaTodayIso(),
        notes: `Three-way matched invoice from Procurement (${inv.invoice_ref})`,
        created_by: session.userId,
      })
      .select('id')
      .single();

    if (oi) {
      payableId = oi.id;
      // Reduce the linked unbilled PO commitment by the matched bill amount so cost reports NEVER double count (PR13/PR19)!
      if (orderMeta.finance_commitment_item_id) {
        const { data: comm } = await supabase
          .from('open_items')
          .select('gross_amount_cents')
          .eq('id', orderMeta.finance_commitment_item_id)
          .maybeSingle();
        if (comm) {
          const nextUnbilled = Math.max(
            0,
            Number(comm.gross_amount_cents) - Number(inv.billed_total_cents),
          );
          await supabase
            .from('open_items')
            .update({
              gross_amount_cents: nextUnbilled,
              is_cancelled: nextUnbilled === 0,
            })
            .eq('id', orderMeta.finance_commitment_item_id);
        }
      }
    }
  }

  await supabase
    .from('proc_invoices')
    .update({
      status: 'approved',
      finance_payable_item_id: payableId,
      approved_by: session.userId,
      approved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', invoiceId);

  revalidatePath('/procurement', 'layout');
  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message: payableId
      ? 'Invoice approved! Unbilled PO commitment reduced and ONE supplier payable handed off to Cash Flow (zero cash posted until cleared).'
      : 'Invoice approved for payment scheduling.',
  };
}

export async function saveSupplierAction(
  _prev: ProcActionResult,
  formData: FormData,
): Promise<ProcActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/procurement/suppliers' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const code = String(formData.get('supplier_code') ?? '').trim().toUpperCase();
  const name = String(formData.get('name') ?? '').trim();
  if (code.length < 2 || name.length < 2) {
    return { ok: false, message: 'Enter a supplier code and name.' };
  }

  const leadRaw = String(formData.get('typical_lead_time_days') ?? '').trim();
  const leadDays = leadRaw ? Math.max(0, Number.parseInt(leadRaw, 10) || 0) : null;

  const { error } = await supabase.from('proc_suppliers').upsert(
    {
      supplier_code: code,
      name,
      categories: String(formData.get('categories') ?? '').trim(),
      serviced_areas: String(formData.get('serviced_areas') ?? '').trim(),
      contact_name: String(formData.get('contact_name') ?? '').trim(),
      contact_phone: String(formData.get('contact_phone') ?? '').trim(),
      contact_email: String(formData.get('contact_email') ?? '').trim(),
      typical_lead_time_days: leadDays,
      payment_terms: String(formData.get('payment_terms') ?? '').trim(),
      is_sample: false,
      created_by: session.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'supplier_code' },
  );

  if (error) return { ok: false, message: error.message };
  revalidatePath('/procurement/suppliers');
  return { ok: true, message: `Saved supplier ${code} (${name}).` };
}
