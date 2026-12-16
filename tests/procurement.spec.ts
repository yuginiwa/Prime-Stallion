import { test, expect } from '@playwright/test';
import {
  buildSilangProcurementPilotFixture,
  buildSupplierSafePoDocument,
  compareSupplierOffers,
  computeOrderReconciliation,
  computeReturnCreditImpact,
  computeSuggestedOrderDate,
  detectPriorOrderTimingRisks,
  evaluateGoodsReceiptLine,
  evaluateThreeWayInvoiceMatch,
  requiresPoAmendmentRevision,
  validateSplitRequestAwards,
  type ProcOfferRow,
  type ProcOrderLineRow,
  type ProcOrderRow,
} from '../src/domain/procurement';

// ============================================================================
// ROUTE PROTECTION & HARDENED HEADERS (Private /procurement & /api/procurement)
// ============================================================================

test('unauthenticated requests to /procurement/* and /api/procurement/* are blocked with hardened headers', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';
  for (const route of [
    '/procurement',
    '/procurement/requests',
    `/procurement/rfq/${sampleUuid}`,
    `/procurement/orders/${sampleUuid}`,
    '/procurement/receiving',
    `/procurement/invoices/${sampleUuid}`,
    '/procurement/suppliers',
    '/procurement/reports',
  ]) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  const poPdfRes = await request.get(`/api/procurement/orders/${sampleUuid}/pdf`, {
    maxRedirects: 0,
  });
  expect(poPdfRes.status()).toBe(401);

  await page.goto('/procurement');
  await expect(page).toHaveURL(/\/login\?next=%2Fprocurement$/);
});

// ============================================================================
// ACCEPTANCE TESTS PR01–PR20 (Prime Stallion Procurement Specification)
// ============================================================================

test('PR01–PR06: Silang request estimate, prior-order timing risk, Supplier A/B/C ranking, early cutoff, ineligible offers & +₱450 variance', () => {
  const pilot = buildSilangProcurementPilotFixture();

  // PR01: Uncovered quantities 20 boxes, 7 bags, 4 packs -> ₱22,160 estimate (₱8,320 covered)
  expect(pilot.estimatedTotalCents).toBe(2_216_000);
  expect(pilot.alreadyCoveredCents).toBe(832_000);
  expect(pilot.requestLines.map((l) => l.requested_packs)).toEqual([20, 7, 4]);

  // PR02: Delay the 5 prior inbound tile boxes past 21 Dec -> flags timing risk without adding 5 packs to request!
  const delayedLines = pilot.requestLines.map((l) =>
    l.material_code === 'T-01' ? { ...l, inbound_expected_date: '2026-12-24' } : l,
  );
  const risks = detectPriorOrderTimingRisks(delayedLines, '2026-12-21');
  expect(risks).toHaveLength(1);
  expect(risks[0].delayedPacks).toBe(5);
  expect(delayedLines[0].requested_packs).toBe(20); // NOT silently bumped to 25!

  // Suggested order date & missing lead time check
  expect(computeSuggestedOrderDate({ needDateIso: '2026-12-21', leadTimeDays: null }).leadTimeMissing).toBe(true);
  expect(computeSuggestedOrderDate({ needDateIso: '2026-12-21', leadTimeDays: 3, handlingBufferDays: 1 }).suggestedOrderDateIso).toBe('2026-12-17');

  const offers: ProcOfferRow[] = pilot.offers.map((o, i) => ({
    ...o,
    id: `off-${i}`,
    rfq_id: 'rfq-1',
  }));

  // PR03 & PR06: Compare Supplier A (₱23,060 Late), B (₱22,610 Lowest on time), C (₱22,875 On time)
  const cmp = compareSupplierOffers({
    offers,
    needDateIso: '2026-12-21',
    estimateBasisCents: 2_216_000,
    availableBudgetCents: 5_000_000,
    todayIso: '2026-12-16',
  });
  expect(cmp.hasQualifyingOffer).toBe(true);
  expect(cmp.evaluatedOffers.map((e) => e.deliveredTotalCents)).toEqual([
    2_306_000,
    2_261_000,
    2_287_500,
  ]);
  expect(cmp.evaluatedOffers[0].qualification).toBe('late');
  expect(cmp.recommended?.offer.supplier_name).toBe('Supplier B');
  expect(cmp.recommended?.rank).toBe(1);
  expect(cmp.savingsVsRunnerUpCents).toBe(26_500); // ₱265 cheaper than C after freight
  expect(cmp.estimateVarianceCents).toBe(45_000); // +₱450
  expect(cmp.estimateVariancePct).toBe(2.03); // 2.03%
  expect(cmp.fitsAvailableBudget).toBe(true);

  // PR04: Require delivery by 19 Dec -> NO sample offer qualifies!
  const earlyCmp = compareSupplierOffers({
    offers,
    needDateIso: '2026-12-19',
    estimateBasisCents: 2_216_000,
    todayIso: '2026-12-16',
  });
  expect(earlyCmp.hasQualifyingOffer).toBe(false);
  expect(earlyCmp.eligibleOffers).toHaveLength(0);

  // PR05: Expired, missing-price, or non-compliant offers stay outside eligible ranking (never ranked as ₱0!)
  const badOffers: ProcOfferRow[] = [
    { ...offers[1], id: 'expired', valid_until: '2026-12-10' },
    { ...offers[1], id: 'missing', goods_subtotal_cents: 0, has_missing_prices: true },
    { ...offers[1], id: 'mismatch', is_technically_compliant: false },
  ];
  const badCmp = compareSupplierOffers({
    offers: badOffers,
    needDateIso: '2026-12-21',
    estimateBasisCents: 2_216_000,
    todayIso: '2026-12-16',
  });
  expect(badCmp.eligibleOffers).toHaveLength(0);
  expect(badCmp.evaluatedOffers.map((e) => e.qualification)).toEqual([
    'expired',
    'incomplete',
    'non_compliant',
  ]);
});

test('PR07–PR11: split request awards, PO amendment rule, Silang partial receipt (14 accepted / 6 due / ₱16,730) & over-delivery block', () => {
  // PR07: Split request reconciliation
  expect(validateSplitRequestAwards({ requestedPacks: 20, splitAwardPacks: [12, 5] })).toMatchObject({
    valid: true,
    totalAwarded: 17,
    unconverted: 3,
  });
  expect(validateSplitRequestAwards({ requestedPacks: 20, splitAwardPacks: [12, 10] }).valid).toBe(false);

  // PR08: Post-approval change requires new revision & fresh approval
  expect(requiresPoAmendmentRevision('approved')).toBe(true);
  expect(requiresPoAmendmentRevision('issued')).toBe(true);
  expect(requiresPoAmendmentRevision('draft')).toBe(false);

  // PR09: Supplier B partial delivery — 16 arrived, 2 damaged/rejected -> 14 accepted, 6 still due (4 missing + 2 replacements)
  const tileRec = evaluateGoodsReceiptLine({
    orderedPacks: 20,
    arrivedPacks: 16,
    acceptedPacks: 14,
    rejectedPacks: 2,
    inspectionPacks: 0,
    unitPriceCents: 98_000,
  });
  expect(tileRec.ok).toBe(true);
  expect(tileRec.stillDuePacks).toBe(6);
  expect(tileRec.missingFromDeliveryPacks).toBe(4);
  expect(tileRec.replacementNeededPacks).toBe(2);
  expect(tileRec.acceptedValueCents).toBe(1_372_000); // ₱13,720

  const adhRec = evaluateGoodsReceiptLine({
    orderedPacks: 7,
    arrivedPacks: 7,
    acceptedPacks: 7,
    rejectedPacks: 0,
    inspectionPacks: 0,
    unitPriceCents: 33_000,
  });
  const grtRec = evaluateGoodsReceiptLine({
    orderedPacks: 4,
    arrivedPacks: 4,
    acceptedPacks: 4,
    rejectedPacks: 0,
    inspectionPacks: 0,
    unitPriceCents: 17_500,
  });
  expect(tileRec.acceptedValueCents + adhRec.acceptedValueCents + grtRec.acceptedValueCents).toBe(
    1_673_000, // ₱16,730 exact accepted value!
  );

  // PR11: Unauthorized over-delivery (22 accepted vs 20 ordered) blocked from usable stock!
  const over = evaluateGoodsReceiptLine({
    orderedPacks: 20,
    arrivedPacks: 22,
    acceptedPacks: 22,
    rejectedPacks: 0,
    inspectionPacks: 0,
    unitPriceCents: 98_000,
  });
  expect(over.ok).toBe(false);
  expect(over.overDeliveryBlocked).toBe(true);
});

test('PR12–PR20: three-way match hold (₱5,880), 5-stage zero-double-count reconciliation, duplicate invoice, advances, returns, cancel open & supplier-safe PO', () => {
  const poLines: ProcOrderLineRow[] = [
    {
      id: 'ol-1',
      order_id: 'po-1',
      request_line_id: null,
      material_code: 'T-01',
      material_name: 'Floor tile',
      specification: '1.44 m² per box · Matching batch',
      pack_unit: 'box',
      ordered_packs: 20,
      cancelled_packs: 0,
      accepted_packs: 14,
      rejected_packs: 2,
      inspection_packs: 0,
      returned_packs: 0,
      invoiced_packs: 0,
      unit_price_cents: 98_000,
      line_total_cents: 1_960_000,
      sort_order: 0,
    },
    {
      id: 'ol-2',
      order_id: 'po-1',
      request_line_id: null,
      material_code: 'A-01',
      material_name: 'Tile adhesive',
      specification: 'Approved A-01 bag specification',
      pack_unit: 'bag',
      ordered_packs: 7,
      cancelled_packs: 0,
      accepted_packs: 7,
      rejected_packs: 0,
      inspection_packs: 0,
      returned_packs: 0,
      invoiced_packs: 0,
      unit_price_cents: 33_000,
      line_total_cents: 231_000,
      sort_order: 1,
    },
    {
      id: 'ol-3',
      order_id: 'po-1',
      request_line_id: null,
      material_code: 'G-01',
      material_name: 'Grout',
      specification: '2 kg per pack · Approved color',
      pack_unit: 'pack',
      ordered_packs: 4,
      cancelled_packs: 0,
      accepted_packs: 4,
      rejected_packs: 0,
      inspection_packs: 0,
      returned_packs: 0,
      invoiced_packs: 0,
      unit_price_cents: 17_500,
      line_total_cents: 70_000,
      sort_order: 2,
    },
  ];

  // PR12: Billing full ₱22,610 against 14 accepted tile boxes -> ₱16,730 ceiling, ₱5,880 unmatched, ON HOLD!
  const fullBillMatch = evaluateThreeWayInvoiceMatch({
    orderLines: poLines,
    billedLines: [
      { orderLineId: 'ol-1', billedQty: 20 },
      { orderLineId: 'ol-2', billedQty: 7 },
      { orderLineId: 'ol-3', billedQty: 4 },
    ],
    supplierInvoiceNo: 'SI-2026-9901',
  });
  expect(fullBillMatch.billedTotalCents).toBe(2_261_000);
  expect(fullBillMatch.acceptedCeilingCents).toBe(1_673_000);
  expect(fullBillMatch.unmatchedCents).toBe(588_000); // ₱5,880
  expect(fullBillMatch.isCleanMatch).toBe(false);
  expect(fullBillMatch.recommendedStatus).toBe('on_hold');

  // PR14: Duplicate supplier invoice number across projects -> routed to duplicate review hold!
  const dupMatch = evaluateThreeWayInvoiceMatch({
    orderLines: poLines,
    billedLines: [
      { orderLineId: 'ol-1', billedQty: 14 },
      { orderLineId: 'ol-2', billedQty: 7 },
      { orderLineId: 'ol-3', billedQty: 4 },
    ],
    supplierInvoiceNo: 'SI-2026-9901',
    existingSupplierInvoiceNos: ['SI-2026-9901'],
  });
  expect(dupMatch.duplicateInvoiceBlocked).toBe(true);
  expect(dupMatch.recommendedStatus).toBe('on_hold');

  // PR15: Corrected ₱16,730 invoice with ₱5,000 supplier advance applied ONCE -> ₱11,730 net payable
  const advMatch = evaluateThreeWayInvoiceMatch({
    orderLines: poLines,
    billedLines: [
      { orderLineId: 'ol-1', billedQty: 14 },
      { orderLineId: 'ol-2', billedQty: 7 },
      { orderLineId: 'ol-3', billedQty: 4 },
    ],
    supplierInvoiceNo: 'SI-2026-9901-CORR',
    advanceAvailableCents: 500_000,
  });
  expect(advMatch.isCleanMatch).toBe(true);
  expect(advMatch.advanceAppliedCents).toBe(500_000);
  expect(advMatch.netPayableAfterAdvanceCents).toBe(1_173_000); // ₱11,730

  // PR13 & PR19: Exact 5-stage money reconciliation (zero double counting!)
  const st1 = computeOrderReconciliation({ orderLines: poLines, freightCents: 0, freightIncluded: true, approvedBillsTotalCents: 0, clearedPaymentsTotalCents: 0 });
  expect([st1.unbilledCommitmentCents, st1.approvedUnpaidBillCents, st1.clearedPaymentsCents, st1.reconciledTotalCents]).toEqual([2_261_000, 0, 0, 2_261_000]);

  const st3 = computeOrderReconciliation({ orderLines: poLines, freightCents: 0, freightIncluded: true, approvedBillsTotalCents: 1_673_000, clearedPaymentsTotalCents: 0 });
  expect([st3.unbilledCommitmentCents, st3.approvedUnpaidBillCents, st3.clearedPaymentsCents, st3.reconciledTotalCents]).toEqual([588_000, 1_673_000, 0, 2_261_000]);

  const st4 = computeOrderReconciliation({ orderLines: poLines, freightCents: 0, freightIncluded: true, approvedBillsTotalCents: 1_673_000, clearedPaymentsTotalCents: 1_000_000 });
  expect([st4.unbilledCommitmentCents, st4.approvedUnpaidBillCents, st4.clearedPaymentsCents, st4.reconciledTotalCents]).toEqual([588_000, 673_000, 1_000_000, 2_261_000]);

  const st5 = computeOrderReconciliation({ orderLines: poLines, freightCents: 0, freightIncluded: true, approvedBillsTotalCents: 2_261_000, clearedPaymentsTotalCents: 2_261_000 });
  expect([st5.unbilledCommitmentCents, st5.approvedUnpaidBillCents, st5.clearedPaymentsCents, st5.reconciledTotalCents]).toEqual([0, 0, 2_261_000, 2_261_000]);

  // PR16: Returning 2 billed tile boxes for supplier credit
  expect(
    computeReturnCreditImpact({ returnedPacks: 2, unitPriceCents: 98_000, resolution: 'credit' }),
  ).toEqual({ impactValueCents: 196_000, stockDeltaPacks: -2, financeCreditCents: 196_000 });

  // PR17: Cancel open 6 tile boxes -> accepted goods & payments preserved!
  const cancelledOpenLines = poLines.map((l) =>
    l.id === 'ol-1' ? { ...l, cancelled_packs: 6 } : l,
  );
  const cancelRec = computeOrderReconciliation({
    orderLines: cancelledOpenLines,
    freightCents: 0,
    freightIncluded: true,
    approvedBillsTotalCents: 1_673_000,
    clearedPaymentsTotalCents: 1_000_000,
  });
  expect(cancelRec.authorizedOrderTotalCents).toBe(1_673_000);
  expect(cancelRec.cancelledValueCents).toBe(588_000);
  expect(cancelRec.approvedUnpaidBillCents).toBe(673_000);
  expect(cancelRec.fulfillmentCanClose).toBe(true);
  expect(cancelRec.financeCanClose).toBe(false); // PR20: fulfillment closed, finance stays open until paid!

  // PR18: Supplier-safe PO document strips estimate basis, competing quotes, and internal margins
  const poRow: ProcOrderRow = {
    id: 'po-1',
    po_ref: 'PO-2026-0031',
    revision_no: 1,
    parent_po_id: null,
    request_id: 'req-1',
    rfq_id: 'rfq-1',
    offer_id: 'off-1',
    supplier_id: null,
    supplier_name: 'Supplier B',
    supplier_quote_ref: 'Sample quotation B-1216',
    cf_project_id: null,
    project_code: 'PS-026',
    project_name: 'Silang Residence',
    location_zone: 'Silang, Cavite / Ground floor',
    delivery_point: 'Site receiving desk',
    work_code: 'FIN-01',
    cost_code: '09-FINISHES',
    requested_arrival: '2026-12-20',
    need_date: '2026-12-21',
    freight_cents: 0,
    freight_included: true,
    total_delivered_cents: 2_261_000,
    estimate_basis_cents: 2_216_000,
    advance_paid_cents: 0,
    payment_terms: '15 days from accepted invoice',
    instructions: 'Quote the PO number on the delivery receipt and invoice.',
    status: 'approved',
    fulfillment_status: 'awaiting_delivery',
    finance_status: 'unpaid',
    finance_commitment_item_id: null,
    content_hash: '',
    dispatch_channel: '',
    dispatched_at: null,
    acknowledged_at: null,
    prepared_by: 'u-1',
    approved_by: 'u-admin',
    approved_at: '2026-12-16T08:00:00Z',
    created_at: '2026-12-16T08:00:00Z',
  };
  const safePo = buildSupplierSafePoDocument({
    order: poRow,
    lines: poLines,
    issueDateIso: '2026-12-16',
  });
  const poJson = JSON.stringify(safePo);
  expect(poJson).toContain('PO-2026-0031');
  expect(poJson).toContain('2261000');
  expect(poJson).not.toContain('2216000'); // internal estimate basis stripped!
  expect(poJson).not.toContain('Supplier A');
  expect(poJson).not.toContain('Supplier C');
});
